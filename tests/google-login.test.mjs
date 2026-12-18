import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
const source=['index','shopping','notifications'].map(name=>readFileSync('backend/'+name+'.js','utf8')).join('\n')+'\nexport {googleCustomer}';
const {default:worker,googleCustomer}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const base='https://sunshinesarees.in';

function setup(){
  const db=new DatabaseSync(':memory:');
  for (const file of readdirSync('database').filter(k=>k.endsWith('.sql')).sort()) db.exec(readFileSync('database/'+file,'utf8'));
  const env={GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'mock',
    DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {
      first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})
    };}};},batch(stmts){db.exec('BEGIN');try{const result=stmts.map(s=>s.all());db.exec('COMMIT');return result;}
      catch(e){db.exec('ROLLBACK');throw e;}}}};
  db.exec(`INSERT INTO customers(id,name,email) VALUES ('alice','Original profile',''),('bob','Different buyer',''),('third','Third buyer','');`);
  return {env,db};
}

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
  const {env,db}=setup();
  db.exec(`UPDATE customers SET email='login-test@gmail.com',email_verified=1 WHERE id='alice';
  INSERT INTO email_identities VALUES('login-test@gmail.com','alice');
  INSERT INTO addresses(id,customer_id,name,phone,line1,city,region,postal_code)
  VALUES('home','alice','Original profile','','Sample address','Hyderabad','Telangana','500001');`);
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
  const result=await profile.json();
  assert.equal(result.signedIn,true);
  assert.equal(result.name,'Original profile');
  const account=await worker.fetch(new Request(base+'/api/account',{headers:{cookie:session.split(';')[0]}}),env,{});
  assert.equal((await account.json()).addresses[0].id,'home');
  assert.equal(db.prepare('SELECT count(*) AS n FROM customers').get().n,3);
  for (const path of ['/#account','/#checkout','/#/studio/try-on/9347276505345','/#/order-confirmation/aaaaaaaa-1234-4000-8000-123456789abc']){
    const next=await worker.fetch(new Request(base+'/api/auth/google/start',{method:'POST',
      headers:{cookie:session.split(';')[0],origin:base},body:new URLSearchParams({returnTo:path})}),env,{});
    assert.equal(next.headers.get('location'),path==='/#account'?'/?google_signin=success':path);
  }
});

test('a new verified sign-in can create one account and unverified matching fields cannot link to it',async()=>{
  const {env,db}=setup();
  const id=await googleCustomer(env.DB,{email_verified:true,sub:'new',name:'New buyer'},'new-test@gmail.com');
  assert.ok(id);
  assert.equal(db.prepare('SELECT name FROM customers WHERE id=?').get(id).name,'New buyer');
  const address='test-nonprimary@gmail.com';
  db.prepare("UPDATE customers SET email=?,email_verified=0 WHERE id='bob'").run(address);
  db.prepare("INSERT INTO email_identities VALUES (?,'bob')").run(address);
  assert.equal(await googleCustomer(env.DB,{email_verified:true,sub:'unlinked'},address),undefined);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM google_identities WHERE user_id='bob'").get().n,0);
});

