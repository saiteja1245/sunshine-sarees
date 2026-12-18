// Snapshot prices, quantities, delivery address and promotions come only from this order.
// Enrich its lines with display-only catalogue metadata. Never send personal fields to an image URL.
function orderEmailPhoto(id,src) {
  if(/^\/api\/catalog-image\/[a-f0-9-]{36}$/.test(src))return uiOrigin+src;
  const local={'8608164512001':1,'8953504104705':1,'9347276505345':2,'9725391831297':1,'9725392027905':1};
  if(Object.hasOwn(local,id))return uiOrigin+'/media/saree-edit/'+id+'-'+local[id]+'.webp';
  try {
    const url=new URL(src);
    if(url.origin!=='https://cdn.shopify.com'||!url.pathname.startsWith('/s/files/1/1027/2035/')||url.username||url.password)return '';
    const version=url.searchParams.get('v');
    url.search='';url.hash='';
    if(/^\d+$/.test(version))url.searchParams.set('v',version);
    url.searchParams.set('width','246');
    return url.href;
  } catch {return '';}
}
async function orderEmailLines(env,id) {
  const {results:lines}=await query(env.DB,'SELECT product_id,variant_index,title,variant_name,quantity,amount FROM order_items WHERE order_id=? ORDER BY rowid',id).all();
  if(!lines.length||!env.ASSETS)return lines;
  try {
    const changes=typeof productChanges==='function'?await productChanges(env.DB):[];
    const lookup=async path=>{
      const data=await rawCatalog(env,path);
      return changes.length?applyShopChanges(path,data,changes):data;
    };
    const products=await lookup('/data/products.json');
    const buckets=new Map();
    return await Promise.all(lines.map(async line=>{
      const product=products[line.product_id],bucket=product?.[7];
      if(!Number.isInteger(bucket)||bucket<0)return line;
      if(!buckets.has(bucket))buckets.set(bucket,lookup('/data/details/'+bucket+'.json').catch(()=>({})));
      const detail=(await buckets.get(bucket))[line.product_id],facts=detail?.facts||{};
      const v=detail?.variants?.[line.variant_index];
      const sku=(v?.name==='Default Title'?'':v?.name)===line.variant_name?updateClean(v?.sku):'';
      const blouse=updateClean(facts['Blouse Piece']);
      const size=[facts.Length,blouse&&(/^not included/i.test(blouse)?'No blouse piece':'Blouse piece · '+blouse)];
      return {...line,sku,photo:orderEmailPhoto(line.product_id,detail?.images?.[0]||product[5]?.[0]),
        description:[facts.Colour,facts.Fabric].map(updateClean).filter(Boolean).join(' · '),
        size:size.map(updateClean).filter(Boolean).join(' · ')};
    }));
  } catch {return lines;}
}
const orderMailMoney=value=>'₹'+updateMoney(value);
function orderMailDate(input) {
  const value=Date.parse(String(input).replace(' ','T')+'Z');
  return Number.isFinite(value)?invoiceDate.format(new Date(value)):'';
}
function mailPhone(phone) {
  const digits=String(phone||'').replace(/\D/g,'');
  return digits.length>=10?'+91 ••••• ••'+digits.slice(-3):'';
}
function mailContent(row,items,msg){
  const {event,stage}=row,price=orderMailMoney(row.total),isCase=!!row.kind;
  const isCod=row.method==='cod',refund=event==='refund_recorded',delivered=stage==='delivered';
  const request=['Return','Refund','Exchange'].includes(row.kind)?row.kind:'Return';
  let address={};
  try {address=JSON.parse(row.delivery_json)||{};}catch{}
  const customer=updateClean(row.customer_name)||updateClean(address.name);
  const first=customer.split(/\s+/)[0];
  const info={
    confirmed:['Thank you','We’ll share tracking details when it ships.','View my order'],
    paid:['Thank you','Your order is confirmed. We’ll let you know when it ships.','View my order'],
    packed:['Your order is packed','We’ll send you tracking details when the courier picks up your parcel.','View my order'],
    shipped:['Your order is on the way','Follow your shipment in My orders.','Track my order'],
    out_for_delivery:['Your order arrives today','Please make sure someone is available to receive your parcel.','Track my order'],
    delivered:['Your order has arrived','Thank you for shopping with Sunshine Sarees.',row.review?'View order and review':'View my order'],
    requested:['We’ve received your request','Our team will review your '+request.toLowerCase()+' request and let you know the next steps.','View my request'],
    approved:['Your request is approved','Open your request in My orders for the next steps.','View my request'],
    declined:['An update on your request','We couldn’t approve your '+request.toLowerCase()+' request. Open My orders for details.','View my request'],
    received:['We’ve received your item','We’ll update you once we’ve reviewed your '+request.toLowerCase()+' request.','View my request'],
    exchanged:['Your exchange is complete','Thank you for shopping with Sunshine Sarees.','View my exchange'],
    refund_recorded:['We’ve recorded your refund','Your bank may take time to show the credit.','View refund details']
  }[event];
  const thanks=event==='confirmed'||event==='paid';
  const headline=thanks?'Thank you'+(first?', '+first:'')+'!':info[0];
  const greeting=first&&!thanks?first+', '+info[1][0].toLowerCase()+info[1].slice(1):info[1];
  const description=event==='confirmed'?'Your order is confirmed. '+greeting:event==='paid'?'We’ve received your payment of '+price+'. '+greeting:greeting;
  const tracking=[updateClean(row.carrier),row.tracking_number?'Tracking number '+updateClean(row.tracking_number):''].filter(Boolean);
  const due=isCod&&!delivered&&!isCase;
  const attention=due?'Please pay '+price+' on delivery.':refund?'Refund amount · '+orderMailMoney(row.refund):
    ['shipped','out_for_delivery'].includes(event)?tracking.join(' · '):msg.review;
  const reference='#'+msg.fields.order;
  const orderedAt=Date.parse(row.ordered_at.replace(' ','T')+'Z');
  const dates=deliveryWindow(orderedAt);
  const formatDay=d=>new Date(d+'T00:00:00Z');
  const range=invoiceDate.formatRange(formatDay(dates[0]),formatDay(dates[1])).replace(/\s*–\s*/g,'–');
  const updated=orderMailDate(row.created_at);
  const overdue=Date.parse(row.created_at.replace(' ','T')+'Z')+330*60000>=Date.parse(dates[1]+'T00:00:00Z')+86400000;
  const third=isCase?['Updated on',updated]:delivered?['Delivered on',orderMailDate(row.shipment_date)||updated]:
    event==='out_for_delivery'?['Arriving today',updated]:overdue?['Delivery date','Awaiting update']:['Est. delivery',range];
  const facts=[['Order number',reference],['Order date',orderMailDate(row.ordered_at)],third];
  const totals=[['Subtotal',orderMailMoney(row.subtotal)]];
  if(row.discount>0)totals.push([row.coupon?'Coupon · '+updateClean(row.coupon):'Discount','−'+orderMailMoney(row.discount),'saving']);
  totals.push(['Standard delivery',row.shipping?orderMailMoney(row.shipping):'Free'],['Order total · INR',price,'total']);
  if(refund)totals.push([row.total===row.refund?'Full refund recorded':'Partial refund recorded','−'+orderMailMoney(row.refund),'saving'],['Net order amount',orderMailMoney(row.total-row.refund),'total']);
  else if(due||!isCod)totals.push([due?'Due on delivery':'Paid online',price,'saving']);
  const payment=isCod?['Cash on delivery',due?'Please pay '+price+' when your order arrives.':'']:
    ['Paid online',row.provider_payment_id?'Payment ref. '+updateClean(row.provider_payment_id):''];
  const shipping=['Standard delivery',...tracking,delivered?'Delivered on '+orderMailDate(row.shipment_date):!tracking.length&&!isCase?'Tracking details will appear in My orders when available.':''];
  const details=[
    ['person','Customer details',[customer,row.destination,mailPhone(row.mobile)]],
    ['address','Delivery address',[address.name,address.line1,address.line2,address.city,[address.region,address.postal_code].filter(Boolean).join(' '),address.country==='IN'?'India':address.country]],
    ['card','Payment details',payment],['delivery',isCase?'Original delivery':'Shipping details',shipping]
  ].map(([icon,label,values])=>[icon,label,values.map(updateClean).filter(Boolean)]);
  const resolution=isCase?[request+' request · '+updateTypes[event],refund&&row.refund_reference?'Refund reference · '+updateClean(row.refund_reference):''].filter(Boolean):[];
  return {headline,description,attention,action:info[2],facts,totals,details,reference,resolution,
    count:items.reduce((n,x)=>n+x.quantity,0),event,items,link:msg.link,status:updateTypes[event],section:isCase?'Original order':'Order summary'};
}

