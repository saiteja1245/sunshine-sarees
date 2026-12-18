import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import vm from 'node:vm';
const root='dist/client/';
const read=name=>readFileSync(root+name,'utf8');
const all=JSON.parse(read('data/products.json'));
const entries=Object.entries(all).filter(([,product])=>product[6]==='Saree');
const store=read('store.js'),studio=read('studio.js'),portrait=read('portrait.js');
const window={addEventListener(){}};
const {garmentViews,studioPrompt}=vm.runInNewContext(readFileSync('worker/try-on.js','utf8')+'\n({garmentViews,studioPrompt})');
test('sarees including sold-out listings have a gallery, a try-on and an inline comparison control',()=>{
  const productImages=vm.runInNewContext(store.slice(store.indexOf('function isCatalogPhoto'),store.indexOf('const canOrderVariant'))+'\nproductImages');
  const ctx={document:{addEventListener(){}},safe:String,window,localStorage:{getItem(){return null;}}};
  const shop=vm.runInNewContext(read('shopping.js')+'\nShopping',ctx);
  const parts=new Map();
  assert.ok(entries.length>0);
  for(const [id,item] of entries){
    const bucket=item[7];
    if(!parts.has(bucket))parts.set(bucket,JSON.parse(read(`data/details/${bucket}.json`)));
    const detail=parts.get(bucket)[id];
    const photos=productImages(detail?.images?.length?detail.images:item[5]);
    assert.ok(photos.length,id);
    assert.ok(detail?.variants?.length,id);
    const tools=shop.productTools(id,item);
    assert.ok(tools.includes('href="#/studio/try-on/'+id+'"'),id);
    assert.ok(tools.includes('data-compare="'+id+'"'),id);
    assert.ok(tools.includes('id="ss-tray"'),id);
    const chosen=garmentViews(id,photos);
    assert.ok(chosen.length>=1&&chosen.length<=3,id);
    for(const url of chosen)if(url.startsWith('/'))assert.ok(statSync(root+url).size>0,url);
  }
  const [key,other]=Object.entries(all).find(([,v])=>v[6]!=='Saree');
  assert.doesNotMatch(shop.productTools(key,other),/ss-tray|data-compare|studio\/try-on/);
  assert.doesNotMatch(shop.shortcuts(),/compare/);
  assert.doesNotMatch(store.slice(store.indexOf('function card('),store.indexOf('\n}',store.indexOf('function card('))),/compareControl|ss-tray/);
  assert.match(studio,/\['try-on','Virtual try-on'/);
});
test('generated photos use a full-drape request and no on-device face composite',()=>{
  const task=studioPrompt('Tilottama',{Border:'Meenakari'});
  for(const phrase of ['full-length','Image 1','entire hem','Tilottama','Meenakari'])assert.ok(task.includes(phrase));
  assert.doesNotMatch(portrait,/localStorage|sessionStorage|indexedDB|sendBeacon|makeWarp|portrait-worker/);
  assert.match(portrait,/URL.revokeObjectURL/);
  assert.match(portrait,/!consent.checked/);
  assert.match(studio,/Portrait\.clear\(\)/);
  assert.match(read('studio.css'),/sun-full-img\{[^}]*width:100%;height:auto;max-height:none/);
  for(const filename of ['ivory.webp','magenta.webp']){
    const path='media/try-on/'+filename;
    assert.ok(portrait.includes(path));
    assert.ok(statSync(root+path).size>50000);
  }
});
test('external and invalid sources are excluded from garment inputs',()=>{
  assert.equal(garmentViews('1',['https://cdn.shopify.com.evil/file','data:text/html,fake','/media/approved/../../','http://example.test/']).length,0);
});
test('home page places the studio immediately after New Arrivals and has no Compare action',()=>{
  const index=read('index.html');
  const marker=index.indexOf('id="styling-studio"');
  assert.ok(marker>0);
  const before=index.slice(0,marker);
  assert.ok(before.slice(0,before.lastIndexOf('<section')).split('<section').pop().includes('New Arrivals'));
  assert.doesNotMatch(index,/href="#\/compare"|id="ss-tray"/);
});

test('no external handoff or upload prompt when personal generation is unavailable',()=>{
  assert.doesNotMatch(portrait+read('studio.js')+readFileSync('worker/try-on.js','utf8'),/chatgpt|photo sheet|sun-manual/i);
  assert.ok(portrait.includes("find('.sun-personal').hidden=!state?.ready"));
  assert.ok(portrait.includes('class="sun-personal" hidden'));
});