function historyFixture(t) {
  const {db,env}=setup();
  Object.assign(env,{MSG91_AUTH_KEY:'mock',MSG91_WIDGET_ID:'mock',OTP_RATE_LIMIT_SECRET:'mock',
    SHIPPING_FEE_PAISE:'5000',DELIVERY_PIN_CODES:'*',CHECKOUT_MODE:'test',RAZORPAY_KEY_ID:'rzp_test_mock',
    RAZORPAY_KEY_SECRET:'mock',RAZORPAY_WEBHOOK_SECRET:'mock'});
  db.exec(`INSERT INTO email_identities VALUES ('current@example.invalid','alice'),('prior@example.invalid','third');
    INSERT INTO google_identities VALUES ('google-subject','alice');
    INSERT INTO mobile_identities VALUES ('919876543210','bob');
    UPDATE customers SET contact_email='current@example.invalid' WHERE id='bob';
    INSERT INTO inventory(product_id,variant_index,title,amount,stock,enabled) VALUES ('123',0,'Test silk',5000,12,1);`);
  const ids={paid:crypto.randomUUID(),cod:crypto.randomUUID(),cancelled:crypto.randomUUID(),
    later:crypto.randomUUID(),mobile:crypto.randomUUID(),email:crypto.randomUUID()};
  function addOrder(id,customer,status) {
    db.prepare(`INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,expires_at,reserve_stock)
      VALUES(?,?,?,'current@example.invalid','919876543210',?,'{"name":"Sample buyer"}',5000,5000,10000,?,unixepoch()+600,0)`)
      .run(id,customer,id,status==='cod_confirmed'?'cod':'online',status);
    db.prepare("INSERT INTO order_items VALUES(?,'123',0,'Test silk','',1,5000)").run(id);
  }
  addOrder(ids.paid,'bob','paid'); addOrder(ids.cancelled,'bob','cancelled'); addOrder(ids.cod,'third','cod_confirmed');
  for (const [id,owner] of [[ids.mobile,'bob'],[ids.email,'third']]) {
    db.prepare(`INSERT INTO addresses(id,customer_id,name,phone,line1,city,region,postal_code)
      VALUES(?,?,'Same name','9876543210','Sample','Test city','Test region','500001')`).run(id,owner);
  }
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (url.endsWith('/sendOtp')) return Response.json({type:'success',message:'request-'+crypto.randomUUID()});
    if (url.endsWith('/verifyOtp')) return Response.json({type:JSON.parse(options.body).otp==='123456'?'success':'error'});
    throw Error('External request blocked');
  });
  async function session(owner) {
    const token=crypto.randomUUID().replaceAll('-','').repeat(2);
    const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
    db.prepare("INSERT INTO customer_sessions(token_hash,user_id,phone,expires_at) VALUES(?,?,'',unixepoch()+600)").run(digest,owner);
    return '__Host-sunshine_session='+token;
  }
  function call(cookie,path='/account',method='GET',data) {
    return worker.fetch(new Request(base+'/api'+path,{method,headers:{origin:base,cookie,'content-type':'application/json'},
      body:data?JSON.stringify(data):undefined}),env,{});
  }
  const send=async(cookie,channel='phone',value='9876543210',intent='history')=>(await call(cookie,'/auth/send','POST',{channel,value,intent})).json();
  const verify=(cookie,challengeId,code='123456',confirmHistory=true)=>call(cookie,'/auth/verify','POST',{challengeId,code,confirmHistory});
  const quote=cookie=>call(cookie,'/checkout/quote','POST',{method:'online',addressId:ids.mobile,items:[{productId:'123',quantity:1,variantIndex:0}]});
  return {db,env,ids,session,call,send,verify,addOrder,quote};
}

test('history requires the original session, explicit intent and a valid single-use code',async t=>{
  const {db,ids,session,call,send,verify,quote}=historyFixture(t);
  const first=await session('alice'),second=await session('alice'),other=await session('third');
  assert.equal((await call('','/auth/send','POST',{channel:'phone',value:'9876543210',intent:'history'})).status,401);
  const before=await (await call(first)).json();
  assert.deepEqual(before.orders,[]);assert.deepEqual(before.addresses,[]);
  assert.equal((await call(first,'/orders/'+ids.paid)).status,404);
  assert.equal((await quote(first)).status,404);
  const {challengeId}=await send(first);
  assert.ok(challengeId);
  assert.equal((await verify(other,challengeId)).status,400);
  assert.equal((await verify(second,challengeId)).status,400);
  assert.equal((await verify(first,challengeId,'123456',false)).status,400);
  assert.equal((await verify(first,challengeId,'111111')).status,400);
  assert.equal((await call(first,'/orders/'+ids.paid+'/invoice')).status,404);
  const result=await verify(first,challengeId);
  assert.deepEqual(await result.json(),{verified:true,history:{orders:1,addresses:1}});
  assert.equal(result.headers.get('set-cookie'),null);
  assert.equal((await verify(first,challengeId)).status,400);
  assert.equal(db.prepare("SELECT user_id FROM mobile_identities").get().user_id,'bob');
  assert.equal((await quote(second)).status,200);
  assert.equal((await call(second,'/addresses/'+ids.mobile,'DELETE')).status,404);
  assert.equal((await call(second,'/orders/'+ids.cancelled)).status,404);
  assert.equal((await call(other,'/orders/'+ids.paid)).status,404);
});

