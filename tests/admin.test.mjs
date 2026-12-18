import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync as read,readdirSync,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
const origin='https://shop.invalid';
const preview=JSON.parse(read('.openai/hosting.json')).project_id==='appgprj_6b21598d6be08191a62ea635dbf4e2a3';
const source=read('dist/server/index.js','utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const code=source.replace(/const managerDigest='[a-f0-9]{64}'/,"const managerDigest='"+sha('owner@example.invalid')+"'")+'\nexport {catalogLines,shopOffer,dispatchUpdate}';
const {default:worker,catalogLines,shopOffer,dispatchUpdate}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function setup(){
 const db=new DatabaseSync(':memory:');
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())db.exec(read('drizzle/'+name,'utf8'));
 const env={CHECKOUT_STOCK_MODE:'catalog',DB:{
  prepare(sql){let stmt=db.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})}}}},
  batch(list){db.exec('BEGIN');try{const results=list.map(x=>x.all());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}
 },ASSETS:{fetch:r=>new Response(read('dist/client'+new URL(r.url).pathname))}};
 const call=async(path,method='GET',data=null,status=200,actor='a',from=origin)=>{
 const r=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{'oai-authenticated-user-id':actor,origin:from,'content-type':'application/json',cookie:'__Host-sunshine_session='+actor.repeat(64)},body:data?JSON.stringify(data):null}),env,{});
 const body=await r.json();
 assert.equal(r.status,status,path+' '+JSON.stringify(body).slice(0,120));
 assert.match(r.headers.get('Cache-Control'),/no-store/);
 return body;
 };
 return {db,env,call};
}
test('owner dashboard rejects anonymous users and cross-site changes',async()=>{
 const {call,db}=setup();
 await call('admin/data','GET',null,401,'');
 await call('admin/notifications','GET',null,401,'');
 await call('admin/banner','PUT',{message:'no'},403,'a','https://other.invalid');
 if(!preview){
  assert.doesNotMatch(source,/initializeAdminExample|preview@example/);
  for(const [key,email,flag] of [['a','owner@example.invalid',1],['b','other@example.invalid',1],['c','wrong@example.invalid',0]]){
   db.prepare('insert into email_identities values(?,?)').run(email,key);
   db.prepare("insert into customer_sessions values(?,?,'',unixepoch()+3600,?)").run(sha(key.repeat(64)),key,flag);
  }
  for(const who of ['b','c']){
   await call('admin/data','GET',null,403,who);
   await call('admin/notifications','GET',null,403,who);
   await call('admin/shipment','PUT',{},403,who);
  }
  await call('admin/example','POST',{},405);
  const data=await call('admin/data');assert.equal(data.demo,false);assert.equal(data.orders.length,0);
  await call('admin/role','PUT',{email:'other@example.invalid',role:'Analyst'});
  await call('admin/data','GET',null,403,'b');
 }
});
test('stock, revision, quote and banner agree across storefront and checkout',async()=>{
 const {db,env,call}=setup();
 if(!preview){
  db.prepare("insert into email_identities values('owner@example.invalid','a')").run();
  db.prepare("insert into customer_sessions values(?,'a','',unixepoch()+3600,1)").run(sha('a'.repeat(64)));
 }
 const id='9347276505345',entry={id,revision:0,title:'Edited organza',variants:[{amount:1234500,units:2,available:true}]};
 await call('admin/product','PUT',entry);
 await call('admin/product','PUT',entry,409);
 await call('admin/banner','PUT',{message:'New edit'});
 const publicData=await call('storefront');
 assert.equal(publicData.announcement,'New edit');
 assert.equal(publicData.changes[0].variants[0].units,undefined);assert.equal(publicData.changes[0].marker,undefined);
 const [l]=await catalogLines(env,[{productId:id,variantIndex:0,quantity:1}]);assert.equal(l.amount,1234500);
 db.exec("INSERT INTO customers(id,name,email) VALUES('test','Test',''); INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,reserve_stock,expires_at) VALUES('o','test','t','','','online','{}',1,0,1,'pending',0,0)");
 assert.throws(()=>db.prepare("INSERT INTO order_items VALUES('o',?,0,'X','',3,1234500)").run(id),/inventory_unavailable/);
 db.prepare("INSERT INTO order_items VALUES('o',?,0,'X','',2,1234500)").run(id);
 assert.equal((await call('storefront')).changes[0].base[4],false);
 db.exec("UPDATE orders SET status='expired' WHERE id='o'");
 assert.equal(db.prepare("SELECT units FROM boutique_stock").get().units,2);
 const c={code:'TEST20',percent:20,minimum:10000,cap:50000,active:true};
 await call('admin/coupon','PUT',c);
 assert.equal((await shopOffer(env.DB,c.code,1234500)).discount,50000);
 await call('admin/coupon','PUT',{...c,active:false});
 await assert.rejects(shopOffer(env.DB,c.code,1234500));
});
if(preview)test('sample dashboard is isolated, idempotent and supports fulfilment, service, moderation and refunds',async()=>{
 const {db,env,call}=setup();
 await call('admin/example','POST',{});
 const snap=await call('admin/data');
 assert.equal(snap.demo,true);assert.ok(snap.orders.length>80);
 if(process.env.QA_FIXTURE)write(process.env.QA_FIXTURE,JSON.stringify(snap));
 await call('admin/example','POST',{});
 assert.equal((await call('admin/data')).orders.length,snap.orders.length);
 const order=snap.orders.find(o=>o.stage==='confirmed'&&o.status==='paid');
 const delivery={id:order.id,before:'confirmed',stage:'shipped',carrier:'Test',tracking:'SAMPLE 1'};
 await call('admin/shipment','PUT',delivery);
 await call('admin/shipment','PUT',delivery,409);
 await call('admin/shipment','PUT',{...delivery,before:'shipped',stage:'packed'},400);
 await call('admin/shipment','PUT',{...delivery,before:'shipped',stage:'delivered'});
 await call('admin/shipment','PUT',{...delivery,before:'delivered'},400);
 const id=order.id;
 await call('admin/return','PUT',{id,kind:'Return',reason:'Return from customer',action:'new'});
 await call('admin/return','PUT',{id,state:'Approved'});
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:order.total+1,reference:'example'},400);
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:order.total,reference:'example'});
 await call('admin/review','PUT',{id:snap.reviews[0].id,state:'published'});
 await call('admin/request','PUT',{id:snap.requests[0].id,state:'confirmed'});
 assert.equal((await call('admin/data')).reviews.length,snap.reviews.length-1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM order_confirmations').get().n,0);
});
test('new catalogue image and product flow through into the price quote',async()=>{
 const {db,env,call}=setup();
 db.prepare("insert into email_identities values('owner@example.invalid','a')").run();
 db.prepare("insert into customer_sessions values(?,'a','',unixepoch()+3600,1)").run(sha('a'.repeat(64)));
 const storage=new Map();
 env.REVIEW_MEDIA={put:(id,bytes,meta)=>storage.set(id,{body:bytes,...meta}),head:id=>storage.has(id),get:id=>storage.get(id)};
 const headers={'oai-authenticated-user-id':'a',origin,cookie:'__Host-sunshine_session='+'a'.repeat(64)};
 const r=await worker.fetch(new Request(origin+'/api/admin/photo',{method:'PUT',headers,body:read('dist/client/media/saree-edit/9725392027905-1.webp')}),env,{});
 assert.equal(r.status,200);
 const {photo}=await r.json();
 const image=await worker.fetch(new Request(origin+photo,{headers}),env,{});
 assert.equal(image.headers.get('content-type'),'image/webp');
 const {id}=await call('admin/product','PUT',{title:'Studio test',category:'Saree',revision:0,sku:'TEST01',photo,variants:[{available:true,amount:50000,units:4}]});
 const [q]=await catalogLines(env,[{productId:id,variantIndex:0,quantity:1}]);
 assert.equal(q.title,'Studio test');assert.equal(q.amount,50000);
 const data=await call('storefront');
 assert.equal(data.changes[0].base[5][0],photo);
 assert.equal(data.changes[0].base[2],500);
 assert.equal(data.changes[0].base[4],true);
});

