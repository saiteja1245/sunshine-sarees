'use strict';

const orderMoney = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const statusNames = {creating:'Preparing payment',pending:'Awaiting payment',paid:'Paid',cod_confirmed:'Confirmed · Cash on delivery',expired:'Payment expired',cancelled:'Cancelled'};
const confirmationPath = '#/order-confirmation';
const isOrderId = id => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
let accountRequest = 0;
let accountHeaderRequest = 0;
let checkoutRequest = 0;
let checkoutKey;
let checkoutChoice = {};
let appliedOffer;
let pendingPayment = false;
let verificationFlow;
let accountMode = read('sunshine-account-registered',false) ? 'login' : 'register';
let loginChannel = 'phone';
let accountView = 'home';
const accountViews = {addresses:'Saved addresses',orders:'Orders',wishlist:'Wishlist',stock:'Stock alerts',profile:'Profile'};

async function customerApi(path,method='GET',data) {
  const accountRead = method==='GET' && (path==='/api/account' || path.startsWith('/api/account?') || path==='/api/account/session');
  const controller = accountRead ? new AbortController() : null;
  const timeout = controller ? setTimeout(()=>controller.abort(),15_000) : undefined;
  let response;
  let result;
  try {
    response = await fetch(path,{
      method,credentials:'same-origin',cache:'no-store',signal:controller?.signal,
      headers:data && !(data instanceof FormData)?{'Content-Type':'application/json'}:undefined,
      body:data instanceof FormData?data:data?JSON.stringify(data):undefined
    });
    result = await response.json();
  } catch {
    throw new Error(controller?.signal.aborted
      ? 'My Account is taking longer than expected to load. Try again.'
      : 'This service is temporarily unavailable.');
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    const error = new Error(result.error || 'Try again shortly.');
    error.code = result.code;
    error.status = response.status;
    throw error;
  }
  return result;
}

function setAccountHeader(name='') {
  accountHeaderRequest++;
  if (!name) Shopping.resetNotice();
  const label = $('#account-name');
  const button = $('#open-account');
  label.textContent = name.trim();
  label.hidden = !label.textContent;
  button.title = label.textContent;
  button.setAttribute('aria-label',label.hidden?'Customer account':'My account for '+label.textContent);
}

async function refreshAccountHeader() {
  const request = ++accountHeaderRequest;
  const session = await customerApi('/api/account/session');
  if (request!==accountHeaderRequest) return null;
  setAccountHeader(session.name);
  if (session.signedIn) {
    Shopping.stockNotice();
    persist('sunshine-account-registered',true);
    accountMode = 'login';
    if (onHomepage() && panel.open && activePanel==='account' && $('#customer-entry')) panel.close();
  }
  return session;
}

function onHomepage() {
  return !location.hash || location.hash==='#/';
}

async function finishStorefrontSignIn(message) {
  const session = await customerApi('/api/account/session');
  if (!session.signedIn) throw new Error('This browser couldn’t keep you signed in. Request a new code to try again.');
  setAccountHeader(session.name);
  persist('sunshine-account-registered',true);
  accountMode = 'login';
  if (location.hash) history.replaceState(null,'',location.pathname+location.search);
  await renderRoute({enterHome:true});
  notify(message);
}

function panelMessage(message) {
  const status = $('#customer-status');
  if (status) status.textContent = message;
}

function codeForm(channel,returnTo,{intent='link',ready=true,savedMobile=''}={}) {
  const phone = channel==='phone';
  return `<form id="${savedMobile?'send-profile-sms':'send-customer-code'}" class="panel-form customer-form" data-channel="${channel}" data-intent="${intent}" data-return="${safe(returnTo)}">
    ${savedMobile?`<input type="hidden" name="value" value="+${safe(savedMobile)}">`:`<label>${phone?'Mobile number':'Email address'}
      <input class="panel-input" name="value" type="${phone?'tel':'email'}" autocomplete="${phone?'tel':'email'}"
        ${phone?'placeholder="+91 98765 43210" maxlength="32"':'placeholder="you@example.com" maxlength="254"'} required>
    </label>`}
    <button class="button" type="submit" ${ready?'':'disabled'}>Send ${phone?'SMS':'email'} code</button>
  </form>`;
}

function guestAccount(account,returnTo='/#account',message='') {
  const registering = accountMode==='register';
  return `<div class="customer-stack" id="customer-entry" data-return="${safe(returnTo)}" data-ready="${account.otpReady}" data-google-ready="${!!account.googleReady}">
    ${returnTo==='/#checkout'?`<h3>${registering?'Create account':'Log in'}</h3>`:''}
    <p>${registering?'Create your Sunshine Sarees account with a mobile number or email address.':'Log in with your registered mobile number or email address.'}</p>
    <div class="login-methods" role="group" aria-label="Verification method">
      <button class="item-button" type="button" data-login-channel="phone" aria-pressed="${loginChannel==='phone'}">Mobile number</button>
      <button class="item-button" type="button" data-login-channel="email" aria-pressed="${loginChannel==='email'}">Email address</button>
    </div>
    <div id="login-code-form">${codeForm(loginChannel,returnTo,{intent:'signin',ready:account.otpReady})}</div>
    ${account.googleReady ? `<form action="/api/auth/google/start" method="post">
      <input type="hidden" name="returnTo" value="${safe(returnTo)}">
      <button class="google-signin" type="submit"><img src="https://developers.google.com/static/identity/images/g-logo.png"
        width="18" height="18" alt="" referrerpolicy="no-referrer">Continue with Google</button>
    </form>` : ''}
    <p id="customer-status" class="customer-status" role="status">${safe(message || (account.otpReady?'':'Sign-in codes are temporarily unavailable.'))}</p>
    <p class="account-mode-switch">${registering?'Already registered?':'New to Sunshine Sarees?'}
      <button type="button" data-account-mode="${registering?'login':'register'}">${registering?'Log in':'Create account'}</button>
    </p>
  </div>`;
}

function renderGuest(account,returnTo,message) {
  if (activePanel==='account') $('#panel-title').textContent = accountMode==='register'?'Create account':'Log in';
  panelBody.innerHTML = guestAccount(account,returnTo,message);
}

function namesForm(account,returnTo='') {
  const email = account.profile?.email || account.email;
  const number = account.phone || account.profile?.pending_mobile || '';
  return `<form class="panel-form customer-form" id="customer-profile" data-new-profile="${!account.profile}" data-return="${safe(returnTo)}"
      data-profile-key="${safe(account.profileKey || '')}" data-otp-ready="${!!account.otpReady}">
    <label id="profile-email-label" ${email?'':'hidden'}>Email <input class="panel-input" id="profile-email" value="${safe(email || '')}" readonly></label>
    <p id="profile-contact-only" class="note" ${account.profile?.email_contact_only?'':'hidden'}>This email is saved for your orders. Use your mobile number to sign in to this account.</p>
    <label>Full name <input class="panel-input" name="name" autocomplete="name" maxlength="100" value="${safe(account.profile?.name || '')}" required></label>
    ${account.profile?`<label>Mobile number
      <input class="panel-input" name="mobile" type="tel" autocomplete="tel" maxlength="32" placeholder="+91 98765 43210"
        aria-describedby="profile-mobile-status" value="${number?'+'+safe(number):''}" ${account.phone?'readonly':''}>
      <small id="profile-mobile-status">${mobileStatus(number,account.phone)}</small>
    </label>`:account.phone?`<label>Mobile number <input class="panel-input" value="+${safe(account.phone)}" readonly></label>`:''}
    ${account.profile?'':'<p>Your name and verified contact details are saved when you create your account.</p>'}
    <button class="button" type="submit">${account.profile?'Save profile':'Create store account'}</button>
  </form>`;
}