test('two verified logins show confirmed items, invoices and addresses, with revocation on either side',async t=>{
  const {ids,session,call,send,verify,addOrder,quote}=historyFixture(t);
  const alice=await session('alice'),bob=await session('bob'),third=await session('third');
  assert.equal((await verify(alice,(await send(alice)).challengeId)).status,200);
  assert.equal((await call(alice,'/orders/'+ids.cod)).status,404);
  assert.equal((await verify(alice,(await send(alice,'email','PRIOR@example.invalid')).challengeId)).status,200);
  addOrder(ids.later,'bob','paid');
  const account=await (await call(await session('alice'))).json();
  assert.deepEqual(account.orders.map(o=>o.id).sort(),[ids.cod,ids.paid].sort());
  assert.deepEqual(account.addresses.map(a=>a.id).sort(),[ids.email,ids.mobile].sort());
  assert.ok(account.orders.every(o=>o.earlier && o.items[0].title==='Test silk'));
  assert.ok(account.addresses.every(a=>a.earlier));
  assert.equal(account.historyLinks.length,2);
  for(const id of [ids.paid,ids.cod]){
    assert.equal((await call(alice,'/orders/'+id)).status,200);
    assert.equal((await call(alice,'/orders/'+id+'/invoice?format=json')).status,200);
  }
  assert.equal((await call(alice,'/orders/'+ids.later)).status,404);
  const mobile='/account/history/'+account.historyLinks.find(l=>l.channel==='phone').id;
  const email='/account/history/'+account.historyLinks.find(l=>l.channel==='email').id;
  await call(third,mobile,'DELETE');
  assert.equal((await call(alice,'/orders/'+ids.paid)).status,200);
  await call(bob,mobile,'DELETE');
  assert.equal((await quote(alice)).status,404);
  assert.equal((await call(alice,'/orders/'+ids.paid+'/invoice')).status,404);
  assert.equal((await call(bob,'/orders/'+ids.paid)).status,200);
  await call(alice,email,'DELETE');
  assert.deepEqual((await (await call(alice)).json()).addresses,[]);
  assert.equal((await call(third,'/orders/'+ids.cod)).status,200);
});

test('no history grants from a delivery contact, a current login, or a normal link challenge',async t=>{
  const {session,call,send,verify,db}=historyFixture(t);
  const alice=await session('alice');
  db.exec("UPDATE customers SET contact_email='other@example.invalid' WHERE id='third'");
  assert.equal((await verify(alice,(await send(alice,'email','other@example.invalid')).challengeId)).status,404);
  assert.equal((await verify(alice,(await send(alice,'email','current@example.invalid')).challengeId)).status,409);
  const link=await send(alice,'phone','9876543210','link');
  assert.equal((await verify(alice,link.challengeId)).status,400);
  assert.equal((await verify(alice,link.challengeId,'123456',false)).status,409);
  assert.deepEqual((await (await call(alice)).json()).historyLinks,[]);
  assert.equal(db.prepare('SELECT count(*) n FROM email_identities').get().n,2);
});

test('Orders and Saved addresses retrieve verified records in one session with separate order pages',async t=>{
  const vm=await import('node:vm');
  const {db,session,call,ids}=historyFixture(t);
  const cookie=await session('alice');
  const handlers={};
  const element={focus(){},addEventListener(){},setAttribute(){},classList:{contains:()=>false}};
  const panel={...element,open:false};
  const panelBody={...element,addEventListener(name,fn){handlers[name]=fn;}};
  const context={panel,panelBody,openPanel(){panel.open=true;},activePanel:'account',safe:String,
    location:new URL(base+'/products'),URL,AbortController,clearTimeout,setTimeout,confirm:()=>true,
    window:element,document:{...element,documentElement:element},sessionStorage:{setItem(){},getItem(){}},
    persist(){},read:(_,v)=>v,notify(){},$:()=>element,$$:()=>[],Shopping:{stockNotice(){},track(){return '';}},
    FormData:class {constructor(form){return Object.entries(form.values);}},
    fetch:(path,opts)=>call(cookie,path.slice(4),opts.method,opts.body?JSON.parse(opts.body):undefined)};
  vm.runInNewContext(readFileSync('frontend/account.js','utf8'),context);
  const click=dataset=>handlers.click({target:{closest:()=>({dataset})}});
  const submit=form=>handlers.submit({target:form,preventDefault(){}});
  const noExtraPage=()=>assert.doesNotMatch(panelBody.innerHTML,/data-account-view="history"|Find earlier orders/i);
  const openSection=async view=>{
    await click({accountView:view});
    noExtraPage();
  };
  const verifyFromSection=async value=>{
    const form={id:'send-customer-code',dataset:{intent:'history',return:'/#account'},isConnected:true,values:{value}};
    await submit(form);
    assert.match(form.outerHTML,/Verify code/);
    await submit({id:'verify-customer-code',isConnected:true,values:{code:'123456'}});
    noExtraPage();
  };
  await context.openAccount();
  noExtraPage();
  assert.match(panelBody.innerHTML,/data-account-view="orders"/);
  assert.match(panelBody.innerHTML,/data-account-view="addresses"/);
  await openSection('orders');
  assert.match(panelBody.innerHTML,/data-intent="history"/);
  assert.ok(!panelBody.innerHTML.includes(ids.paid));
  await verifyFromSection('9876543210');
  assert.match(panelBody.innerHTML,/Order history/);
  assert.ok(panelBody.innerHTML.includes(ids.paid));
  assert.doesNotMatch(panelBody.innerHTML,/Test silk|data-download-invoice/);
  const linkedDetails=async()=> (await (await call(cookie,'/account?view=orders')).json()).orders.map(order=>context.accountOrderPage(order));
  assert.match((await linkedDetails())[0],/Test silk/);
  assert.doesNotMatch(panelBody.innerHTML,/data-history-remove/);
  await openSection('addresses');
  assert.match(panelBody.innerHTML,/Test city/);
  assert.ok(!panelBody.innerHTML.includes(ids.mobile));
  assert.match(panelBody.innerHTML,/data-intent="history"/);
  await verifyFromSection('prior@example.invalid');
  assert.match(panelBody.innerHTML,/Delivery addresses/);
  assert.equal(panelBody.innerHTML.match(/class="address-card"/g).length,2);
  await openSection('orders');
  assert.ok(panelBody.innerHTML.includes(ids.paid) && panelBody.innerHTML.includes(ids.cod));
  await verifyFromSection('9876543210');
  assert.equal(panelBody.innerHTML.match(/data-open-order=/g).length,2);
  assert.equal((await linkedDetails()).join('').match(/data-download-invoice=/g).length,2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM account_history_links').get().n,2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM customer_sessions').get().n,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM customers').get().n,3);
  assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get().n,3);
  assert.equal(db.prepare('SELECT count(*) AS n FROM addresses').get().n,2);
  await openSection('profile');
  const links=Array.from(panelBody.innerHTML.matchAll(/data-history-remove="([^"]+)"/g),m=>m[1]);
  assert.equal(links.length,2);
  for (const id of links) await click({historyRemove:id});
  assert.match(panelBody.innerHTML,/Login unlinked/);
  await openSection('addresses');
  assert.match(panelBody.innerHTML,/No saved addresses/);
  await openSection('orders');
  assert.doesNotMatch(panelBody.innerHTML,/Test silk/);
});