test('try-on requires a verified store session, consent and same-origin requests',async()=>{
 const {env,db,call}=setup();
 env.OPENAI_API_KEY='test-only';
 const guest=await call('studio/try-on','GET',null,200,'');
 assert.deepEqual(guest,{ready:true,signedIn:false});
 const path='studio/try-on/9347276505345';
 await call(path,'POST',{},401);
 db.prepare("INSERT INTO customer_sessions VALUES(?,'buyer','',unixepoch()+3600,0)").run(sha('a'.repeat(64)));
 const signed=await call('studio/try-on');
 assert.equal(signed.signedIn,true);
 assert.equal(signed.blocked,null);
 await call(path,'POST',{},403,'a','https://other.invalid');
 await call(path,'POST',{},400);
 assert.equal(db.prepare('SELECT count(*) AS n FROM studio_try_on_usage').get().n,0);
 assert.doesNotMatch(read('dist/client/portrait.js','utf8'),/api\.openai\.com|OPENAI_API_KEY/);
 assert.doesNotMatch(read('dist/client/admin/admin.js','utf8'),/admin\/example|fixture\.json|test-api/);
});
test('live dashboard handles existing orders, reviews, services and recorded refunds without changing order confirmations',async()=>{
 const {db,call,env}=setup();
 db.prepare("insert into email_identities values('owner@example.invalid','a')").run();
 db.prepare("insert into customer_sessions values(?,'a','',unixepoch()+3600,1)").run(sha('a'.repeat(64)));
 const id='11111111-1111-4111-8111-111111111111';
 db.exec(`INSERT INTO customers(id,name,email) VALUES('buyer','Fixture','');
 INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,reserve_stock,expires_at)
 VALUES('${id}','buyer','t','','','cod','{"name":"Customer","city":"Test City","line1":"Test line"}',10000,5000,15000,'cod_confirmed',0,0);
 INSERT INTO order_items VALUES('${id}','9347276505345',0,'Silk','',1,10000);
 INSERT INTO order_confirmations VALUES('${id}',CURRENT_TIMESTAMP,'Customer','','','Test City','1 × Silk',150,'cod','cod_confirmed');
 INSERT INTO studio_requests(id,customer_id,product_id,kind,phone,choices) VALUES('33333333-3333-4333-8333-333333333333','buyer','9347276505345','tailoring','','{}');
 INSERT INTO product_reviews(id,product_id,customer_id,rating,review_text) VALUES('22222222-2222-4222-8222-222222222222','9347276505345','buyer',5,'Example');`);
 await dispatchUpdate(env,id,'confirmed'); // This fixture inserts directly instead of checking out.
 const snapshot=()=>db.prepare('SELECT * FROM order_confirmations').all();
 const before=snapshot();
 const data=await call('admin/data');
 assert.equal(data.orders[0].items[0].title,'Silk');
 assert.equal(data.orders[0].city,'Test City');
 assert.ok(!JSON.stringify(data).includes('Test line'));
 await call('admin/address/'+id,'GET',null,401,'');
 assert.equal((await call('admin/address/'+id)).address.line1,'Test line');
 const shipment={id,before:'confirmed',stage:'shipped',carrier:'Test',tracking:'123'};
 await call('admin/shipment','PUT',shipment);
 await call('admin/shipment','PUT',shipment,409);
 await call('admin/shipment','PUT',{...shipment,before:'shipped',stage:'delivered'});
 await call('admin/review','PUT',{id:'22222222-2222-4222-8222-222222222222',state:'published'});
 await call('admin/request','PUT',{id:'33333333-3333-4333-8333-333333333333',state:'confirmed'});
 await call('admin/return','PUT',{id,action:'new',kind:'Return',reason:'Example'});
 await call('admin/return','PUT',{id,state:'Approved'});
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:15001,reference:'demo'},400);
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:15000,reference:'demo'});
 const updated=await call('admin/data');
 assert.equal(updated.orders[0].stage,'delivered');
 assert.equal(updated.reviews.length,0);
 assert.equal(updated.requests[0].state,'confirmed');
 assert.equal(updated.returns[0].refund,15000);
 const notice=await call('admin/notifications');
 assert.deepEqual(notice.recent.map(r=>r.event),['refund_recorded','approved','requested','delivered','shipped','confirmed']);
 assert.ok(notice.recent.every(r=>r.email==='off' && r.sms==='off'));
 assert.equal(notice.samples.length,12);
 assert.doesNotMatch(JSON.stringify(notice).replaceAll('ananya.rao@example.com',''),/Test line|owner@example|Test City|order_id|@/);
 for(const sample of notice.samples){
   assert.match(sample.html,/ananya\.rao@example\.com/);
   assert.match(sample.html,/data-history/);
   assert.doesNotMatch(sample.html,/<script|href=|onclick=|Fixture|Test City/);
   for(const value of ['MTO-202627J','SRN19226','₹70,540','Delivery address','Payment details'])assert.ok(sample.html.includes(value));
 }
 assert.deepEqual(snapshot(),before);
});

