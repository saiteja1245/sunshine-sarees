// Transactional updates. Events are committed with the order, even if a provider is offline.
const updateTypes = {
  confirmed: 'Order confirmed', paid: 'Payment received',
  packed: 'Order packed', shipped: 'Shipped', out_for_delivery: 'Out for delivery',
  delivered: 'Delivered', requested: 'Request received', approved: 'Request approved',
  declined: 'Request declined', received: 'Item received', exchanged: 'Exchange complete',
  refund_recorded: 'Refund recorded'
};
const updateMoney = n => new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n/100);
const updateClean = text => String(text || '').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
const updateTemplate = (env,event) => env['MSG91_'+(event==='confirmed'?'ORDER':event.toUpperCase())+'_TEMPLATE_ID'];
function updateChannels(env,event) {
  const live=env.CHECKOUT_MODE==='live';
  return {
    email:!!(live && env.CUSTOMER_EMAIL_UPDATES==='enabled' && env.RESEND_API_KEY && env.ORDER_FROM_EMAIL),
    sms:!!(live && env.CUSTOMER_SMS_UPDATES==='enabled' && env.MSG91_AUTH_KEY && updateTemplate(env,event))
  };
}
function updateOptions(env) {
  // At checkout only offer channels configured for both types of confirmation.
  const cod=updateChannels(env,'confirmed'), paid=updateChannels(env,'paid');
  return {email:cod.email&&paid.email,sms:cod.sms&&paid.sms};
}
function customerMessage(event,o) {
  const ref=o.order_id.slice(0,8).toUpperCase(), key='#'+ref;
  const total=updateMoney(o.total), tracking=updateClean(o.tracking_number), courier=updateClean(o.carrier);
  const kind={Return:'return',Exchange:'exchange',Refund:'refund'}[o.kind]||'return';
  const amount=event==='refund_recorded'?updateMoney(o.refund):total;
  const link=uiOrigin+'/#/order-confirmation/'+o.order_id;
  const line={
    confirmed:'Your order '+key+' is confirmed. Please pay ₹'+total+' on delivery.',
    paid:'We received ₹'+total+' online. Your order '+key+' is confirmed.',
    packed:'We’ve packed order '+key+'. We’ll update your order when it ships.',
    shipped:'Your order '+key+' has shipped'+(courier?' with '+courier:'')+'.',
    out_for_delivery:'Your order '+key+' is out for delivery today.',
    delivered:'Your order '+key+' has been delivered. Thank you for shopping with us.',
    requested:'We received your '+kind+' request for order '+key+'. Our team will review it.',
    approved:'Your '+kind+' request for order '+key+' has been approved.',
    declined:'Your '+kind+' request for order '+key+' was declined. Please contact the store if you have questions.',
    received:'We received your item for order '+key+' and will review the '+kind+'.',
    exchanged:'Your exchange for order '+key+' is complete.',
    refund_recorded:'We recorded a refund of ₹'+amount+' for order '+key+'. Your bank may take time to show the credit.'
  }[event];
  if(!line) throw Error('Unknown order update');
  const dispatch=['shipped','out_for_delivery'].includes(event);
  const detail=dispatch&&tracking?'Tracking number '+tracking:'';
  const review=event==='delivered'&&o.review?'How did you like your purchase? Open your order to leave a review.':'';
  return {
    subject:updateTypes[event]+' · Sunshine Sarees '+key,
    line,detail,review,link,
    sms:['Sunshine Sarees',line,detail,link].filter(Boolean).join(' '),
    fields:{order:ref,link,...(['confirmed','paid','refund_recorded'].includes(event)?{amount}:{}),
      ...(dispatch?{carrier:courier||'Courier',tracking:tracking||'See order'}:{})}
  };
}
async function reviewableItems(db,id,userId) {
  // A partial return should leave the review links for items the buyer kept.
  const rows=await query(db,`SELECT DISTINCT i.product_id,i.title FROM order_items i
    JOIN orders o ON o.id=i.order_id JOIN shipments s ON s.order_id=o.id
    LEFT JOIN boutique_returns b ON b.order_id=o.id AND b.state<>'Declined'
    WHERE i.order_id=? AND o.customer_id=? AND s.stage='delivered'
      AND NOT EXISTS(SELECT 1 FROM product_reviews r WHERE r.product_id=i.product_id AND r.customer_id=o.customer_id)
      AND (b.order_id IS NULL OR (b.customer_request IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM json_each(b.customer_request,'$.items') line
        WHERE json_extract(line.value,'$.product_id')=i.product_id
          AND json_extract(line.value,'$.variant_index')=i.variant_index
          AND json_extract(line.value,'$.quantity')>=i.quantity
      )))`,id,userId).all();
  return rows.results;
}
async function orderTimeline(db,id) {
  const rows=await query(db,'SELECT event,created_at,kind,refund FROM order_updates WHERE order_id=? ORDER BY id DESC',id).all();
  return rows.results.map(row=>({event:row.event,at:row.created_at,title:updateTypes[row.event],kind:row.kind,refund:row.refund}));
}
async function updateProvider(env,channel,row,message) {
  if(channel==='email'){
    const items=await orderEmailLines(env,row.order_id);
    const mail=composeOrderEmail(row,items,message);
    const result=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json',
        'Idempotency-Key':'sunshine-'+row.order_id+'-'+row.event},
      body:JSON.stringify({from:env.ORDER_FROM_EMAIL,to:[row.destination],subject:message.subject,text:mail.text,html:mail.html}),
      signal:AbortSignal.timeout(10000)
    });
    if(!result.ok)return result.status>=500?'unknown':'failed';
    const resultBody=await result.json();
    return resultBody?.id?'accepted':'unknown';
  }
  const res=await msg91(env,'https://control.msg91.com/api/v5/flow',{
    template_id:updateTemplate(env,row.event),recipients:[{mobiles:row.mobile,...message.fields}]
  });
  return res?.type==='success'?'accepted':res?.type==='error'?'failed':'unknown';
}
async function dispatchUpdate(env,id,event) {
  if(!Object.hasOwn(updateTypes,event))return;
  const db=env.DB;
  const row=await query(db,`SELECT u.*,o.created_at AS ordered_at,o.total,o.subtotal,o.discount,o.coupon,o.shipping,
    o.method,o.delivery_json,o.provider_payment_id,c.name AS customer_name,
    b.reference AS refund_reference,s.updated_at AS shipment_date,o.customer_id,o.email AS destination,
    o.phone AS mobile,o.update_email,o.update_sms,
    COALESCE(c.contact_email,CASE WHEN c.email_verified=1 THEN c.email END) AS verified_email,
    m.phone AS verified_phone,s.carrier,s.tracking_number,s.stage
    FROM order_updates u JOIN orders o ON u.order_id=o.id
    LEFT JOIN boutique_returns b ON b.order_id=o.id JOIN customers c ON c.id=o.customer_id
    LEFT JOIN mobile_identities m ON m.user_id=c.id LEFT JOIN shipments s ON s.order_id=o.id
    WHERE u.order_id=? AND u.event=? AND o.status IN ('paid','cod_confirmed')`,id,event).first();
  if(!row)return;
  const channels=updateChannels(env,event);
  const allowed={
    email:row.update_email && row.destination && row.destination===row.verified_email && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(row.destination),
    sms:row.update_sms && row.mobile===row.verified_phone && /^91[6-9]\d{9}$/.test(row.mobile)
  };
  const obsolete=['packed','shipped','out_for_delivery'].includes(event)&&row.stage!==event;
  if(event==='delivered')row.review=(await reviewableItems(db,id,row.customer_id)).length>0;
  const message=customerMessage(event,row);
  await Promise.all(['email','sms'].map(async channel=>{
    if(row[channel]!=='pending')return;
    // The channel is a fixed column name. Never automatically re-send a timeout.
    const initial=obsolete?'skipped':!channels[channel]?'off':!allowed[channel]?'skipped':'sending';
    const claim=await query(db,"UPDATE order_updates SET "+channel+"=? WHERE id=? AND "+channel+"='pending'",initial,row.id).run();
    if(initial!=='sending'||!claim.meta.changes)return;
    let state;
    try { state=await updateProvider(env,channel,row,message); }
    catch { state='unknown'; }
    await query(db,"UPDATE order_updates SET "+channel+"=? WHERE id=? AND "+channel+"='sending'",state,row.id).run();
  }));
}
function scheduleUpdate(env,ctx,id,event) {
  const work=dispatchUpdate(env,id,event).catch(()=>console.error('Order update unavailable',event));
  ctx?.waitUntil?.(work);
  return work;
}
function updateSamples() {
  // Only the owner preview uses these examples. No real order or delivery data.
  const items=[
    {title:'Tilottama Silk Organza Saree',quantity:1,amount:2899500,sku:'MTO-202627J',description:'Magenta · Meenakari Banarasi zari border',size:'5.50 m · No blouse piece',photo:uiOrigin+'/media/saree-edit/9347276505345-2.webp'},
    {title:'Pure Silk Kanjivaram Saree',quantity:1,amount:4199500,sku:'SRN19226',description:'Off-white · Red korvai border',size:'5.55 m · Blouse piece included',photo:uiOrigin+'/media/saree-edit/8953504104705-1.webp'}
  ];
  const sample={order_id:'a1b2c3d4-0000-4000-8000-000000000000',total:7054000,subtotal:7099000,shipping:5000,discount:50000,
    coupon:'SUNSHINE10',customer_name:'Ananya Rao',destination:'ananya.rao@example.com',mobile:'919000000246',
    delivery_json:JSON.stringify({name:'Ananya Rao',line1:'Flat 4B, 12 Sample Gardens',city:'Jubilee Hills, Hyderabad',region:'Telangana',postal_code:'500033',country:'IN'}),
    ordered_at:'2026-12-04 05:00:00',provider_payment_id:'PAY-2612-0428',refund_reference:'RF-2612-015'};
  return Object.entries(updateTypes).map(([event,label],i)=>{
    const stage=['','','packed','shipped','out_for_delivery'][i]??'delivered';
    const day=[4,4,5,6,9,9,10,11,11,13,15,15][i];
    const row={...sample,event,stage,method:i?'online':'cod',created_at:'2026-12-'+String(day).padStart(2,'0')+' 08:00:00',
      tracking_number:i>=3?'SS12345678':'',carrier:i>=3?'Blue Dart':'',shipment_date:'2026-12-09 08:00:00',
      review:event==='delivered',kind:i>=6?(event==='exchanged'?'Exchange':'Return'):'',refund:i===11?sample.total:0};
    const message=customerMessage(event,row);
    return {event,label,subject:message.subject,sms:message.sms,line:message.line,review:message.review,detail:message.detail,
      html:composeOrderEmail(row,items,message,true).html};
  });
}
async function notificationAdmin(env) {
  const recent=await query(env.DB,'SELECT substr(order_id,1,8) AS ref,event,created_at,email,sms FROM order_updates ORDER BY id DESC LIMIT 100').all();
  return {samples:updateSamples(),recent:recent.results,channels:Object.keys(updateTypes).map(event=>({event,...updateChannels(env,event)})),
    emailReady:Boolean(env.RESEND_API_KEY&&env.ORDER_FROM_EMAIL),smsTemplates:Object.keys(updateTypes).filter(e=>env.MSG91_AUTH_KEY&&updateTemplate(env,e)).length};
}
