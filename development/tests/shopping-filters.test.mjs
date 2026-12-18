import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesFilters, optionCounts} from '../../frontend/shopping-filters.js';
const read = path => JSON.parse(readFileSync(new URL('../../frontend/data/'+path,import.meta.url)));
const products=read('products.json'), index=read('shopping-filters.json');
const ids=read('collections/all-sarees-view-our-collection-of-finest-handloom-sarees-from-india.json');
const collection=ids.map(id=>[id,products[id]]);
const selected=overrides=>({colour:[],occasion:[],fabric:[],craft:[],min:null,max:null,...overrides});
const keep=(options,rows=collection)=>rows.filter(row=>matchesFilters(row,index,selected(options))).map(([id])=>id);
test('no filter preserves exact order, including untagged or unavailable entries',()=>{
  assert.deepEqual(Object.keys(index),Object.keys(products));
  assert.deepEqual(keep({}),ids);
  assert.deepEqual(keep({},Object.entries(products)),Object.keys(products));
});
test('alternate shades and multiword fabric, occasion and technique tags',()=>{
  assert(keep({colour:['Blue'],fabric:['Tissue'],craft:['Kadhwa'],occasion:['Wedding']}).includes('9725391831297'));
  assert(keep({colour:['Pink'],fabric:['Organza'],occasion:['Sangeet']}).includes('9347276505345'));
  assert(keep({colour:['Ivory'],craft:['Korvai']}).includes('8953504104705'));
});
test('OR inside a group, AND between groups, no duplicate cards',()=>{
  const red=keep({colour:['Red'],occasion:['Wedding']});
  const blue=keep({colour:['Blue'],occasion:['Wedding']});
  const both=keep({colour:['Red','Blue'],occasion:['Wedding']});
  assert(red.length && blue.length);
  assert.deepEqual(new Set(both),new Set([...red,...blue]));
  assert.equal(new Set(both).size,both.length);
});
test('rupee limits are inclusive, non-priced products do not match a price filter',()=>{
  assert(keep({min:41995,max:41995}).includes('8953504104705'));
  assert(!keep({max:41994}).includes('8953504104705'));
  assert(!keep({min:41996}).includes('8953504104705'));
  assert(!keep({max:0},Object.entries(products)).length);
  const entry = ['sample',['handle','test',50]];
  assert(keep({max:50},[entry]).includes('sample'));
  assert(!keep({max:49},[entry]).length);
});
test('live option counts respect all other groups and current search and availability',()=>{
  const basis=collection.filter(([,p])=>p[4] && p[2]>0 && /silk/i.test(p[1]));
  const choice=selected({colour:['Green'],occasion:['Wedding'],max:30000});
  const counts=optionCounts(basis,index,choice,'colour');
  for(const [name,n] of counts) assert.equal(keep({...choice,colour:[name]},basis).length,n);
  assert(counts.has('Red') && counts.has('Blue'));
});
test('products without metadata remain shoppable and still match price alone',()=>{
  assert.equal(matchesFilters(['missing',['x','x',800]],index,selected({min:700})),true);
  assert.equal(matchesFilters(['missing',['x','x',800]],index,selected({colour:['Red']})),false);
});