function mobileStatus(number,verified) {
  if (verified) return 'Verified mobile number';
  return number ? 'Saved · Unverified. Verify by SMS to use this number for sign-in and cash on delivery.'
    : 'Optional. Save your number here, then verify it by SMS.';
}

function mobileAction(number,ready) {
  if (!number) return '';
  return ready ? codeForm('phone','/#account',{savedMobile:number})
    : '<p class="note">SMS verification is temporarily unavailable.</p>';
}

function openProfileForm() {
  if (!panel.open || activePanel!=='account') return null;
  const form = $('#customer-profile',panelBody);
  return form?.dataset?.profileKey ? form : null;
}

function updateMobileHint(form) {
  const field = form.elements.namedItem('mobile');
  const dirty = field.value!==field.defaultValue;
  $('#profile-mobile-status').textContent = dirty ? 'Save your changes to update this number on your other devices.'
    : mobileStatus(field.defaultValue,field.readOnly);
  $('#profile-mobile-action').hidden = dirty || field.readOnly || !field.defaultValue;
}

function syncMobile(form,number,verified,ready,submitted) {
  const field = form.elements.namedItem('mobile');
  const value = number?'+'+number:'';
  if (field.defaultValue!==value || field.readOnly!==verified || (form.dataset.otpReady==='true')!==ready) {
    // Leave a code in progress alone unless its target has actually changed.
    $('#profile-mobile-action').innerHTML = mobileAction(verified?'':number,ready);
  }
  if (verified || field.value===(submitted ?? field.defaultValue)) {
    if (field.value!==value) field.value = value;
  }
  field.defaultValue = value;
  field.readOnly = verified;
  form.dataset.otpReady = String(ready);
  updateMobileHint(form);
}

async function refreshProfile(form) {
  const button = $('button[type="submit"]',form);
  if (button.disabled) return;
  const sequence = accountRequest;
  const request = ++accountHeaderRequest;
  const current = await customerApi('/api/account?view=profile');
  if (request!==accountHeaderRequest || sequence!==accountRequest || form!==openProfileForm() || button.disabled) return;
  const {profile,phone,otpReady,profileKey} = current;
  if (!current.signedIn || !profile || profileKey!==form.dataset.profileKey) {
    panel.close();
    panelBody.innerHTML = '';
    verificationFlow = undefined;
    setAccountHeader(profile?.name);
    return;
  }
  const name = form.elements.namedItem('name');
  const mobile = form.elements.namedItem('mobile');
  const number = phone || profile.pending_mobile || '';
  const changed = name.defaultValue!==profile.name || mobile.defaultValue!==(number?'+'+number:'') ||
    mobile.readOnly!==!!phone || $('#profile-email').value!==(profile.email || '');
  setAccountHeader(profile.name);
  $('.account-customer-name',panelBody).textContent = profile.name;
  // Keep local typing, but advance each field's saved baseline independently.
  if (name.value===name.defaultValue && name.value!==profile.name) name.value = profile.name;
  name.defaultValue = profile.name;
  syncMobile(form,number,!!phone,otpReady);
  $('#profile-email-label').hidden = !profile.email;
  $('#profile-email').value = profile.email || '';
  $('#profile-contact-only').hidden = !profile.email_contact_only;
  $('#profile-email-action').hidden = !!profile.email_verified || !otpReady;
  if (changed) {
    panelMessage(name.value!==name.defaultValue || mobile.value!==mobile.defaultValue
      ? 'Your profile changed on another device. Review your edits before saving.'
      : 'Profile updated from another device.');
  }
}

function refreshVisibleAccount(profileOnly=false) {
  if (document.hidden) return;
  const form = openProfileForm();
  if (form) return refreshProfile(form).catch(()=>{});
  if (!profileOnly) return refreshAccountHeader().catch(()=>{});
}

function addressForm(address={},returnTo='') {
  const input = (label,field,auto,max,required=true,attrs='') =>
    `<label>${label}<input class="panel-input" name="${field}" autocomplete="${auto}" maxlength="${max}" value="${safe(address[field] || '')}" ${required?'required':''} ${attrs}></label>`;
  return `<form class="panel-form customer-form" id="customer-address" data-return="${safe(returnTo)}" data-address-id="${safe(address.id || '')}">
    ${input('Recipient name','name','shipping name',100)}
    ${input('Phone','phone','shipping tel',25,true,'type="tel"')}
    ${input('Address line 1','line1','shipping address-line1',160)}
    ${input('Address line 2 (optional)','line2','shipping address-line2',160,false)}
    ${input('City','city','shipping address-level2',80)}
    ${input('State or union territory','region','shipping address-level1',80)}
    ${input('PIN code','postal_code','shipping postal-code',6,true,'pattern="[1-9][0-9]{5}" inputmode="numeric"')}
    <p>India</p>
    <div class="customer-actions"><button class="button" type="submit">Save address</button><button class="item-button" type="button" data-account-action="${returnTo==='/#checkout'?'back-to-checkout':'cancel'}">Cancel</button></div>
  </form>`;
}

function addressLabel(address) {
  return [address.name,address.line1,address.line2,address.city,address.region,address.postal_code].filter(Boolean).join(', ');
}

function usablePaymentUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol==='https:' && ['rzp.io','razorpay.com','rzp.in'].includes(url.hostname) ? url.href : null;
  } catch { return null; }
}

function orderedItems(items, showPrices=false) {
  return `<ul class="order-items">${items.map(item=>`<li class="order-item">
    <div class="order-item-product" data-order-product="${safe(item.product_id ?? '')}">
      <span class="order-item-thumb" aria-hidden="true">SS</span>
      <span class="order-item-copy">
        <span class="order-item-name">${safe(item.title)}</span>
        <small>Qty ${item.quantity}${item.variant_name?` · ${safe(item.variant_name)}`:''}</small>
      </span>
    </div>
    ${showPrices?`<span class="order-item-price">${orderMoney.format(item.amount*item.quantity/100)}</span>`:''}
  </li>`).join('')}</ul>`;
}

