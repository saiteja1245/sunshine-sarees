import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function homepage(signedIn,search='',returning=false) {
  const handlers={},store=new Map();
  const state={opens:0,closed:0};
  const location=new URL('https://example.invalid/'+search);
  const listen=(key,fn)=>{handlers[key]=fn;};
  const element={addEventListener:listen,setAttribute(){},classList:{contains:()=>false}};
  const panel={...element,open:false,close(){this.open=false;state.closed++;}};
  const scope={URL,location,history:{replaceState(_a,_b,url){location.href=new URL(url,location).href;}},
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    read:(k,f)=>k==='sunshine-account-registered'?returning:f,persist(){},notify(){},safe:String,
    panel,panelBody:element,activePanel:'account',openPanel(){panel.open=true; state.opens++;},
    document:{documentElement:element,addEventListener:listen},window:{addEventListener:listen},
    $:()=>element, Shopping:{stockNotice(){}, resetNotice(){}},setTimeout,clearTimeout,AbortController,FormData,
    fetch:async()=>Response.json({signedIn,name:signedIn?'Demo customer':'',googleReady:true,otpReady:true})};
  vm.runInNewContext(readFileSync('dist/client/account.js','utf8'),scope);
  return {state,panel,location,handlers,element,scope};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('Google return consumes the marker without opening login or trusting a URL as a session',async()=>{
  for(const signed of [true,false]) {
    const page=homepage(signed,'?google_signin=success#account');
    await tick();
    await page.handlers['storefront-intro-finished']?.();
    await page.handlers.hashchange?.();
    assert.equal(page.state.opens,0);
    assert.equal(page.location.search,'');
    assert.equal(page.location.hash,'');
    assert.equal(page.element.textContent,signed?'Demo customer':'');
  }
});
test('restored homepage closes a stale guest form and keeps the verified session visible',async()=>{
  const page=homepage(true);
  await tick();
  page.panel.open=true;
  page.handlers.pageshow({persisted:true});
  await tick();
  assert.equal(page.panel.open,false);
  assert.equal(page.element.textContent,'Demo customer');
  assert.equal(page.state.opens,0);
});
test('browsing as a guest never opens registration, but the account button still works',async()=>{
  for(const returning of [true,false]){
    const page=homepage(false,'',returning);
    await tick();
    await page.handlers['storefront-intro-finished']?.();
    await page.handlers.hashchange?.();
    assert.equal(page.state.opens,0);
    await page.scope.openAccount();
    assert.equal(page.state.opens,1);
    assert.match(page.element.innerHTML,/id="customer-entry"/);
  }
});

test('the storefront entrance only runs on a regular home visit',()=>{
  const source=readFileSync('dist/client/index.html','utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  function entrance(suffix,type='navigate'){
    const classes=new Set();
    const location=new URL('https://example.invalid/'+suffix);
    vm.runInNewContext(source,{
      location, URL, URLSearchParams, performance:{getEntriesByType:()=>[{type}]},
      history:{replaceState(){}},document:{documentElement:{classList:classes},addEventListener(){}},
      matchMedia:()=>({matches:false,addEventListener(){}}),setTimeout(){}
    });
    return [...classes];
  }
  assert.deepEqual(entrance(''),['entrance-home','crest-intro']);
  for(const route of ['#account','#checkout','?google_signin=cancelled#account','?google_signin=success','#/collections']){
    assert.deepEqual(entrance(route),[],route);
  }
  assert.deepEqual(entrance('','back_forward'),[]);
});

test('closing a restored account or checkout consumes the return route',async()=>{
  for (const hash of ['#account','#checkout']) {
    const page=homepage(true);
    await tick();
    page.location.hash=hash;
    page.handlers.close();
    assert.equal(page.location.hash,'');
  }
});

test('saving a surname immediately updates both labels, ignoring an older session response',async()=>{
  const {panel,handlers,scope}=homepage(true);
  await tick();
  const fields={'#open-account':{setAttribute(k,v){this[k]=v;}},'#account-name':{},'.account-customer-name':{},'#customer-status':{},'button[type="submit"]':{}};
  scope.$=s=>fields[s];
  scope.FormData=class {constructor(form){return [['name',form.field.value]];}};
  const form={id:'customer-profile',dataset:{newProfile:'false'},isConnected:true,
    field:{value:'  Demo Singh  '},elements:{namedItem:()=>form.field}};
  panel.open=true;
  let resolveSession;
  scope.fetch=async(path,opts)=>{
    if(path==='/api/account/session')return new Promise(resolve=>{resolveSession=resolve;});
    assert.equal(path,'/api/account');
    assert.equal(opts.method,'PUT');
    const name=JSON.parse(opts.body).name.trim();
    return name?Response.json({status:'saved',name}):Response.json({error:'Enter your name.'},{status:400});
  };
  const stale=scope.refreshAccountHeader();
  const submit=()=>handlers.submit({target:form,preventDefault(){}});
  await submit();
  const label=fields['#account-name'],button=fields['#open-account'];
  assert.equal(label.textContent,'Demo Singh');
  assert.equal(button['aria-label'],'My account for Demo Singh');
  assert.equal(fields['.account-customer-name'].textContent,'Demo Singh');
  assert.equal(form.field.value,'Demo Singh');
  assert.equal(fields['button[type="submit"]'].disabled,false);
  assert.equal(fields['#customer-status'].textContent,'Profile saved.');
  resolveSession(Response.json({signedIn:true,name:'Demo customer'}));
  await stale;
  assert.equal(label.textContent,'Demo Singh');
  form.field.value='    ';
  await submit();
  assert.equal(fields['#customer-status'].textContent,'Enter your name.');
  assert.equal(label.textContent,'Demo Singh');
  form.field.value='రాధ దేవి';
  panel.close();
  await submit();
  assert.equal(label.textContent,'రాధ దేవి');
  assert.equal(panel.open,false);
  scope.fetch=async()=>Response.json({signedIn:true,name:'Another Tab'});
  handlers.visibilitychange();
  await tick();
  assert.equal(label.textContent,'Another Tab');
  scope.setAccountHeader();
  assert.equal(label.hidden,true);
  assert.equal(label.textContent,'');
  assert.equal(button.title,'');
  assert.equal(button['aria-label'],'Customer account');
});

test('a visible Profile refreshes on focus and polling without losing drafts or an active SMS code',async()=>{
  const {panel,handlers,scope,element}=homepage(true,'#/collections');
  await tick();
  const field=value=>({value,defaultValue:value,readOnly:false});
  const inputs={name:field('Anu'),mobile:field('')};
  const form={id:'customer-profile',dataset:{profileKey:'demo',otpReady:'true'},isConnected:true,
    elements:{namedItem:key=>inputs[key]}};
  const fields={'#open-account':{setAttribute(){}},'#customer-profile':form,'#profile-email':field('demo@example.invalid')};
  scope.$=key=>fields[key]??={};
  panel.open=true;
  let calls=0;
  const remote={signedIn:true,profileKey:'demo',profile:{name:'Anu Rao',pending_mobile:'919876543211',
    email:'demo@example.invalid',email_verified:1},phone:null,otpReady:true};
  scope.fetch=async path=>{
    calls++;
    assert.equal(path,'/api/account?view=profile');
    return Response.json(remote);
  };
  scope.document.hidden=true;
  await handlers.focus();
  assert.equal(calls,0);
  scope.document.hidden=false;
  await handlers.visibilitychange();
  assert.equal(inputs.mobile.value,'+919876543211');
  assert.equal(inputs.name.value,'Anu Rao');
  assert.equal(fields['#account-name'].textContent,'Anu Rao');
  assert.equal(fields['.account-customer-name'].textContent,'Anu Rao');
  const action=fields['#profile-mobile-action'];
  assert.match(action.innerHTML,/Send SMS code/);
  assert.equal(action.hidden,false);
  action.innerHTML='code being typed';
  inputs.name.value='Unsaved local edit';
  remote.profile.name='Changed on phone';
  await scope.refreshVisibleAccount(true);
  assert.equal(inputs.name.value,'Unsaved local edit');
  assert.equal(inputs.name.defaultValue,'Changed on phone');
  assert.equal(action.innerHTML,'code being typed');
  assert.match(fields['#customer-status'].textContent,/Review your edits/);
  remote.phone=remote.profile.pending_mobile;
  remote.profile.pending_mobile=null;
  await handlers.focus();
  assert.equal(inputs.mobile.readOnly,true);
  assert.equal(inputs.mobile.value,'+919876543211');
  assert.equal(action.hidden,true);
  assert.equal(action.innerHTML,'');
  assert.equal(inputs.name.value,'Unsaved local edit');
  assert.match(fields['#profile-mobile-status'].textContent,/Verified/);
  element.innerHTML='old private panel';
  remote.signedIn=false;
  remote.profile=null;
  await handlers.focus();
  assert.equal(panel.open,false);
  assert.equal(element.innerHTML,'');
  assert.equal(fields['#account-name'].textContent,'');
  const before=calls;
  await scope.refreshVisibleAccount(true);
  assert.equal(calls,before);
});

test('history lists selectable orders, with items, address and actions confined to the selected page',()=>{
  const {scope}=homepage(true);
  vm.runInNewContext(readFileSync('dist/client/returns.js','utf8'),scope);
  const first={id:'1122abcd-0000-4000-9000-000000000001',status:'cod_confirmed',created_at:'2026-12-16 20:00:00',
    total:405000,subtotal:450000,shipping:5000,discount:50000,coupon:'SUNSHINE10',delivered:1,items:[{title:'Magenta silk',quantity:1,amount:450000,product_id:'A',variant_index:0}],delivery:{name:'Buyer',city:'Test City'}};
  const second={...first,id:'89abcdef-0000-4000-9000-000000000002',status:'paid',delivered:0,
    items:[{title:'Ivory silk',quantity:2,amount:225000,product_id:'B',variant_index:0}],delivery:{city:'Second City'}};
  const summaries=scope.orderList([first,second]);
  assert.equal((summaries.match(/<button [^>]*data-open-order=/g)||[]).length,2);
  assert.match(summaries,/Order #1122ABCD/);
  assert.match(summaries,/17 Dec 2026/);
  assert.match(summaries,/₹4,050\.00/);
  assert.match(summaries,/Delivered/);
  assert.match(summaries,/Order #89ABCDEF/);
  assert.doesNotMatch(summaries,/<details|<summary|<template|silk|City|Cash on delivery|Track order|Return or exchange|Download invoice|View confirmation/);
  const [one,two]=[first,second].map(order=>scope.accountOrderPage(order));
  for(const [detail,order] of [[one,first],[two,second]]){
    assert.match(detail,/Back to orders/);
    assert.doesNotMatch(detail,/data-open-order=|Order history|NaN/);
    assert.match(detail,/Discount · SUNSHINE10/);
    assert.match(detail,/−₹500\.00/);
    assert.ok(detail.includes(order.items[0].title) && detail.includes(order.delivery.city));
    assert.ok(detail.includes('data-tracking="'+order.id+'"'));
    assert.ok(detail.includes('data-download-invoice="'+order.id+'"'));
    assert.ok(detail.includes('#/order-confirmation/'+order.id));
  }
  assert.match(one,/Return or exchange/);
  assert.doesNotMatch(one,/Ivory silk|Second City/);
  assert.doesNotMatch(two,/Return or exchange|Magenta silk|Test City/);
  assert.equal(scope.orderList([]),'<p>You have no orders yet.</p>');
});

test('payment controls appear on the selected order and remain immediately available at checkout',()=>{
  const {scope}=homepage(true);
  const pending={id:'ba987654-0000-4000-9000-000000000001',status:'pending',created_at:'2026-12-17 06:00:00',
    total:110000,subtotal:110000,shipping:0,payment_url:'https://rzp.io/sample',items:[]};
  const history=scope.orderList([pending]);
  assert.doesNotMatch(history,/Resume payment|Refresh payment|<details/);
  assert.match(scope.accountOrderPage(pending),/Resume payment[\s\S]*?Refresh payment/);
  const checkout=scope.orderList([pending],{checkout:true});
  assert.doesNotMatch(checkout,/order-history|<template>/);
  assert.match(checkout,/Resume payment/);
  assert.match(checkout,/Refresh payment/);
});
