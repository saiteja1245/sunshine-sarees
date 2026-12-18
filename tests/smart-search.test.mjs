import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductSearch,quickQueries} from '../dist/client/smart-search.js';
import p from '../dist/client/data/products.json' with {type:'json'};
import f from '../dist/client/data/shopping-filters.json' with {type:'json'};
const search=createProductSearch(p,f);
const ids=text=>search(text).map(([id])=>id).sort();
test('all example searches work and SKU finds only the ₹50 item',()=>{
  for(const phrase of quickQueries) assert(search(phrase).length);
  assert.deepEqual(ids('srn20148'),['9725392027905']);
  assert.equal(search('srn20148')[0][1][2],50);
});
test('colour and occasion combine with the requested budget',()=>{
  const list=search('Show me red wedding sarees under ₹30,000');
  assert(list.length>0);
  for (const [id,row] of list) {
    assert(row[2]>0 && row[2]<30000);
    assert.equal(row[6],'Saree');
    assert(f[id].occasion.includes('Wedding'));
    assert(f[id].colour.includes('Red'));
  }
  const blues=search('Blue Katan silk sarees');
  assert(blues.length>0 && blues.every(([i])=>f[i].colour?.includes('Blue')));
});
test('Indian amounts, inclusive and exclusive bounds and ranges',()=>{
  assert.deepEqual(ids('yellow sarees up to ₹50'),['9725392027905']);
  assert.deepEqual(ids('yellow sarees under ₹50'),[]);
  const bounded=ids('blue silk saris between ₹10,000 and ₹25,000');
  assert(bounded.length && bounded.every(id=>p[id][2]>=10000 && p[id][2]<=25000));
  assert.deepEqual(bounded,ids('blue silk sarees 10k–25k'));
  assert.deepEqual(ids('jewelry under 1 lakh'),ids('jewellery below 1,00,000'));
});
test('alternate spellings and unknown queries',()=>{
  assert.deepEqual(ids('kanchipuram saris'),ids('kanjivaram sarees'));
  assert(ids('Banarsi sari').length>0);
  assert.deepEqual(ids('nonexistentsaree999'),[]);
  assert.deepEqual(ids('!@&%'),[]);
});
test('price-only queries exclude products with missing prices',()=>{
  const list=search('under ₹5000');
  assert(list.length && list.every(([,p])=>p[2]>0 && p[2]<5000));
});
