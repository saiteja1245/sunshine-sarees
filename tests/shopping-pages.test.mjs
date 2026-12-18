import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const client=file=>readFileSync('dist/client/'+file,'utf8');
const store=client('store.js');
test('checkout alone offers a coupon input, inline error and no automatic first-use discount',()=>{
  for(const file of ['store.js','shopping.js','index.html','saree-edit.js','smart-search.js']){
    assert.doesNotMatch(client(file),/SUNSHINE10|ss-offer|demo-code|review-guide|Try shopping features|id="coupon"/i);
  }
  const account=client('account.js');
  const checkout=account.slice(account.indexOf('async function openCheckout('));
  assert.match(checkout,/<label for="coupon">Apply coupon<\/label>/);
  assert.match(checkout,/<input[^>]*id="coupon"/);
  assert.match(checkout,/<p id="coupon-error" role="alert">/);
  assert.match(checkout,/<details id="coupon-terms" hidden><summary>Description<\/summary>\s*<small>Save 10%[^<]+₹5,000[^<]+₹500/);
  assert.match(checkout,/id="apply-code"/);
  assert.match(checkout,/let coupon=''/);
  assert.doesNotMatch(checkout,/SUNSHINE10/);
  assert.match(checkout,/\/api\/checkout\/quote/);
});
test('saree detail panel and option controls use information from each matching listing',()=>{
  const c={safe:v=>String(v??'')};
  vm.runInNewContext(store.slice(store.indexOf('const detailGroups ='),store.indexOf('async function renderProduct(')),c);
  const all=JSON.parse(client('data/products.json'));
  const buckets=new Map();
  for(const [id,item] of Object.entries(all)){
    if(item[6]!=='Saree')continue;
    if(!buckets.has(item[7]))buckets.set(item[7],JSON.parse(client('data/details/'+item[7]+'.json')));
    const {variants,facts}=buckets.get(item[7])[id];
    const detail=c.sareeDetails(id,item[1],facts);
    assert.equal((detail.match(/<summary>Details<\/summary>/g)||[]).length,1,id);
    assert.doesNotMatch(detail,/SUNSHINE10|WeaverStory|\bundefined\b/i);
    for(const field of ['Colour','Fabric','Length','Width','Technique','Weight','Weaving Cluster']){
      if(facts[field])assert.ok(detail.includes(facts[field]),id+' '+field);
    }
    if(variants.length>1)assert.match(c.sareeOptions(variants,0),/data-dimension/);
  }
});