function returnFixture(){
 const test=setup(), {db,env}=test;
 const id='23456789-1111-4111-8111-111111111111';
 for(const [actor,email] of [['a','owner@example.invalid'],['b','buyer@example.invalid'],['c','linked@example.invalid']]){
  db.prepare("INSERT INTO customers(id,name,email,email_verified) VALUES(?,?,?,1)").run(actor,'Fixture '+actor,email);
  db.prepare('INSERT INTO email_identities VALUES(?,?)').run(email,actor);
  db.prepare("INSERT INTO customer_sessions VALUES(?,?,'',unixepoch()+3600,?)").run(sha(actor.repeat(64)),actor,actor==='a'?1:0);
 }
 db.exec(`INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,reserve_stock,expires_at)
 VALUES('${id}','b','r','','','cod','{"name":"Demo Buyer","city":"Test City","line1":"Test line"}',550000,5000,555000,'cod_confirmed',0,0);
 INSERT INTO order_items VALUES('${id}','9347276505345',0,'Tilottama Silk Organza Saree','Magenta',2,150000),
 ('${id}','8953504104705',1,'Pure Silk Kanjivaram Saree','Ivory',1,250000);
 INSERT INTO order_confirmations VALUES('${id}',CURRENT_TIMESTAMP,'Demo Buyer','','','Test City','2 × Silk and 1 × Ivory',5550,'cod','cod_confirmed');
 INSERT INTO shipments (order_id,stage) VALUES('${id}','delivered');
 INSERT INTO account_history_links (id,source_id,viewer_id,channel,order_ids,address_ids)
 VALUES('link','b','c','email','["${id}"]','[]');`);
 const media=new Map();
 env.OTP_RATE_LIMIT_SECRET='test only';
 env.REVIEW_MEDIA={
  put:async(k,v)=>{media.set(k,v);},delete:async k=>media.delete(k),
  get:async k=>media.has(k)?{body:media.get(k),size:media.get(k).byteLength}:null
 };
 const line={productId:'9347276505345',variantIndex:0,quantity:1};
 const photo=new Blob([Buffer.from([255,216,255]),Buffer.alloc(40),Buffer.from([255,217])],{type:'image/jpeg'});
 async function submit({actor='b',kind='Refund',reason='Damaged or defective',details='Torn hem',items=[line],photos=[],from=origin}={},status=201){
  const data=new FormData();
  for(const [k,v] of Object.entries({kind,reason,details,items:JSON.stringify(items)}))data.set(k,v);
  for(const p of photos)data.append('photo',p,'evidence.jpg');
  const r=await worker.fetch(new Request(origin+'/api/shop/returns/'+id,{method:'POST',
   headers:{origin:from,cookie:'__Host-sunshine_session='+actor.repeat(64)},body:data}),env,{});
  const result=await r.json();
  assert.equal(r.status,status,JSON.stringify(result).slice(0,180));
  return result;
 }
 const getPhoto=(actor='a',index=0)=>worker.fetch(new Request(origin+'/api/admin/return-photo/'+id+'/'+index,
  {headers:{cookie:'__Host-sunshine_session='+actor.repeat(64)}}),env,{});
 const mine=async(actor='b')=>(await test.call('account?view=orders','GET',null,200,actor)).orders[0];
 const receipt=async(actor='b')=>(await test.call('orders/'+id,'GET',null,200,actor)).returnCase;
 return {...test,id,media,line,photo,submit,getPhoto,mine,receipt};
}