test('Orders includes authorized purchases beyond the latest 50 with their own items',async t=>{
  const {db,ids,session,call,send,verify,addOrder}=historyFixture(t);
  const cookie=await session('alice');
  db.prepare("UPDATE orders SET created_at='2025-01-01 00:00:00' WHERE id=?").run(ids.paid);
  for(let i=0;i<55;i++) addOrder(crypto.randomUUID(),'alice','paid');
  const orders=async()=> (await (await call(cookie,'/account?view=orders')).json()).orders;
  assert.equal((await orders()).length,55);
  assert.equal((await verify(cookie,(await send(cookie)).challengeId)).status,200);
  const all=await orders();
  assert.equal(all.length,56);
  assert.equal(all.at(-1).id,ids.paid);
  assert.equal(all.at(-1).items[0].title,'Test silk');
  assert.ok(all.every(o=>o.id!==ids.cancelled && o.id!==ids.cod));
  assert.equal((await (await call(cookie)).json()).orders.length,50);
});

test('a saved full name survives Google sign-in and refresh without renaming a delivery recipient',async t=>{
  const {db,env,session,call,ids}=historyFixture(t);
  const cookie=await session('alice');
  db.prepare("UPDATE customers SET name='Anu Devi' WHERE id='alice'").run();
  db.prepare("UPDATE addresses SET customer_id='alice' WHERE id=?").run(ids.mobile);
  const save=await call(cookie,'/account','PUT',{name:'  Anu Rao  '});
  assert.equal(save.status,200);
  assert.deepEqual(await save.json(),{status:'saved',name:'Anu Rao'});
  const account=await (await call(cookie)).json();
  assert.equal(account.profile.name,'Anu Rao');
  assert.equal(account.addresses[0].name,'Same name');
  assert.equal((await call(cookie,'/account','PUT',{name:'   '})).status,400);
  const user=await googleCustomer(env.DB,
    {sub:'google-subject',name:'Anu Devi'},'current@example.invalid');
  const next=await session(user);
  assert.equal((await (await call(next,'/account/session')).json()).name,'Anu Rao');
  assert.equal((await (await call('','/account/session')).json()).name,'');
});

function profileEdit(account,changes={}) {
  return {profileKey:account.profileKey,name:account.profile.name,previousName:account.profile.name,
    previousMobile:account.phone || account.profile.pending_mobile || '',verifiedMobile:!!account.phone,
    ...(!account.phone?{mobile:account.profile.pending_mobile?'+'+account.profile.pending_mobile:''}:{}),...changes};
}

