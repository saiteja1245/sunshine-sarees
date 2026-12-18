'use strict';
function mountNotifications(host,info,preview=false) {
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=(path,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const glyphs={
    paid:'M2 5h20v14H2zM2 9h20M6 15h3m3 0h1',confirmed:'M4 7h16l1 14H3zM8 9V6a4 4 0 0 1 8 0v3M9 15l2 2 4-4',
    packed:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5v4',
    shipped:'M3 17H2V5h12v12H7M14 9h4l4 5v3h-2M14 17h2M7 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    out_for_delivery:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    delivered:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
    requested:'M9 4L3 10l6 6M3 10h12a5 5 0 0 1 0 10h-4',
    email:'M2 5h20v14H2zM2 6l10 7 10-7',sms:'M3 4h18v13H9l-6 4zM7 9h10M7 12h6',
    account:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4',
    arrow:'M9 6l6 6-6 6',refund_recorded:'M6 4h12M6 9h12M6 4h5a5 5 0 0 1 0 10H7l8 7'
  };
  const states={accepted:'Accepted',unknown:'Unconfirmed',failed:'Failed',pending:'Pending',sending:'Sending',off:'Off',skipped:'Skipped'};
  const orderSet=['confirmed','paid','packed','shipped','out_for_delivery','delivered'];
  const data=new Map(info.samples.map(x=>[x.event,x]));
  const recent=info.recent||[];
  let event='confirmed',channel='email';
  const buttons=(arr)=>arr.map(key=>`<button type="button" class="nt-event" data-event="${key}" aria-pressed="${key===event}">${icon(glyphs[key]||glyphs.requested)}<span>${esc(data.get(key).label)}${key==='delivered'?'<small>Includes review request</small>':''}${key==='confirmed'?'<small>Cash on delivery</small>':''}${key==='paid'?'<small>Online payment</small>':''}</span>${icon(glyphs.arrow,15)}</button>`).join('');
  const other=[...data.keys()].filter(k=>!orderSet.includes(k));
  const status=(key,value)=>`<div><span>${icon(glyphs[key],18)}${key==='email'?'Email':key==='sms'?'SMS':'My orders'}</span><strong>${esc(value)}</strong></div>`;
  host.className='nt';
  host.innerHTML=`<div class="nt-grid">
    <div class="nt-list">
      <h2>Order &amp; delivery</h2>${buttons(orderSet)}
      <details class="nt-returns"><summary>Returns &amp; refunds</summary>${buttons(other)}</details>
    </div>
    <label class="nt-pick">Order update<select aria-label="Order update">${[orderSet,other].map((list,i)=>`<optgroup label="${i?'Returns and refunds':'Order and delivery'}">${list.map(k=>`<option value="${k}" ${k===event?'selected':''}>${esc(data.get(k).label)}${k==='delivered'?' + review request':''}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="nt-view">
      <div class="nt-top"><div class="nt-tabs" role="group" aria-label="Preview channel">${[['email','Email'],['sms','SMS'],['account','My orders']].map(([k,label])=>`<button type="button" data-channel="${k}" aria-pressed="${k===channel}">${icon(glyphs[k],17)}${label}</button>`).join('')}</div><small>Sample order #A1B2C3D4</small><button type="button" data-expand aria-pressed="false">Full page</button></div>
      <div class="nt-paper" aria-live="polite"></div>
      <div class="nt-explain"></div>
    </div>
  </div>
  <section class="nt-setup"><h2>Channel setup</h2><div class="nt-state">
  ${status('account',preview?'Preview only':'Active')}
  ${status('email',!info.emailReady?'Sender required':info.channels.some(c=>c.email)?'Enabled':'Off')}
  ${status('sms',!info.smsTemplates?'Templates required':info.smsTemplates+' of '+data.size+' templates')}
  </div></section>
  ${preview?'':`<section class="nt-log"><h2>Recent activity</h2><p>Latest 100 updates · IST. Accepted means the provider accepted the message. Delivery is unconfirmed.</p>
     ${recent.length?'<div class="nt-log-list">'+recent.map(r=>`<div><span><strong>#${esc(r.ref.toUpperCase())} · ${esc(data.get(r.event)?.label)}</strong><small>${esc(new Date(r.created_at.replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}</small></span><span>Email · ${esc(states[r.email])}</span><span>SMS · ${esc(states[r.sms])}</span></div>`).join('')+'</div>':'<p>No order updates yet.</p>'}</section>`}`;
  const select=host.querySelector('select');
  function draw(){
    const m=data.get(event);
    host.querySelectorAll('[data-channel]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.channel===channel)));
    host.querySelectorAll('[data-event]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.event===event)));
    select.value=event;
    if(other.includes(event))host.querySelector('details').open=true;
    const panel=host.querySelector('.nt-paper');
    const expand=host.querySelector('[data-expand]');
    expand.hidden=channel!=='email';
    const wide=channel==='email' && expand.getAttribute('aria-pressed')==='true';
    host.classList.toggle('nt-wide',wide);
    expand.textContent=wide?'Exit full page':'Full page';
    const note=host.querySelector('.nt-explain');
    const ready=info.channels.find(c=>c.event===event);
    const status=channel==='account'?'Shown under My orders → Track order.':channel==='sms'?'Sample wording. The approved SMS template determines the final text.':'Sample order only. Customers sign in to open their order link.';
    const enabledText=channel==='email'?' Sent automatically for new orders with a verified email address.':' Available for opted-in orders.';
    note.textContent=status+(channel==='account'||preview?'':ready?.[channel]?enabledText:' Sending is off for this update.');
    if(channel==='email'){
      // Email HTML comes exclusively from the fixed, escaped sample in the owner API.
      panel.innerHTML=`<div class="nt-letter"><div class="nt-subject"><span>Subject</span> ${esc(m.subject)}</div>${m.html}</div>`;
    }else if(channel==='sms'){
      panel.innerHTML=`<div class="nt-phone"><div class="nt-sender"><span>SS</span>Sunshine Sarees</div><div class="nt-time">Today · 10:30 AM</div><div class="nt-bubble">${esc(m.sms.split('https:')[0])}<button type="button" data-history>${esc(m.sms.slice(m.sms.indexOf('https:')))}</button></div></div>`;
    }else{
      const steps=orderSet.slice(1);
      const end=steps.indexOf(event);
      const earlier=event==='confirmed'?[]:steps.slice(0,end<0?5:end);
      if(other.includes(event)&&event!=='requested')earlier.push('requested');
      if(['received','exchanged','refund_recorded'].includes(event))earlier.push('approved');
      if(['exchanged','refund_recorded'].includes(event))earlier.push('received');
      panel.innerHTML=`<div class="nt-account"><small>MY ORDERS &nbsp; / &nbsp; #A1B2C3D4</small><h2>${esc(m.label)}</h2><p>${esc(m.line)} ${esc(m.detail)}</p>${m.review?'<p class="nt-review">How did you like your purchase?<br><strong>Review your sarees</strong></p>':''}<div class="nt-steps">${[event,...earlier.reverse()].map(k=>`<span>${esc(data.get(k).label)}</span>`).join('')}</div></div>`;
    }
  }
  select.onchange=()=>{event=select.value;draw();};
  host.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-expand'))button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
    else if(button.dataset.event) event=button.dataset.event;
    else if(button.dataset.channel) channel=button.dataset.channel;
    else if(button.hasAttribute('data-history'))channel='account';
    else return;
    draw();
    if(button.hasAttribute('data-history')){
      const account=host.querySelector('[data-channel=account]');
      account.focus({preventScroll:true});
      account.scrollIntoView({block:'nearest'});
    }
  };
  draw();
}