function linkOrderedItems(root) {
  const rows = $$('[data-order-product]:not([data-order-product=""])',root);
  if (!rows.length) return;
  json('/data/products.json').then(products => {
    for (const row of rows) {
      const product = products[row.dataset.orderProduct];
      if (!row.isConnected || !Array.isArray(product) || !product[0]) continue;
      const link = document.createElement('a');
      link.className = row.className;
      link.href = '#/products/'+encodeURIComponent(product[0]);
      link.append(...row.childNodes);
      const image = productImages(product[5])[0];
      if (image) {
        const thumb = $('.order-item-thumb',link);
        thumb.innerHTML = photo(image,'',160);
        $('img',thumb).addEventListener('error',()=>thumb.replaceChildren('SS'),{once:true});
      }
      row.replaceWith(link);
    }
  }).catch(()=>{});
}

function invoiceButton(id) {
  return `<button class="item-button" type="button" data-download-invoice="${safe(id)}">Download invoice</button>`;
}

function orderSummary(order) {
  const confirmed=['paid','cod_confirmed'].includes(order.status);
  return {
    reference:safe(order.id.slice(0,8).toUpperCase()),
    date:safe(new Date(order.created_at.replace(' ','T')+'Z').toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'})),
    total:orderMoney.format(order.total/100),
    confirmed,
    status:order.delivered?'Delivered':order.status==='cod_confirmed'?'Confirmed':safe(statusNames[order.status] || order.status)
  };
}

function pendingActions(order) {
  if (!['creating','pending'].includes(order.status)) return '';
  const pay=usablePaymentUrl(order.payment_url);
  return `<div class="customer-actions">${pay?`<a class="item-button" href="${safe(pay)}">Resume payment</a>`:''}
    <button class="item-button" type="button" data-order-refresh="${safe(order.id)}">Refresh payment</button></div>`;
}

function orderList(orders,{checkout=false}={}) {
  return orders.length ? orders.map(order=>{
    const {reference,date,total,status,confirmed}=orderSummary(order);
    if (checkout) return `<article class="customer-record"><h3>Order ${reference}</h3>
      <p>${date} · ${total} · ${status}</p>
      ${order.items?.length?orderedItems(order.items):''}
      ${order.delivery?`<details><summary>Delivery address</summary><p>${safe(addressLabel(order.delivery))}</p></details>`:''}
      ${pendingActions(order)}</article>`;
    return `<button type="button" class="history-order" data-open-order="${safe(order.id)}">
      <span><strong>Order #${reference}</strong><span>${total}</span></span>
      <span><span>${date}</span><span class="history-state${confirmed?' confirmed':''}">${status}</span></span>
    </button>`;
  }).join(''):'<p>You have no orders yet.</p>';
}

function accountOrderPage(order) {
  const {reference,date,total,status,confirmed}=orderSummary(order);
  const address=order.delivery;
  const payment=order.status==='paid'?'Paid online':order.status==='cod_confirmed'?'Cash on delivery':'';
  return `<button type="button" class="orders-back" data-back-orders>Back to orders</button>
    <header class="history-heading">
      <h3 tabindex="-1">Order #${reference}</h3>
      <p>${date} · ${status}</p>
    </header>
    ${order.items?.length?orderedItems(order.items,true):''}
    <dl class="history-totals">
      <div><dt>Subtotal</dt><dd>${orderMoney.format(order.subtotal/100)}</dd></div>
      ${order.discount?`<div><dt>Discount${order.coupon?' · '+safe(order.coupon):''}</dt><dd>−${orderMoney.format(order.discount/100)}</dd></div>`:''}
      <div><dt>Delivery</dt><dd>${order.shipping?orderMoney.format(order.shipping/100):'Free'}</dd></div>
      <div class="history-total"><dt>Order total</dt><dd>${total}</dd></div>
    </dl>
    ${payment?`<p class="history-payment">${payment}</p>`:''}
    ${address?`<section class="history-address"><h4>Delivery address</h4>
      <p>${safe(addressLabel(address))}</p></section>`:''}
    ${confirmed?`<div class="customer-actions order-confirmation-actions">
      <a class="item-button" href="${confirmationPath}/${safe(order.id)}">View confirmation</a>${invoiceButton(order.id)}
    </div>
    ${order.delivered || order.returnCase ? OrderReturns.control(order) : ''}
    <section class="ss-tracking" data-tracking="${safe(order.id)}"><h4>Track order</h4><div role="status"></div></section>`
    :pendingActions(order)}
    <p class="customer-status" role="status" data-order-message></p>`;
}

// The history and each selected order are separate screens in the same account dialog.
// Keep mounted pages for this visit so Back preserves the list position and return drafts.
function bindAccountOrders(orders) {
  const list=$('#signed-in-account',panelBody);
  const byId=new Map(orders.map(order=>[order.id,order]));
  for (const button of $$('[data-open-order]',list)) {
    const order=byId.get(button.dataset.openOrder);
    let page, position;
    button.addEventListener('click',()=>{
      position=panel.scrollTop;
      if (!page) {
        page=document.createElement('section');
        page.className='customer-record history-content';
        page.innerHTML=accountOrderPage(order);
        panelBody.append(page);
        linkOrderedItems(page);
        $('[data-back-orders]',page).addEventListener('click',()=>{
          page.hidden=true;
          list.hidden=false;
          panel.scrollTop=position;
          button.focus({preventScroll:true});
        });
      }
      list.hidden=true;
      page.hidden=false;
      panel.scrollTop=0;
      $('h3',page).focus({preventScroll:true});
      const tracking=$('[data-tracking]',page);
      if (tracking) Shopping.loadTracking(tracking);
    });
  }
}

function confirmationDetails(order) {
  const paid = order.status==='paid';
  return `<div class="confirmation-summary">
    <section>
      <h2>Order summary</h2>
      ${orderedItems(order.items,true)}
      <dl>
        ${order.discount?`<div><dt>Discount · ${safe(order.coupon)}</dt><dd>−${orderMoney.format(order.discount/100)}</dd></div>`:''}
        <div><dt>Delivery</dt><dd>${orderMoney.format(order.shipping/100)}</dd></div>
        <div class="confirmation-total"><dt>${paid?'Total paid':'Order total'}</dt><dd>${orderMoney.format(order.total/100)}</dd></div>
      </dl>
    </section>
    <section><h2>Delivery address</h2><p>${safe(addressLabel(order.delivery))}</p></section>
  </div>`;
}

async function renderOrderConfirmation(id,token) {
  document.title = 'Order confirmation | Sunshine Sarees';
  const active = () => routes===token;
  const show = (title,content,{actions='',confirmed=false}={}) => {
    route.innerHTML = `<section class="route-inner order-confirmation">
      <h1>${confirmed?'<span class="order-confirmed-mark" aria-hidden="true"></span>':''}<span>${title}</span></h1>${content}
      <div class="customer-actions">${actions}<button type="button" class="item-button" id="confirmation-orders">My orders</button>
        <a class="item-button" href="#/collections">Continue shopping</a></div>
    </section>`;
    $('#confirmation-orders').addEventListener('click',()=>openAccount('',{view:'orders'}));
  };
  if (!isOrderId(id)) {
    show('Order confirmation','<p>Open My orders to find your order confirmation.</p>');
    return;
  }
  const endpoint = '/api/orders/'+id;
  const pending = status => status==='creating' || status==='pending';
  let timer;
  async function load(checkProvider,remaining=4) {
    if (!active()) return;
    clearTimeout(timer);
    try {
      let order = await customerApi(endpoint);
      if (!active()) return;
      let refreshFailed = false;
      if (checkProvider && pending(order.status)) {
        try {
          const status = await customerApi(endpoint+'/refresh','POST');
          order = {...order,...status};
        } catch { refreshFailed = true; }
      }
      if (!active()) return;
      const confirmed = order.status==='paid' || order.status==='cod_confirmed';
      const waiting = pending(order.status);
      const title = confirmed?'Order confirmed':waiting?'Verifying your payment':(statusNames[order.status] || 'Order status');
      const message = order.status==='paid'?'Your payment was received.'
        : confirmed?'Your cash-on-delivery order was placed.'
        : waiting?(refreshFailed?'We couldn’t check with Razorpay yet. Please try again.'
          : remaining>0?'We’re waiting for Razorpay to confirm your payment. This page will update automatically.'
          :'Razorpay hasn’t confirmed your payment yet. Check the status again shortly.')
        :'This order has no confirmed payment.';
      const actions = confirmed ? invoiceButton(order.id)
        : waiting ? '<button type="button" class="button" id="check-order-payment">Check payment status</button>' : '';
      const request=order.returnCase;
      show(request?'Order details':safe(title),`${request?'':`<p class="confirmation-status" role="status">${safe(message)}</p>`}
        <p class="confirmation-reference">Order ${safe(order.id.slice(0,8).toUpperCase())}</p>
        ${request?OrderReturns.status(id,request):''}${confirmationDetails(order)}${confirmed?Shopping.track(order.id):''}`,{confirmed:confirmed && !request,actions});
      linkOrderedItems(route);
      if(confirmed){
        const tracking=route.querySelector('[data-tracking]');
        if(tracking) tracking.open=true;
      }
      if (waiting) {
        $('#check-order-payment').addEventListener('click',event => {
          event.currentTarget.disabled = true;
          load(true);
        });
        if (remaining>0) timer = setTimeout(()=>load(false,remaining-1),2500);
      }
    } catch (error) {
      if (!active()) return;
      if (error.status===401) {
        show('Order confirmation','<p>Sign in with the mobile number or email you used to place your order.</p>',
          {actions:'<button type="button" class="button" id="sign-in-for-order">Log in</button>'});
        $('#sign-in-for-order').addEventListener('click',()=>{
          accountMode = 'login';
          openAccount('',{returnTo:'/'+confirmationPath+'/'+id});
        });
      } else show('Order confirmation',`<p role="status">${safe(error.message)}</p>`);
    }
  }
  show('Order confirmation','<p role="status">Checking your order…</p>');
  await load(true);
}

document.addEventListener('click',async event => {
  const button = event.target.closest('[data-download-invoice]');
  const id = button?.dataset.downloadInvoice;
  if (!id || !isOrderId(id) || button.disabled) return;
  const actions = button.closest('.customer-actions');
  let status = actions.nextElementSibling;
  if (!status?.matches('.invoice-download-status')) {
    status = document.createElement('p');
    status.className = 'invoice-download-status';
    status.setAttribute('role','status');
    actions.after(status);
  }
  status.textContent = '';
  button.disabled = true;
  button.textContent = 'Preparing PDF…';
  try {
    const [order,receipt] = await Promise.all([
      customerApi('/api/orders/'+id+'/invoice?format=json'),
      import('/order-receipt.js?v=3')
    ]);
    if (button.isConnected) receipt.downloadReceipt(order);
  } catch (error) {
    status.textContent = error.status ? error.message : 'Could not download the PDF. Please try again.';
  } finally {
    button.disabled = false;
    button.textContent = 'Download invoice';
  }
});

function addressBook(addresses,editId) {
  const selected = editId==='new' ? {} : addresses.find(entry => !entry.earlier && entry.id===editId);
  if (selected) return `<section><h3>${editId==='new'?'Add a delivery address':'Edit delivery address'}</h3>${addressForm(selected)}</section>`;
  return `<section class="address-book">
    <h3>Delivery addresses</h3>
    ${addresses.length ? addresses.map(entry=>`<article class="address-card">
      <h4>${safe(entry.name)}</h4>
      <p>${safe([entry.line1,entry.line2,entry.city,entry.region,entry.postal_code].filter(Boolean).join(', '))}</p>
      <p>${safe(entry.phone)}</p>
      ${entry.earlier?'<p class="note">Use the original login to edit this address.</p>':`<div class="customer-actions">
        <button type="button" class="item-button" data-address-edit="${safe(entry.id)}">Edit</button>
        <button type="button" class="item-button" data-address-delete="${safe(entry.id)}">Remove</button>
      </div>`}
    </article>`).join('') : '<p>No saved addresses yet.</p>'}
    <button type="button" class="button" data-address-edit="new">Add a delivery address</button>
  </section>`;
}

function verifyPastLogin(account) {
  if (!account.otpReady) return '';
  return `<form id="send-customer-code" class="panel-form customer-form past-login" data-intent="history" data-return="/#account">
    <label for="past-contact">Used a different mobile number or email?</label>
    <p id="past-contact-help" class="note">Verify it once to include its past orders and saved addresses in this account.</p>
    <div class="past-contact-row">
      <input class="panel-input" id="past-contact" name="value" required maxlength="254"
        type="text" autocomplete="off" autocapitalize="none" spellcheck="false"
        placeholder="Mobile number or email" aria-describedby="past-contact-help">
      <button class="item-button" type="submit">Send code</button>
    </div>
    <p class="customer-status" data-code-status role="status"></p>
  </form>`;
}

function profileLinks(links) {
  if (!links?.length) return '';
  return `<section><h3>Linked logins</h3>
    ${links.map(link=>`<article class="customer-record">
      <p>${link.received?'Access to past orders and addresses':'Orders and addresses shared with another login'}</p>
      <p class="note">${link.channel==='phone'?'Mobile':'Email'} verified on ${safe(new Date(link.created_at.replace(' ','T')+'Z').toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}))}</p>
      <button type="button" class="item-button" data-history-remove="${safe(link.id)}">Unlink</button>
    </article>`).join('')}
  </section>`;
}