test('two Google sessions share one saved profile without turning a typed number into a login',async t=>{
  const {db,env,session,call,send,verify}=historyFixture(t);
  const google=async()=>session(await googleCustomer(env.DB,{sub:'google-subject',name:'Old name'},'current@example.invalid'));
  const phone=await google(),laptop=await google();
  assert.notEqual(phone,laptop);
  const initial=await (await call(phone)).json();
  const sync=async token=>(await call(token,'/account?view=profile')).json();
  const payload=profileEdit(initial,{name:'  New name  ',mobile:'98765 43211'});
  assert.equal((await call('','/account','PUT',payload)).status,401);
  assert.equal((await call(await session('third'),'/account','PUT',payload)).status,409);
  assert.equal((await call(phone,'/account','PUT',{...payload,mobile:'invalid'})).status,400);
  assert.equal((await call(phone,'/account','PUT',payload)).status,200);
  const response=await call(laptop,'/account?view=profile');
  assert.equal(response.headers.get('cache-control'),'no-store');
  const synced=await response.json();
  assert.equal(synced.profile.name,'New name');
  assert.equal(synced.profile.pending_mobile,'919876543211');
  assert.equal(synced.phone,null);
  assert.equal('orders' in synced || 'addresses' in synced,false);
  assert.equal((await sync(await google())).profile.pending_mobile,'919876543211');
  assert.equal((await sync(await session('third'))).profile.pending_mobile,null);
  assert.equal((await sync('')).profile,undefined);
  assert.equal(db.prepare('SELECT count(*) AS n FROM verification_challenges').get().n,0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM mobile_identities WHERE user_id='alice'").get().n,0);
  Object.assign(env,{COD_ENABLED:'true',CHECKOUT_MODE:'live',ORDER_CONFIRMATION_MODE:'account',COD_MAX_PAISE:'unlimited'});
  const cod=await call(laptop,'/checkout/quote','POST',{method:'cod'});
  assert.equal((await cod.json()).code,'phone_required');
  assert.equal((await call(laptop,'/account','PUT',profileEdit(initial,{name:'Stale'}))).status,409);
  assert.equal((await call(laptop,'/account','PUT',profileEdit(synced,{name:'Edited on laptop'}))).status,200);
  assert.equal((await sync(phone)).profile.name,'Edited on laptop');
  const requestCode=value=>call(laptop,'/auth/send','POST',{channel:'phone',intent:'link',value,profileKey:synced.profileKey});
  assert.equal((await requestCode('+919876543218')).status,409);
  const {challengeId}=await (await requestCode('+919876543211')).json();
  assert.ok(challengeId);
  assert.equal((await verify(laptop,challengeId,'000000',false)).status,400);
  assert.equal((await sync(phone)).phone,null);
  assert.equal((await verify(laptop,challengeId,'123456',false)).status,200);
  const verified=await sync(phone);
  assert.equal(verified.phone,'919876543211');
  assert.equal(verified.profile.pending_mobile,null);
  assert.equal((await (await call(await google())).json()).phone,verified.phone);
  assert.equal((await call(laptop,'/account','PUT',profileEdit(verified,{mobile:'9876543212'}))).status,409);
  assert.equal((await call(laptop,'/account','PUT',profileEdit(verified,{name:'Verified buyer'}))).status,200);
  assert.equal((await sync(phone)).profile.name,'Verified buyer');
  assert.equal((await sync(phone)).phone,'919876543211');
});

test('changing or clearing a pending number retires its code and keeps other logins separate',async t=>{
  const {session,call,send,verify}=historyFixture(t);
  const first=await session('alice'),second=await session('alice');
  const save=async(token,mobile)=>{
    const account=await (await call(token)).json();
    assert.equal((await call(token,'/account','PUT',profileEdit(account,{mobile}))).status,200);
  };
  await save(first,'9876543211');
  const code=await send(first,'phone','9876543211','link');
  await save(second,'9876543210');
  assert.equal((await verify(first,code.challengeId,'123456',false)).status,400);
  const other=await send(first,'phone','9876543210','link');
  assert.equal((await verify(first,other.challengeId,'123456',false)).status,409);
  const a=await (await call(first)).json();
  assert.equal(a.phone,null);
  assert.deepEqual(a.historyLinks,[]);
  assert.deepEqual(a.orders,[]);
  assert.deepEqual(a.addresses,[]);
  await save(first,'');
  assert.equal((await (await call(second)).json()).profile.pending_mobile,null);
  assert.equal((await (await call(await session('bob'))).json()).phone,'919876543210');
});
