import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createReceipt} from '../../frontend/order-receipt.js';
const source=['index','shopping','studio','notifications','order-email'].map(name=>readFileSync('backend/'+name+'.js','utf8')).join('\n');
// Substitute a synthetic verified owner mailbox for the store's digest during tests.
const testDigest=createHash('sha256').update('owner@example.invalid').digest('hex');
const code=source.replace(/const managerDigest='[a-f0-9]{64}'/,"const managerDigest='"+testDigest+"'");
const {default:worker,deliveryWindow,promotion,sessionStatement,googleCustomer,dispatchUpdate,applyLink}=await import('data:text/javascript;base64,'+Buffer.from(code+'\nexport {deliveryWindow,promotion,sessionStatement,googleCustomer,dispatchUpdate,applyLink}').toString('base64'));
const yellow='9725392027905',blue='9725391831297',emerald='9602716827905';
const shop='/api/shop/',base='https://sunshinesarees.in';
function setup(){
  const db=new DatabaseSync(':memory:');
  for(const file of readdirSync('database').filter(k=>k.endsWith('.sql')).sort()) db.exec(readFileSync('database/'+file,'utf8'));
  const objects=new Map(),work=[];
  const env={CHECKOUT_MODE:'live',CHECKOUT_STOCK_MODE:'catalog',SHIPPING_FEE_PAISE:'5000',
    COD_ENABLED:'true',COD_MAX_PAISE:'unlimited',ORDER_CONFIRMATION_MODE:'account',DELIVERY_PIN_CODES:'*',
    MSG91_AUTH_KEY:'mock',MSG91_WIDGET_ID:'mock',OTP_RATE_LIMIT_SECRET:'mock',RAZORPAY_KEY_ID:'rzp_live_mock',
    RAZORPAY_KEY_SECRET:'mock',RAZORPAY_WEBHOOK_SECRET:'mock',
    GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'mock',
    ASSETS:{fetch:async req=>new Response(readFileSync('frontend'+new URL(req.url).pathname))},
    REVIEW_MEDIA:{async put(key,v){objects.set(key,await new Response(v).arrayBuffer());},
      async get(k){const data=objects.get(k);return data?{body:data,size:data.byteLength}:null;},async delete(k){objects.delete(k);}},
    DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {
      first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args),meta:db.prepare('SELECT changes() AS changes').get()}),run:()=>({meta:stmt.run(...args)})
    };}};},batch(stmts){db.exec('BEGIN');try{const result=stmts.map(s=>s.all());db.exec('COMMIT');return result;}
      catch(e){db.exec('ROLLBACK');throw e;}}}};
  const tokens={alice:'a'.repeat(64),bob:'b'.repeat(64),owner:'c'.repeat(64)};
  for(const [user,token] of Object.entries(tokens)){
    db.prepare('INSERT INTO customers(id,name,email) VALUES(?,?,?)').run(user,user,'');
    db.prepare('INSERT INTO customer_sessions VALUES(?,?,?,unixepoch()+3600,?)').run(createHash('sha256').update(token).digest('hex'),user,'',user==='owner'?1:0);
  }
  db.exec(`INSERT INTO email_identities VALUES ('owner@example.invalid','owner');
  INSERT INTO mobile_identities VALUES ('919000000000','alice');
  INSERT INTO addresses(id,customer_id,name,phone,line1,city,region,postal_code) VALUES('home','alice','Buyer','9000000000','Sample','Hyderabad','Telangana','500001');`);
  async function call(path,method='GET',data,user='alice',expect=200) {
    const headers={origin:base,cookie:'__Host-sunshine_session='+(tokens[user]||'')};
    const raw=data instanceof FormData || data instanceof URLSearchParams;
    if (!raw) headers['Content-Type']='application/json';
    const res=await worker.fetch(new Request(base+path,{method,headers,body:raw?data:JSON.stringify(data)}),env,{waitUntil(task){work.push(task)}});
    assert.equal(res.status,expect,path+' '+(res.status===expect?'':await res.clone().text()));
    return res.headers.get('Content-Type')?.includes('application/json')?res.json():res;
  }
  return {call,env,db,objects,drain:()=>Promise.all(work.splice(0))};
}
const order=(productId=blue)=>({items:[{productId,variantIndex:0,quantity:1}],addressId:'home',method:'cod',requestKey:crypto.randomUUID(),coupon:'sunshine10',expectedTotal:5154500});
test('coupon minimum is merchandise only, independently calculated and capped',()=>{
  assert.throws(()=>promotion('sunshine10',499999));
  assert.throws(()=>promotion('free',500000));
  assert.equal(promotion(' SUNSHINE10 ',500000).discount,50000);
  assert.equal(promotion('sunshine10',9000000).discount,50000);
  assert.equal(promotion('',500000).discount,0);
});
test('PIN uses checkout service area, Indian calendar and COD rules',async()=>{
  const {call,env}=setup(),path=shop+'delivery';
  assert.deepEqual(deliveryWindow(Date.parse('2026-12-31T19:00Z')),['2027-01-04','2027-01-08']);
  await call(path,'POST',{pin:'000000'},'guest',400);
  env.DELIVERY_PIN_CODES='500001,400001';
  assert.equal((await call(path,'POST',{pin:'508211'})).available,false);
  const result=await call(path,'POST',{pin:'500001',amount:5000},'guest');
  assert.equal(result.shipping,5000);assert.equal(result.cod,true);
  env.COD_MAX_PAISE='9900';
  assert.equal((await call(path,'POST',{pin:'500001',amount:5000})).cod,false);
});
test('₹50 product and ₹50 delivery on both payment paths, stale totals rejected',async()=>{
  const {call}=setup();
  for(const method of ['online','cod']){
    const data={...order(yellow),method,coupon:'',discount:4999,expectedTotal:2};
    const q=await call('/api/checkout/quote','POST',data);
    assert.deepEqual([q.subtotal,q.shipping,q.total],[5000,5000,10000]);
    await call('/api/checkout/order','POST',data,'alice',409);
    await call('/api/checkout/quote','POST',{...data,coupon:'SUNSHINE10'},'alice',409);
    assert.equal((await call('/api/checkout/quote','POST',{...order(),method})).total,5154500);
  }
});
test('the quote identifies the failed rule even when the request includes a coupon',async()=>{
  const {call,env,db}=setup();
  const quote=async(data)=> (await call('/api/checkout/quote','POST',data,'alice',409)).code;
  assert.equal(await quote(order(yellow)),'coupon_invalid');
  env.COD_MAX_PAISE='50000';
  assert.equal(await quote(order()),'cod_limit');
  env.DELIVERY_PIN_CODES='400001';
  assert.equal(await quote(order()),'pin_unavailable');
  db.exec("DELETE FROM mobile_identities WHERE user_id='alice'");
  assert.equal(await quote(order()),'phone_required');
});

