// Administration is routed only through the existing verified owner session.
// Staff plans are notes and intentionally have no effect on authorization.
const shopRows=async(db,sql,...values)=>(await query(db,sql,...values).all()).results;
const shopLimit=(n,max,min=0)=>{if(!Number.isSafeInteger(n)||n<min||n>max)fail(400,'Check the amount or quantity.');return n;};
function shopText(x,n){if(typeof x!=='string'||!x.trim()||x.trim().length>n)fail(400,'Please check the required fields.');return x.trim();}
async function productChanges(db,privateView=false){
  const [p,c]=await db.batch([query(db,'SELECT * FROM boutique_products'),query(db,'SELECT * FROM boutique_stock')]);
  const rows=p.results,counts=c.results;
  const stock=new Map(counts.map(s=>[s.product_id+'_'+s.variant_index,s.units]));
  return rows.map(({id,record,revision})=>{
    const p=JSON.parse(record);delete p.marker;
    const variants=p.variants.map((v,i)=>{
      const units=stock.get(id+'_'+i)??null;
      return privateView?{...v,units}:{...v,available:v.available&&units!==0};
    });
    const base=p.base.slice();
    if(!privateView){
      const active=variants.filter(v=>v.available);
      base[4]=active.length>0;
      base[2]=Math.min(...(active.length?active:variants).map(v=>v.price));
    }
    return {id,...p,base,variants,...(privateView?{revision}:{})};
  });
}
async function shopPublic(env,path){
  if(path==='/api/storefront'){
    const changes=await productChanges(env.DB);
    const row=await query(env.DB,"SELECT value FROM boutique_settings WHERE name='announcement'").first();
    return json({changes,announcement:row?.value||''});
  }
  if(!/^\/api\/catalog-image\/[a-f0-9-]{36}$/.test(path))fail(404,'Image unavailable.');
  const obj=await env.REVIEW_MEDIA?.get('catalog/'+path.split('/').pop());
  if(!obj)fail(404,'Image unavailable.');
  return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata?.contentType||'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=86400'}});
}
async function shopOffer(db,value,subtotal){
  const code=asText(value,41).toUpperCase();
  if(!code)return promotion('',subtotal);
  const row=await query(db,'SELECT * FROM boutique_offers WHERE code=?',code).first();
  if(!row)return promotion(value,subtotal);
  if(!row.active)fail(400,'That coupon is not available.','coupon_invalid');
  if(subtotal<row.minimum)fail(409,'Minimum order value is ₹'+(row.minimum/100).toLocaleString('en-IN')+' before delivery.','coupon_invalid');
  return {coupon:code,discount:Math.min(row.cap,Math.floor(subtotal*row.percent/100)),terms:row};
}
async function adminProduct(env,d){
  const db=env.DB;
  const catalog=await rawCatalog(env,'/data/products.json');
  const id=d.id||('8'+Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>String(n).padStart(10,'0')).join(''));
  if(!/^\d{1,24}$/.test(id))fail(400,'Select a product.');
  const prior=await query(db,'SELECT * FROM boutique_products WHERE id=?',id).first();
  const saved=prior?JSON.parse(prior.record):null;
  if(!saved&&!catalog[id]&&d.id)fail(404,'This product is missing.');
  const title=shopText(d.title,180),added=!catalog[id],photo=d.photo||saved?.photo||'';
  if(photo&&(!/^\/api\/catalog-image\/[a-f0-9-]{36}$/.test(photo)||!await env.REVIEW_MEDIA?.head('catalog/'+photo.split('/').pop())))fail(400,'Upload a product image.');
  if(added&&!photo)fail(400,'Choose a photo for the new product.');
  const base=saved?.base||catalog[id]||['ss-'+id,title,0,null,true,[],d.category,0];
  if(added&&!Object.values(catalog).some(x=>x[6]&&x[6]===base[6]))fail(400,'Choose a category.');
  base[1]=title;
  if(photo)base[5]=[photo,...base[5].filter(url=>url!==photo)].slice(0,2);
  const old=saved?.variants||(added?[{name:'Default Title',sku:shopText(d.sku,65)}]:(await rawCatalog(env,'/data/details/'+base[7]+'.json'))[id].variants);
  if(!Array.isArray(d.variants)||!old.length||old.length!==d.variants.length)fail(400,'Check product options.');
  const counts=[];
  const variants=old.map((v,i)=>{
    const value=d.variants[i];
    const price=shopLimit(value.amount,1000000000,1)/100;
    if(value.units!==null)counts.push([i,shopLimit(value.units,1000000)]);
    return {...v,price,available:value.available===true,compare:price===v.price?v.compare:null};
  });
  const record=JSON.stringify({base,variants,added,photo,colour:asText(d.colour,65),fabric:asText(d.fabric,100)});
  const rev=shopLimit(d.revision,100000000);
  if((prior?.revision??0)!==rev)fail(409,'Stock or details changed. Refresh and reopen the product.');
  // A unique write marker makes the count updates conditional even with simultaneous changes.
  const marker=crypto.randomUUID();
  const doc=JSON.stringify({...JSON.parse(record),marker});
  const guard="EXISTS (SELECT 1 FROM boutique_products WHERE id=? AND json_extract(record,'$.marker')=?)";
  const statements=[rev?query(db,'UPDATE boutique_products SET record=?,revision=revision+1 WHERE id=? AND revision=? RETURNING id',doc,id,rev):
    query(db,'INSERT OR IGNORE INTO boutique_products(id,record) VALUES(?,?) RETURNING id',id,doc),
    query(db,'DELETE FROM boutique_stock WHERE product_id=? AND '+guard,id,id,marker)];
  if(counts.length)statements.push(query(db,"INSERT INTO boutique_stock SELECT ?,json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?) WHERE "+guard,id,JSON.stringify(counts),id,marker));
  const [updated]=await db.batch(statements);
  if(!updated.results.length)fail(409,'Stock changed. Refresh and reopen the product.');
  return json({id});
}
async function adminData(env){
  const db=env.DB;
  const [orders,items,customers,reviews,requests,returns,coupons,settings,roles,changes,watches]=await Promise.all([
    shopRows(db,`SELECT o.id,o.customer_id,o.created_at,o.total,o.subtotal,o.coupon,o.discount,o.shipping,o.status,o.method,
      json_extract(o.delivery_json,'$.name') AS recipient, json_extract(o.delivery_json,'$.city') AS city,
      COALESCE(s.stage,'confirmed') AS stage,COALESCE(s.carrier,'') AS carrier,COALESCE(s.tracking_number,'') AS tracking
      FROM orders o LEFT JOIN shipments s ON s.order_id=o.id WHERE o.status IN ('paid','cod_confirmed','pending','creating')
      ORDER BY o.created_at DESC,o.id DESC LIMIT 2000`),
    shopRows(db,`SELECT order_id,product_id,title,quantity,variant_name,amount FROM order_items WHERE order_id IN
       (SELECT id FROM orders WHERE status IN ('paid','cod_confirmed','pending','creating') ORDER BY created_at DESC,id DESC LIMIT 2000)`),
    shopRows(db,`SELECT id,name,COALESCE(contact_email,email) AS email,created_at FROM customers ORDER BY created_at DESC LIMIT 3000`),
    shopRows(db,"SELECT "+publicReviewFields+",state FROM product_reviews WHERE state='pending' ORDER BY created_at LIMIT 200"),
    shopRows(db,`SELECT id,product_id,phone,kind,choices,state,created FROM studio_requests ORDER BY (state IN ('pending','contacted')) DESC,created DESC LIMIT 300`),
    shopRows(db,"SELECT * FROM boutique_returns ORDER BY (state IN ('Requested','Approved','Received')) DESC,updated DESC,rowid DESC LIMIT 1000"),
    shopRows(db,'SELECT * FROM boutique_offers ORDER BY code'),
    shopRows(db,'SELECT * FROM boutique_settings'),shopRows(db,'SELECT * FROM boutique_role_plans ORDER BY email'),
    productChanges(db,true),shopRows(db,'SELECT product_id,count(*) AS n FROM stock_watches GROUP BY product_id')
  ]);
  if(!coupons.some(v=>v.code===offer.code))coupons.unshift({...offer,active:1});
  const groups=new Map(orders.map(o=>[o.id,o.items=[]]));
  for(const item of items)groups.get(item.order_id)?.push(item);
  const cases=returns.map(({customer_request,...record})=>{
    if (!customer_request) return record;
    const {items,details,photoCount}=JSON.parse(customer_request);
    return {...record,submission:{items,details,photoCount}};
  });
  return json({orders,customers,reviews,requests,returns:cases,coupons,settings,roles,changes,watches,demo:false,editableCatalog:env.CHECKOUT_STOCK_MODE==='catalog'});
}
async function adminDelivery(db,d){
  const stage=d.stage, next=dispatchStages.indexOf(stage);
  const carrier=asText(d.carrier,60),tracking=asText(d.tracking,80);
  if(next<1||next<dispatchStages.indexOf(d.before)||!dispatchStages.includes(d.before)||
    (next>=2&&(!carrier||!tracking))||(tracking&&!/^[\w -]+$/.test(tracking)))fail(400,'Choose a valid stage, courier and tracking number.');
  const row=await query(db,`INSERT INTO shipments(order_id,stage,carrier,tracking_number)
    SELECT id,?,?,? FROM orders WHERE id=? AND status IN ('paid','cod_confirmed')
      AND COALESCE((SELECT stage FROM shipments WHERE order_id=orders.id),'confirmed')=?
    ON CONFLICT(order_id) DO UPDATE SET stage=excluded.stage,carrier=excluded.carrier,tracking_number=excluded.tracking_number,updated_at=CURRENT_TIMESTAMP
    WHERE shipments.stage=? AND shipments.stage!='delivered'`,stage,carrier,tracking,d.id,d.before,d.before).run();
  if(!row.meta.changes)fail(409,'This order changed or cannot be shipped. Refresh to review.');
  return json({stage});
}
async function adminReturn(db,d){
  const order=await query(db,"SELECT total FROM orders WHERE id=? AND status IN ('paid','cod_confirmed')",d.id).first();
  if(!order)fail(400,'Select a confirmed order.');
  if(d.action==='new'){
    if(!['Return','Exchange','Refund'].includes(d.kind))fail(400,'Select a reason.');
    const result=await query(db,"INSERT OR IGNORE INTO boutique_returns(order_id,kind,reason,state) VALUES(?,?,?,'Requested')",d.id,d.kind,shopText(d.reason,450)).run();
    if(!result.meta.changes)fail(409,'There is already a case for this order.');
    return json({ok:true});
  }
  const c=await query(db,"SELECT * FROM boutique_returns WHERE order_id=?",d.id).first();
  if(!c||!(c.state==='Requested'?['Approved','Declined']:c.state==='Approved'?['Received',c.kind==='Exchange'?'Exchanged':'Refund recorded']:c.state==='Received'?[c.kind==='Exchange'?'Exchanged':'Refund recorded']:[]).includes(d.state))fail(409,'Check the current return status.');
  const refund=d.state==='Refund recorded';
  const note=c.state==='Requested'?asText(d.note,450):c.decision_note;
  const r=await query(db,'UPDATE boutique_returns SET state=?,refund=?,reference=?,decision_note=?,updated=CURRENT_TIMESTAMP WHERE order_id=? AND state=?',
    d.state,refund?shopLimit(d.refund,order.total,1):0,refund?shopText(d.reference,90):'',note,d.id,c.state).run();
  if(!r.meta.changes)fail(409,'This request has already changed.');
  return json({ok:true});
}
async function adminApi(request,env,user,path,ctx){
  if(!user)fail(401,'Sign in to the store with your verified owner account.');
  if(!managesShop(env,user)||await sha(user.email.toLowerCase())!==managerDigest)fail(403,'Only the verified store owner can open this dashboard.');
  const db=env.DB;
  if(request.method==='GET'){
    const photo=path.match(/^\/api\/admin\/return-photo\/([a-f0-9-]{36})\/([0-2])$/);
    if(photo)return returnPhoto(env,photo[1],Number(photo[2]));
    if(path==='/api/admin/data')return adminData(env);
    if(path==='/api/admin/notifications')return json(await notificationAdmin(env));
    if(path.startsWith('/api/admin/address/')){
      const row=await query(db,"SELECT delivery_json FROM orders WHERE id=? AND status IN ('paid','cod_confirmed')",path.split('/').pop()).first();
      if(!row)fail(404,'Order unavailable.');
      return json({address:JSON.parse(row.delivery_json)});
    }
    if(path.startsWith('/api/admin/media/'))return reviewMedia(env,user,path.split('/').pop());
    fail(404,'Page unavailable.');
  }
  writeOrigin(request);
  if(request.method!=='PUT')fail(405,'Action unavailable.');
  if(path==='/api/admin/review')return moderation(env,user,request);
  if(path==='/api/admin/request')return studioRequests(request,env,user,true);
  if(path==='/api/admin/photo'){
    if(!env.REVIEW_MEDIA)fail(503,'Image storage is unavailable.');
    const bytes=await body(request,3500000),mime=mediaKind(bytes);
    if(!mime.startsWith('image/'))fail(415,'Upload a JPG, PNG or WebP.');
    const id=crypto.randomUUID();
    await env.REVIEW_MEDIA.put('catalog/'+id,bytes,{httpMetadata:{contentType:mime}});
    return json({photo:'/api/catalog-image/'+id});
  }
  const d=await readJson(request);
  if(path==='/api/admin/product'){
    if(env.CHECKOUT_STOCK_MODE!=='catalog')fail(409,'Inventory is managed separately in this checkout mode.');
    return adminProduct(env,d);
  }
  if(path==='/api/admin/shipment'){
    const result=await adminDelivery(db,d);
    if(d.stage!==d.before)scheduleUpdate(env,ctx,d.id,d.stage);
    return result;
  }
  if(path==='/api/admin/return'){
    const result=await adminReturn(db,d);
    const event=d.action==='new'?'requested':d.state.toLowerCase().replaceAll(' ','_');
    scheduleUpdate(env,ctx,d.id,event);
    return result;
  }
  if(path==='/api/admin/coupon'){
    const code=shopText(d.code,32).toUpperCase();
    if(!/^[A-Z0-9_-]{3,32}$/.test(code))fail(400,'Enter a coupon code with 3–32 letters, numbers, dashes or underscores.');
    await query(db,'INSERT INTO boutique_offers VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET minimum=excluded.minimum,percent=excluded.percent,cap=excluded.cap,active=excluded.active',code,shopLimit(d.minimum,1000000000),shopLimit(d.percent,100,1),shopLimit(d.cap,1000000000,1),d.active?1:0).run();
  }else if(path==='/api/admin/banner'){
    await query(db,"INSERT INTO boutique_settings VALUES('announcement',?) ON CONFLICT(name) DO UPDATE SET value=excluded.value",asText(d.message,125)).run();
  }else if(path==='/api/admin/role'){
    const email=shopText(d.email,150).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['Catalogue editor','Fulfilment','Analyst','Remove'].includes(d.role))fail(400,'Check the email address and role.');
    if(d.role==='Remove')await query(db,'DELETE FROM boutique_role_plans WHERE email=?',email).run();
    else await query(db,'INSERT INTO boutique_role_plans VALUES(?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role',email,d.role).run();
  }else fail(404,'Unknown action.');
  return json({ok:true});
}
