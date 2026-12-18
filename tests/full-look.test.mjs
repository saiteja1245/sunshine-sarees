import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const origin='https://preview.invalid',id='9347276505345';
const route='/api/studio/try-on',user={id:'private-tester'};
const jpg=Uint8Array.from([255,216,255,...new Array(200).fill(42),255,217]);
// Workers without fetch_redirect_error reject this option before sending a request.
class WorkerRequest extends Request {
  constructor(url, init) {
    if (init?.redirect === 'error') throw new TypeError('Unsupported redirect policy');
    super(url, init);
  }
}
function fixture({cdn, provider, clock=Date}={}){
  const db=new DatabaseSync(':memory:');
  db.exec(read('drizzle/0010_try_on_usage.sql'));
  const env={DB:{prepare(sql){const s=db.prepare(sql);return{bind(...p){return{first:()=>s.get(...p),run:()=>({meta:s.run(...p)})}}}}},ASSETS:{
    async fetch(req){
      const file=new URL(req.url).pathname;
      return new Response(readFileSync('dist/client'+file),{headers:{'content-type':file.endsWith('.webp')?'image/webp':'application/json'}});
    }
  }};
  const calls=[];
  const ctx={Date:clock,URL,Request:WorkerRequest,Response,AbortSignal,FormData,Blob,crypto,TextEncoder,TextDecoder,atob,btoa,console,
    async fetch(url,init){
      if(init?.redirect==='error')throw new TypeError('Unsupported redirect policy');
      const request=new WorkerRequest(url,init);
      if(new URL(request.url).origin==='https://cdn.shopify.com'){
        return cdn ? cdn(request) : new Response(null,{status:404});
      }
      assert.equal(request.url,'https://api.openai.com/v1/images/edits');
      calls.push({url,init});
      if(provider)return provider(request);
      return Response.json({data:[{b64_json:Buffer.from(jpg).toString('base64')}]});
    }};
  const src=['index','studio','try-on'].map(name=>read('worker/'+name+'.js').split('export default {')[0]).join('\n');
  const fn=vm.runInNewContext(src+'\nstudioApi',ctx);
  const call=async({product=id,actor=user,key=crypto.randomUUID(),consent='yes',body=jpg,method='POST'}={})=>{
    const path=product?route+'/'+product:route;
    const req=new Request(origin+path,{method,body:method==='POST'?body:undefined,headers:{
      'content-type':'image/jpeg','x-try-on-consent':consent,'x-try-on-request':key}});
    try{return await fn(req,env,actor,path);}
    catch(e){if(e.status)return Response.json({error:e.message},{status:e.status});throw e;}
  };
  return {db,env,calls,call};
}
test('try-on stays disabled without credentials, refuses unsigned users, and verifies consent and content',async()=>{
  const {env,calls,call}=fixture();
  assert.equal((await (await call({product:null,method:'GET'})).json()).ready,false);
  assert.equal((await call()).status,503);
  env.OPENAI_API_KEY='unit-test';
  assert.equal((await call({actor:null})).status,401);
  assert.equal((await call({consent:'no'})).status,400);
  assert.equal((await call({body:new Uint8Array(12)})).status,400);
  assert.equal((await call({product:'000'})).status,404);
  assert.equal(calls.length,0);
});
test('one portrait plus real product views go to one edit call. Usage has no images or direct customer ID',async()=>{
  const {env,db,calls,call}=fixture();env.OPENAI_API_KEY='unit-test';
  const key=crypto.randomUUID();
  const res=await call({key});
  assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/jpeg');
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()),jpg);
  const form=calls[0].init.body,files=form.getAll('image[]');
  assert.equal(calls[0].url,'https://api.openai.com/v1/images/edits');
  assert.equal(files.length,4);assert.equal(files[0].name,'wearer.jpg');
  assert.deepEqual(new Uint8Array(await files[0].arrayBuffer()),jpg);
  assert.equal(form.get('model'),'gpt-image-2.6-sunburst');
  assert.equal(form.get('n'),'1');
  assert.equal(form.get('quality'),'medium');
  assert.equal(form.get('output_format'),'jpeg');
  assert.match(form.get('prompt'),/only reference for the wearer/);
  assert.match(form.get('prompt'),/garment only/);
  assert.match(form.get('prompt'),/entire hem/);
  assert.equal(form.get('size'),'1024x1536');assert.match(form.get('prompt'),/Tilottama/);
  assert.deepEqual(Buffer.from(await files[1].arrayBuffer()),readFileSync('dist/client/media/saree-edit/'+id+'-2.webp'));
  assert.equal((await call({key})).status,429);
  assert.equal((await call()).status,429);
  assert.equal(calls.length,1);
  const usage=db.prepare('select * from studio_try_on_usage').get();
  assert.deepEqual(Object.keys(usage),['request_key','visitor','created_at']);
  assert.equal(usage.visitor.length,64);assert.notEqual(usage.request_key,key);
});
test('availability checks never generate and the personal limit spans products and tabs until midnight in India',async()=>{
  let now=Date.parse('2026-12-17T23:59:57+05:30');
  const {env,call,calls}=fixture({clock:{now:()=>now}});
  env.OPENAI_API_KEY='unit-test';
  const status=async()=> (await call({method:'GET',product:null})).json();
  const first=await status();
  assert.equal(first.blocked,null);
  assert.equal(first.resetAt,now+3000);
  assert.equal(calls.length,0);
  const parallel=await Promise.all([call(),call({product:'8953504104705'})]);
  assert.deepEqual(parallel.map(r=>r.status).sort(),[200,429]);
  assert.equal((await status()).blocked,'personal');
  assert.equal(calls.length,1);
  now+=3000;
  assert.equal((await status()).blocked,null);
  assert.equal((await call()).status,200);
  assert.equal(calls.length,2);
});
test('six competing accounts can reserve only five daily calls, even with stale higher settings',async()=>{
  const {env,call,calls}=fixture();
  env.OPENAI_API_KEY='unit-test';
  env.TRY_ON_DAILY_LIMIT='20';
  const attempts=await Promise.all(Array.from({length:6},(_,i)=>call({actor:{id:'buyer-'+i}})));
  assert.equal(calls.length,5);
  assert.equal(attempts.filter(r=>r.status===200).length,5);
  assert.equal((await attempts.find(r=>r.status===429).json()).blocked,'store');
  const info=await call({method:'GET',product:null,actor:{id:'other'}});
  assert.equal((await info.json()).blocked,'store');
  assert.equal(calls.length,5);
});
test('a daily shop-wide limit applies across distinct visitors',async()=>{
  const {env,call,calls}=fixture();env.OPENAI_API_KEY='unit-test';env.TRY_ON_DAILY_LIMIT='1';
  assert.equal((await call()).status,200);
  assert.equal((await call({actor:{id:'second-tester'}})).status,429);
  assert.equal(calls.length,1);
});
test('the offwhite Kanjivaram uses all three local WebP files even with generic asset headers',async()=>{
  const product='8953504104705';
  const {env,call,calls}=fixture();
  env.OPENAI_API_KEY='unit-test';
  const fetchAsset=env.ASSETS.fetch;
  env.ASSETS.fetch=async req=>{
    const res=await fetchAsset(req);
    if(req.url.endsWith('.webp'))res.headers.set('Content-Type','application/octet-stream');
    return res;
  };
  assert.equal((await call({product})).status,200);
  assert.equal(calls.length,1);
  const {body,redirect}=calls[0].init;
  assert.equal(redirect,'manual');
  const photos=body.getAll('image[]').slice(1);
  assert.equal(photos.length,3);
  for(const [index,view] of [1,2,4].entries()){
    const file=photos[index];
    assert.equal(file.type,'image/webp');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()),readFileSync('dist/client/media/saree-edit/'+product+'-'+view+'.webp'));
  }
});
test('failed reference loads cost no attempts and permit an immediate retry',async()=>{
  const {env,call,db,calls}=fixture();
  env.OPENAI_API_KEY='unit-test';
  const fetchAsset=env.ASSETS.fetch;
  env.ASSETS.fetch=req=>req.url.includes('/media/')?new Response('<html>'+' '.repeat(80)+'</html>',{headers:{'content-type':'image/webp'}}):fetchAsset(req);
  const res=await call();
  assert.equal(res.status,503);
  assert.equal(calls.length,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM studio_try_on_usage').get().n,0);
  env.ASSETS.fetch=fetchAsset;
  assert.equal((await call()).status,200);
});
test('only actual edit submissions count towards the limits after upgrading the preview',async()=>{
  const {env,call,db}=fixture();
  env.OPENAI_API_KEY='unit-test';
  env.TRY_ON_DAILY_LIMIT='1';
  db.prepare('INSERT INTO studio_try_on_usage VALUES(?,?,?)').run('a'.repeat(64),'b'.repeat(64),Math.floor(Date.now()/1000));
  assert.equal((await call()).status,200);
  assert.equal((await call()).status,429);
});
test('remote photos stay on the shop CDN and survive a failed view without sending user data to the CDN',async()=>{
  const requested=[];
  const {env,call,calls}=fixture({cdn:req=>{
    requested.push(req);
    if(requested.length===1)return Response.redirect('https://unrelated.invalid/',302);
    return new Response(jpg,{headers:{'Content-Type':'image/jpeg'}});
  }});
  env.OPENAI_API_KEY='unit-test';
  assert.equal((await call({product:'4939841339523'})).status,200);
  assert.equal(requested.length,3);
  for(const req of requested){
    assert.equal(req.redirect,'manual');
    assert.equal(req.method,'GET');
    assert.equal(req.headers.has('authorization'),false);
    assert.equal(req.body,null);
    assert.ok(req.url.startsWith('https://cdn.shopify.com/s/files/1/1027/2035/'));
  }
  assert.equal(calls.length,1);
  assert.equal(calls[0].init.body.getAll('image[]').length,3);
});
test('unavailable local Kanjivaram photos fall back to the same SKU',async()=>{
  const requested=[];
  const {env,call,calls}=fixture({cdn:req=>{
    requested.push(new URL(req.url).pathname);
    return new Response(jpg);
  }});
  env.OPENAI_API_KEY='unit-test';
  const fetchAsset=env.ASSETS.fetch;
  env.ASSETS.fetch=req=>req.url.includes('/media/')?new Response(null,{status:404}):fetchAsset(req);
  assert.equal((await call({product:'8953504104705'})).status,200);
  assert.equal(requested.length,3);
  for(const path of requested)assert.match(path,/\/SRN19226_[125]_/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].init.body.getAll('image[]').length,4);
});
test('a rejected submission does not use a try and an interrupted one cannot be sent twice',async()=>{
  let response=Response.redirect('https://unrelated.invalid/',302);
  const {env,call,db,calls}=fixture({provider:()=>{
    if(!response)throw new Error('Lost connection');
    return response;
  }});
  env.OPENAI_API_KEY='unit-test';
  const count=()=>db.prepare('SELECT count(*) AS n FROM studio_try_on_usage').get().n;
  assert.equal((await call()).status,503);
  assert.equal(count(),0);
  response=Response.json({error:{code:'insufficient_quota'}},{status:429});
  const rejected=await call();
  assert.equal((await rejected.json()).reason,'account_limit');
  assert.equal(count(),0);
  response=null;
  const key=crypto.randomUUID();
  assert.equal((await call({key})).status,504);
  assert.equal(count(),1);
  assert.equal((await call({key})).status,429);
  assert.equal(calls.length,3);
});
test('account limits give the owner the correct action and keep provider details private',async()=>{
  for(const [code,settings] of [
    ['credit_balance_exhausted','billing'],
    ['organization_spend_limit_exceeded','limits'],
    ['project_spend_limit_exceeded','project'],
    ['api_key_spend_limit_exceeded','key'],
    ['organization_usage_limit_exceeded','limits'],
    [null,'billing']
  ]){
    const provider=()=>Response.json({error:{code,type:'insufficient_quota',message:'private upstream details'}},
      {status:429,headers:{'Retry-After':'50'}});
    const {env,call,db}=fixture({provider});
    env.OPENAI_API_KEY='unit-test';
    const res=await call({actor:{...user,previewOwner:true}});
    const problem=await res.json();
    assert.equal(problem.settings,settings);
    assert.equal(problem.reason,'account_limit');
    assert.doesNotMatch(problem.error,/private upstream details|busy/i);
    assert.equal(res.headers.has('Retry-After'),false);
    assert.equal(problem.retryAfter,undefined);
    const customer=await (await call()).json();
    assert.equal(customer.settings,undefined);
    assert.doesNotMatch(customer.error,/OpenAI|private upstream details|billing/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM studio_try_on_usage').get().n,0);
  }
});
test('temporary image limits respect provider timing, and anonymous 429s preserve uncertainty',async()=>{
  for(const [error,headers,reason,seconds] of [
    [{code:'rate_limit_exceeded'},{'Retry-After':'94'},'rate_limit',94],
    [{code:'slow_down'},{'retry-after-ms':'2200'},'rate_limit',3],
    [{type:'rate_limit_error'},{'Retry-After':'6','retry-after-ms':'500'},'rate_limit',6],
    [{},{},'unclassified_limit',60]
  ]){
    const {env,call,db,calls}=fixture({provider:()=>Response.json({error},{status:429,headers})});
    env.OPENAI_API_KEY='unit-test';
    const res=await call();
    const body=await res.json();
    assert.equal(res.status,429);
    assert.equal(res.headers.get('Retry-After'),String(seconds));
    assert.equal(body.retryAfter,seconds);
    assert.equal(body.reason,reason);
    assert.equal(calls.length,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM studio_try_on_usage').get().n,0);
  }
});