test('COD confirmation, customer history, invoice and retry have the same discounted amount',async()=>{
  const {call,db}=setup(),data=order();
  const {id}=await call('/api/checkout/order','POST',data);
  assert.equal((await call('/api/checkout/order','POST',data)).id,id);
  assert.equal(db.prepare('SELECT total_rupees FROM order_confirmations').get().total_rupees,51545);
  assert.equal((await call('/api/account')).orders[0].total,5154500);
  const path='/api/orders/'+id;
  assert.equal((await call(path)).discount,50000);
  const invoice=await call(path+'/invoice?format=json');
  assert.equal(invoice.coupon,'SUNSHINE10');assert.equal(invoice.total,5154500);
  assert.equal(invoice.discount,50000);
  assert.match(await (await call(path+'/invoice')).text(),/Discount \(SUNSHINE10\)/);
  // Provide deterministic text metrics for the PDF layout in this headless test.
  const ctx={measureText:s=>({width:s.length*5}),scale(){},fillRect(){},fillText(){}};
  globalThis.document={createElement:()=>({getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='})};
  try {
    const receipt=createReceipt(invoice);
    assert.equal(receipt.type,'application/pdf');
    assert.match(await receipt.text(),/SUNSHINE10|53554e5348494e453130/i);
  } finally {delete globalThis.document;}
});
test('shipment data is scoped to the buyer and updates require a verified owner session',async()=>{
  const {call,db}=setup(), {id}=await call('/api/checkout/order','POST',order());
  const path=shop+'tracking/'+id;
  assert.equal((await call(path)).stage,'confirmed');
  await call(path,'GET',undefined,'bob',404);
  await call(path,'GET',undefined,'guest',401);
  await call(path,'PUT',{stage:'delivered'},'alice',403);
  await call(path,'PUT',{stage:'other'},'owner',400);
  await call(path,'PUT',{stage:'shipped',carrier:'Courier',trackingNumber:'123'},'owner');
  assert.equal((await call(path)).tracking_number,'123');
  db.exec("UPDATE customer_sessions SET owner_login=0 WHERE user_id='owner'");
  await call(path,'PUT',{stage:'delivered'},'owner',403);
});
test('stock watches are private, unique by variant and update with the catalogue',async()=>{
  const {call,env}=setup(),path=shop+'stock',data={productId:emerald,variantIndex:0};
  await call(path,'POST',data,'guest',401);
  await call(path,'POST',{...data,productId:yellow},'alice',409);
  await call(path,'POST',data);await call(path,'POST',data);
  assert.equal((await call(path)).watches.length,1);
  assert.equal((await call(path)).watches[0].ready,false);
  assert.equal((await call(path,'GET',undefined,'bob')).watches.length,0);
  env.ASSETS.fetch=async()=>Response.json({[emerald]:[true]});
  assert.equal((await call(path)).watches[0].ready,true);
  await call(path,'DELETE',data);
  assert.equal((await call(path)).watches.length,0);
});
test('review requires purchase, delivery for COD, valid media, and approval before public access',async()=>{
  const {call,db,objects}=setup(), path=shop+'reviews/'+blue;
  const data=new FormData();data.set('rating','5');data.set('review','Beautiful weave.');
  await call(path,'POST',data,'guest',401);
  await call(path,'POST',data,'bob',403);
  const {id}=await call('/api/checkout/order','POST',order());
  await call(path,'POST',data,'alice',403);
  await call(shop+'tracking/'+id,'PUT',{stage:'delivered'},'owner');
  data.set('media',new Blob(['<svg></svg>'],{type:'image/jpeg'}),'test.jpg');
  await call(path,'POST',data,'alice',415);
  data.set('media',new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'}),'test.jpg');
  await call(path,'POST',data,'alice',201);
  assert.equal(objects.size,1);
  assert.equal((await call(path)).access,'pending');
  await call(path,'POST',data,'alice',403);
  assert.equal((await call(path,'GET',undefined,'guest')).count,0);
  const review=db.prepare('SELECT id FROM product_reviews').get();
  const url=shop+'media/'+review.id;
  await call(url,'GET',undefined,'guest',404);
  await call(url,'GET',undefined,'owner');
  await call(shop+'moderation','PUT',{...review,state:'published'},'alice',403);
  await call(shop+'moderation','PUT',{...review,state:'published'},'owner');
  const pub=await call(path,'GET',undefined,'guest');
  assert.equal(pub.average,5);assert.equal(pub.reviews[0].customer_id,undefined);
  assert.equal((await call(url,'GET',undefined,'guest')).headers.get('content-type'),'image/jpeg');
});
test('Google return preserves checkout, suppresses the old account route on home and checks session server-side',async()=>{
  const {call}=setup();
  for(const [returnTo,target] of [['/#account','/?google_signin=success'],['/#checkout','/#checkout']]){
    const res=await call('/api/auth/google/start','POST',new URLSearchParams({returnTo}),'alice',303);
    assert.equal(res.headers.get('Location'),target);
  }
  assert.equal((await call('/api/account/session?google_signin=success','GET',undefined,'guest')).signedIn,false);
});

test('manager permission requires the matching verified email login, not a linked phone or profile',async()=>{
  const {db,env}=setup();
  for (const [id,verified,expected] of [['owner','owner@example.invalid',1],['owner','',0],
      ['owner','someone@example.invalid',0],['alice','owner@example.invalid',0]]){
    const {token,statement}=await sessionStatement(env.DB,id,'',verified);
    statement.run();
    const row=db.prepare('SELECT owner_login FROM customer_sessions WHERE token_hash=?').get(createHash('sha256').update(token).digest('hex'));
    assert.equal(row.owner_login,expected);
  }
});
test('verified Gmail sign-in reuses the matching OTP login and keeps unrelated identities separate',async()=>{
  const {db,env}=setup();
  const address='buyer-test@gmail.com';
  db.prepare('UPDATE customers SET email=?, email_verified=1 WHERE id=?').run(address,'alice');
  db.prepare('INSERT INTO email_identities VALUES (?,?)').run(address,'alice');
  const claims={sub:'subject-a',email_verified:true,name:'Existing'};
  assert.equal(await googleCustomer(env.DB,claims,address),'alice');
  assert.equal(await googleCustomer(env.DB,claims,address),'alice');
  assert.equal(await googleCustomer(env.DB,{...claims,sub:'different-subject'},address),undefined);
  db.prepare('UPDATE customers SET contact_email=? WHERE id=?').run('contact-test@gmail.com','bob');
  assert.equal(await googleCustomer(env.DB,{...claims,sub:'contact'},'contact-test@gmail.com'),undefined);
  assert.equal(db.prepare("SELECT count(*) AS n FROM customers").get().n,3);
});
test('Google callback keeps the session across the home redirect using a local signed test token',async t=>{
  const {env}=setup();
  const start=await worker.fetch(new Request(base+'/api/auth/google/start',{method:'POST',headers:{origin:base},body:new URLSearchParams({returnTo:'/#account'})}),env,{});
  const authURL=new URL(start.headers.get('location'));
  const cookie=start.headers.get('set-cookie').split(';')[0];
  const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const pub=await crypto.subtle.exportKey('jwk',keys.publicKey);
  const part=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const now=Math.floor(Date.now()/1000);
  const unsigned=part({alg:'RS256',kid:'mock'})+'.'+part({iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,
    sub:'testsub',email:'login-test@gmail.com',name:'Demo customer',email_verified:true,iat:now,exp:now+300,nonce:authURL.searchParams.get('nonce')});
  const proof=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(unsigned));
  t.mock.method(globalThis,'fetch',async url=>{
    if(url==='https://oauth2.googleapis.com/token')return Response.json({id_token:unsigned+'.'+Buffer.from(proof).toString('base64url')});
    if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[{...pub,use:'sig',kid:'mock'}]});
    throw Error('No external requests');
  });
  const response=await worker.fetch(new Request(base+'/api/auth/google/callback?code=test&state='+authURL.searchParams.get('state'),{headers:{cookie}}),env,{});
  assert.equal(response.headers.get('location'),'/?google_signin=success');
  const session=response.headers.getSetCookie().find(c=>c.startsWith('__Host-sunshine_session='));
  assert.match(session,/Secure; HttpOnly; SameSite=Lax/);
  const profile=await worker.fetch(new Request(base+'/api/account/session',{headers:{cookie:session.split(';')[0]}}),env,{});
  assert.deepEqual((({signedIn,name})=>[signedIn,name])(await profile.json()),[true,'Demo customer']);
});

test('family shortlists are expiring, link-only and one choice per browser',async()=>{
  const {call,db}=setup(),path='/api/studio/family';
  const items=[yellow,blue],voter=crypto.randomUUID();
  await call(path,'POST',{items},'guest',401);
  await call(path,'POST',{items:[yellow,yellow]},'alice',400);
  const {id}=await call(path,'POST',{items},'alice',201);
  const share=path+'/'+id;
  await call(share,'PUT',{voter,product:'bad'},'guest',400);
  await call(share,'PUT',{voter,product:yellow},'guest');
  await call(share,'PUT',{voter,product:blue},'guest');
  const view=await call(share,'GET',undefined,'guest');
  assert.deepEqual(view.votes,{[blue]:1});assert.deepEqual(view.items,items);
  assert.equal(view.creator,undefined);assert.equal(view.voter,undefined);
  db.exec('UPDATE studio_lists SET expires=1');await call(share,'GET',undefined,'guest',404);
});
test('studio appointments and quotes are private and only a verified manager can act',async()=>{
  const {call}=setup(),path='/api/studio/requests',admin='/api/studio/manage';
  const request={kind:'consultation',day:deliveryWindow()[1],phone:'9000000000',interest:'Wedding styling',time:'10 am – 12 pm',consent:true,product:yellow};
  await call(path,'POST',{...request,consent:false},'alice',400);
  await call(path,'POST',{...request,day:'2021-01-01'},'alice',400);
  const {id}=await call(path,'POST',request,'alice',201);
  await call(path,'POST',request,'alice',409);
  await call(admin,'GET',undefined,'bob',403);
  assert.equal((await call(path,'GET',undefined,'bob')).rows.length,0);
  await call(path,'DELETE',{id},'bob',409);
  assert.equal((await call(admin,'GET',undefined,'owner')).rows[0].phone,request.phone);
  await call(admin,'PUT',{id,state:'confirmed'},'owner');
  assert.equal((await call(path)).rows[0].state,'confirmed');
  const quote={...request,kind:'tailoring',stitching:'Custom blouse',neckline:'Boat',sleeves:'Elbow',finish:'Fall and pico'};
  await call(path,'POST',{...quote,neckline:'abc'},'alice',400);
  const tail=await call(path,'POST',quote,'alice',201);await call(path,'DELETE',{id:tail.id});
});
test('only a store manager can upload a product video',async()=>{
  const {call}=setup(),url='/api/studio/film/'+blue;
  const f=new FormData();f.append('clip',new Blob(['0000ftypisom0000'],{type:'video/mp4'}),'sample.mp4');
  await call(url,'POST',f,'alice',403);
  await call(url,'POST',f,'owner');
  assert.equal((await call(url)).available,true);
  const play=await call(url+'/play','GET',undefined,'guest');
  assert.equal(play.headers.get('content-type'),'video/mp4');
  await call(url,'DELETE',undefined,'owner');
  assert.equal((await call(url)).available,false);
});

function setupAlerts(t,fail=false){
  const fixture=setup(), {env,db}=fixture, requests=[];
  db.exec("UPDATE customers SET email='buyer@example.invalid',email_verified=1 WHERE id='alice'");
  db.exec("UPDATE addresses SET line1='14 Buyer Lane' WHERE id='home'");
  Object.assign(env,{CUSTOMER_EMAIL_UPDATES:'enabled',CUSTOMER_SMS_UPDATES:'enabled',
    RESEND_API_KEY:'mock',ORDER_FROM_EMAIL:'shop@example.invalid',MSG91_ORDER_TEMPLATE_ID:'cod',
    MSG91_PAID_TEMPLATE_ID:'paid',MSG91_SHIPPED_TEMPLATE_ID:'dispatch',MSG91_DELIVERED_TEMPLATE_ID:'delivered'});
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(String(url)==='https://api.razorpay.com/v1/payment_links'){
      const {amount,currency,reference_id}=JSON.parse(opts.body);
      return Response.json({amount,currency,reference_id,id:'plink_check',status:'created',short_url:'https://rzp.io/check'});
    }
    requests.push({url,body:JSON.parse(opts.body),headers:opts.headers});
    if(fail)throw new Error('Simulated timeout');
    return Response.json(url.includes('resend.com')?{id:'queued'}:{type:'success'});
  });
  return {...fixture,requests};
}
test('automatic email and opted-in SMS each send once on repeated checkout and shipment saves',async t=>{
  const {db,env,call,drain,requests}=setupAlerts(t);
  const data={...order(),updates:{sms:true}};
  const {id}=await call('/api/checkout/order','POST',data);
  await call('/api/checkout/order','POST',data);
  await Promise.all([dispatchUpdate(env,id,'confirmed'),drain()]);
  assert.equal(requests.length,2);
  const mail=requests.find(r=>r.url.includes('resend.com')),text=requests.find(r=>r.url.includes('msg91.com'));
  assert.deepEqual(mail.body.to,['buyer@example.invalid']);
  assert.equal(text.body.recipients[0].mobiles,'919000000000');
  assert.equal(text.body.template_id,'cod');
  assert.match(mail.body.text,/pay ₹51,545 on delivery/);
  assert.match(mail.body.text,/1 × /);
  assert.ok(mail.body.text.includes('/#/order-confirmation/'+id));
  assert.doesNotMatch(mail.body.text,/Payment received|Sample|9000000000/);
  for(const body of [mail.body.text,mail.body.html]){
    for(const field of ['14 Buyer Lane','500001','buyer@example.invalid','SRN20123','SUNSHINE10','−₹500','₹51,545','Cash on delivery'])assert.ok(body.includes(field),field);
    assert.doesNotMatch(body,/Ananya|Sample Gardens|A1B2C3D4|9000000000/);
  }
  assert.ok(mail.body.html.includes('href="'+base+'/#/order-confirmation/'+id+'"'));
  assert.doesNotMatch(text.body.recipients[0].link,/Buyer Lane/);
  const path=shop+'tracking/'+id;
  const shipment={stage:'shipped',carrier:'Test <b>Courier</b>',trackingNumber:'AB123'};
  await call(path,'PUT',shipment,'owner');await drain();
  await call(path,'PUT',shipment,'owner');await drain();
  assert.equal(requests.length,4);
  const ship=requests.find(r=>r.body.html?.includes('AB123'));
  assert.ok(ship.body.html.includes('&lt;b&gt;Courier&lt;/b&gt;'));
  assert.ok(!ship.body.html.includes('<b>Courier'));
  assert.equal(requests.find(r=>r.body.template_id==='dispatch').body.recipients[0].tracking,'AB123');
  const timeline=await call(path);
  assert.deepEqual(timeline.history.map(r=>r.event),['shipped','confirmed']);
  assert.equal(timeline.reviewItems.length,0);
  await call(path,'PUT',{...shipment,stage:'delivered'},'owner');await drain();
  assert.equal(requests.length,6);
  assert.equal((await call(path)).reviewItems[0].product_id,blue);
  assert.ok(requests.some(r=>r.body.text?.includes('leave a review')));
  db.prepare("INSERT INTO product_reviews(id,product_id,customer_id,rating,review_text) VALUES('r',?,'alice',4,'Good quality')").run(blue);
  assert.equal((await call(path)).reviewItems.length,0);
  assert.equal(db.prepare("SELECT count(*) n FROM order_updates WHERE email='accepted' AND sms='accepted'").get().n,3);
});
test('automatic email never replays after a timeout and stops when the verified address changes',async t=>{
  const {db,env,call,drain,requests}=setupAlerts(t,true);
  const {id}=await call('/api/checkout/order','POST',order());await drain();
  await dispatchUpdate(env,id,'confirmed');
  assert.equal(requests.length,1);
  const row=db.prepare('SELECT * FROM order_updates WHERE order_id=?').get(id);
  assert.equal(row.email,'unknown');assert.equal(row.sms,'skipped');
  db.exec("UPDATE customers SET email='different@example.invalid' WHERE id='alice'");
  await call(shop+'tracking/'+id,'PUT',{stage:'shipped',carrier:'Post',trackingNumber:'123'},'owner');
  await drain();assert.equal(requests.length,1);
});
test('test mode and explicit off switches prevent external updates',async t=>{
  const {db,env,call,drain,requests}=setupAlerts(t);
  env.CUSTOMER_SMS_UPDATES='off';env.CUSTOMER_EMAIL_UPDATES='off';
  const {id}=await call('/api/checkout/order','POST',{...order(),updates:{email:true,sms:true}});await drain();
  assert.equal(requests.length,0);
  db.exec('UPDATE orders SET update_email=1, update_sms=1');
  env.CHECKOUT_MODE='test';env.CUSTOMER_SMS_UPDATES=env.CUSTOMER_EMAIL_UPDATES='enabled';
  await call(shop+'tracking/'+id,'PUT',{stage:'shipped',carrier:'Post',trackingNumber:'123'},'owner');
  await drain();assert.equal(requests.length,0);
  assert.equal((await call(shop+'tracking/'+id)).history.length,2);
});
test('online orders without an email checkbox send only after payment is confirmed',async t=>{
  const {env,requests,call,drain}=setupAlerts(t);
  const data={...order(),method:'online',updates:{sms:false}};
  const {id,status}=await call('/api/checkout/order','POST',data);
  await drain();
  assert.equal(status,'pending');
  assert.equal(requests.length,0);
  const work=[],total=data.expectedTotal;
  const ctx={waitUntil(p){work.push(p)}};
  const payment={reference_id:id,currency:'INR',amount:total,id:'plink_check',status:'paid',amount_paid:total,
    payments:[{status:'captured',amount:total,payment_id:'pay_check'}]};
  for(let n=0;n<2;n++)await applyLink(env,{id,total},payment,ctx);
  await Promise.all(work);
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0].body.to,['buyer@example.invalid']);
  assert.match(requests[0].body.subject,/Payment received/);
});
test('online payment and confirmation share one event even after duplicate provider callbacks',async t=>{
  const {env,db,requests}=setupAlerts(t),id=crypto.randomUUID(),work=[];
  const ctx={waitUntil(p){work.push(p)}};
  db.prepare("INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,reserve_stock,expires_at,update_email,update_sms) VALUES(?,'alice','p','buyer@example.invalid','919000000000','online','{}',5000,5000,10000,'pending',0,0,1,1)").run(id);
  db.prepare("INSERT INTO order_items VALUES(?,? ,0,'Silk','',1,5000)").run(id,blue);
  const payment={reference_id:id,currency:'INR',amount:10000,id:'plink_a1',status:'paid',amount_paid:10000,payments:[{status:'captured',amount:10000,payment_id:'pay_a1'}]};
  for(let n=0;n<2;n++)await applyLink(env,{id,total:10000},payment,ctx);
  await Promise.all(work);
  assert.equal(requests.length,2);
  const mail=requests.find(x=>x.body.subject);
  assert.match(mail.body.subject,/Payment received/);assert.match(mail.body.text,/received ₹100 online/);
  assert.ok(requests.some(x=>x.body.template_id==='paid'));
  assert.equal(db.prepare("SELECT count(*) n FROM order_updates WHERE event='paid'").get().n,1);
});