function accountSection(account,editId,wishlist) {
  if (accountView==='stock') return '<section><h3>Stock alerts</h3><div id="stock-list" role="status">Checking stock…</div></section>';
  if (accountView==='manage' && account.manager) return Shopping.management();
  if (accountView==='addresses') return addressBook(account.addresses,editId)+(editId?'':verifyPastLogin(account));
  if (accountView==='orders') return `<section><h3>Order history</h3>${orderList(account.orders)}</section>${verifyPastLogin(account)}`;
  if (accountView==='wishlist') return `<section><h3>Wishlist</h3>${wishlist}</section>`;
  return `<section><h3>Contact details</h3>${namesForm(account)}</section>
    <div id="profile-mobile-action" ${account.phone || !account.profile.pending_mobile?'hidden':''}>${mobileAction(account.phone?'':account.profile.pending_mobile,account.otpReady)}</div>
    <section id="profile-email-action" ${account.otpReady && !account.profile.email_verified?'':'hidden'}><h3>Verify your email</h3>${account.profile.email_verified?'':codeForm('email','/#account')}</section>
    ${profileLinks(account.historyLinks)}`;
}

async function openAccount(message='',{editId='',view,entryMode='',focusView=false,expectSession=false,returnTo}={}) {
  const sequence = ++accountRequest;
  if (editId) accountView = 'addresses';
  else if (view) accountView = view;
  openPanel('account','My account','<p role="status">Loading account…</p>');
  const active = () => sequence===accountRequest && activePanel==='account' && panel.open;
  try {
    const account = await customerApi(accountView==='orders'?'/api/account?view=orders':'/api/account');
    if (!active()) return;
    setAccountHeader(account.profile?.name);
    if (!account.signedIn) {
      if (expectSession) {
        panelBody.innerHTML = '<p role="status">Your code was verified, but this browser couldn’t save your sign-in session.</p><button type="button" class="item-button" data-account-action="restart-verification">Try signing in again</button>';
        return;
      }
      renderGuest(account,returnTo,message);
      return;
    }
    if (account.profile) {
      persist('sunshine-account-registered',true);
      accountMode = 'login';
      if (entryMode==='register') message = 'You already have an account. You’re logged in.';
    } else if (entryMode==='login') {
      message = 'Create your account to finish registering.';
    }
    const wishlist = account.profile && accountView==='wishlist'
      ? await wishlistContent().catch(()=>'<p>Wishlist items could not be loaded. Try again shortly.</p>') : '';
    if (!active()) return;
    const menu = accountView==='home';
    const checkoutAddress = editId==='new' && returnTo==='/#checkout';
    panelBody.innerHTML = `<div class="customer-stack" id="signed-in-account">
      ${account.profile ? `<h3 class="account-customer-name">${safe(account.profile.name)}</h3>` : ''}
      <p id="customer-status" class="customer-status" role="status">${safe(message)}</p>
      ${account.profile ? (menu ? `<ul class="account-menu" aria-label="Account sections">${Object.entries(account.manager?{...accountViews,manage:"Store management"}:accountViews).map(([key,label]) =>
        `<li><button type="button" data-account-view="${key}">${label}<span aria-hidden="true">›</span></button></li>`).join('')}</ul>`
        : checkoutAddress ? `<section><h3>Add a delivery address</h3>${addressForm({},returnTo)}</section>`
        : `<div><button type="button" class="item-button" data-account-view="home">Back to account</button></div>${accountSection(account,editId,wishlist)}`)
        : `<section><h3>Finish setting up your account</h3>${namesForm(account,returnTo)}</section>`}
      <div class="customer-actions"><button class="item-button" type="button" data-account-action="signout">Sign out</button></div>
    </div>`;
    if (account.profile && accountView==='orders') bindAccountOrders(account.orders);
    if (accountView==='stock') Shopping.listStock();
    if (accountView==='manage' && account.manager) Shopping.moderate();
    if (editId) $('#customer-address input')?.focus();
    else if (focusView) $('[data-account-view]',panelBody)?.focus();
  } catch (error) {
    if (!active()) return;
    panelBody.innerHTML = `<div class="customer-stack"><p role="status">${safe(error.message)}</p>
      <div><button type="button" class="item-button" id="retry-account">Try again</button></div></div>`;
    $('#retry-account').addEventListener('click',()=>openAccount(message,{editId,view,entryMode,focusView,expectSession,returnTo}));
  }
}