test('only the buyer of a delivered order can submit a return, even with a linked history',async()=>{
 const {submit,mine,db,id,call,line,photo,media}=returnFixture();
 await submit({actor:''},401);
 await submit({from:'https://other.invalid'},403);
 await submit({actor:'a'},404);
 assert.equal((await mine('c')).earlier,1);
 await submit({actor:'c'},404);
 db.prepare("UPDATE shipments SET stage='shipped' WHERE order_id=?").run(id);
 assert.equal((await mine()).delivered,0);
 await submit({},404);
 db.prepare("UPDATE shipments SET stage='delivered' WHERE order_id=?").run(id);
 assert.equal((await mine()).delivered,1);
 await call('shop/returns/'+id,'POST',{},415,'b');
 for(const items of [[],[line,line],[{...line,quantity:3}],[{...line,quantity:0}],[{...line,variantIndex:1}],[{...line,productId:'other'}]])
  await submit({items},400);
 await submit({kind:'Immediate credit'},400);
 await submit({reason:'Other',details:'  '},400);
 await submit({photos:Array(4).fill(photo)},400);
 await submit({photos:[new Blob([Buffer.alloc(100)],{type:'image/jpeg'})]},415);
 assert.equal(media.size,0);
 assert.equal(db.prepare('SELECT count(*) AS n FROM boutique_returns').get().n,0);
});