test('a partial refund uses the original saved cart, a masked contact and the correct balance, without a second COD request',async t=>{
  const {db,env,requests,call,drain}=setupAlerts(t);
  db.exec("UPDATE addresses SET line1='2 A&B Lane',name='Recipient <b>Test</b>' WHERE id='home'");
  const data={...order(),updates:{email:true},items:[{productId:blue,variantIndex:0,quantity:2},{productId:yellow,variantIndex:0,quantity:1}]};
  const quoted=await call('/api/checkout/quote','POST',data);
  data.expectedTotal=quoted.total;
  const {id}=await call('/api/checkout/order','POST',data);
  await drain();
  db.exec("UPDATE addresses SET line1='Changed later' WHERE id='home'");
  db.prepare("INSERT INTO boutique_returns(order_id,kind,reason,state) VALUES(?,'Return','Internal note','Requested')").run(id);
  db.prepare("UPDATE boutique_returns SET state='Approved' WHERE order_id=?").run(id);
  db.prepare("UPDATE boutique_returns SET state='Refund recorded',refund=10000,reference='RefundRef123' WHERE order_id=?").run(id);
  await Promise.all([dispatchUpdate(env,id,'refund_recorded'),dispatchUpdate(env,id,'refund_recorded')]);
  assert.equal(requests.length,2);
  const refund=requests[1].body;
  assert.match(refund.html,/Partial refund recorded/);
  assert.ok(refund.html.includes('₹'+((quoted.total-10000)/100).toLocaleString('en-IN')));
  assert.match(refund.html,/2 A&amp;B Lane/);
  assert.match(refund.html,/&lt;b&gt;Test&lt;\/b&gt;/);
  assert.match(refund.html,/Qty 2/);
  assert.match(refund.html,/3 items/);
  for(const value of ['SRN20123','SRN20148','RefundRef123','−₹100','₹1,03,990'])assert.ok(refund.html.includes(value),value);
  assert.doesNotMatch(refund.html,/<b>Test/);
  assert.ok(refund.text.includes('Recipient <b>Test</b>')); // Literal customer text in the plain-text part.
  assert.doesNotMatch(refund.html+refund.text,/Changed later|Internal note|Please pay|Due on delivery|9000000000|Full refund/);
  assert.deepEqual(refund.to,['buyer@example.invalid']);
  assert.equal(refund.cc,undefined);assert.equal(refund.bcc,undefined);
});