async function openCheckout(message='') {
  const sequence = ++checkoutRequest;
  openPanel('checkout','Checkout','<p role="status">Checking availability…</p>');
  const active = () => sequence===checkoutRequest && activePanel==='checkout' && panel.open;
  try {
    const status = await customerApi('/api/checkout/status');
    if (!active()) return;
    if (!status.enabled) {
      panelBody.innerHTML = '<p>Checkout is temporarily unavailable.</p><button class="item-button" type="button" data-account-action="cart">Back to cart</button>';
      return;
    }
    const account = await customerApi('/api/account');
    if (!active()) return;
    setAccountHeader(account.profile?.name);
    if (!account.signedIn) {
      renderGuest(account,'/#checkout',message);
      return;
    }
    if (!bag.length) { openBag(); return; }
    if (!account.profile || !account.addresses.length) {
      await openAccount('Save a delivery address to check out.',{editId:account.profile?'new':'',view:'profile',returnTo:'/#checkout'});
      return;
    }
    const waiting = account.orders.find(order => ['creating','pending'].includes(order.status));
    if (waiting) {
      panelBody.innerHTML = `<p>An order is already awaiting payment.</p>${orderList([waiting],{checkout:true})}`;
      return;
    }
    const lines = bag.map(row => ({productId:row.productId,variantIndex:row.variantIndex,quantity:row.qty}));
    const preferCod = status.cod && (!status.online || checkoutChoice.method==='cod');
    const automaticEmail = status.updates?.email && account.profile.email_verified && account.profile.email;
    const offerSms = status.updates?.sms && account.phone;
    const checkoutNotice = status.mode==='test' ? '<p class="note">Test checkout. Use Razorpay test payment details only.</p>'
      : automaticEmail ? '<p class="note">We’ll send order and delivery updates to your verified email address.</p>'
      : status.accountConfirmation ? '<p class="note">See payment and order confirmations in My account.</p>' : '';
    panelBody.innerHTML = `<form class="panel-form customer-form" id="checkout-form">
      ${checkoutNotice}
      <label for="delivery-address">Delivery address</label><select class="panel-input" id="delivery-address">
        ${account.addresses.map(address=>`<option value="${safe(address.id)}">${safe(addressLabel(address))}</option>`).join('')}
      </select>
      <button class="item-button" type="button" data-address-edit="new">Add another address</button>
      <fieldset class="payment-methods"><legend>Payment method</legend>
        ${status.online ? `<label><input type="radio" name="method" value="online" ${preferCod?'':'checked'}> Online payment</label>` : ''}
        ${status.cod ? `<label><input type="radio" name="method" value="cod" ${preferCod?'checked':''}> Cash on delivery</label>` : ''}
      </fieldset>
      ${offerSms?'<fieldset class="payment-methods order-updates"><legend>Text updates</legend><label><input type="checkbox" name="updateSms"> Send me SMS updates for this order</label><small>Optional. Messages go to your verified mobile number.</small></fieldset>':''}
      <div class="ss-coupon" role="group" aria-labelledby="coupon-label">
        <h3 id="coupon-label"><label for="coupon">Apply coupon</label></h3>
        <div class="ss-line">
          <input type="text" id="coupon" placeholder="Enter coupon code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" maxlength="40" aria-describedby="coupon-error coupon-saving">
          <button type="button" id="apply-code" disabled>Apply</button>
        </div>
        <p id="coupon-error" role="alert"></p>
        <span id="coupon-saving" class="ss-saving" role="status"></span>
        <details id="coupon-terms" hidden><summary>Description</summary>
          <small>Save 10% on items worth ₹5,000 or more, up to ₹500. Delivery is excluded.</small>
        </details>
      </div>
      <div id="checkout-total"></div><p id="customer-status" role="status"></p>
      <button class="button" id="pay-order" type="submit" disabled>Continue to Razorpay</button>
    </form>
    <div id="checkout-verification" hidden></div>
    <button type="button" class="item-button" data-account-action="cart">Back to cart</button>`;
    const form = $('#checkout-form');
    const address = $('#delivery-address');
    if (account.addresses.some(entry=>entry.id===checkoutChoice.addressId)) address.value = checkoutChoice.addressId;
    const payment = $('#pay-order');
    const verification = $('#checkout-verification');
    const couponBox = $('.ss-coupon',form);
    function requireContact(channel) {
      const label = channel==='phone' ? 'mobile number' : 'email address';
      const method = checkoutChoice.method==='cod' ? 'cash on delivery' : 'online payment';
      payment.hidden = true;
      couponBox.hidden = true;
      verification.hidden = false;
      panelMessage('Verify your '+label+' to continue with '+method+'.');
      verification.innerHTML = codeForm(channel,'/#checkout',{ready:account.otpReady});
      if (channel==='phone' && account.profile.pending_mobile) {
        $('input[name="value"]',verification).value = '+'+account.profile.pending_mobile;
      }
    }
    const codeField=$('#coupon'), applyCode=$('#apply-code'), saving=$('#coupon-saving');
    const showCouponError=message=>{
      $('#coupon-error').textContent=message;
      codeField.setAttribute('aria-invalid',String(Boolean(message)));
    };
    codeField.oninput=()=>showCouponError('');
    codeField.onkeydown=event=>{
      if(event.key==='Enter' && !event.isComposing){
        event.preventDefault();
        if(!coupon)applyCode.click();
      }
    };
    const couponTerms=$('#coupon-terms');
    // Remember only a confirmed selection while the same basket is open in this tab.
    // Reprice on every visit. Never reuse a saved amount or skip server validation.
    const basket=JSON.stringify(lines);
    let coupon='';
    if (appliedOffer?.basket===basket && account.addresses.some(a=>a.id===appliedOffer.addressId)) coupon=appliedOffer.code;
    else appliedOffer=undefined;
    codeField.value=coupon;
    let currentQuote;
    applyCode.onclick=() => {
      if (pendingPayment || applyCode.disabled) return;
      const typed=codeField.value.trim().toUpperCase();
      if(!coupon && !typed) return showCouponError('Enter a coupon code.');
      showCouponError('');
      coupon=coupon ? '' : typed;
      codeField.value=coupon;
      appliedOffer=undefined;
      checkoutKey=undefined;
      return refreshQuote();
    };
    let revision = 0;
    async function refreshQuote(notice='') {
      const ticket = ++revision;
      payment.disabled = true;
      applyCode.disabled = true;
      codeField.readOnly=true;
      saving.textContent = '';
      couponTerms.hidden = true;
      if (!coupon) couponTerms.open = false;
      currentQuote = undefined;
      $('#checkout-total').textContent = '';
      panelMessage('Checking your cart…');
      const addressId = address.value;
      const method = $('input[name=method]:checked',form).value;
      checkoutChoice = {method,addressId};
      verification.hidden = true;
      verification.innerHTML = '';
      payment.hidden = false;
      couponBox.hidden = false;
      const verifyOnline = method==='online' && status.mode==='live' && !status.accountConfirmation;
      if ((method==='cod' || verifyOnline) && !account.phone) return requireContact('phone');
      if (verifyOnline && !account.profile.email_verified) return requireContact('email');
      payment.textContent = method==='cod' ? 'Place cash-on-delivery order' : 'Continue to Razorpay';
      try {
        const data = await customerApi('/api/checkout/quote','POST',{addressId,items:lines,method,coupon});
        if (!active() || ticket!==revision) return;
        if (coupon && (data.coupon!==coupon || !(data.discount>0))) {
          throw Object.assign(new Error('This coupon could not be applied.'),{code:'coupon_invalid'});
        }
        currentQuote = {...data,addressId,items:lines,method};
        appliedOffer=coupon ? {basket,addressId,code:coupon} : undefined;
        codeField.readOnly=Boolean(coupon);
        couponTerms.hidden = !coupon;
        if(coupon&&couponTerms.querySelector){
          const t=data.terms||{percent:10,minimum:500000,cap:50000};
          couponTerms.querySelector('small').textContent='Save '+t.percent+'% on items worth '+orderMoney.format(t.minimum/100)+' or more, up to '+orderMoney.format(t.cap/100)+'. Delivery is excluded.';
        }
        if (coupon) saving.textContent=`Applied · You saved ${orderMoney.format(data.discount/100)}`;
        applyCode.textContent=coupon?'Remove':'Apply';
        applyCode.disabled=false;
        $('#checkout-total').innerHTML = `<div class="customer-totals">
          <p><span>Items</span><span>${orderMoney.format(data.subtotal/100)}</span></p>
          ${data.discount?`<p class="ss-saving"><span>${safe(data.coupon)}</span><span>−${orderMoney.format(data.discount/100)}</span></p>`:''}
          <p><span>Delivery</span><span>${orderMoney.format(data.shipping/100)}</span></p>
          <p><strong>Total</strong><strong>${orderMoney.format(data.total/100)}</strong></p></div>`;
        payment.disabled = false;
        panelMessage(notice);
      } catch (error) {
        if (!active() || ticket!==revision) return;
        if (error.code==='phone_required') return requireContact('phone');
        if (error.code==='email_required') return requireContact('email');
        if (coupon && error.code==='coupon_invalid') {
          // A declined offer must leave a usable, freshly priced checkout.
          coupon='';
          appliedOffer=undefined;
          checkoutKey=undefined;
          applyCode.textContent='Apply';
          showCouponError(error.message==='That coupon is not available.'?'Invalid coupon code. Check the code and try again.':error.message);
          return refreshQuote();
        }
        codeField.readOnly=Boolean(coupon);
        applyCode.textContent=coupon?'Remove':'Apply';
        applyCode.disabled=false;
        if (error.code==='cod_limit' && status.online) {
          panelMessage(error.message+' Choose online payment or adjust your cart.');
        } else if (error.code==='pin_unavailable' || error.code==='address_required') {
          panelMessage(error.message+' Select another address or add a new one.');
        } else {
          panelMessage(error.message);
        }
      }
    }
    form.addEventListener('change',event => {
      if (event.target===address || event.target.name==='method') {
        checkoutKey = undefined;
        showCouponError('');
        refreshQuote();
      }
    });
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (!currentQuote || pendingPayment) return;
      pendingPayment = true;
      const controls=[applyCode,...document.querySelectorAll('#checkout-form [name=method], #checkout-form .order-updates input, #checkout-form [data-address-edit], #checkout-form ~ [data-account-action="cart"]')];
      controls.forEach(el=>el.disabled=true);
      payment.disabled = true;
      address.disabled = true;
      checkoutKey ||= crypto.randomUUID();
      try {
        const order = await customerApi('/api/checkout/order','POST',{
          ...currentQuote,expectedTotal:currentQuote.total,requestKey:checkoutKey,
          updates:{sms:!!$('[name=updateSms]',form)?.checked}
        });
        const url = usablePaymentUrl(order.payment_url);
        if (url || order.status==='cod_confirmed') appliedOffer=undefined;
        if (url) location.assign(url);
        else if (order.status==='cod_confirmed' && isOrderId(order.id)) {
          bag = [];
          storeBag();
          checkoutKey = undefined;
          const receipt = confirmationPath+'/'+order.id;
          if (location.hash===receipt) await renderRoute();
          else location.hash = receipt;
        } else if (order.status==='cancelled') {
          checkoutKey = undefined;
          panelMessage('This payment link was cancelled. No payment was taken. You can try checkout again.');
          payment.disabled = false;
          address.disabled = false;
        } else openAccount('Check your order below before trying another payment.',{view:'orders'});
      } catch (error) {
        if (error.code==='payment_link_rejected') checkoutKey = undefined;
        if (active() && error.code && error.code!=='payment_link_rejected' && [400,404,409].includes(error.status)) {
          checkoutKey = undefined;
          address.disabled = false;
          await refreshQuote(error.message);
          return;
        }
        if (active()) {
          panelMessage(error.message);
          payment.disabled = false;
          address.disabled = false;
        }
      } finally {
        pendingPayment = false;
        controls.forEach(el=>el.disabled=false);
      }
    });
    await refreshQuote();
  } catch (error) {
    if (active()) panelBody.innerHTML = `<p>${safe(error.message)}</p>`;
  }
}