test('photo edges step in opposite directions and centre and single-image clicks zoom',()=>{
  const c={};
  vm.runInNewContext(store.slice(store.indexOf('function photoStep('),store.indexOf('function bindSareeGallery(')),c);
  const rect={left:50,width:500};
  for(const [x,step] of [[55,-1],[200,-1],[300,0],[430,1],[549,1]]){
    assert.equal(c.photoStep(x,rect,4),step);
    assert.equal(c.photoStep(x,rect,1),0);
  }
});
function checkoutFixture(subtotal) {
  const account=client('account.js');
  const shop=readFileSync('worker/shopping.js','utf8');
  const elements={},listeners={},requests=[];
  const $=s=>elements[s]??={};
  $('#coupon').setAttribute=(k,v)=>$('#coupon')[k]=v;
  $('#checkout-form').addEventListener=(event,fn)=>{listeners[event]=fn;};
  $('#delivery-address').value='home';
  $('input[name=method]:checked').value='cod';
  const c={
    $,panel:{open:true},activePanel:'checkout',panelBody:{},checkoutRequest:0,checkoutChoice:{},pendingPayment:false,appliedOffer:undefined,checkoutKey:undefined,
    document:{querySelectorAll:()=>[]},crypto,orderMoney:new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}),
    bag:[{productId:'sample',variantIndex:0,qty:1}],openPanel(){},setAccountHeader(){},safe:String,
    panelMessage(message){c.message=message;},
    codeForm(channel,route){return channel+' '+route;},
    fail(status,message,code){throw Object.assign(new Error(message),{status,code});},
    async customerApi(path,method,data) {
      if(path==='/api/checkout/status')return {enabled:true,cod:true};
      if(path==='/api/account')return {signedIn:true,phone:'verified',profile:{name:'Sample'},addresses:[{id:'home'}],orders:[]};
      requests.push({path,data});
      if(path==='/api/checkout/quote'){
        const {discount,coupon}=c.promotion(data.coupon,subtotal);
        return {subtotal,coupon,discount,shipping:5000,total:subtotal+5000-discount};
      }
      throw new Error('Stop before ordering');
    },addressLabel:()=> 'Sample',
  };
  vm.runInNewContext(shop.slice(0,shop.indexOf('\n}')+2)+'\n'+
    account.slice(account.indexOf('async function openCheckout('),account.indexOf("\n$('#open-account').addEventListener")),c);
  return {c,$,requests,listeners};
}
test('checkout explains automatic email only for verified addresses and keeps SMS separate',async()=>{
  for(const [verified,email,sms] of [[true,true,false],[false,true,false],[true,false,false],[true,true,true]]){
    const {c,$,requests,listeners}=checkoutFixture(5000);
    const api=c.customerApi;
    c.customerApi=async(...args)=>{
      const data=await api(...args);
      if(args[0]==='/api/checkout/status')Object.assign(data,{accountConfirmation:true,updates:{email,sms}});
      if(args[0]==='/api/account')Object.assign(data.profile,{email_verified:verified,email:'buyer@example.invalid'});
      return data;
    };
    await c.openCheckout();
    const html=c.panelBody.innerHTML;
    assert.doesNotMatch(html,/updateEmail|Send me updates for this order/);
    assert.equal(html.includes('verified email address'),verified && email);
    assert.equal(html.includes('name="updateSms"'),sms);
    if(!sms)assert.doesNotMatch(html,/order-updates|type="checkbox"/);
    else $('[name=updateSms]').checked=true;
    await listeners.submit({preventDefault(){}});
    const {path,data}=requests.at(-1);
    assert.equal(path,'/api/checkout/order');
    assert.equal('email' in data.updates,false);
    assert.equal(data.updates.sms,sms);
  }
});
test('COD offers mobile verification before pricing and resumes with the selected method',async()=>{
  const {c,$,requests}=checkoutFixture(5000);
  const api=c.customerApi;
  c.customerApi=async(...args)=>{
    const response=await api(...args);
    if(args[0]==='/api/account') return {...response,phone:null,otpReady:true};
    return response;
  };
  await c.openCheckout();
  assert.equal(requests.length,0);
  assert.equal($('#pay-order').disabled,true);
  assert.equal($('#checkout-verification').innerHTML,'phone /#checkout');
  assert.equal(c.checkoutChoice.method,'cod');
  c.customerApi=api;
  await c.openCheckout();
  assert.equal($('#checkout-verification').hidden,true);
  assert.equal(requests.at(-1).data.method,'cod');
  assert.equal($('#pay-order').disabled,false);
});

test('an address error keeps the verified coupon and blocks payment until the quote succeeds',async()=>{
  const {c,$,requests}=checkoutFixture(600000);
  await c.openCheckout();
  $('#coupon').value='SUNSHINE10';
  await $('#apply-code').onclick();
  const api=c.customerApi;
  c.customerApi=async(...args)=>{
    if(args[0]==='/api/checkout/quote') c.fail(409,'Delivery is unavailable.','pin_unavailable');
    return api(...args);
  };
  await c.openCheckout();
  assert.match(c.message,/another address/);
  assert.equal($('#apply-code').textContent,'Remove');
  assert.equal($('#pay-order').disabled,true);
  assert.ok(!$('#coupon-error').textContent);
  c.customerApi=api;
  await c.openCheckout();
  assert.equal(requests.at(-1).data.coupon,'SUNSHINE10');
  assert.equal($('#pay-order').disabled,false);
});

