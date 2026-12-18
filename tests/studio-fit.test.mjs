import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=path=>readFileSync('dist/client/'+path,'utf8');
const fit=vm.runInNewContext(read('studio-fit.js')+'\nStudioFit');
const all=JSON.parse(read('data/products.json')),attrs=JSON.parse(read('data/shopping-filters.json'));
const ids=Object.keys(all).filter(id=>all[id][6]==='Saree'&&all[id][4]&&all[id][2]>0);
test('stylist reads occasion, colour and strict, inclusive or lakh budgets',()=>{
  const parse=text=>fit.interpret(text,['Pink','Red','Ivory','Blue','Yellow'],['Wedding','Haldi','Sangeet']);
  const a=parse('Pink silk for a wedding under ₹35,000');
  assert.equal(a.event,'Wedding');assert.equal(a.colour,'Pink');assert.equal(a.budget,34999);
  assert.equal(parse('yellow for haldi up to 25k').budget,25000);
  assert.equal(parse('bridal in off-white within 1.2 lakh').budget,120000);
  assert.equal(parse('no budget specified').budget,null);
});
test('catalogue affinity responds to likes, dislikes and fabrics across every active saree',()=>{
  const model=fit.model(ids,all,attrs),kanji='8953504104705',organza='9347276505345';
  const similar=model([],[kanji],[],''),avoid=model([],[],[kanji],''),query=model([],[],[],'organza');
  assert.ok(similar(kanji)>similar(organza));assert.ok(avoid(kanji)<avoid(organza));
  assert.ok(query(organza)>query(kanji));
  for(const id of ids)assert.ok(Number.isFinite(similar(id)));
});
test('preorders and made-to-order styles are excluded from the standard event window',()=>{
  for(const s of ['MTO-SR7127','PRE001','pre-112'])assert.equal(fit.standard('Silk',[s]),false);
  for(const title of ['Pre-order silk','Made to order silk','Silk on order'])assert.equal(fit.standard(title,['SR01']),false);
  assert.equal(fit.standard('Classic handwoven sari',['SRN19226']),true);
});
test('studio films belong to their products, and every look category has available variants',()=>{
  for(const id of ['9347276505345','8953504104705','8608164512001']){
    assert.ok(ids.includes(id)); assert.ok(readFileSync('dist/client/media/drape/'+id+'.mp4').length>50000);
  }
  for(const category of ['Accessories','Jewellery','Blouses/ Crop Tops']){
    const rows=Object.entries(all).filter(([,p])=>p[6]===category&&p[2]>0&&p[4]&&p[5].length);
    assert.ok(rows.length);
    for(const [id,p] of rows)assert.ok(JSON.parse(read('data/details/'+p[7]+'.json'))[id].variants.some(v=>v.available&&v.price>0),id);
  }
});