$('#open-account').addEventListener('click',() => openAccount('',{view:'home'}));
panel.addEventListener('close',()=>{
  if (panel.open) return;
  checkoutChoice = {};
  if (['#account','#checkout'].includes(location.hash)) {
    history.replaceState(null,'',location.pathname+location.search);
  }
});
panelBody.addEventListener('input',event=>{
  const form = openProfileForm();
  if (form && event.target.form===form && event.target.name==='mobile') updateMobileHint(form);
});
panelBody.addEventListener('submit',async event => {
  const form = event.target;
  const sendingCode = form.id==='send-customer-code' || form.id==='send-profile-sms';
  if (sendingCode || form.id==='verify-customer-code') {
    event.preventDefault();
    const profile = openProfileForm();
    if (profile && ['name','mobile'].some(key=>{
      const field = profile.elements.namedItem(key);
      return field.value!==field.defaultValue;
    })) {
      panelMessage('Save your profile changes before verifying.');
      return;
    }
    const button = $('button[type="submit"]',form);
    button.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      if (sendingCode) {
        const channel = form.dataset.intent==='history' ? (data.value.includes('@')?'email':'phone') : form.dataset.channel;
        const response = await customerApi('/api/auth/send','POST',{channel,intent:form.dataset.intent,value:data.value,
          profileKey:form.id==='send-profile-sms'?profile?.dataset.profileKey:undefined});
        if (!form.isConnected) return;
        verificationFlow = {challengeId:response.challengeId,channel,returnTo:form.dataset.return,intent:form.dataset.intent,
          entryMode:form.dataset.intent==='signin'?accountMode:'',view:accountView};
        form.outerHTML = `<form class="panel-form customer-form" id="verify-customer-code">
          <label>Verification code <input class="panel-input" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{4,8}" required></label>
          <p class="customer-status" data-code-status role="status"></p>
          <button class="button" type="submit">Verify code</button>
          <button class="item-button" type="button" data-account-action="restart-verification">Use a different number or email</button></form>`;
        panelMessage('');
        $('#verify-customer-code [data-code-status]').textContent = channel==='phone'?'Code sent by SMS.':'Code sent by email.';
        $('#verify-customer-code input')?.focus();
      } else {
        const flow = verificationFlow;
        if (!flow) throw new Error('Request a new verification code.');
        const verified = await customerApi('/api/auth/verify','POST',{challengeId:flow.challengeId,code:data.code,confirmHistory:flow.intent==='history'});
        if (flow !== verificationFlow || !form.isConnected) return;
        verificationFlow = undefined;
        if (flow.intent==='history') {
          const message = verified.history.orders || verified.history.addresses
            ? 'Verified. Your orders and saved addresses are up to date.'
            : 'This login has no confirmed orders or saved addresses.';
          await openAccount(message,{view:flow.view,expectSession:true,focusView:true});
        } else if (flow.returnTo==='/#checkout') {
          await openCheckout();
        } else if (flow.intent==='signin' && flow.returnTo==='/'+location.hash && /^#\/studio\/try-on\/\d+$/.test(location.hash)) {
          await renderRoute();
          await refreshAccountHeader();
        } else if (flow.returnTo.startsWith('/'+confirmationPath+'/') && flow.returnTo==='/'+location.hash) {
          await renderRoute();
        } else if (flow.intent==='signin' && verified.hasProfile) {
          await finishStorefrontSignIn(flow.entryMode==='register'?'You already have an account. You’re logged in.':'You’re logged in.');
        } else {
          const message = flow.channel==='phone' ? 'Mobile number verified.'
            : verified.contactOnly ? 'Email verified and saved to your profile.' : 'Email verified and saved.';
          await openAccount(flow.intent==='signin'?'':message,
            {entryMode:flow.entryMode,view:'profile',expectSession:true});
        }
      }
    } catch (error) {
      const codeStatus = $('[data-code-status]',form);
      if (codeStatus) codeStatus.textContent = error.message;
      else panelMessage(error.message);
      button.disabled = false;
      if (error.code==='profile_changed') await refreshVisibleAccount(true);
    }
    return;
  }
  if (!['customer-profile','customer-address'].includes(form.id)) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const button = $('button[type="submit"]',form);
  button.disabled = true;
  try {
    if (form.id==='customer-profile') {
      const currentAccount = accountRequest;
      if (form.dataset.profileKey) {
        const mobile = form.elements.namedItem('mobile');
        data.profileKey = form.dataset.profileKey;
        data.previousName = form.elements.namedItem('name').defaultValue;
        data.previousMobile = mobile.defaultValue.replace(/^\+/,'');
        data.verifiedMobile = mobile.readOnly;
        if (mobile.readOnly) delete data.mobile;
      }
      const saved = await customerApi('/api/account','PUT',data);
      // A different account panel may have opened while the save was in flight.
      if (currentAccount!==accountRequest || !form.isConnected) {
        await refreshAccountHeader().catch(()=>{});
        return;
      }
      const name = saved.name ?? data.name.trim();
      setAccountHeader(name);
      if (!panel.open || activePanel!=='account') return;
      if (form.dataset.newProfile!=='true') {
        $('.account-customer-name',panelBody).textContent = name;
        const field = form.elements.namedItem('name');
        if (field.value===data.name) field.value = name;
        field.defaultValue = name;
        if ('mobile' in data) syncMobile(form,saved.pending_mobile,false,form.dataset.otpReady==='true',data.mobile);
        button.disabled = false;
        panelMessage('Profile saved.');
      } else if (form.dataset.return==='/#checkout') await openCheckout();
      else await finishStorefrontSignIn('Account created.');
    } else {
      const id = form.dataset.addressId;
      const saved = await customerApi(id?'/api/addresses/'+id:'/api/addresses',id?'PUT':'POST',data);
      if (!form.isConnected || !panel.open) return;
      if (form.dataset.return==='/#checkout') {
        checkoutChoice.addressId = saved.id;
        checkoutKey = undefined;
        await openCheckout();
      } else await openAccount('Address saved.');
    }
  } catch (error) {
    if (!form.isConnected) return;
    panelMessage(error.message);
    button.disabled = false;
    if (error.code==='profile_changed') await refreshVisibleAccount(true);
  }
});