test('one click applies a verified saving, rechecks it on reopening and submits the quoted total',async()=>{
  const {c,$,requests,listeners}=checkoutFixture(3599500);
  await c.openCheckout();
  const apply=$('#apply-code');
  assert.equal($('#coupon-terms').hidden,true);
  assert.equal(requests.at(-1).data.coupon,'');
  $('#coupon').value=' sunshine10 ';
  await apply.onclick();
  assert.equal(apply.textContent,'Remove');
  assert.match($('#coupon-saving').textContent,/saved ₹500/);
  assert.equal($('#coupon-terms').hidden,false);
  await c.openCheckout();
  assert.equal(requests.at(-1).data.coupon,'SUNSHINE10');
  await listeners.submit({preventDefault(){}});
  const {data,path}=requests.at(-1);
  assert.equal(path,'/api/checkout/order');
  assert.equal(data.coupon,'SUNSHINE10');
  assert.equal(data.expectedTotal,3554500);
  $('#coupon-terms').open=true;
  await apply.onclick();
  assert.equal($('#coupon-terms').hidden,true);
  assert.equal($('#coupon-terms').open,false);
  assert.equal(apply.textContent,'Apply');
  assert.equal(requests.at(-1).data.coupon,'');
  $('#coupon').value='SUNSHINE10';
  await apply.onclick();
  c.bag[0].qty=2;
  await c.openCheckout();
  assert.equal(requests.at(-1).data.coupon,'');
});
test('a declined coupon recovers the full price and does not block payment',async()=>{
  const {c,$,requests}=checkoutFixture(499999);
  await c.openCheckout();
  $('#coupon').value='SUNSHINE10';
  await $('#apply-code').onclick();
  assert.match($('#coupon-error').textContent,/₹5,000/);
  assert.equal($('#coupon-saving').textContent,'');
  assert.equal($('#coupon-terms').hidden,true);
  assert.equal($('#apply-code').textContent,'Apply');
  assert.equal($('#pay-order').disabled,false);
  assert.equal(requests.at(-1).data.coupon,'');
  assert.match($('#checkout-total').innerHTML,/₹5,049\.99/);
});

test('manual coupon entry validates before ordering and errors clear on edit',async()=>{
  const {c,$,requests}=checkoutFixture(3599500);
  await c.openCheckout();
  const input=$('#coupon'),btn=$('#apply-code');
  assert.equal(input.value,'');
  await btn.onclick();
  assert.match($('#coupon-error').textContent,/Enter/);
  input.value='invalid';
  let prevented=false,validation;
  btn.click=()=>validation=btn.onclick();
  input.onkeydown({key:'Enter',preventDefault(){prevented=true;}});
  await validation;
  assert.ok(prevented);
  assert.match($('#coupon-error').textContent,/Invalid coupon/);
  assert.equal(input['aria-invalid'],'true');
  assert.ok(requests.every(r=>r.path==='/api/checkout/quote'));
  assert.equal($('#pay-order').disabled,false);
  input.oninput();
  assert.equal($('#coupon-error').textContent,'');
  input.value='Sunshine10';await btn.onclick();
  assert.equal($('#coupon').readOnly,true);
  assert.match($('#coupon-saving').textContent,/₹500/);
});
test('every catalogue item has contextual details and accurate product options',()=>{
  const c={safe:s=>String(s??'')};
  vm.runInNewContext(store.slice(store.indexOf('const detailGroups ='),store.indexOf('async function renderProduct(')),c);
  const all=JSON.parse(client('data/products.json')),buckets={};
  for(const [id,row] of Object.entries(all)){
    const {variants,facts}=(buckets[row[7]]??=JSON.parse(client('data/details/'+row[7]+'.json')))[id];
    const isSaree=row[6]==='Saree';
    const body=isSaree?c.sareeDetails(id,row[1],facts):c.catalogueDetails(row[1],row[6],facts,variants);
    assert.ok(body.includes(row[1]),id);
    assert.doesNotMatch(body,/weaverstory|undefined|SUNSHINE10/i);
    for(const summary of ['Details','Return','Disclaimer','Sold by'])assert.ok(body.includes('<summary>'+summary+'</summary>'),id);
    if(isSaree)assert.match(body,/The Design Technique/);
    if(!isSaree)for(const val of Object.values(facts))if(val)assert.ok(body.includes(val),id);
    assert.ok(c.sareeMeta(facts,variants[0]?.sku,id,row[6]).includes('product-sku-row'));
    if(variants.length>1)assert.match(c.sareeOptions(variants,0),/data-dimension/);
  }
});
