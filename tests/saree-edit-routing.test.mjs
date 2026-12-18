import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const client = file => readFileSync(new URL('../dist/client/'+file,import.meta.url),'utf8');
const store = client('store.js');
const html = client('index.html');
const selectionCode = store.slice(store.indexOf('const editCollections ='),store.indexOf('const featuredCollections ='));
const routes = json => runInNewContext(selectionCode+'\n({editCollections,editCollectionItems})',{json});
const original = {banarasi:'9725392027905',kanjivaram:'8953504104705',chanderi:'8608164512001',
  organza:'9347276505345',tissue:'9725391831297'};

test('Each original card links its image and label to the matching collection and keeps its gallery',async()=>{
  const api=routes(async url=>JSON.parse(client(url.split('?')[0].slice(1))));
  const cards=[...html.matchAll(/<a class="saree-tab" [^>]*href="#\/saree-edit\/([a-z]+)" aria-controls="([^"]+)"[^>]*>([\s\S]+?)<\/a>/g)];
  assert.deepEqual(cards.map(card=>card[1]),Object.keys(original));
  for(const [,key,panel,content] of cards) {
    const selection=api.editCollections.get(key);
    assert.ok(content.includes('/media/saree-edit/'+original[key]+'-1.webp'));
    assert.ok(content.includes('<span>'+selection.name+'</span>'));
    assert.ok(html.includes('id="'+panel+'" data-world="'+key+'"'));
    const rows=await api.editCollectionItems(selection);
    assert.ok(rows.some(([id])=>id===original[key]),key);
    assert.ok(rows.every(([,product])=>product[6]==='Saree'));
    assert.equal(rows.length,new Set(rows.map(([id])=>id)).size);
  }
  assert.equal((html.match(/>View Saree<\/a>/g)||[]).length,5);
});

test('Collections exclude non-sarees and distinguish a border from the main weave',async()=>{
  const product=(title,type='Saree')=>['slug',title,100,null,true,[],type];
  const api=routes(async url=>{
    if(url==='/data/products.json') return {a:product('Banarasi Tissue Dupatta','Dupatta'),b:product('Kanchipuram silk'),
      c:product('Chanderi Silk Saree with Banarasi border'),d:product('Silk'),e:product('Handloom Silk'),f:product('Tissue silk')};
    if(url.includes('shopping-filters'))return {d:{fabric:['Organza']}};
    return url.includes('banarasi-sadiyan')?['a','e']:[];
  });
  for(const [key,id] of Object.entries({kanjivaram:'b',banarasi:'e',chanderi:'c',organza:'d',tissue:'f'})){
    const rows=await api.editCollectionItems(api.editCollections.get(key));
    assert.deepEqual(Array.from(rows,r=>r[0]),[id]);
  }
  assert.equal(api.editCollections.has('__proto__'),false);
});

test('A missing optional filter index still allows title search for a weave',async()=>{
  const api=routes(async url=>{
    if(url.includes('shopping-filters'))throw Error('Unavailable');
    return {a:['organza','Red organza saree',4000,null,true,[],'Saree']};
  });
  assert.equal((await api.editCollectionItems(api.editCollections.get('organza'))).length,1);
});