test('partial returns use saved lines, private photos, owner decisions, status and refund tracking',async()=>{
 const {db,id,line,photo,media,submit,getPhoto,mine,receipt,call}=returnFixture();
 const before=db.prepare('SELECT * FROM order_confirmations').all();
 const {returnCase:c}=await submit({photos:[photo],items:[{...line,title:'Forged',amount:1},{productId:'8953504104705',variantIndex:1,quantity:1}]});
 assert.equal(c.state,'Requested');
 assert.deepEqual(c.items.map(i=>[i.title,i.quantity]),[['Tilottama Silk Organza Saree',1],['Pure Silk Kanjivaram Saree',1]]);
 assert.equal(c.photoCount,1);
 assert.equal(c.details,'Torn hem');
 const tracking=await call('shop/tracking/'+id,'GET',null,200,'b');
 assert.deepEqual(tracking.reviewItems.map(i=>i.product_id),[line.productId]);
 assert.equal(tracking.history[0].event,'requested');
 assert.deepEqual((await mine()).returnCase,c);
 assert.deepEqual(await receipt(),c);
 assert.equal((await mine('c')).returnCase,undefined);
 assert.equal(await receipt('c'),null);
 assert.equal((await submit({photos:[photo]},409)).code,'case_exists');
 assert.equal(media.size,1);
 assert.equal((await getPhoto('b')).status,403);
 assert.equal((await getPhoto('')).status,401);
 assert.equal((await getPhoto('a',1)).status,404);
 const pic=await getPhoto();
 assert.equal(pic.status,200);
 assert.match(pic.headers.get('cache-control'),/no-store/);
 assert.deepEqual(await pic.arrayBuffer(),await photo.arrayBuffer());
 const admin=(await call('admin/data')).returns[0];
 assert.deepEqual(admin.submission.items,c.items);
 assert.doesNotMatch(JSON.stringify([admin,c]),/uploadId|customer_request/);
 await call('admin/return','PUT',{id,state:'Approved'},403,'b');
 await call('admin/return','PUT',{id,state:'Approved',note:'We will collect the parcel.'});
 assert.equal((await receipt()).note,'We will collect the parcel.');
 await call('admin/return','PUT',{id,state:'Declined'},409);
 await call('admin/return','PUT',{id,state:'Received'});
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:400000,reference:'private billing reference'});
 const result=(await mine()).returnCase;
 assert.equal(result.state,'Refund recorded');
 assert.equal(result.refund,400000);
 assert.equal(result.note,'We will collect the parcel.');
 assert.doesNotMatch(JSON.stringify(result),/private billing reference/);
 assert.deepEqual(db.prepare('SELECT * FROM order_confirmations').all(),before);
 assert.deepEqual(db.prepare('SELECT event FROM order_updates ORDER BY id').all().map(x=>x.event),
  ['confirmed','delivered','requested','approved','received','refund_recorded']);
});

