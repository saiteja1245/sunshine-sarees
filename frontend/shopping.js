'use strict';

// This script is deferred before store.js. DOM helpers are shared with the store.
const Shopping=(()=>{
  const list=key=>{
    try {
      const value=JSON.parse(localStorage.getItem('sunshine-'+key));
      if (Array.isArray(value)) return [...new Set(value.filter(id=>typeof id==='string' && /^\d+$/.test(id)))];
    } catch {}
    return [];
  };
  let compare=list('compare').slice(0,3), historyIds=list('recent').slice(0,12);
  const allSarees='#/collections/all-sarees-view-our-collection-of-finest-handloom-sarees-from-india';
  const dateText=day=>new Date(day+'T00:00:00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
  const period=dates=>dates.map(dateText).join(' – ');
  function compareControl(id,item) {
    if (item[6]!=='Saree') return '';
    const added=compare.includes(id);
    return `<button class="ss-compare" type="button" data-compare="${safe(id)}" aria-pressed="${added}" aria-label="Compare ${safe(item[1])}">${added?'Selected':'Compare'}</button>`;
  }
  function shortcuts(){
    return `<nav class="ss-links" aria-label="Your shopping"><a href="#/recent">Recently viewed</a></nav>`;
  }
  function syncCompare(){
    $$('[data-compare]').forEach(b=>{
      const active=compare.includes(b.dataset.compare);
      b.textContent=active?'Selected':'Compare';
      b.setAttribute('aria-pressed',String(active));
    });
    const tray=$('#ss-tray');
    if (!tray) return;
    tray.hidden=!compare.length;
    if (!tray.hidden) tray.innerHTML=`<span role="status">${compare.length} of 3 selected</span>
      <a href="#/compare">Compare sarees</a><button type="button" data-clear-compare aria-label="Clear comparison">×</button>`;
  }
  function changeCompare(id) {
    if (!id) compare=[];
    else if (compare.includes(id)) compare=compare.filter(x=>x!==id);
    else if (compare.length<3) compare.push(id);
    else return notify('Remove a saree to compare another one.');
    persist('sunshine-compare',compare);
    syncCompare();
    if (location.hash==='#/compare') renderRoute();
  }
  function recent(id,all) {
    historyIds=[id,...historyIds.filter(x=>x!==id && all[x])].slice(0,12);
    persist('sunshine-recent',historyIds);
    const previous=historyIds.slice(1,5);
    if (!previous.length) return '';
    return `<section class="ss-recent"><div class="ss-head"><h2>Recently viewed</h2><a href="#/recent">View all</a></div>
      <div class="products">${previous.map(i=>card(i,all[i],true)).join('')}</div></section>`;
  }
  async function collection(mode,token) {
    const all=await json('/data/products.json');
    if (token!==routes) return;
    const comparing=mode==='compare';
    const ids=(comparing?compare:historyIds).filter(id=>all[id]&&(!comparing||all[id][6]==='Saree'));
    if (comparing && ids.length!==compare.length) {compare=ids;persist('sunshine-compare',ids);}
    syncCompare();
    const title=comparing?'Compare sarees':'Recently viewed';
    document.title=title+' | Sunshine Sarees';
    const head=`<div class="ss-head"><h1>${title}</h1>${ids.length?`<button data-clear-${mode}>Clear all</button>`:''}</div>`;
    const browse=`<a class="item-button" href="${allSarees}">Browse sarees</a>`;
    let content;
    if (!ids.length) content=`<p>${comparing?'Select Compare on up to three saree product pages to see their details side by side.':'Products you open will appear here on this device.'}</p>${browse}`;
    else if (!comparing) content=`<div class="products">${ids.map(id=>card(id,all[id],true)).join('')}</div>`;
    else {
      const facts=await Promise.all(ids.map(async id=>(await json('/data/details/'+all[id][7]+'.json'))[id]?.facts||{}));
      if (token!==routes) return;
      const labels=['Fabric','Colour','Weight','Technique','Craft','Weaving Cluster','Length','Width','Blouse Piece','Occasion'];
      const cells=ids.map((id,i)=>{
        const p=all[id];
        return `<article class="ss-choice"><button data-compare-remove="${id}" aria-label="Remove ${safe(p[1])}">Remove</button>
          <a href="#/products/${safe(p[0])}">${photo(productImages(p[5])[0],p[1],570)}<h3>${safe(p[1])}</h3></a>
          <strong>${catalogPrice(p[2])}</strong><small>${p[4]&&p[2]>0?'In stock':'Unavailable'}</small></article>`;
      }).join('');
      content=`<div class="ss-table" style="--choices:${ids.length}">${cells}
        ${labels.map(k=>`<h3>${k}</h3>${facts.map(f=>`<p>${safe(f[k] || 'Not listed')}</p>`).join('')}`).join('')}</div>
        ${ids.length<3?browse:''}`;
    }
    route.innerHTML=`<section class="route-inner ss-selection">${head}${content}</section>`;
  }
  function productTools(id,item) {
    return `<div class="ss-tools"><div id="ss-watch"></div>
      <div class="ss-links">${item[6]==='Saree'?`<a class="ss-try" href="#/studio/try-on/${safe(id)}">Virtual try-on</a>`:''}${compareControl(id,item)}<button data-go-reviews>Customer reviews</button></div>
      ${item[6]==='Saree'?'<aside id="ss-tray" aria-label="Compare sarees" hidden></aside>':''}
      <form id="ss-pin"><label for="ss-pincode">Check delivery</label>
        <div class="ss-line"><input id="ss-pincode" aria-label="Delivery PIN code" placeholder="6-digit PIN code" inputmode="numeric" autocomplete="postal-code" required maxlength="6" pattern="[1-9][0-9]{5}"><button>Check</button></div>
        <p role="status">Enter your PIN for estimated dates and payment options.</p></form></div>`;
  }
  function option(id,index,unavailable,price) {
    syncCompare();
    $('#ss-watch').innerHTML=unavailable?`<button type="button" class="item-button" data-watch-id="${id}" data-option="${index}">Notify me when available</button><p role="status">Alerts appear in My account.</p>`:'';
    const form=$('#ss-pin');
    form.dataset.amount=String(Math.round(price*100));
    if (form.dataset.checked) form.requestSubmit();
  }
  let pinCheck=0;
  async function delivery(form) {
    const pin=$('input',form).value.trim(),out=$('[role=status]',form);
    const marker=String(++pinCheck);form.dataset.checked=marker;
    out.textContent='Checking delivery…';
    try {
      const result=await customerApi('/api/shop/delivery','POST',{pin,amount:Number(form.dataset.amount)});
      if (form.dataset.checked!==marker || $('input',form).value.trim()!==pin) return;
      out.textContent=result.available?
        `Estimated ${period(result.dates)} if ordered today · ${money.format(result.shipping/100)} delivery. Cash on delivery ${result.cod?'available':'unavailable'} for this item.`:
        'Delivery is unavailable for this PIN code.';
    } catch(e) {if (form.dataset.checked===marker) out.textContent=e.message;}
  }
  let stockRequest=0;
  function resetNotice(){
    stockRequest++;
    $('#open-account')?.removeAttribute('data-restocked');
  }
  async function stockNotice(){
    const ticket=++stockRequest;
    try {
      const {watches}=await customerApi('/api/shop/stock');
      if (stockRequest!==ticket) return;
      const available=watches.filter(w=>w.ready);
      $('#open-account').toggleAttribute('data-restocked',Boolean(available.length));
      if (available.length) {
        const key='sunshine-available';
        const signature=available.map(w=>w.product_id+':'+w.variant_index).sort().join('|');
        if (sessionStorage.getItem(key)!==signature) {
          notify('Back in stock! See Stock alerts in My account.');
          sessionStorage.setItem(key,signature);
        }
      } else sessionStorage.removeItem('sunshine-available');
    } catch {}
  }
  async function watch(button) {
    button.disabled=true;
    const remove=button.hasAttribute('data-remove-watch');
    const msg=$('[role=status]',button.parentElement);
    try {
      await customerApi('/api/shop/stock',remove?'DELETE':'POST',{productId:button.dataset.watchId,variantIndex:Number(button.dataset.option)});
      if (remove) {
        if (button.closest('#stock-list')) await listStock();
        else {
          msg.textContent='Stock alert cancelled.';
          button.textContent='Notify me when available';
          button.removeAttribute('data-remove-watch');
        }
        stockNotice();
        return;
      }
      msg.textContent='Alert saved. Check Stock alerts in My account when you return.';
      button.textContent='Cancel alert';button.setAttribute('data-remove-watch','');
    } catch(error) {
      if (error.status===401) openAccount('Sign in, then select Notify me on this item.');
      else msg.textContent=error.message;
    } finally {button.disabled=false;}
  }
  async function listStock() {
    const root=$('#stock-list');
    if (!root) return;
    try {
      const [{watches},all]=await Promise.all([customerApi('/api/shop/stock'),json('/data/products.json')]);
      root.innerHTML=watches.map(w=>{
        const p=all[w.product_id];
        return `<article class="ss-watch-row"><strong>${w.ready?'Back in stock':'Waiting for stock'}</strong>
          ${p?`<a href="#/products/${safe(p[0])}">${safe(p[1])}</a>`:'Product unavailable'} ${safe(w.variant_name)}
          <button class="item-button" data-watch-id="${safe(w.product_id)}" data-option="${w.variant_index}" data-remove-watch>Remove alert</button><p role="status"></p></article>`;
      }).join('')||'<p>No alerts yet. Choose Notify me on an unavailable item to track it here.</p>';
    } catch(e) {root.textContent=e.message;}
  }

  function track(id) {
    return `<details class="ss-tracking" data-tracking="${safe(id)}"><summary>Track order</summary><div role="status"></div></details>`;
  }
  const steps={confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',out_for_delivery:'Out for delivery',delivered:'Delivered'};
  async function loadTracking(details) {
    const root=$('div',details);
    root.textContent='Getting shipment details…';
    try {
      const result=await customerApi('/api/shop/tracking/'+details.dataset.tracking);
      const stage=Object.keys(steps).indexOf(result.stage);
      const progress=Object.values(steps).map((s,i)=>`<li ${i===stage?'aria-current="step"':''} class="${i<=stage?'done':''}">${s}</li>`).join('');
      const late=result.dates[1]<new Date(Date.now()+19800000).toISOString().slice(0,10);
      const updated=result.updated_at?new Date(result.updated_at.replace(' ','T')+'Z').toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}):'';
      root.innerHTML=`<ol>${progress}</ol><p>${stage===4?'Delivered':late?'Awaiting an updated delivery date':'Estimated delivery · '+period(result.dates)}</p>
        <p>${safe([result.carrier,result.tracking_number].filter(Boolean).join(' · '))}</p>
        <small>${updated?'Last updated '+safe(updated):'Tracking details will appear once the store updates your order.'}</small>
        ${(result.history||[]).length?'<div class="ss-updates"><strong>Order updates</strong>'+result.history.map(row=>{
          const at=new Date(row.at.replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});
          const label=row.kind && !['exchanged','refund_recorded'].includes(row.event)?row.kind+' · '+row.title:row.title;
          return '<p><span>'+safe(label)+(row.refund?' · '+safe(new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(row.refund/100)):'')+'</span> <small>'+safe(at)+' IST</small></p>';
        }).join('')+'</div>':''}`;
      if(result.reviewItems?.length){
        const all=await json('/data/products.json').catch(()=>({}));
        const reviewLinks=result.reviewItems.filter(i=>all[i.product_id]?.[0]).map(item=>
          '<a class="item-button" href="#/products/'+encodeURIComponent(all[item.product_id][0])+'/review">Review '+safe(item.title)+'</a>');
        if(reviewLinks.length)root.insertAdjacentHTML('beforeend','<div class="ss-feedback"><strong>How did you like your purchase?</strong>'+reviewLinks.join('')+'</div>');
      }
    } catch(e) {root.textContent=e.message;}
  }

  function reviewCard(r) {
    const url='/api/shop/media/'+encodeURIComponent(r.id);
    const media=r.media_type?.startsWith('image/')?`<img src="${url}" alt="Customer photo" loading="lazy">`:
      r.media_type?.startsWith('video/')?`<video src="${url}" controls playsinline preload="metadata"></video>`:'';
    return `<article class="ss-entry"><strong aria-label="${r.rating} out of 5 stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</strong>
      <small>Verified purchase</small><p>${safe(r.review_text)}</p>${media}</article>`;
  }
  async function loadReviews(id,page=0) {
    if (document.readyState!=='complete' && typeof customerApi!=='function') {
      const target=$('#product-reviews');
      document.addEventListener('DOMContentLoaded',()=>{if(target?.isConnected)loadReviews(id,page);},{once:true});
      return;
    }
    const root=$('#product-reviews');
    try {
      const result=await customerApi('/api/shop/reviews/'+id+'?page='+page);
      if (!root.isConnected) return;
      const labels={guest:'Sign in to review a purchase',unverified:'Reviews are open to verified buyers.',pending:'Thank you. Your review is awaiting approval.',published:'Your review is published.',rejected:'Your review was not published.'};
      const form=`<details class="ss-write"><summary>Write a review</summary>
        <form data-review="${id}">
          <fieldset><legend>How would you rate this item?</legend><div class="ss-stars">
          ${[1,2,3,4,5].map(n=>`<label><input type="radio" name="rating" value="${n}" required aria-label="${n} ${n===1?'star':'stars'}"><span aria-hidden="true">★</span></label>`).join('')}</div></fieldset>
          <label>Your review<textarea name="review" rows="3" required minlength="4" maxlength="1000" placeholder="How did it look and feel?"></textarea></label>
          ${result.media?'<label>Photo or video (optional)<input type="file" name="media" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"><small>JPG, PNG, WebP, MP4 or WebM · 10 MB maximum</small></label>':''}
          <small>Approved reviews and attachments are public. Leave out contact and delivery details.</small>
          <button class="button">Submit review</button><p role="status"></p>
        </form></details>`;
      root.innerHTML=`<div class="ss-head"><h2>Customer reviews</h2><span>${result.count?result.average.toFixed(1)+' ★ · '+result.count+(result.count===1?' review':' reviews'):'No reviews yet'}</span></div>
        ${result.access==='eligible'?form:result.access==='guest'?`<button type="button" class="ss-text" data-review-login>${labels.guest}</button>`:`<p role="status">${labels[result.access]}</p>`}
        ${result.reviews.map(reviewCard).join('')}
        <div class="ss-links">${page?`<button data-reviews-page="${page-1}" data-pid="${id}">Previous</button>`:''}
        ${result.count>(page+1)*5?`<button data-reviews-page="${page+1}" data-pid="${id}">Next reviews</button>`:''}</div>`;
    } catch(e) { $('p',root).textContent='Reviews are temporarily unavailable.'; }
  }
  async function submitReview(form) {
    const button=$('button',form),data=new FormData(form);
    button.disabled=true;
    try {
      if (data.get('media')?.size>10485760) throw new Error('Choose a file up to 10 MB.');
      await customerApi('/api/shop/reviews/'+form.dataset.review,'POST',data);
      if (form.isConnected) await loadReviews(form.dataset.review);
    } catch(e) {$('[role=status]',form).textContent=e.message;button.disabled=false;}
  }

  function management(){
    return `<p><a class="button" href="/admin/">Admin dashboard</a></p><a class="sun-link" href="#/studio/manage">Styling and tailoring requests</a><h3>Update a delivery</h3>
      <form id="ss-dispatch" class="panel-form customer-form">
        <label>Full order ID<input required class="panel-input" name="id" pattern="[0-9a-fA-F\\-]{36}"></label>
        <label>Stage<select class="panel-input" name="stage">${Object.entries(steps).slice(1).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>Courier<input class="panel-input" name="carrier" maxlength="60"></label>
        <label>Tracking number<input class="panel-input" name="trackingNumber" maxlength="80"></label>
        <small>Submit the current courier and tracking number with each update. Blank fields keep earlier values.</small>
        <button class="button">Save update</button><p role="status"></p>
      </form><h3>Pending reviews</h3><div id="ss-moderate" role="status">Loading…</div>`;
  }
  async function moderate(){
    const host=$('#ss-moderate');
    if (!host) return;
    try {
      const [{reviews},all]=await Promise.all([customerApi('/api/shop/moderation'),json('/data/products.json')]);
      host.innerHTML=reviews.map(review=>`<section><h4>${safe(all[review.product_id]?.[1]||review.product_id)}</h4>
        ${reviewCard(review)}<div class="ss-links">
        <button data-decide="published" data-id="${safe(review.id)}">Approve</button>
        <button data-decide="rejected" data-id="${safe(review.id)}">Reject</button></div></section>`).join('')||'No pending reviews.';
    } catch(e){host.textContent=e.message;}
  }
  document.addEventListener('toggle',e=>{
    if (e.target.matches?.('[data-tracking]') && e.target.open) loadTracking(e.target);
  },true);
  document.addEventListener('input',e=>{
    if(e.target.id==='ss-pincode'){
      delete e.target.form.dataset.checked;
      $('[role=status]',e.target.form).textContent='';
    }
  });
  document.addEventListener('submit',async e=>{
    const f=e.target;
    if (f.id==='ss-pin') {e.preventDefault();delivery(f);}
    if (f.dataset.review) {e.preventDefault();submitReview(f);}
    if (f.id==='ss-dispatch') {
      e.preventDefault();
      const {id,...data}=Object.fromEntries(new FormData(f));
      const info=$('[role=status]',f);
      $('button',f).disabled=true;
      try {
        const result=await customerApi('/api/shop/tracking/'+id.toLowerCase(),'PUT',data);
        info.textContent='Updated · '+steps[result.stage];
      } catch(error) {info.textContent=error.message;}
      finally {$('button',f).disabled=false;}
    }
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-clear-compare],[data-compare],[data-compare-remove]')) changeCompare(b.dataset.compare || b.dataset.compareRemove);
    if (b.matches('[data-clear-recent]')) {
      historyIds=[];persist('sunshine-recent',[]);renderRoute();
    }
    if (b.hasAttribute('data-track-orders')) openAccount('',{view:'orders'});
    if (b.dataset.watchId) watch(b);
    if (b.hasAttribute('data-go-reviews')) $('#product-reviews').scrollIntoView({block:'start'});
    if (b.hasAttribute('data-review-login')) openAccount('',{view:'home'});
    if (b.dataset.reviewsPage) loadReviews(b.dataset.pid,Number(b.dataset.reviewsPage));
    if (b.dataset.decide) {
      b.disabled=true;
      try {
        await customerApi('/api/shop/moderation','PUT',{state:b.dataset.decide,id:b.dataset.id});
        await moderate();
      } catch(error){panelMessage(error.message);b.disabled=false;}
    }
  });
  return {track,loadTracking,collection,compareControl,shortcuts,recent,option,productTools,loadReviews,stockNotice,resetNotice,listStock,management,moderate};
})();