function orderMailText(d,m) {
  const items=d.items.map(i=>[
    i.quantity+' × '+updateClean(i.title)+(i.variant_name?' ('+updateClean(i.variant_name)+')':'')+' · '+orderMailMoney(i.quantity*i.amount),
    [i.sku?'SKU '+i.sku:'',i.description,i.size].filter(Boolean).join(' · '),
    i.quantity>1?orderMailMoney(i.amount)+' each':''
  ].filter(Boolean).join('\n'));
  return ['Sunshine Sarees · '+d.status,d.headline,m.line,m.detail,m.review,
    d.facts.map(([k,v])=>k+' · '+v).join('\n'),d.resolution.join('\n'),d.section,...items,
    d.totals.map(([k,v])=>k+'   '+v).join('\n'),...d.details.map(([,k,lines])=>[k,...lines].join('\n')),
    d.action+'\n'+d.link,'Need help? Quote order '+d.reference+' with Client care.\n'+uiOrigin+'/#/help',
    'With love, Sunshine Sarees'].filter(Boolean).join('\n\n');
}

// Table layout and inline styles keep the receipt readable with scripting, images or style blocks disabled.
const mailBase='font:normal 16px/1.5 Arial,sans-serif;color:#45373d;overflow-wrap:anywhere;word-wrap:break-word;';
const mailTitle='font:normal 24px/1.22 Georgia,serif;color:#39182a;letter-spacing:normal;margin:0;';
const mailTable=(rows,style='')=>'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;table-layout:fixed;text-align:left;'+style+'">'+rows+'</table>';
const mailImg=(name,width,style='')=>'<img src="'+uiOrigin+'/media/order-mail/'+name+'.png" alt="" width="'+width+'" style="border:0;max-width:100%;height:auto;'+style+'">';
function orderMailItem(item){
  const esc=escapeHtml;
  const option=[item.variant_name,item.description,item.size].filter(Boolean).map(x=>esc(updateClean(x))).join('<br>');
  const qty=[item.sku?'SKU '+item.sku:'','Qty '+item.quantity,item.quantity>1?orderMailMoney(item.amount)+' each':''].filter(Boolean).join(' · ');
  const image=item.photo?'<td class="ssm-pic" valign="top" width="19%" style="width:19%;padding:17px 0;vertical-align:top"><img src="'+esc(item.photo)+'" alt="'+esc(item.sku||'')+'" width="102" style="display:block;max-width:90%;height:auto;border:0;border-radius:4px;color:#755464;font:12px Arial,sans-serif"></td>':'';
  const amount=orderMailMoney(item.amount*item.quantity);
  return '<tr style="border-bottom:1px solid #e8e0d9">'+image+
    '<td class="ssm-item" valign="top" style="'+mailBase+'padding:18px 6px 18px 0;vertical-align:top">'+
    '<h3 style="'+mailTitle+'font-size:21px">'+esc(updateClean(item.title))+'</h3>'+
    (option?'<div style="font-size:15px;color:#5d5558;margin-top:6px">'+option+'</div>':'')+
    '<div style="font-size:14px;color:#695961;margin-top:7px">'+esc(qty)+'</div>'+
    '<div class="ssm-inline" style="display:none;mso-hide:all;font-weight:bold;margin-top:5px">'+amount+'</div></td>'+
    '<td class="ssm-price" width="22%" valign="top" align="right" style="'+mailBase+'text-align:right;width:22%;vertical-align:top;padding:20px 0 15px;font-weight:bold">'+amount+'</td></tr>';
}
function orderMailHtml(d,preview) {
  const esc=escapeHtml;
  const ctaStyle='display:inline-block;padding:14px 28px;border-radius:5px;border:0;background:#51213b;text-decoration:none;color:white;cursor:pointer;font:bold 15px/1.35 Arial,sans-serif';
  const button=preview?'<button type="button" data-history style="'+ctaStyle+'">'+esc(d.action)+'</button>':
    '<a href="'+esc(d.link)+'" style="'+ctaStyle+'">'+esc(d.action)+'</a>';
  const mast=mailTable('<tr><td width="26%" style="padding:0;width:26%">'+mailImg('left',212,'width:100%;display:block')+'</td>'+
    '<td width="48%" align="center" style="padding:14px 0;text-align:center;width:48%">'+
    '<img src="'+uiOrigin+'/sunshine-emblem.png" width="55" height="55" alt="" style="border:0;display:block;margin:0 auto 5px">'+
    '<div class="ssm-brand" style="font:normal 23px/1.28 Georgia,serif;text-transform:uppercase;letter-spacing:3px;color:#fff2dd">Sunshine Sarees</div></td>'+
    '<td width="26%" style="padding:0;width:26%">'+mailImg('right',212,'width:100%;display:block')+'</td></tr>',
    'background-color:#441a32;border-bottom:3px double #ceaa77');
  const hero='<div class="ssm-hero" style="'+mailBase+'text-align:center;padding:32px 6% 30px">'+
    '<div style="font:bold 13px/1.5 Arial,sans-serif;letter-spacing:1.7px;text-transform:uppercase;color:'+(d.event==='declined'?'#95394b':'#21634c')+'">'+
    (['confirmed','paid','delivered','approved','exchanged'].includes(d.event)?'&#10003;&nbsp; ':'')+esc(d.status)+'</div>'+
    '<h1 class="ssm-heading" style="'+mailTitle+'font-size:38px;margin:11px 0 12px">'+esc(d.headline)+'</h1>'+
    '<div style="max-width:510px;margin:0 auto 21px">'+esc(d.description)+(d.attention?'<br><strong style="font-size:15px">'+esc(d.attention)+'</strong>':'')+'</div>'+button+'</div>';
  const facts=mailTable('<tr>'+d.facts.map(([label,value],index)=>'<td class="ssm-fact" style="'+mailBase+'text-align:center;padding:0 5px;'+(index?'border-left:1px solid #e2d6c8':'')+'">'+
    '<span style="font-size:12px;text-transform:uppercase;font-weight:bold;letter-spacing:1px;color:#765132">'+esc(label)+'</span>'+
    '<div style="font-weight:bold;margin-top:3px;color:#3b2c31">'+esc(value)+'</div></td>').join('')+'</tr>');
  const totals=mailTable(d.totals.map(([label,value,style])=>{
    const main=style==='total',css=mailBase+(main?'border-top:1px solid #e6ded8;font-weight:bold;font-size:19px;color:#39182a;padding:12px 0 6px;':'padding:4px 0;')+(style==='saving'?'color:#21634c;':'');
    return '<tr><td width="62%" style="'+css+'width:62%">'+esc(label)+'</td><td align="right" style="'+css+'text-align:right">'+esc(value)+'</td></tr>';
  }).join(''));
  const contact=([icon,label,lines])=>'<td class="ssm-box" valign="top" width="50%" style="'+mailBase+'vertical-align:top;width:50%;padding:20px 3%;font-size:15px">'+
    '<h3 style="'+mailTitle+'margin:0 0 9px;font-size:20px">'+mailImg(icon,20,'vertical-align:middle;margin-right:8px')+esc(label)+'</h3>'+
    lines.map((line,i)=>i?esc(line):'<strong>'+esc(line)+'</strong>').join('<br>')+'</td>';
  const details=mailTable('<tr>'+d.details.slice(0,2).map(contact).join('')+'</tr><tr style="border-top:1px solid #e6ded8">'+d.details.slice(2).map(contact).join('')+'</tr>','background:#faf7f3');
  const care=preview?'Client care':'<a style="color:#51213b;text-decoration:underline" href="'+uiOrigin+'/#/help">Client care</a>';
  const foot='<div style="'+mailBase+'padding:30px 6% 24px;text-align:center;border-bottom:6px solid #51213b">'+mailImg('lotus',132)+
    '<h2 style="'+mailTitle+'font-size:23px;margin:9px 0 7px">Need help with your order?</h2>'+
    '<div style="font-size:15px">Visit '+care+' at sunshinesarees.in and quote order <strong>'+esc(d.reference)+'</strong>.</div>'+
    '<div style="font:normal 17px/1.4 Georgia,serif;color:#51213b;margin-top:20px">With love, Sunshine Sarees</div></div>';
  const body='<div class="ssm" style="'+mailBase+'background:#fff;max-width:808px;margin:0 auto">'+mast+hero+
    '<div class="ssm-inside" style="padding:0 6%"><div style="padding:16px 0;background:#faf7f3;border-top:1px solid #ebe2d8;border-bottom:1px solid #ebe2d8">'+facts+'</div>'+
    (d.resolution.length?'<div style="margin-top:19px;background:#f8f2f5;padding:15px 18px;border-left:3px solid #874a69">'+d.resolution.map(esc).join('<br>')+'</div>':'')+
    '<h2 style="'+mailTitle+'font-size:26px;margin:28px 0 0;padding-bottom:12px;border-bottom:1px solid #e8e0d9">'+
    '<span style="float:right;font:normal 15px/2 Arial,sans-serif;color:#675963">'+d.count+(d.count===1?' item':' items')+'</span>'+esc(d.section)+'</h2>'+
    d.items.map(i=>mailTable(orderMailItem(i))).join('')+'<div style="padding:14px 0 24px">'+totals+'</div>'+details+'</div>'+foot+'</div>';
  if(preview)return body;
  return '<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.status)+' · Sunshine Sarees</title>'+
    '<style>@media only screen and (max-width:620px){'+mailCompactCSS+'}</style></head>'+
    '<body style="padding:0;margin:0;background-color:#f3f0ed"><div style="display:none;max-height:0;opacity:0;overflow:hidden;mso-hide:all">'+esc('Sunshine Sarees · '+d.status+' · '+d.reference)+'</div>'+body+'</body></html>';
}
const mailCompactCSS='.ssm .ssm-brand{font-size:17px!important;letter-spacing:1px!important}.ssm .ssm-heading{font-size:30px!important}.ssm .ssm-inside{padding:0 4%!important}.ssm .ssm-hero{padding:24px 5%!important}.ssm .ssm-box,.ssm .ssm-fact{display:block!important;width:auto!important;border-left:none!important}.ssm .ssm-box{padding:14px 6%!important}.ssm .ssm-fact{padding:5px 12px!important;text-align:left!important;font-size:14px!important}.ssm .ssm-fact div{display:inline;margin-left:12px!important}.ssm .ssm-price{display:none!important}.ssm .ssm-inline{display:block!important}.ssm .ssm-pic{width:27%!important}.ssm .ssm-item h3{font-size:19px!important}';
function composeOrderEmail(row,items,message,preview=false){
  const content=mailContent(row,items,message);
  return {html:orderMailHtml(content,preview),text:orderMailText(content,message)};
}