panelBody.addEventListener('click',async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {accountAction,addressEdit,addressDelete,orderRefresh,wishlistRemove,accountView:chosenView,loginChannel:chosenChannel,accountMode:chosenMode} = button.dataset;
  if (button.dataset.historyRemove) {
    if (!confirm('Unlink this history? The original orders and addresses will be kept.')) return;
    button.disabled = true;
    try {
      await customerApi('/api/account/history/'+encodeURIComponent(button.dataset.historyRemove),'DELETE');
      await openAccount('Login unlinked.',{view:'profile'});
    } catch (error) { panelMessage(error.message); button.disabled = false; }
    return;
  }
  if (chosenView) { verificationFlow = undefined; await openAccount('',{view:chosenView,focusView:true}); return; }
  if (wishlistRemove) {
    saved = saved.filter(handle => handle!==wishlistRemove);
    persist('sunshine-saved',saved);
    await openAccount('Removed from your wishlist.',{view:'wishlist',focusView:true});
    return;
  }
  if (chosenChannel || chosenMode) {
    const entry = button.closest('#customer-entry');
    if (!entry) return;
    if (chosenChannel) loginChannel = chosenChannel;
    if (chosenMode) accountMode = chosenMode;
    verificationFlow = undefined;
    renderGuest({otpReady:entry.dataset.ready==='true',googleReady:entry.dataset.googleReady==='true'},entry.dataset.return);
    $('#login-code-form input')?.focus();
    return;
  }
  if (button.id==='start-checkout') { checkoutChoice={}; checkoutKey=undefined; openCheckout(); return; }
  if (accountAction==='back-to-checkout') {
    if (checkoutChoice.addressId) await openCheckout();
    else openBag();
    return;
  }
  if (accountAction==='cart') { openBag(); return; }
  if (accountAction==='cancel') { openAccount(); return; }
  if (accountAction==='restart-verification') {
    const returnTo = verificationFlow?.returnTo;
    verificationFlow = undefined;
    if (activePanel==='checkout') openCheckout();
    else openAccount('',{returnTo});
    return;
  }
  if (accountAction==='signout') {
    try {
      await customerApi('/api/auth/signout','POST');
      appliedOffer=undefined;
      setAccountHeader();
      if(location.hash.startsWith('#/studio/try-on')){
        Portrait.clear();
        await renderRoute();
      }
      await openAccount('Signed out.',{view:'home'});
    } catch (error) { panelMessage(error.message); }
    return;
  }
  if (addressEdit) {
    const returnTo = activePanel==='checkout' ? '/#checkout' : undefined;
    openAccount('',{editId:addressEdit,returnTo});
    return;
  }
  if (addressDelete && confirm('Remove this saved address?')) {
    try {
      await customerApi('/api/addresses/'+addressDelete,'DELETE');
      await openAccount('Address removed.');
    } catch (error) { panelMessage(error.message); }
  }
  if (orderRefresh) {
    button.disabled = true;
    try {
      await customerApi('/api/orders/'+orderRefresh+'/refresh','POST');
      if (!button.isConnected || !panel.open) return;
      await openAccount('Payment status refreshed.',{view:'orders'});
    } catch (error) {
      if (!button.isConnected || !panel.open) return;
      if (activePanel==='checkout') await openAccount(error.message,{view:'orders'});
      else $('[data-order-message]',button.closest('.history-content')).textContent=error.message;
      button.disabled = false;
    }
  }
});

