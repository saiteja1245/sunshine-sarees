'use strict';

const OrderReturns=(()=>{
  const reasons=['Damaged or defective','Wrong item','Different from description','Colour or fit','Changed my mind','Other'];
  const stages={
    Requested:'Request received', Approved:'Approved', Declined:'Declined',
    Received:'Item received', Exchanged:'Exchange complete', 'Refund recorded':'Refund recorded'
  };
  const nextSteps={
    Requested:'We’ll review your request. Please wait for approval before sending anything back.',
    Approved:'Please wait for return instructions from Sunshine Sarees before sending your parcel.',
    Received:'We’ve received your item. You can follow the final update here.',
    'Refund recorded':'Your bank may take time to show the credit.'
  };
  const itemTitle=item=>safe(item.title)+(item.variant_name?' · '+safe(item.variant_name):'');
  function status(id,record) {
    const {kind,state,note,refund,items,reason,details,photoCount}=record;
    const date=new Date(record.updated.replace(' ','T')+'Z').toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'});
    const step=(state==='Approved' && note)?'':nextSteps[state];
    const pastDecision=['Received','Refund recorded','Exchanged'].includes(state);
    const message=note?`<p class="return-note">${pastDecision?'':'<strong>Store message</strong>'}${safe(note)}</p>`:'';
    return `<section class="return-status" data-return-status="${safe(id)}" tabindex="-1" aria-label="${safe(kind)} request">
      <div class="return-heading"><strong>${safe(kind)} request</strong><small>${safe(date)}</small></div>
      <p class="return-state"${state==='Declined'?' data-declined':''}>${safe(stages[state] || state)}${refund?' · '+orderMoney.format(refund/100):''}</p>
      ${step?`<p>${safe(step)}</p>`:''}
      ${note && pastDecision?`<details><summary>Earlier store message</summary>${message}</details>`:message}
      ${items?.length?`<details><summary>Request details</summary>
        <ul>${items.map(item=>`<li>${item.quantity} × ${itemTitle(item)}</li>`).join('')}</ul>
        <p>${safe(reason)}</p>${details?`<p>${safe(details)}</p>`:''}
        ${photoCount?`<small>${photoCount} photo${photoCount===1?'':'s'} attached</small>`:''}
      </details>`:''}
      ${['Requested','Approved','Received'].includes(state)?'<button type="button" class="return-refresh">Check status</button>':''}
      <span class="return-live" role="status"></span>
    </section>`;
  }
  function choice(item,index,only) {
    return `<div class="return-line">
      <label><input type="checkbox" data-product="${safe(item.product_id)}" data-option="${item.variant_index}" ${only?'checked':''}>
        <span>${itemTitle(item)}</span></label>
      ${item.quantity>1?`<label class="return-qty">Qty
        <select aria-label="Quantity for item ${index+1}" ${only?'':'disabled'}>
          ${Array.from({length:item.quantity},(_,i)=>`<option>${i+1}</option>`).join('')}
        </select></label>`:'<small>Qty 1</small>'}
    </div>`;
  }
  function control(order) {
    if (order.returnCase) return status(order.id,order.returnCase);
    if (!order.delivered || !order.items.length) return '';
    if (order.earlier) return '<p class="note">For a return or exchange, sign in with the original order login.</p>';
    return `<details class="return-request">
      <summary>Return or exchange</summary>
      <form data-return-order="${safe(order.id)}">
        <fieldset><legend>Items to return</legend>
          ${order.items.map((line,i)=>choice(line,i,order.items.length===1)).join('')}
        </fieldset>
        <fieldset class="return-options"><legend>What would you prefer?</legend>
          <label><input type="radio" name="kind" value="Refund" required>Refund</label>
          <label><input type="radio" name="kind" value="Exchange">Exchange</label>
        </fieldset>
        <label>Reason<select required name="reason"><option value="">Choose a reason</option>
          ${reasons.map(value=>`<option>${value}</option>`).join('')}</select></label>
        <label>Details<textarea name="details" rows="3" maxlength="450" placeholder="Describe the issue or the exchange you’d like"></textarea></label>
        <div class="return-upload">
          <label>Photos (optional)<input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
          <small>Up to 3 JPG, PNG or WebP photos, 10 MB each. Only the store owner can view them.</small>
          <div class="return-previews"></div>
        </div>
        <small>Include all affected items in one request. Wait for approval before sending your parcel.</small>
        <p role="status" class="return-live"></p>
        <button class="button" type="submit">Submit request</button>
      </form>
    </details>`;
  }

  // Keep a small, metadata-free copy for the preview and upload.
  const attachments=new WeakMap();
  async function resizePhoto(file) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024)
      throw Error('Choose a JPG, PNG or WebP photo up to 10 MB.');
    const objectURL=URL.createObjectURL(file);
    const image=new Image();
    try {
      image.src=objectURL;
      await image.decode().catch(()=>{throw Error('This photo could not be opened. Choose another.');});
      const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.85));
      if (!blob || blob.size>2*1024*1024) throw Error('Choose a smaller photo.');
      return blob;
    } finally { URL.revokeObjectURL(objectURL); }
  }
  function showPhotos(form) {
    const list=attachments.get(form) || [];
    const container=$('.return-previews',form);
    container.replaceChildren();
    list.forEach((file,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-label','Remove photo '+(i+1));
      const image=new Image();
      image.alt='';
      const url=URL.createObjectURL(file);
      image.onload=image.onerror=()=>URL.revokeObjectURL(url);
      image.src=url;
      button.append(image,'Remove');
      button.onclick=()=>{
        list.splice(i,1);
        showPhotos(form);
        $('[role=status]',form).textContent='';
      };
      container.append(button);
    });
  }
  async function addPhotos(form,input) {
    const files=[...input.files];
    input.value='';
    if (!files.length) return;
    const message=$('[role=status]',form);
    const submit=$('[type=submit]',form);
    const list=attachments.get(form) || [];
    if (list.length+files.length>3) {
      message.textContent='You can attach up to three photos.';
      return;
    }
    message.textContent='Preparing photos…';
    input.disabled=submit.disabled=true;
    try {
      for (const file of files) {
        const photo=await resizePhoto(file);
        if (!form.isConnected) return;
        list.push(photo);
        attachments.set(form,list);
        showPhotos(form);
      }
      message.textContent='';
    } catch(error) { message.textContent=error.message; }
    finally { input.disabled=submit.disabled=false; }
  }
  function replaceWithStatus(root,id,record,notice) {
    const wrapper=document.createElement('div');
    wrapper.innerHTML=status(id,record);
    const section=wrapper.firstElementChild;
    root.replaceWith(section);
    if (!section.closest('[hidden]')) {
      section.focus({preventScroll:true});
      section.scrollIntoView({block:'nearest'});
    }
    $('.return-live',section).textContent=notice;
    const tracking=$('[data-tracking]',section.closest('.customer-record, .order-confirmation'));
    if (tracking?.matches('section') && !tracking.closest('[hidden]')) Shopping.loadTracking(tracking);
    if (tracking?.open) tracking.open=false;
  }
  async function refresh(root,id,message) {
    const order=await customerApi('/api/orders/'+encodeURIComponent(id));
    if (!order.returnCase) throw Error('Reopen Orders with the login used to place this order.');
    if (root.isConnected) replaceWithStatus(root,id,order.returnCase,message);
  }
  async function submitRequest(form) {
    const id=form.dataset.returnOrder;
    const message=$('[role=status]',form);
    const submit=$('[type=submit]',form);
    if (submit.disabled) return;
    const selected=$$('input[data-product]:checked',form).map(input=>({
      productId:input.dataset.product,variantIndex:Number(input.dataset.option),
      quantity:Number($('select',input.closest('.return-line'))?.value || 1)
    }));
    if (!selected.length) {
      message.textContent='Select at least one item.';
      $('input[data-product]',form).focus();
      return;
    }
    const data=new FormData(form);
    data.set('items',JSON.stringify(selected));
    for (const file of attachments.get(form) || []) data.append('photo',file,'photo.jpg');
    const root=form.closest('.return-request');
    form.inert=true;
    submit.disabled=true;
    message.textContent='Submitting request…';
    try {
      const result=await customerApi('/api/shop/returns/'+encodeURIComponent(id),'POST',data);
      if (root.isConnected) replaceWithStatus(root,id,result.returnCase,'Request submitted.');
    } catch (error) {
      if (error.code==='case_exists' || !error.status || error.status>=500) {
        try { await refresh(root,id,'Your request is on file.'); return; }
        catch { message.textContent='Check My orders for your request before trying again.'; }
      } else message.textContent=error.message;
    } finally { form.inert=false; submit.disabled=false; }
  }
  document.addEventListener('change',event=>{
    const field=event.target, form=field.closest('form[data-return-order]');
    if (!form) return;
    if (field.type==='file') addPhotos(form,field);
    if (field.name==='reason') form.elements.details.required=field.value==='Other';
    if (field.type==='checkbox') {
      const qty=$('select',field.closest('.return-line'));
      if (qty) qty.disabled=!field.checked;
    }
  });
  document.addEventListener('submit',event=>{
    const form=event.target;
    if (!form.dataset.returnOrder) return;
    event.preventDefault();
    submitRequest(form);
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('.return-refresh');
    if (!button) return;
    const root=button.closest('[data-return-status]');
    button.disabled=true;
    try { await refresh(root,root.dataset.returnStatus,'Status checked.'); }
    catch (error) { $('.return-live',root).textContent=error.message; }
    finally { button.disabled=false; }
  });
  return {control,status};
})();
