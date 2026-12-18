'use strict';
const $=s=>document.querySelector(s),panel=$('#panel'),page=$('#page');
const iconPaths={
 overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 orders:'M5 7h14l1 14H4z M9 10V6a3 3 0 0 1 6 0v4',
 products:'M3 4h9l9 9-8 8-10-10z M8 7a1 1 0 1 1 0 2 1 1 0 1 1 0-2',
 inventory:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l9 5v4',
 customers:'M9 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8 M2 20v-2a5 5 0 0 1 5-4h4a5 5 0 0 1 5 4v2 M16 4q6 4 0 7 M18 14q4 1 4 6',
 returns:'M4 9h11a6 6 0 1 1 0 12H8 M9 4 4 9l5 5',
 reviews:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2 M8 9h8 M8 13h5',
 studio:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M8 3v4 M16 3v4 M3 10h18 M7 14h3 M14 14h3 M7 17h3',
 promotions:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M9 15l6-6 M9 9h.3M15 15h.3',
 notifications:'M4 5h16v14H4z M4 6l8 6 8-6',
 analytics:'M4 20V10 M10 20V4 M16 20v-7 M22 20V7',
 access:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 12l3 3 5-6',
 money:'M6 4h12 M6 9h12 M8 4h2a5 5 0 0 1 0 10H7l8 7',
 average:'M3 17l6-6 4 4 8-10 M14 5h7v7',
 search:'M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14 M15 15l6 6',
 refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
 close:'M6 6l12 12M6 18 18 6',menu:'M3 6h18M3 12h18M3 18h18',
 shop:'M3 9l2-6h14l2 6c0 4-5 4-6 1-1 3-5 3-6 0-1 3-6 3-6-1 M5 12v9h14v-9 M10 21v-6h4v6',
 plus:'M5 12h14M12 5v14',download:'M5 14v6h14v-6 M12 3v12 M7 10l5 5 5-5',
 truck:'M2 6h12v11H8 M4 17H2V6 M14 9h5l3 4v4h-2 M14 17h2 M6 15a2 2 0 1 0 .01 0 M18 15a2 2 0 1 0 .01 0'
};
const icon=(k,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[k]}"/></svg>`;
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});
const money=v=>fmt.format(v/100),num=v=>v.toLocaleString('en-IN'),sum=(a,fn)=>a.reduce((t,x)=>t+fn(x),0);
const short=id=>'#'+id.slice(0,8).toUpperCase();
const stamp=t=>typeof t==='number'?t:Date.parse(t.replace(' ','T')+'Z');
const when=(t,year=false)=>new Date(stamp(t)).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'Asia/Kolkata'});
const DAY=86400000, day=t=>Math.floor((stamp(t)+19800000)/DAY), today=()=>day(Date.now());
const confirmed=o=>['paid','cod_confirmed'].includes(o.status);
const stageNames={confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',out_for_delivery:'Out for delivery',delivered:'Delivered',pending:'Awaiting payment',creating:'Processing'};
const stage=o=>confirmed(o)?o.stage:o.status;
const paths={overview:'Overview',orders:'Orders',products:'Products',inventory:'Inventory',customers:'Customers',returns:'Returns',reviews:'Reviews',studio:'Studio requests',notifications:'Notifications',promotions:'Promotions',analytics:'Analytics',access:'Staff access'};
let data,products,attributes,counts,overrides,watches,customers,orders,confirmedOrders,allProducts;
let section='overview',period=7,filter='all',search='',pageNo=0,category='',visible=[],loading=false,toastTimer;
const image=id=>{
 const p=products[id],override=overrides.get(id);
 if(override?.photo)return override.photo;
 if(['8608164512001','8953504104705','9347276505345','9725391831297','9725392027905'].includes(id))return '/media/saree-edit/'+id+'-1.webp';
 const url=p?.[5]?.[0]||'';
 return url.startsWith('https://cdn.shopify.com/')?url+(url.includes('?')?'&':'?')+'width=120':url.startsWith('/media/')?url:'/sunshine-emblem.png';
};
function thumb(id){return `<img class="thumb" src="${h(image(id))}" alt="" loading="lazy">`;}
document.addEventListener('error',e=>{if(e.target.matches?.('img.thumb')&&!e.target.src.endsWith('/sunshine-emblem.png'))e.target.src='/sunshine-emblem.png';},true);
function toast(msg){
 clearTimeout(toastTimer);$('#toast').hidden=false;$('#toast').textContent=msg;
 toastTimer=setTimeout(()=>$('#toast').hidden=true,3800);
}
async function request(url,method='GET',payload){
 const binary=payload instanceof Blob;
 const response=await fetch(url,{method,cache:'no-store',credentials:'same-origin',
  headers:payload&&!binary?{'Content-Type':'application/json'}:{},body:binary?payload:JSON.stringify(payload)});
 const res=await response.json().catch(()=>null);
 if(!response.ok||!res){
  if(response.status===403||response.status===401)lock(res?.error||'Sign in again to manage the store.');
  throw Error(res?.error||'Unable to load store data.');
 }
 return res;
}
function lock(msg){
 panel.close();panel.innerHTML='';$('#app').hidden=true;page.innerHTML='';$('#label').innerHTML='';
 $('#gate').hidden=false;$('#gate').innerHTML=`<img src="/sunshine-emblem.png" width="64" alt=""><h2>Sunshine Sarees</h2><p>${h(msg)}</p><a href="/#account" class="primary">Open store account</a> <button data-act="reload">Retry</button>`;
}
async function load(initial=false,render=true){
 if(loading)return;
 loading=true;$('#reload').disabled=true;
 try{
  data=await request('/api/admin/data');
  if(initial){
    [products,attributes]=await Promise.all([request('/data/products.json'),request('/data/shopping-filters.json')]);
  }
  overrides=new Map(data.changes.map(p=>[p.id,p]));
  watches=new Map(data.watches.map(v=>[v.product_id,v.n]));
  const merged={...products};
  data.changes.forEach(p=>merged[p.id]=p.base);
  allProducts=Object.entries(merged).map(([id,p])=>{
    const edit=overrides.get(id),opts=edit?.variants;
    const tracked=opts?.filter(v=>v.units!==null&&v.available)||[];
    const enabled=opts?opts.some(v=>v.available&&v.units!==0):p[4];
    const units=tracked.length?Math.min(...tracked.map(v=>v.units)):null;
    const stock=!enabled?'out':tracked.some(v=>v.units<=3)?'low':tracked.length?'counted':'catalog';
    const sku=(opts?.map(x=>x.sku)||attributes[id]?.skus||[]).filter(Boolean).join(', ');
    return {id,title:p[1],type:p[6],price:opts?Math.min(...opts.map(x=>x.price)):p[2],sku,units,stock,watched:watches.get(id)||0};
  });
  counts=new Map(allProducts.map(p=>[p.id,p]));
  customers=new Map(data.customers.map(c=>[c.id,c])); orders=data.orders;
  confirmedOrders=orders.filter(confirmed);
  for(const c of data.customers)c.orders=[];
  for(const o of orders)customers.get(o.customer_id)?.orders.push(o);
  $('#app').hidden=false;$('#gate').hidden=true;
  $('#updated').textContent='Updated '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'})+' IST';
  if(render)route(initial);
 }catch(err){lock(err.message);throw err;}
 finally{loading=false;$('#reload').disabled=false;}
}
const action=(name,id,label,cls='')=>`<button type="button" class="${cls}" data-act="${name}" data-id="${h(id)}">${label}</button>`;
const opt=(value,label,chosen)=>`<option value="${h(value)}" ${String(value)===String(chosen)?'selected':''}>${h(label)}</option>`;
const badge=(label,kind='')=>`<span class="badge ${kind}">${h(label)}</span>`;
const stageBadge=o=>badge(stageNames[stage(o)],stage(o));
const empty=msg=>`<div class="empty">${h(msg)}</div>`;
function range(){return `<label class="datepick">${icon('studio',17)}<select aria-label="Reporting period" id="range">${[7,30,90].map(n=>opt(n,'Last '+n+' days',period)).join('')}</select></label>`;}
function heading(label,control=''){return `<div class="heading"><h1>${h(label)}</h1>${control}</div>`;}
function block(title,body,extra='',cls=''){return `<section class="box ${cls}"><div class="boxtitle"><h2>${h(title)}</h2>${extra}</div>${body}</section>`;}
function menu(open){$('#side').classList.toggle('open',open);$('#shade').hidden=!open;$('#menu').setAttribute('aria-expanded',String(open));}
function route(reset=true){
 if(!data||$('#app').hidden)return;
 const [s,f]=location.hash.slice(1).split('/');
 section=Object.hasOwn(paths,s)?s:'overview';
 if(reset){search='';pageNo=0;category='';filter=Object.hasOwn(filterMap[section]||{},f)?f:'all';panel.close();menu(false);window.scrollTo(0,0);}
 if($('#search'))$('#search').value=search;
 document.title=paths[section]+' · Sunshine Sarees';
 $('nav').innerHTML=Object.entries(paths).map(([key,title])=>{
 const label={overview:'Dashboard',orders:'Store',reviews:'Engagement',analytics:'Business'}[key];
 const total=key==='orders'?confirmedOrders.filter(o=>o.stage==='confirmed').length:key==='returns'?data.returns.filter(r=>r.state==='Requested').length:0;
 return `${label?'<div class="group">'+label+'</div>':''}<a href="#${key}" ${section===key?'aria-current="page"':''}>${icon(key)}${h(title)}${total?'<b>'+total+'</b>':''}</a>`;
 }).join('');
 if(section==='overview'||section==='analytics')return overview(section==='analytics');
 if(section==='notifications'){
   page.innerHTML=heading('Notifications')+'<p role="status">Loading order updates…</p>';
   const host=document.createElement('div');
   page.append(host);
   request('/api/admin/notifications').then(result=>{
     if(!host.isConnected)return;
     page.querySelector('p[role="status"]')?.remove();
     mountNotifications(host,result);
   }).catch(err=>{if(host.isConnected)page.querySelector('p[role="status"]').textContent=err.message;});
   return;
 }
 if(section==='access')return staff();
 if(section==='promotions')return offers();
 listing();
}
function series(rows,fn){
 const values=Array(period*2).fill(0);
 for(const o of rows){const i=values.length-1-(today()-day(o.created_at));if(i>=0&&i<values.length)values[i]+=fn(o);}
 return values;
}
function points(values,w,height){
 const high=Math.max(1,...values);
 return values.map((n,i)=>[i*w/(values.length-1),height-height*n/high]);
}
function line(pts){
 return pts.reduce((d,[x,y],i)=>{
 if(!i)return 'M0 '+y;
 const [a,b]=pts[i-1],mid=(a+x)/2;return d+' C'+mid+' '+b+' '+mid+' '+y+' '+x+' '+y;
 },'');
}
function metric(title,k,values,currency,tone=0,average=false){
 const total=a=>average?Math.round(sum(a,x=>x[0])/Math.max(1,sum(a,x=>x[1]))):sum(a,x=>x);
 const v=total(values.slice(period)),prev=total(values.slice(0,period)),delta=prev?Math.round(100*(v-prev)/prev):null;
 const arr=values.slice(period).map(x=>average?x[0]/Math.max(1,x[1]):x);
 const d=line(points(arr,88,28));
 return `<div class="box metric tone${tone}"><div class="meta"><span>${icon(k,17)}</span>${title}</div>
   <strong>${currency?money(v):num(v)}</strong>
   <div class="trend"><span class="${delta<0?'down':''}" title="Compared with the previous ${period} days">${delta===null?(v?'New':'—'):(delta>0?'+':'')+delta+'%'}</span>
   <svg aria-hidden="true" viewBox="-2 -3 92 34"><defs><linearGradient id="t${k}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".18"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><path d="${d}V30H0Z" fill="url(#t${k})"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div></div>`;
}
function chart(values){
 const max=Math.max(...values,100),factor=10**Math.floor(Math.log10(max/4)),high=4*factor*Math.ceil(max/4/factor);
 const pts=values.map((v,i)=>[i*600/(values.length-1),190-v/high*190]);
 const d=line(pts),abbr=n=>n>=100000?'₹'+(n/100000).toFixed(1).replace(/\.0$/,'')+'L':n>=1000?'₹'+(n/1000).toFixed(1).replace(/\.0$/,'')+'k':'₹'+n;
 const date=i=>when(Date.now()-(period-1-i)*DAY);
 const labels=Array.from({length:period===7?7:5},(_,i)=>Math.round((period-1)*i/(period===7?6:4)));
 return `<div class="graph"><div class="canvas">${[0,1,2,3,4].map(i=>`<div class="tick" style="top:${i*25}%"><span>${abbr((4-i)*high/400)}</span></div>`).join('')}
 <svg viewBox="0 0 600 190" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#9f4361" stop-opacity=".30"/><stop offset="1" stop-color="#bf7494" stop-opacity=".015"/></linearGradient></defs>
 <path d="${d}V190H0Z" fill="url(#fill)"/><path d="${d}" fill="none" stroke="#8c3657" stroke-width="2.7" vector-effect="non-scaling-stroke"/></svg>
 ${pts.map(([x,y],i)=>`<button aria-label="${date(i)} · ${money(values[i])}" class="point ${period>7?'compact':''}" style="left:${x/6}%;top:${y/1.9}%;width:${Math.min(34,590/period)}px"><span>${date(i)} · ${money(values[i])}</span></button>`).join('')}
 ${labels.map((i,j)=>`<small class="axis ${j%2&&period===7?'odd':''}" style="left:${i*100/(period-1)}%">${date(i)}</small>`).join('')}</div></div>`;
}
function overview(analytics){
 const sales=series(confirmedOrders,o=>o.total),qty=series(confirmedOrders,()=>1),newUsers=series(data.customers,()=>1);
 const recent=confirmedOrders.filter(o=>today()-day(o.created_at)<period);
 const salesById=Object.create(null);
 recent.forEach(o=>o.items.forEach(i=>{const row=salesById[i.product_id]??={qty:0,title:i.title,value:0,id:i.product_id};row.qty+=i.quantity;row.value+=i.amount*i.quantity;}));
 const top=Object.values(salesById).sort((a,b)=>b.qty-a.qty||b.value-a.value).slice(0,5);
 const pending=data.requests.filter(r=>['pending','contacted'].includes(r.state)).length;
 const queue=[['orders/confirmed','inventory','Ready to pack',confirmedOrders.filter(o=>o.stage==='confirmed').length],
 ['orders/packed','truck','Awaiting dispatch',confirmedOrders.filter(o=>o.stage==='packed').length],
 ['inventory/low','products','Low stock',allProducts.filter(p=>p.stock==='low').length],
 ['reviews','reviews','Reviews to approve',data.reviews.length],['studio/open','studio','Studio requests',pending]];
 const split=[['Paid online',sum(recent.filter(o=>o.status==='paid'),o=>o.total)],['Cash on delivery',sum(recent.filter(o=>o.status==='cod_confirmed'),o=>o.total)],
 ['Discounts',sum(recent,o=>o.discount)],['Shipping',sum(recent,o=>o.shipping)],['Units sold',sum(recent,o=>sum(o.items,i=>i.quantity))]];
 const breakdown=split.map(([name,value],i)=>`<div class="row"><span>${name}</span><b>${i===4?value:money(value)}</b></div>`).join('');
 const share=Object.entries(recent.reduce((map,o)=>{const key=o.city||'Unspecified';map[key]=(map[key]||0)+o.total;return map;},Object.create(null))).sort((a,b)=>b[1]-a[1]).slice(0,7);
 page.innerHTML=heading(paths[section],`<div class="actions">${range()}${analytics?action('export','','Export CSV','primary'):''}</div>`)+
 `<div class="metrics">${metric('Order value','money',sales,true)}${metric('Orders','orders',qty,false,1)}${metric('Average order','average',sales.map((v,i)=>[v,qty[i]]),true,2,true)}${metric('New customers','customers',newUsers,false,3)}</div>
 <div class="grid">${block('Order value',chart(sales.slice(period)),`<span class="legend">${when(Date.now()-(period-1)*DAY)} – ${when(Date.now())}</span>`,'graphbox')}
 ${analytics?block('Sales breakdown','<div class="pad">'+breakdown+'</div>'):block('Needs attention',`<div class="queue">${queue.map(([url,key,label,n],i)=>`<a href="#${url}"><span class="tone${i%4}">${icon(key,17)}</span>${label}<b>${n}</b></a>`).join('')}</div>`)}
 ${analytics?block('Order value by city','<div class="pad">'+(share.map(([k,v])=>`<div class="city"><span>${h(k)}</span><div><i style="width:${v/share[0][1]*100}%"></i></div><strong>${money(v)}</strong></div>`).join('')||empty('No orders for this period.'))+'</div>'):block('Recent orders',orderTable(orders.slice(0,6),true),'<a href="#orders">View all</a>')}
 ${block('Top products',`<div class="tops">${top.map(p=>action('product',p.id,thumb(p.id)+`<span>${h(p.title)}<small>${p.qty} sold</small></span>`,'seller')).join('')||empty('No items sold yet.')}</div>`,'<a href="#products">Products</a>')}</div>
 <p class="foot">Confirmed orders include COD and shipping, before refunds. Changes compare the previous ${period} days. Dates use IST.</p>`;
 if(analytics)visible=recent;
 if(orders.length===2000||data.customers.length===3000)page.insertAdjacentHTML('beforeend','<p class="foot">Showing up to 2,000 recent orders and 3,000 customers.</p>');
}

function table(head,rows){
 return rows.length?`<div class="scroll"><table><thead><tr>${head.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((t,i)=>'<td data-caption="'+(i&&['Minimum','Cap','Fewest units','Alerts','Price','Confirmed orders','Refund','Order value'].includes(head[i])?head[i]:'')+'">'+t+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:empty('No matching records.');
}
const linkBtn=(key,id,label)=>action(key,id,h(label),'textbtn');
function orderTable(rows,brief=false){
 return table(brief?['Order','Customer','Total','Status']:['Order','Placed','Customer','Payment','Total','Status',''],
 rows.map(o=>{
 const id=linkBtn('order',o.id,short(o.id)),buyer=h(o.recipient||'Customer'),total=money(o.total),status=stageBadge(o);
 return brief?[id,buyer,total,status]:[id,when(o.created_at,true),buyer+`<small>${h(o.city)}</small>`,o.status==='paid'?'Paid online':o.status==='cod_confirmed'?'COD':'Pending',total,status,action('order',o.id,'Manage')];
 }));
}
const stockNames={low:'Low stock',counted:'In stock',out:'Out of stock',catalog:'Available'};
const openCases=['Requested','Approved','Received'];
const filterMap={orders:{...stageNames,paid:'Paid online',cod_confirmed:'Cash on delivery'},inventory:{...stockNames,watched:'Stock alerts'},products:stockNames,
 studio:{open:'Open',consultation:'Consultations',tailoring:'Tailoring',confirmed:'Confirmed',declined:'Declined',cancelled:'Cancelled'},
 returns:{open:'Open',closed:'Closed'},customers:{repeat:'Repeat buyers',new:'Last 30 days'}};
function listing(){
 const prod=['products','inventory'].includes(section);
 const extra=section==='orders'?action('export','',icon('download',17)+'Export CSV'):section==='products'?action('product','',icon('plus',17)+'Add product','primary'):section==='returns'?action('case','','New case','primary'):'';
 page.innerHTML=heading(paths[section],extra)+`<section class="box list"><div class="filters"><label>${icon('search',17)}<input id="search" type="search" aria-label="Search" placeholder="${prod?'Search by product or SKU':section==='orders'?'Search by order, name or city':'Search '+paths[section].toLowerCase()}" value="${h(search)}"></label>
 ${filterMap[section]?`<select id="filter" aria-label="Filter ${paths[section]}">${Object.entries({all:'All '+paths[section].toLowerCase(),...filterMap[section]}).map(([k,v])=>opt(k,v,filter)).join('')}</select>`:''}
 ${prod?`<select id="category" aria-label="Category">${opt('','All categories',category)}${[...new Set(allProducts.map(p=>p.type))].filter(Boolean).sort().map(t=>opt(t,t,category)).join('')}</select>`:''}</div><div id="records"></div></section>`+
 (section==='inventory'?'<p class="foot">Low stock means 3 or fewer units in a tracked option. A dash means the store only tracks availability. Edit a product to start counting.</p>':'');
 listRows();
}
function listRows(){
 const q=search.toLowerCase().trim().replace(/^#/,'');
 const matches=(...a)=>a.join(' ').toLowerCase().includes(q);
 const all=filter==='all';
 let fn;
 if(section==='orders'){
  visible=orders.filter(o=>(all||[stage(o),o.status].includes(filter))&&matches(o.id,o.recipient,o.city,o.carrier,o.tracking,...o.items.map(i=>i.title)));
  fn=orderTable;
 }else if(section==='products'||section==='inventory'){
  visible=allProducts.filter(p=>(all||p.stock===filter||(filter==='watched'&&p.watched))&&(!category||p.type===category)&&matches(p.title,p.sku,p.type,p.id));
  visible.sort((a,b)=>section==='inventory'?b.watched-a.watched||(a.units??Infinity)-(b.units??Infinity):Number(overrides.has(b.id))-Number(overrides.has(a.id)));
  fn=rows=>table(['Product','Category','Price','Stock','Fewest units','Alerts',''],rows.map(p=>[
   `<div class="product">${thumb(p.id)}<div>${linkBtn('product',p.id,p.title)}<small>${h(p.sku.split(',')[0])}</small></div></div>`,h(p.type),money(p.price*100),badge(stockNames[p.stock],p.stock),p.units??'—',p.watched,action('product',p.id,'Edit')]));
 }else if(section==='customers'){
  visible=data.customers.filter(c=>(all||(filter==='new'?today()-day(c.created_at)<30:c.orders.filter(confirmed).length>=2))&&matches(c.name,c.email));
  fn=rows=>table(['Customer','Joined','Confirmed orders','Order value',''],rows.map(c=>[linkBtn('customer',c.id,c.name||'Customer')+`<small>${h(c.email)}</small>`,when(c.created_at,true),c.orders.filter(confirmed).length,money(sum(c.orders.filter(confirmed),o=>o.total)),action('customer',c.id,'History')]));
 }else if(section==='studio'){
  visible=data.requests.filter(r=>(all||[r.kind,r.state].includes(filter)||(filter==='open'&&['pending','contacted'].includes(r.state)))&&matches(r.phone,r.kind,counts.get(r.product_id)?.title,r.choices));
  fn=rows=>table(['Service','Product','Requested','Status',''],rows.map(r=>[r.kind==='consultation'?'Video consultation':'Tailoring',`<div class="product">${thumb(r.product_id)}${h(counts.get(r.product_id)?.title)}</div>`,when(r.created*1000,true),badge(r.state,r.state),action('request',r.id,'Details')]));
 }else if(section==='reviews'){
  visible=data.reviews.filter(r=>matches(counts.get(r.product_id)?.title,r.review_text));
  fn=rows=>table(['Product','Rating','Review','Submitted',''],rows.map(r=>[`<div class="product">${thumb(r.product_id)}${h(counts.get(r.product_id)?.title)}</div>`,r.rating+' / 5',h(r.review_text.slice(0,90)),when(r.created_at,true),action('review',r.id,'Review')]));
 }else{
  visible=data.returns.filter(r=>(all||openCases.includes(r.state)===(filter==='open'))&&matches(r.order_id,r.reason,r.kind,r.reference,r.submission?.details||'',r.submission?.items.map(i=>i.title).join(' ')||''));
  fn=rows=>table(['Order','Type','Reason','Status','Refund',''],rows.map(r=>[linkBtn('order',r.order_id,short(r.order_id)),h(r.kind),h(r.reason),badge(r.state),r.refund?money(r.refund):'—',action('case',r.order_id,'Details')]));
 }
 const n=visible.length;
 pageNo=Math.min(pageNo,Math.max(0,Math.ceil(n/12)-1));
 const start=pageNo*12;
 $('#records').innerHTML=fn(visible.slice(start,start+12))+`<div class="pager">${n?num(start+1)+'–'+num(Math.min(n,start+12))+' of '+num(n):'0 records'}<div><button data-act="prev" ${start?'':'disabled'}>Previous</button><button data-act="next" ${start+12>=n?'disabled':''}>Next</button></div></div>`;
}
function field(label,name,value='',type='text',attrs=''){return `<label>${label}<input name="${name}" type="${type}" value="${h(value)}" ${attrs}></label>`;}
function choose(label,name,items,selected){return `<label>${label}<select name="${name}">${Object.entries(items).map(([k,t])=>opt(k,t,selected)).join('')}</select></label>`;}
const check=(name,text,on)=>`<label class="check"><input type="checkbox" name="${name}" ${on?'checked':''}>${text}</label>`;
const save=(text='Save changes')=>`<button type="submit" class="primary">${text}</button>`;
const form=(name,body,id='')=>`<form data-form="${name}" data-id="${h(id)}">${body}<p class="error" role="alert"></p></form>`;
function drawer(title,body){
 panel.innerHTML=`<div class="bar"><h2 id="panel-title">${h(title)}</h2><button type="button" class="icon" data-act="close" aria-label="Close">${icon('close')}</button></div><div class="detail">${body}</div>`;
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
}
const row=(key,value)=>`<div class="row"><span>${h(key)}</span><strong>${h(value)}</strong></div>`;
function orderPanel(id){
 const o=orders.find(o=>o.id===id);
 if(!o)return toast('Order outside the displayed history.');
 const choices=Object.entries(stageNames).slice(Math.max(1,Object.keys(stageNames).indexOf(o.stage)),5);
 const steps=Object.fromEntries(choices);
 const items=o.items.map(x=>`<div class="item">${thumb(x.product_id)}<span>${h(x.title)}<small>${h(x.variant_name)} · Qty ${x.quantity}</small></span><b>${money(x.amount*x.quantity)}</b></div>`).join('');
 drawer('Order '+short(id),`<div class="line">${stageBadge(o)}${when(o.created_at,true)}</div><p class="hint">${h(id)}</p>
 <h3>${h(o.recipient)}</h3><p>${h(o.city)}</p>${items}
 ${row('Subtotal',money(o.subtotal))}${o.discount?row(o.coupon,'−'+money(o.discount)):''}${row('Delivery',money(o.shipping))}${row(o.status==='paid'?'Paid online':o.status==='cod_confirmed'?'Cash on delivery':'Payment pending',money(o.total))}
 ${confirmed(o)?`<div class="actions">${action('address',o.id,'Delivery label')}${action('case',o.id,data.returns.some(r=>r.order_id===id)?'View case':'Return or exchange')}</div>
 <h3>Shipment</h3>${o.stage==='delivered'?row(o.carrier||'Delivered',o.tracking):form('shipment',
 choose('Stage','stage',steps,o.stage==='confirmed'?'packed':o.stage)+field('Courier','carrier',o.carrier,'text','maxlength="60"')+field('Tracking number','tracking',o.tracking,'text','maxlength="80"')+save('Update shipment'),id)}`:''}`);
}
async function productPanel(id){
 const item=counts.get(id),p=products[id],edit=overrides.get(id);
 const detail=p&&id?(await request('/data/details/'+p[7]+'.json'))[id]:null;
 const colour=edit?.colour||detail?.facts?.Colour||'',fabric=edit?.fabric||detail?.facts?.Fabric||'';
 const variants=edit?.variants||detail?.variants||[{name:'Default Title',available:true,price:''}];
 const types=[...new Set(allProducts.map(p=>p.type))].filter(Boolean);
 const rows=variants.map((v,i)=>`<fieldset><legend>${h(v.name==='Default Title'?v.sku||'Stock and price':v.name)}</legend>
 <div class="duo">${field('Price (₹)','amount'+i,v.price,'number','required min=".01" max="10000000" step=".01"')}${field('Units','units'+i,v.units??'','number','min="0" max="1000000" placeholder="Untracked"')}</div>${check('enabled'+i,'Available for sale',v.available)}</fieldset>`).join('');
 const basic=id?`<div class="product">${thumb(id)}<div>${h(item.type)}<small>${h(item.sku)}</small></div></div>`:choose('Category','category',Object.fromEntries(types.map(t=>[t,t])),'Saree')+field('SKU','sku','','text','required maxlength="65"');
 drawer(id?'Product details':'Add product',form('product',basic+field('Product name','title',item?.title||'','text','required maxlength="180"')+
 `<div class="duo">${field('Colour','colour',colour)}${field('Fabric','fabric',fabric)}</div>
 <label>${id?'Replace main photo':'Main photo'}<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" ${id?'':'required'}></label>
 <p class="hint">JPG, PNG or WebP up to 3.5 MB. Leave units blank to track availability only. Zero marks the option sold out.</p>`+rows+
 `<input type="hidden" name="revision" value="${edit?.revision||0}">${data.editableCatalog?save(id?'Save product':'Add product'):'Prices and stock are controlled by the inventory system.'}`,id));
}
function casePanel(id){
 const c=data.returns.find(r=>r.order_id===id);
 if(!c){
 const eligible=confirmedOrders.filter(o=>!data.returns.some(r=>r.order_id===o.id));
 if(!eligible.length)return drawer('New case',empty('No eligible orders.'));
 const choices=Object.fromEntries(eligible.map(o=>[o.id,short(o.id)+' · '+o.recipient+' · '+money(o.total)]));
 return drawer('New case',form('return',choose('Order','id',choices,id)+choose('Request','kind',{Return:'Return',Exchange:'Exchange',Refund:'Refund'})+
 '<label>Reason<textarea name="reason" required maxlength="450"></textarea></label><input type="hidden" name="action" value="new">'+save('Create case')));
 }
 const next=c.kind==='Exchange'?'Exchanged':'Refund recorded';
 const actions=c.state==='Requested'?['Approved','Declined']:c.state==='Approved'?['Received',next]:c.state==='Received'?[next]:[];
 const s=c.submission;
 const request=s?`<h3>Customer request</h3>
   ${s.items.map(i=>`<div class="product return-item">${thumb(i.product_id)}<span>${i.quantity} × ${h(i.title)}${i.variant_name?' · '+h(i.variant_name):''}</span></div>`).join('')}
   ${row('Reason',c.reason)}${s.details?`<p class="case-message">${h(s.details)}</p>`:''}
   ${s.photoCount?`<div class="case-photos">${Array.from({length:s.photoCount},(_,i)=>{
    const src='/api/admin/return-photo/'+encodeURIComponent(id)+'/'+i;
    return `<a href="${src}" target="_blank" rel="noopener" aria-label="Open photo ${i+1} in a new tab"><img src="${src}" alt="Photo ${i+1}"></a>`;
   }).join('')}</div>`:''}`:`<p>${h(c.reason)}</p>`;
 const decision=c.state==='Requested';
 const options=decision?'<label>Next status<select name="state" required><option value="">Choose a decision</option><option>Approved</option><option>Declined</option></select></label><label>Message to customer (optional)<textarea name="note" maxlength="450" placeholder="Give return instructions or explain your decision"></textarea></label><p class="hint">This message appears in the customer’s order.</p>'
   :choose('Next status','state',Object.fromEntries(actions.map(t=>[t,t])));
 drawer(c.kind+' '+short(id),row('Status',c.state)+request+
   (c.decision_note?`<h3>Message to customer</h3><p class="case-message">${h(c.decision_note)}</p>`:'')+
   (c.refund?row('Refund recorded',money(c.refund))+row('Reference',c.reference):'')+(actions.length?form('return',
   options+`<div id="refund" ${actions[0]===next&&next==='Refund recorded'?'':'hidden'}><p>Only record a refund already issued through your payment provider. No money will be sent.</p>${field('Amount (₹)','refund','','number','min="0.01" step="0.01"')}${field('Payment reference','reference')}</div>`+save(),id):''));
}
function servicePanel(kind,id){
 const review=kind==='review',r=(review?data.reviews:data.requests).find(x=>x.id===id);
 const media=r.media_type?`<${r.media_type.startsWith('video/')?'video controls':'img'} class="review-img" src="/api/admin/media/${h(id)}" ${r.media_type.startsWith('video/')?'></video>':'alt="Customer review">'}`:'';
 const actions=review?{published:'Publish',rejected:'Reject'}:['pending','contacted'].includes(r.state)?{...(r.state==='pending'?{contacted:'Mark contacted'}:{}),confirmed:'Confirm',declined:'Decline'}:{};
 drawer(review?'Customer review':'Studio request',`<div class="product">${thumb(r.product_id)}${h(counts.get(r.product_id)?.title)}</div>`+
 (review?`<h3>${r.rating} / 5</h3><p>${h(r.review_text)}</p>${media}`:row('Status',r.state)+row('Service',r.kind)+row('Contact',r.phone||'Removed')+Object.entries(JSON.parse(r.choices)).map(([k,v])=>row(k,v)).join(''))+
 (Object.keys(actions).length?form(kind,choose('Decision','state',actions)+save('Save decision'),id):''));
}
function offers(){
 const list=table(['Code','Discount','Minimum','Cap','Status',''],data.coupons.map(x=>[h(x.code),x.percent+'%',money(x.minimum),money(x.cap),badge(x.active?'Active':'Paused',x.active?'delivered':''),action('coupon',x.code,'Edit')]));
 const banner=data.settings.find(s=>s.name==='announcement')?.value;
 page.innerHTML=heading('Promotions',action('coupon','','New coupon','primary'))+block('Checkout coupons',list)+block('Store announcement',form('banner',field('Banner text','message',banner||'','text','maxlength="125" placeholder="Leave empty for the original store message"')+save('Save announcement')));
}
function couponPanel(id){
 const c=data.coupons.find(x=>x.code===id)||{minimum:500000,cap:50000,percent:10,active:false};
 const moneyArgs='required step="0.01" max="10000000"';
 drawer(id?'Edit coupon':'New coupon',form('coupon',field('Coupon code','code',id,'text',id?'readonly':'required minlength="3" maxlength="32"')+
 field('Discount (%)','percent',c.percent,'number','required min="1" max="100"')+field('Minimum order (₹)','minimum',c.minimum/100,'number',moneyArgs+' min="0"')+
 field('Maximum discount (₹)','cap',c.cap/100,'number',moneyArgs+' min="0.01"')+check('active','Active at checkout',c.active)+save('Save coupon'),id));
}
function staff(){
 page.innerHTML=heading('Staff access')+block('Store owner','<div class="pad"><p>Only your verified owner login can manage the store. Planning a role here does not invite anyone or grant access.</p></div>',badge('Owner only','delivered'))+
 block('Role plans',table(['Email','Proposed role',''],data.roles.map(r=>[h(r.email),h(r.role),action('removePlan',r.email,'Remove')]))+form('role',field('Staff email','email','','email','required maxlength="150"')+choose('Proposed role','role',{'Catalogue editor':'Catalogue editor',Fulfilment:'Fulfilment',Analyst:'Analyst'})+save('Save plan')));
}

let changing=false;
async function change(path,d){
 if(changing||loading)throw Error('Please wait until the current update finishes.');
 changing=true;
 try{
  await request('/api/admin/'+path,'PUT',d);
  panel.close();
  await load(false,false);
  if(path==='product'&&section==='products'){search='';filter='all';category='';pageNo=0;}
  route(false);
  toast('Changes saved');
 }finally{changing=false;}
}
const paise=x=>Math.round(Number(x)*100);
document.addEventListener('submit',async e=>{
 const form=e.target;if(!form.dataset.form)return;
 e.preventDefault();
 const f=new FormData(form),d=Object.fromEntries(f),id=form.dataset.id,k=form.dataset.form;
 const err=form.querySelector('.error'),btn=form.querySelector('button[type=submit]');
 err.textContent='';btn.disabled=true;
 try{
  if(id)d.id=id;
  if(k==='product'){
   d.revision=Number(d.revision);d.variants=[];
   for(const field of ['fabric','colour'])if(form.elements[field].defaultValue===d[field])d[field]=overrides.get(id)?.[field]||'';
   for(let i=0;f.has('amount'+i);i++){
    d.variants.push({amount:paise(f.get('amount'+i)),units:f.get('units'+i)===''?null:Number(f.get('units'+i)),available:f.has('enabled'+i)});
    for(const key of ['amount','units','enabled'])delete d[key+i];
   }
   if(d.photo?.size){
    if(d.photo.size>3500000)throw Error('Choose an image up to 3.5 MB.');
    const bitmap=await createImageBitmap(d.photo).catch(()=>null);if(!bitmap)throw Error('Choose a readable product image.');
    bitmap.close();d.photo=(await request('/api/admin/photo','PUT',d.photo)).photo;
   }else delete d.photo;
  }else if(k==='shipment'){
    d.before=orders.find(o=>o.id===id).stage;
  }else if(k==='coupon'){
    if(!id&&data.coupons.some(x=>x.code===d.code.toUpperCase().trim()))throw Error('This code exists. Edit it from Promotions.');
    d.active=f.has('active');d.percent=Number(d.percent);d.minimum=paise(d.minimum);d.cap=paise(d.cap);
  }else if(k==='return'&&d.state==='Refund recorded'){
    if(!d.reference.trim()||!d.refund)throw Error('Enter the amount and payment reference.');
    d.refund=paise(d.refund);
  }
  await change(k,d);
 }catch(ex){err.textContent=ex.message;}
 finally{btn.disabled=false;}
});
function download(){
 const rows=[['Order ID','Placed (UTC)','Payment','Stage','Total (INR)','Discount (INR)'],...visible.map(o=>[o.id,o.created_at,o.status,stage(o),(o.total/100).toFixed(2),(o.discount/100).toFixed(2)])];
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='Sunshine-Sarees-'+section+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 const {act,id}=b.dataset;
 try{
  if(act==='close')panel.close();
  if(act==='reload')location.reload();
  if(act==='prev'||act==='next'){pageNo+=act==='prev'?-1:1;listRows();$('.filters').scrollIntoView({block:'nearest'});}
  if(act==='export')download();
  if(act==='order')orderPanel(id);
  if(act==='coupon')couponPanel(id);
  if(act==='product')await productPanel(id);
  if(act==='case')casePanel(id);
  if(act==='removePlan')await change('role',{email:id,role:'Remove'});
  if(act==='review'||act==='request')servicePanel(act,id);
  if(act==='customer'){
    const c=customers.get(id);drawer(c.name||'Customer',`<p>${h(c.email)}</p>${row('Customer since',when(c.created_at,true))}${row('Confirmed order value',money(sum(c.orders.filter(confirmed),o=>o.total)))}<h3>Order history</h3>${orderTable(c.orders,true)}`);
  }
  if(act==='address'){
    const {address:a}=await request('/api/admin/address/'+id);
    const order=orders.find(x=>x.id===id);
    const label=`<div class="printcard"><h3>Sunshine Sarees</h3><p>${h(short(id))} · ${order.status==='paid'?'Paid online':'Collect '+money(order.total)+' on delivery'}</p><b>${h(a.name)}</b><p>${[a.line1,a.line2,a.city,a.region,a.postal_code,a.country,a.phone].filter(Boolean).map(h).join('<br>')}</p>${row(order.carrier||'Tracking',order.tracking||'Pending')}<small>${h(id)}</small></div>`;
    drawer('Delivery label',label+`<div class="actions">${action('order',id,'Back to order')}${action('print','','Print label','primary')}</div>`);
  }
  if(act==='print')window.print();
 }catch(ex){if(panel.open){const msg=document.createElement('p');msg.textContent=ex.message;panel.querySelector('.detail')?.prepend(msg);}else toast(ex.message);}
});
$('#menu').innerHTML=icon('menu',22);$('#menu').onclick=()=>menu(true);$('#shade').onclick=()=>menu(false);
$('#reload').innerHTML=icon('refresh',18);$('#reload').onclick=()=>load(false).then(()=>toast('Data refreshed')).catch(()=>{});
$('.shop').insertAdjacentHTML('afterbegin',icon('shop',17));
$('nav').onclick=e=>{if(e.target.closest('a'))menu(false);};
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false);});
panel.onclose=()=>{if(!panel.open)panel.innerHTML='';};
document.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;pageNo=0;listRows();}});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='range'){period=Number(t.value);route(false);}
 if(t.id==='filter'){filter=t.value;pageNo=0;listRows();}
 if(t.id==='category'){category=t.value;pageNo=0;listRows();}
 if(t.name==='state'&&$('#refund'))$('#refund').hidden=t.value!=='Refund recorded';
});
window.addEventListener('hashchange',()=>route());
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(a&&location.hash===a.hash&&Object.hasOwn(paths,a.hash.slice(1)))route();
});
window.addEventListener('pagehide',()=>{$('#app').hidden=true;panel.close();});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
load(true).catch(()=>{});