test('exchanges, declines and private staff reasons work with existing cases',async()=>{
 for(const decision of ['Approved','Declined','Staff']){
  const {id,db,call,submit,receipt}=returnFixture();
  db.prepare("UPDATE orders SET status='paid',method='online' WHERE id=?").run(id);
  if(decision==='Staff'){
   await call('admin/return','PUT',{id,action:'new',kind:'Return',reason:'Internal notes'});
   await submit({},409);
   assert.doesNotMatch(JSON.stringify(await receipt()),/Internal notes/);
   assert.equal((await call('shop/tracking/'+id,'GET',null,200,'b')).reviewItems.length,0);
   continue;
  }
  await submit({kind:'Exchange',reason:'Wrong item',details:'Ivory'});
  await call('admin/return','PUT',{id,state:decision,note:'Store response'});
  if(decision==='Approved'){
   await call('admin/return','PUT',{id,state:'Refund recorded',refund:100,reference:'test'},409);
   await call('admin/return','PUT',{id,state:'Received'});
   await call('admin/return','PUT',{id,state:'Exchanged'});
  }
  const c=await receipt();
  assert.equal(c.note,'Store response');
  assert.equal(c.state,decision==='Approved'?'Exchanged':'Declined');
  await submit({},409);
 }
});

test('failed photo uploads leave no case and can be retried',async()=>{
 const {env,media,photo,submit,mine}=returnFixture();
 const put=env.REVIEW_MEDIA.put;
 env.REVIEW_MEDIA.put=async(k,v)=>{if(media.size)throw Error('Mock storage failure');await put(k,v);};
 await submit({photos:[photo,photo]},500);
 assert.equal(media.size,0);
 assert.equal((await mine()).returnCase,undefined);
 env.REVIEW_MEDIA.put=put;
 await submit({photos:[photo]});
 assert.equal(media.size,1);
});

test('order controls show current instructions without presenting old pickup messages as new',async()=>{
 const {runInNewContext}=await import('node:vm');
 const client=runInNewContext(read('dist/client/returns.js','utf8')+'\nOrderReturns',{
  document:{addEventListener(){}},orderMoney:new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}),
  safe:v=>String(v).replaceAll('<','&lt;')
 });
 const {mine,submit,call,id}=returnFixture();
 const initial=await mine();
 assert.equal(client.control({...initial,delivered:0}),'');
 assert.doesNotMatch(client.control({...initial,earlier:1}),/<form/);
 assert.match(client.control(initial),/Return or exchange/);
 await submit({details:'<img onerror=example>'});
 await call('admin/return','PUT',{id,state:'Approved',note:'<b>Pack the saree</b>'});
 const approved=client.control(await mine());
 assert.doesNotMatch(approved,/<form|<img|<b>|Earlier store message/);
 assert.match(approved,/Pack the saree/);
 await call('admin/return','PUT',{id,state:'Received'});
 await call('admin/return','PUT',{id,state:'Refund recorded',refund:150000,reference:'offline'});
 const closed=client.control(await mine());
 assert.match(closed,/Refund recorded · ₹1,500.00/);
 assert.match(closed,/<details><summary>Earlier store message<\/summary>/);
 assert.doesNotMatch(closed,/Check status|<form/);
});
