'use strict';

const orderMoney = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const statusNames = {creating:'Preparing payment',pending:'Awaiting payment',paid:'Paid',cod_confirmed:'Confirmed · Cash on delivery',expired:'Payment expired',cancelled:'Cancelled'};
const confirmationPath = '#/order-confirmation';
const isOrderId = id => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
let accountRequest = 0;
let accountHeaderRequest = 0;
let checkoutRequest = 0;
let checkoutKey;
let pendingPayment = false;
let verificationFlow;
let accountMode = read('sunshine-account-registered',false) ? 'login' : 'register';
let loginChannel = 'phone';
let accountView = 'home';
let promptedOnHomepage = false;
const accountViews = {addresses:'Saved addresses',orders:'Orders',wishlist:'Wishlist',profile:'Profile'};
const homepagePromptKey = 'sunshine-homepage-account-prompt';

async function customerApi(path,method='GET',data) {
  const accountRead = method==='GET' && (path==='/api/account' || path==='/api/account/session');
  const controller = accountRead ? new AbortController() : null;
  const timeout = controller ? setTimeout(()=>controller.abort(),15_000) : undefined;
  let response;
  let result;
  try {
    response = await fetch(path,{
      method,credentials:'same-origin',cache:'no-store',signal:controller?.signal,
      headers:data?{'Content-Type':'application/json'}:undefined,
      body:data?JSON.stringify(data):undefined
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
  const label = $('#account-name');
  label.textContent = name.split(/\s+/)[0];
  label.hidden = !label.textContent;
  $('#open-account').setAttribute('aria-label',name?'My account for '+name:'Customer account');
}

async function refreshAccountHeader() {
  const request = ++accountHeaderRequest;
  const session = await customerApi('/api/account/session');
  if (request!==accountHeaderRequest) return null;
  setAccountHeader(session.name);
  if (session.signedIn && onHomepage() && panel.open && activePanel==='account' && $('#customer-entry')) panel.close();
  return session;
}

function onHomepage() {
  return !location.hash || location.hash==='#/';
}

function homepagePromptShown() {
  if (promptedOnHomepage) return true;
  try { return sessionStorage.getItem(homepagePromptKey)==='1'; }
  catch { return false; }
}

function rememberHomepagePrompt() {
  promptedOnHomepage = true;
  try { sessionStorage.setItem(homepagePromptKey,'1'); } catch { /* Keep the dismissal for this page. */ }
}

async function showHomepageAccountPrompt() {
  if (!onHomepage() || homepageEntranceInProgress()) return;
  const session = await refreshAccountHeader().catch(()=>null);
  if (session?.signedIn===false && (session.otpReady || session.googleReady) && onHomepage() && !homepageEntranceInProgress() && !panel.open && !homepagePromptShown()) {
    rememberHomepagePrompt();
    openPanel('account',accountMode==='register'?'Create account':'Log in',guestAccount(session));
  }
}

function homepageEntranceInProgress() {
  const classes = document.documentElement.classList;
  return classes.contains('entrance-home') || classes.contains('entrance-revealing');
}

async function finishStorefrontSignIn(message) {
  const session = await customerApi('/api/account/session');
  if (!session.signedIn) throw new Error('This browser couldn’t keep you signed in. Request a new code to try again.');
  setAccountHeader(session.name);
  rememberHomepagePrompt();
  persist('sunshine-account-registered',true);
  accountMode = 'login';
  if (location.hash) history.pushState(null,'',location.pathname+location.search);
  await renderRoute({enterHome:true});
  notify(message);
}

function panelMessage(message) {
  const status = $('#customer-status');
  if (status) status.textContent = message;
}

function codeForm(channel,returnTo,{intent='link',ready=true}={}) {
  const phone = channel==='phone';
  return `<form id="send-customer-code" class="panel-form customer-form" data-channel="${channel}" data-intent="${intent}" data-return="${safe(returnTo)}">
    <label>${phone?'Mobile number':'Email address'}
      <input class="panel-input" name="value" type="${phone?'tel':'email'}" autocomplete="${phone?'tel':'email'}"
        ${phone?'placeholder="+91 98765 43210" maxlength="32"':'placeholder="you@example.com" maxlength="254"'} required>
    </label>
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
  if (activePanel==='account' && (onHomepage() || location.hash==='#account')) rememberHomepagePrompt();
  panelBody.innerHTML = guestAccount(account,returnTo,message);
}

function namesForm(account,returnTo='') {
  return `<form class="panel-form customer-form" id="customer-profile" data-new-profile="${!account.profile}" data-return="${safe(returnTo)}">
    ${account.profile?.email || account.email ? `<label>Email <input class="panel-input" value="${safe(account.profile?.email || account.email)}" readonly></label>`:''}
    ${account.profile?.email_contact_only?'<p class="note">This email is saved for your orders. Use your mobile number to sign in to this account.</p>':''}
    ${account.phone ? `<label>Mobile number <input class="panel-input" value="+${safe(account.phone)}" readonly></label>`:''}
    <label>Full name <input class="panel-input" name="name" autocomplete="name" maxlength="100" value="${safe(account.profile?.name || '')}" required></label>
    ${account.profile?'':'<p>Your name and verified contact details are saved when you create your account.</p>'}
    <button class="button" type="submit">${account.profile?'Save profile':'Create store account'}</button>
  </form>`;
}

function addressForm(address={}) {
  const input = (label,field,auto,max,required=true,attrs='') =>
    `<label>${label}<input class="panel-input" name="${field}" autocomplete="${auto}" maxlength="${max}" value="${safe(address[field] || '')}" ${required?'required':''} ${attrs}></label>`;
  return `<form class="panel-form customer-form" id="customer-address" data-address-id="${safe(address.id || '')}">
    ${input('Recipient name','name','shipping name',100)}
    ${input('Phone','phone','shipping tel',25,true,'type="tel"')}
    ${input('Address line 1','line1','shipping address-line1',160)}
    ${input('Address line 2 (optional)','line2','shipping address-line2',160,false)}
    ${input('City','city','shipping address-level2',80)}
    ${input('State or union territory','region','shipping address-level1',80)}
    ${input('PIN code','postal_code','shipping postal-code',6,true,'pattern="[1-9][0-9]{5}" inputmode="numeric"')}
    <p>India</p>
    <div class="customer-actions"><button class="button" type="submit">Save address</button><button class="item-button" type="button" data-account-action="cancel">Cancel</button></div>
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

function orderList(orders) {
  return orders.length ? orders.map(order => {
    const date = new Date(order.created_at.replace(' ','T')+'Z');
    const pay = usablePaymentUrl(order.payment_url);
    const awaiting = ['creating','pending'].includes(order.status);
    return `<article class="customer-record"><h3>Order ${safe(order.id.slice(0,8).toUpperCase())}</h3>
      <p>${safe(date.toLocaleDateString('en-IN',{dateStyle:'medium'}))} · ${orderMoney.format(order.total/100)} · ${safe(statusNames[order.status] || order.status)}</p>
      ${order.items?.length?orderedItems(order.items):''}
      ${order.delivery?`<details><summary>Delivery address</summary><p>${safe(addressLabel(order.delivery))}</p></details>`:''}
      ${['paid','cod_confirmed'].includes(order.status)?`<div class="customer-actions order-confirmation-actions">
        <a class="item-button" href="${confirmationPath}/${safe(order.id)}">View confirmation</a>${invoiceButton(order.id)}</div>`:''}
      ${awaiting?`<div class="customer-actions">${pay?`<a class="item-button" href="${safe(pay)}">Resume payment</a>`:''}<button class="item-button" type="button" data-order-refresh="${safe(order.id)}">Refresh payment</button></div>`:''}
    </article>`;
  }).join(''):'<p>You have no orders yet.</p>';
}

function confirmationDetails(order) {
  const paid = order.status==='paid';
  return `<div class="confirmation-summary">
    <section>
      <h2>Order summary</h2>
      ${orderedItems(order.items,true)}
      <dl>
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
      show(safe(title),`<p class="confirmation-status" role="status">${safe(message)}</p>
        <p class="confirmation-reference">Order ${safe(order.id.slice(0,8).toUpperCase())}</p>
        ${confirmationDetails(order)}`,{confirmed,actions});
      linkOrderedItems(route);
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
      import('/order-receipt.js?v=2')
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
  const selected = editId==='new' ? {} : addresses.find(entry => entry.id===editId);
  if (selected) return `<section><h3>${editId==='new'?'Add a delivery address':'Edit delivery address'}</h3>${addressForm(selected)}</section>`;
  return `<section class="address-book">
    <h3>Delivery addresses</h3>
    ${addresses.length ? addresses.map(entry=>`<article class="address-card">
      <h4>${safe(entry.name)}</h4>
      <p>${safe([entry.line1,entry.line2,entry.city,entry.region,entry.postal_code].filter(Boolean).join(', '))}</p>
      <p>${safe(entry.phone)}</p>
      <div class="customer-actions">
        <button type="button" class="item-button" data-address-edit="${safe(entry.id)}">Edit</button>
        <button type="button" class="item-button" data-address-delete="${safe(entry.id)}">Remove</button>
      </div>
    </article>`).join('') : '<p>No saved addresses yet.</p>'}
    <button type="button" class="button" data-address-edit="new">Add a delivery address</button>
  </section>`;
}

function accountSection(account,editId,wishlist) {
  if (accountView==='addresses') return addressBook(account.addresses,editId);
  if (accountView==='orders') return `<section><h3>Order history</h3>${orderList(account.orders)}</section>`;
  if (accountView==='wishlist') return `<section><h3>Wishlist</h3>${wishlist}</section>`;
  return `<section><h3>Contact details</h3>${namesForm(account)}</section>
    ${account.otpReady && !account.phone ? `<section><h3>Verify your mobile number</h3>${codeForm('phone','/#account')}</section>`:''}
    ${account.otpReady && !account.profile.email_verified ? `<section><h3>Verify your email</h3>${codeForm('email','/#account')}</section>`:''}`;
}

async function openAccount(message='',{editId='',view,entryMode='',focusView=false,expectSession=false,returnTo}={}) {
  const sequence = ++accountRequest;
  if (editId) accountView = 'addresses';
  else if (view) accountView = view;
  openPanel('account','My account','<p role="status">Loading account…</p>');
  const active = () => sequence===accountRequest && activePanel==='account' && panel.open;
  try {
    const account = await customerApi('/api/account');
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
    panelBody.innerHTML = `<div class="customer-stack" id="signed-in-account">
      ${account.profile ? `<h3 class="account-customer-name">${safe(account.profile.name)}</h3>` : ''}
      <p id="customer-status" class="customer-status" role="status">${safe(message)}</p>
      ${account.profile ? (menu ? `<ul class="account-menu" aria-label="Account sections">${Object.entries(accountViews).map(([key,label]) =>
        `<li><button type="button" data-account-view="${key}">${label}<span aria-hidden="true">›</span></button></li>`).join('')}</ul>`
        : `<div><button type="button" class="item-button" data-account-view="home">Back to account</button></div>${accountSection(account,editId,wishlist)}`)
        : `<section><h3>Finish setting up your account</h3>${namesForm(account,returnTo)}</section>`}
      <div class="customer-actions"><button class="item-button" type="button" data-account-action="signout">Sign out</button></div>
    </div>`;
    if (accountView==='orders') linkOrderedItems(panelBody);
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
      panelBody.innerHTML = '<p>Online payments are not available yet.</p><button class="item-button" type="button" data-account-action="cart">Back to cart</button>';
      return;
    }
    const account = await customerApi('/api/account');
    if (!active()) return;
    setAccountHeader(account.profile?.name);
    if (!account.signedIn) {
      renderGuest(account,'/#checkout',message);
      return;
    }
    if (!account.profile || !account.addresses.length) {
      await openAccount('Save a delivery address to check out.',{editId:account.profile?'new':'',view:'profile',returnTo:'/#checkout'});
      return;
    }
    if (!bag.length) { openBag(); return; }
    const waiting = account.orders.find(order => ['creating','pending'].includes(order.status));
    if (waiting) {
      panelBody.innerHTML = `<p>An order is already awaiting payment.</p>${orderList([waiting])}`;
      return;
    }
    const lines = bag.map(row => ({productId:row.productId,variantIndex:row.variantIndex,quantity:row.qty}));
    const checkoutNotice = status.mode==='test' ? '<p class="note">Test checkout. Use Razorpay test payment details only.</p>'
      : status.accountConfirmation ? '<p class="note">See payment and order confirmations in My account.</p>' : '';
    panelBody.innerHTML = `<form class="panel-form customer-form" id="checkout-form">
      ${checkoutNotice}
      <label for="delivery-address">Delivery address</label><select class="panel-input" id="delivery-address">
        ${account.addresses.map(address=>`<option value="${safe(address.id)}">${safe(addressLabel(address))}</option>`).join('')}
      </select>
      <button class="item-button" type="button" data-address-edit="new">Add another address</button>
      <fieldset class="payment-methods"><legend>Payment method</legend>
        ${status.online ? '<label><input type="radio" name="method" value="online" checked> Online payment</label>' : ''}
        ${status.cod ? `<label><input type="radio" name="method" value="cod" ${status.online?'':'checked'}> Cash on delivery</label>` : ''}
      </fieldset>
      <div id="checkout-total"></div><p id="customer-status" role="status"></p>
      <button class="button" id="pay-order" type="submit" disabled>Continue to Razorpay</button>
    </form>`;
    const form = $('#checkout-form');
    const address = $('#delivery-address');
    const payment = $('#pay-order');
    let currentQuote;
    let revision = 0;
    async function refreshQuote() {
      const ticket = ++revision;
      payment.disabled = true;
      currentQuote = undefined;
      $('#checkout-total').textContent = '';
      panelMessage('Checking your cart…');
      const addressId = address.value;
      const method = new FormData(form).get('method');
      payment.textContent = method==='cod' ? 'Place cash-on-delivery order' : 'Continue to Razorpay';
      try {
        const data = await customerApi('/api/checkout/quote','POST',{addressId,items:lines,method});
        if (!active() || ticket!==revision) return;
        currentQuote = {...data,addressId,items:lines,method};
        $('#checkout-total').innerHTML = `<div class="customer-totals">
          <p><span>Items</span><span>${orderMoney.format(data.subtotal/100)}</span></p>
          <p><span>Delivery</span><span>${orderMoney.format(data.shipping/100)}</span></p>
          <p><strong>Total</strong><strong>${orderMoney.format(data.total/100)}</strong></p></div>`;
        payment.disabled = false;
        panelMessage('');
      } catch (error) {
        if (active() && ticket===revision) panelMessage(error.message);
      }
    }
    form.addEventListener('change',event => {
      if (event.target===address || event.target.name==='method') {
        checkoutKey = undefined;
        refreshQuote();
      }
    });
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (!currentQuote || pendingPayment) return;
      pendingPayment = true;
      payment.disabled = true;
      address.disabled = true;
      checkoutKey ||= crypto.randomUUID();
      try {
        const order = await customerApi('/api/checkout/order','POST',{
          ...currentQuote,expectedTotal:currentQuote.total,requestKey:checkoutKey
        });
        const url = usablePaymentUrl(order.payment_url);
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
        if (active()) {
          panelMessage(error.message);
          payment.disabled = false;
          address.disabled = false;
        }
      } finally { pendingPayment = false; }
    });
    await refreshQuote();
  } catch (error) {
    if (active()) panelBody.innerHTML = `<p>${safe(error.message)}</p>`;
  }
}

$('#open-account').addEventListener('click',() => openAccount('',{view:'home'}));
panel.addEventListener('close',()=>{
  if (!panel.open && activePanel==='account' && location.hash==='#account') {
    history.replaceState(null,'',location.pathname+location.search);
  }
});
panelBody.addEventListener('submit',async event => {
  const form = event.target;
  if (form.id==='send-customer-code' || form.id==='verify-customer-code') {
    event.preventDefault();
    const button = $('button[type="submit"]',form);
    button.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      if (form.id==='send-customer-code') {
        const channel = form.dataset.channel;
        const response = await customerApi('/api/auth/send','POST',{channel,intent:form.dataset.intent,value:data.value});
        if (!form.isConnected) return;
        verificationFlow = {challengeId:response.challengeId,channel,returnTo:form.dataset.return,intent:form.dataset.intent,
          entryMode:form.dataset.intent==='signin'?accountMode:''};
        form.outerHTML = `<form class="panel-form customer-form" id="verify-customer-code">
          <label>Verification code <input class="panel-input" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{4,8}" required></label>
          <p class="customer-status" data-code-status role="status"></p>
          <button class="button" type="submit">Verify code</button>
          <button class="item-button" type="button" data-account-action="restart-verification">Use a different number or email</button></form>`;
        panelMessage('');
        $('[data-code-status]').textContent = 'Verification code sent.';
        $('#verify-customer-code input')?.focus();
      } else {
        const flow = verificationFlow;
        if (!flow) throw new Error('Request a new verification code.');
        const verified = await customerApi('/api/auth/verify','POST',{challengeId:flow.challengeId,code:data.code});
        verificationFlow = undefined;
        if (flow.returnTo==='/#checkout') {
          await openCheckout();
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
      await customerApi('/api/account','PUT',data);
      const created = form.dataset.newProfile==='true';
      if (!created) await openAccount('Profile saved.',{view:'profile',expectSession:true});
      else if (form.dataset.return==='/#checkout') await openCheckout();
      else await finishStorefrontSignIn('Account created.');
    } else {
      const id = form.dataset.addressId;
      await customerApi(id?'/api/addresses/'+id:'/api/addresses',id?'PUT':'POST',data);
      await openAccount('Address saved.');
    }
  } catch (error) {
    panelMessage(error.message);
    button.disabled = false;
  }
});

panelBody.addEventListener('click',async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {accountAction,addressEdit,addressDelete,orderRefresh,wishlistRemove,accountView:chosenView,loginChannel:chosenChannel,accountMode:chosenMode} = button.dataset;
  if (chosenView) { await openAccount('',{view:chosenView,focusView:true}); return; }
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
  if (button.id==='start-checkout') { checkoutKey=undefined; openCheckout(); return; }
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
      setAccountHeader();
      await openAccount('Signed out.',{view:'home'});
    } catch (error) { panelMessage(error.message); }
    return;
  }
  if (addressEdit) { openAccount('',{editId:addressEdit}); return; }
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
      await openAccount('Payment status refreshed.',{view:'orders'});
    } catch (error) {
      if (activePanel==='checkout') await openAccount(error.message,{view:'orders'});
      else panelMessage(error.message);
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
    history.replaceState(null,'',url);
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
restoreCustomerPanel();
if (onHomepage() && !homepageEntranceInProgress()) showHomepageAccountPrompt();
else refreshAccountHeader().catch(()=>{});
document.addEventListener('storefront-intro-finished',showHomepageAccountPrompt);
window.addEventListener('hashchange',showHomepageAccountPrompt);
window.addEventListener('pageshow',event => {
  if (event.persisted) refreshAccountHeader().catch(()=>{});
});
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden && onHomepage() && panel.open && activePanel==='account' && $('#customer-entry')) {
    refreshAccountHeader().catch(()=>{});
  }
});