function restoreCustomerPanel() {
  const url = new URL(location.href);
  const googleResult = url.searchParams.get('google_signin');
  if (googleResult) {
    const messages = new Map([
      ['cancelled','Google sign-in was cancelled.'],
      ['existing','This email is already associated with Sunshine Sarees. Use your existing mobile or email sign-in.'],
      ['email','Google did not provide a verified email. Use mobile or email sign-in.'],
      ['retry','Google sign-in could not be completed. Try again or use a verification code.'],
      ['unavailable','Google sign-in is temporarily unavailable. Use mobile or email sign-in.']
    ]);
    url.searchParams.delete('google_signin');
    if (googleResult==='success' && url.hash==='#account') url.hash='';
    history.replaceState(null,'',url);
    // The callback marks a return, never the authentication state. Verify the cookie
    // before showing the customer's name. Never reopen the guest form on success.
    if (googleResult==='success') {
      refreshAccountHeader().then(session=>{
        if (session?.signedIn===false) notify('Sign-in did not persist. Open My account to try again.');
        else if (session?.signedIn && !session.name) openAccount('',{view:'profile',expectSession:true});
      }).catch(()=>notify('Open My account to check your sign-in.'));
      return true;
    }
    if (url.hash==='#checkout') openCheckout(messages.get(googleResult));
    else openAccount(messages.get(googleResult));
    return;
  }
  if (url.searchParams.has('payment_return')) {
    const id = url.searchParams.get('order') || url.searchParams.get('razorpay_payment_link_reference_id') || '';
    url.search = '';
    url.hash = confirmationPath+(isOrderId(id)?'/'+id:'');
    history.replaceState(null,'',url);
    renderRoute();
  } else if (url.hash.startsWith(confirmationPath)) {
    renderRoute();
  } else if (url.hash==='#account') {
    openAccount();
  } else if (url.hash==='#checkout') {
    openCheckout();
  }
}
if (!restoreCustomerPanel()) refreshAccountHeader().catch(()=>{});
window.addEventListener('pageshow',event => {
  if (!event.persisted) return;
  // The back-forward cache can restore the old Google form, including its open dialog.
  if (onHomepage() && panel.open && activePanel==='account' && $('#customer-entry')) panel.close();
  refreshVisibleAccount();
});
document.addEventListener('visibilitychange',()=>refreshVisibleAccount());
window.addEventListener('focus',()=>refreshVisibleAccount(true));
// An already-open profile can change on another device without a local event.
window.setInterval?.(()=>refreshVisibleAccount(true),15_000);
