'use strict';
const statusText = document.querySelector('#check-status');
const create = document.querySelector('#create-check');
const refresh = document.querySelector('#refresh-check');
const payment = document.querySelector('#razorpay-check');
const tokenPattern = /^[0-9a-f]{48}$/;
let token = location.hash.slice(1);
let checkStatus;
try {
  if (tokenPattern.test(token)) {
    sessionStorage.setItem('sunshine-payment-check',token);
    history.replaceState(null,'',location.pathname);
  } else {
    token = sessionStorage.getItem('sunshine-payment-check') || '';
  }
} catch { /* The original link can still be used when browser storage is blocked. */ }
const messages = {
  available:'The test is ready. Total ₹1.',
  creating:'Waiting for the Razorpay payment link. Refresh its status shortly.',
  ready:'Open Razorpay to pay ₹1. Then return here and refresh to check the signed payment confirmation.',
  paid:'₹1 payment verified. Sunshine Sarees received the signed confirmation from Razorpay.',
  expired:'The ₹1 payment link has expired.',
  cancelled:'The ₹1 payment link was cancelled.',
  failed:'Razorpay could not create this payment. Review your live API key and any IP restrictions before retrying.',
  configuration_required:'The test needs a live Razorpay key and a webhook secret in the site settings.'
};

async function update(method='GET') {
  create.disabled = true;
  refresh.disabled = true;
  if (!tokenPattern.test(token)) {
    statusText.textContent = 'Open the private Sunshine Sarees payment-check link to continue.';
    return;
  }
  try {
    const result = await fetch('/api/payment-check',{
      method,cache:'no-store',headers:{Authorization:'Bearer '+token}
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || 'The payment check is temporarily unavailable.');
    checkStatus = data.status;
    statusText.textContent = messages[data.status] || 'The payment check is temporarily unavailable.';
    if (data.status==='failed' && data.provider_status) {
      statusText.textContent += ' Razorpay response: '+data.provider_status+'.';
    }
    create.textContent = data.status==='failed'?'Retry ₹1 payment link':'Create ₹1 payment';
    create.hidden = !['available','failed'].includes(data.status);
    refresh.hidden = !['creating','ready','configuration_required'].includes(data.status);
    payment.hidden = !data.payment_url;
    if (data.payment_url) payment.href = data.payment_url;
    else payment.removeAttribute('href');
  } catch (error) {
    statusText.textContent = error.message;
    refresh.hidden = false;
  } finally {
    create.disabled = false;
    refresh.disabled = false;
  }
}
create.addEventListener('click',()=>update('POST'));
refresh.addEventListener('click',()=>update(checkStatus==='creating'?'POST':'GET'));
update();