test('missing catalogue photos never remove ordered lines or prevent a shipment email',async t=>{
  const {env,requests,call,drain}=setupAlerts(t);
  const {id}=await call('/api/checkout/order','POST',{...order(),updates:{email:true}});
  await drain();
  env.ASSETS.fetch=async()=>new Response('Missing',{status:404});
  await call(shop+'tracking/'+id,'PUT',{stage:'shipped',carrier:'Express',trackingNumber:'SS100'},'owner');
  await drain();
  assert.equal(requests.length,2);
  const message=requests[1].body;
  for(const body of [message.text,message.html])for(const value of ['Ice Blue','Express','SS100','₹51,545','14 Buyer Lane'])assert.ok(body.includes(value),value);
  assert.doesNotMatch(message.html,/<script|undefined|<img src=""|<button|A1B2C3D4/);
});

test('production settings automatically email verified customers without SMS or historical replay',async t=>{
  const {env,db,requests,call,drain}=setupAlerts(t);
  delete env.CUSTOMER_SMS_UPDATES;
  delete env.CUSTOMER_EMAIL_UPDATES;
  const old=await call('/api/checkout/order','POST',{...order(),updates:{email:true}});
  await drain();
  env.ORDER_FROM_EMAIL='Sunshine Sarees <orders@sunshinesarees.in>';
  env.CUSTOMER_EMAIL_UPDATES='enabled';
  assert.deepEqual((await call('/api/checkout/status')).updates,{email:true,sms:false});
  await dispatchUpdate(env,old.id,'confirmed');
  await call(shop+'tracking/'+old.id,'PUT',{stage:'packed'},'owner');
  await drain();assert.equal(requests.length,0);
  const next=await call('/api/checkout/order','POST',order());
  await drain();assert.equal(requests.length,1);
  const [{body,headers}]=requests;
  assert.equal(body.from,env.ORDER_FROM_EMAIL);
  assert.deepEqual(body.to,['buyer@example.invalid']);
  assert.equal(headers['Idempotency-Key'],'sunshine-'+next.id+'-confirmed');
  assert.match(body.html,/<!doctype html>/);
  assert.equal(db.prepare("SELECT email FROM order_updates WHERE order_id=?").get(next.id).email,'accepted');
  db.exec("UPDATE customers SET email_verified=0 WHERE id='alice'");
  await call('/api/checkout/order','POST',{...order(),updates:{email:true}});
  await drain();assert.equal(requests.length,1);
});
