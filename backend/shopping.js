// All money in the Worker is integer paise, including discounts and delivery.
const offer = {code:'SUNSHINE10',minimum:500000,percent:10,cap:50000};
function promotion(value,subtotal) {
  const coupon=typeof value==='string' ? value.trim().toUpperCase() : '';
  if (!coupon) return {coupon:'',discount:0};
  if (coupon!==offer.code) fail(400,'That coupon is not available.','coupon_invalid');
  if (subtotal<offer.minimum) fail(409,'Add items worth at least ₹5,000 before delivery to use SUNSHINE10.','coupon_invalid');
  return {coupon,discount:Math.min(offer.cap,Math.floor(subtotal*offer.percent/100))};
}
function serves(config,pin) {
  return config.fee!==null && /^[1-9]\d{5}$/.test(pin) && (config.allIndia || config.codes.includes(pin));
}
function deliveryWindow(now=Date.now()) {
  const inIndia=now+330*60000;
  const day=n=>new Date(inIndia+n*86400000).toISOString().slice(0,10);
  return [day(3),day(7)];
}
function checkDelivery(data,config) {
  if (typeof data.pin!=='string' || !/^[1-9]\d{5}$/.test(data.pin)) fail(400,'Enter a valid six-digit PIN code.');
  const available=serves(config,data.pin) && (config.enabled || config.cod);
  if (!available) return json({available:false});
  const amount=Number.isSafeInteger(data.amount)&&data.amount>0 ? data.amount : null;
  return json({available:true,dates:deliveryWindow(),shipping:config.fee,
    cod:config.cod && (amount===null || amount+config.fee<=config.codLimit),online:config.enabled});
}

const dispatchStages=['confirmed','packed','shipped','out_for_delivery','delivered'];
function managesShop(env,user) {
  return user?.owner_login===1 && Boolean(user.email);
}
async function tracking(env,user,id,request,ctx) {
  const db=env.DB, change=request.method==='PUT';
  if (change && !managesShop(env,user)) fail(403,'Store access required.');
  const order=change ? await query(db,'SELECT status,created_at FROM orders WHERE id=?',id).first()
    : await ownedOrder(db,user,id);
  if (!order || !['paid','cod_confirmed'].includes(order.status)) fail(404,'Confirmed order not found.');
  if (change) {
    const data=await readJson(request);
    const stage=data.stage;
    const carrier=asText(data.carrier,60), number=asText(data.trackingNumber,80);
    if (dispatchStages.indexOf(stage)<1 || (number && !/^[\w -]+$/.test(number))) fail(400,'Check the shipment details.');
    const current=await query(db,'SELECT stage,carrier,tracking_number FROM shipments WHERE order_id=?',id).first();
    if(current&&(current.stage==='delivered'||dispatchStages.indexOf(current.stage)>dispatchStages.indexOf(stage)))fail(409,'Review the latest shipment stage first.');
    const updated=await query(db,`INSERT INTO shipments(order_id,stage,carrier,tracking_number) VALUES(?,?,?,?)
      ON CONFLICT(order_id) DO UPDATE SET stage=excluded.stage,carrier=excluded.carrier,
      tracking_number=excluded.tracking_number,updated_at=CURRENT_TIMESTAMP
      WHERE shipments.stage=? AND shipments.stage!='delivered'`,id,stage,carrier||current?.carrier||'',number||current?.tracking_number||'',current?.stage||'confirmed').run();
    if(!updated.meta.changes)fail(409,'Refresh to see the current shipment.');
    if(current?.stage!==stage)scheduleUpdate(env,ctx,id,stage);
  }
  const shipment=await query(db,'SELECT stage,carrier,tracking_number,updated_at FROM shipments WHERE order_id=?',id).first();
  const history=await orderTimeline(db,id);
  const reviewItems=(!change&&shipment?.stage==='delivered')?await reviewableItems(db,id,user.id):[];
  return json({stage:'confirmed',dates:deliveryWindow(Date.parse(order.created_at.replace(' ','T')+'Z')),...shipment,history,reviewItems});
}

async function watches(env,user,request) {
  const db=env.DB;
  await customer(db,user);
  if (request.method!=='GET') {
    const {productId,variantIndex}=await readJson(request);
    if (!/^\d{1,30}$/.test(productId)||!Number.isInteger(variantIndex)||variantIndex<0||variantIndex>100)
      fail(400,'Choose a product option.');
    if (request.method==='DELETE') {
      await query(db,'DELETE FROM stock_watches WHERE customer_id=? AND product_id=? AND variant_index=?',user.id,productId,variantIndex).run();
      return json({removed:true});
    }
    await rateLimit(env,'stock:'+user.id,40,10);
    const p=(await catalogAsset(env,'/data/products.json'))[productId];
    if (!p) fail(404,'Product unavailable.');
    const v=(await catalogAsset(env,`/data/details/${p[7]}.json`))[productId]?.variants?.[variantIndex];
    if (!v) fail(404,'Option unavailable.');
    const ready=env.CHECKOUT_STOCK_MODE==='catalog' ? p[4] && v.available && v.price>0 :
      await query(db,'SELECT 1 FROM inventory WHERE product_id=? AND variant_index=? AND enabled=1 AND stock>0',productId,variantIndex).first();
    if (ready) fail(409,'This option is already in stock.');
    const result=await query(db,`INSERT OR IGNORE INTO stock_watches(customer_id,product_id,variant_index,variant_name)
      SELECT ?,?,?,? WHERE (SELECT count(*) FROM stock_watches WHERE customer_id=?)<30`,
      user.id,productId,variantIndex,v.name==='Default Title'?'':v.name,user.id).run();
    if (!result.meta.changes && !await query(db,'SELECT 1 FROM stock_watches WHERE customer_id=? AND product_id=? AND variant_index=?',user.id,productId,variantIndex).first())
      fail(409,'You can track 30 options. Remove an alert first.');
    return json({watching:true});
  }
  const {results}=await query(db,`SELECT w.product_id,w.variant_index,w.variant_name,
    COALESCE(i.enabled=1 AND i.stock>0,0) AS ready FROM stock_watches w
    LEFT JOIN inventory i ON w.product_id=i.product_id AND w.variant_index=i.variant_index
    WHERE w.customer_id=? ORDER BY w.created_at DESC`,user.id).all();
  const stock=results.length && env.CHECKOUT_STOCK_MODE==='catalog' ? await catalogAsset(env,'/data/stock.json') : null;
  return json({watches:results.map(w=>({...w,ready:stock?Boolean(stock[w.product_id]?.[w.variant_index]):Boolean(w.ready)}))});
}

const publicReviewFields='id,product_id,review_text,rating,media_type,created_at';
async function reviewAccess(db,user,pid) {
  if (!user) return 'guest';
  const prior=await query(db,'SELECT state FROM product_reviews WHERE customer_id=? AND product_id=?',user.id,pid).first();
  if (prior) return prior.state;
  // An unpaid COD request is not proof of purchase.
  const item=await query(db,`SELECT 1 FROM order_items i JOIN orders o ON o.id=i.order_id
    LEFT JOIN shipments s ON s.order_id=o.id WHERE o.customer_id=? AND i.product_id=?
    AND (o.status='paid' OR (o.status='cod_confirmed' AND s.stage='delivered')) LIMIT 1`,user.id,pid).first();
  return item?'eligible':'unverified';
}
function mediaKind(bytes) {
  const starts=(...seq)=>seq.every((b,i)=>bytes[i]===b);
  if (starts(255,216,255)) return 'image/jpeg';
  if (starts(137,80,78,71,13,10,26,10)) return 'image/png';
  if (starts(26,69,223,163) && new TextDecoder().decode(bytes.slice(0,80)).includes('webm')) return 'video/webm';
  const sig=new TextDecoder().decode(bytes.slice(0,12));
  if (sig.startsWith('RIFF') && sig.endsWith('WEBP')) return 'image/webp';
  if (/^ftyp(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(sig.slice(4))) return 'video/mp4';
  fail(415,'Choose a JPG, PNG, WebP, MP4 or WebM file.');
}
async function reviews(env,user,pid,request) {
  const db=env.DB;
  if (request.method==='GET') {
    const page=Number(new URL(request.url).searchParams.get('page')||0);
    if (!Number.isSafeInteger(page)||page<0||page>10000) fail(400,'Invalid review page.');
    const [stats,rows]=await db.batch([
      query(db,`SELECT COUNT(*) AS count,AVG(rating) AS average FROM product_reviews WHERE product_id=? AND state='published'`,pid),
      query(db,`SELECT ${publicReviewFields} FROM product_reviews WHERE product_id=? AND state='published'
        ORDER BY created_at DESC,id LIMIT 5 OFFSET ?`,pid,page*5)
    ]);
    return json({...stats.results[0],reviews:rows.results,access:await reviewAccess(db,user,pid),media:Boolean(env.REVIEW_MEDIA)});
  }
  if (!user) fail(401,'Sign in before reviewing.');
  if (await reviewAccess(db,user,pid)!=='eligible') fail(403,'Only buyers can leave one review per item.');
  await rateLimit(env,'reviews:'+user.id,8,15);
  // Bound the entire multipart body before decoding fields and the optional file.
  const type=request.headers.get('content-type')||'';
  if (!/^multipart\/form-data;/i.test(type)) fail(415,'Use the review form.');
  const max=10*1024*1024;
  const bytes=await body(request,max+16384);
  let form;
  try {form=await new Response(bytes,{headers:{'Content-Type':type}}).formData();}
  catch {fail(400,'Invalid review form.');}
  const rating=Number(form.get('rating')), text=asText(form.get('review'),1001);
  if (!Number.isInteger(rating)||rating<1||rating>5||text.length<4||text.length>1000)
    fail(400,'Choose 1–5 stars and write 4–1,000 characters.');
  const file=form.get('media'),id=crypto.randomUUID();
  let media='';
  if (file?.size) {
    if (!env.REVIEW_MEDIA) fail(503,'Media uploads are currently unavailable.');
    if (file.size>max) fail(413,'Choose a file up to 10 MB.');
    media=mediaKind(new Uint8Array(await file.slice(0,96).arrayBuffer()));
    await env.REVIEW_MEDIA.put('reviews/'+id,await file.arrayBuffer(),{httpMetadata:{contentType:media}});
  }
  try {
    await query(db,`INSERT INTO product_reviews(id,product_id,customer_id,rating,review_text,media_type) VALUES(?,?,?,?,?,?)`,
      id,pid,user.id,rating,text,media).run();
  } catch(error) {
    if (media) await env.REVIEW_MEDIA.delete('reviews/'+id);
    if (error.message.includes('UNIQUE')) fail(409,'You already submitted a review for this item.');
    throw error;
  }
  return json({state:'pending'},201);
}
async function reviewMedia(env,user,id) {
  const row=await query(env.DB,'SELECT media_type,state FROM product_reviews WHERE id=?',id).first();
  if (!row?.media_type || (row.state!=='published' && !(row.state==='pending' && managesShop(env,user)))) fail(404,'Media unavailable.');
  const object=await env.REVIEW_MEDIA?.get('reviews/'+id);
  if (!object) fail(404,'Media unavailable.');
  return new Response(object.body,{headers:{'Content-Type':row.media_type,'Content-Length':String(object.size),
    'Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}
async function moderation(env,user,request) {
  if (!managesShop(env,user)) fail(403,'Store access required.');
  if (request.method==='GET') {
    const {results}=await query(env.DB,`SELECT ${publicReviewFields} FROM product_reviews WHERE state='pending' ORDER BY created_at LIMIT 20`).all();
    return json({reviews:results});
  }
  const {id,state}=await readJson(request);
  if (!orderIdPattern.test(id)||!['published','rejected'].includes(state)) fail(400,'Choose a review and decision.');
  const change=await query(env.DB,`UPDATE product_reviews SET state=? WHERE id=? AND state='pending'`,state,id).run();
  if (!change.meta.changes) fail(409,'This review has already been processed.');
  if (state==='rejected') await env.REVIEW_MEDIA?.delete('reviews/'+id);
  return json({state});
}
async function shoppingApi(request,env,user,path,ctx) {
  const method=request.method;
  if (path==='/api/shop/delivery' && method==='POST') return checkDelivery(await readJson(request),paymentConfig(env));
  if (path==='/api/shop/stock' && ['GET','POST','DELETE'].includes(method)) return watches(env,user,request);
  if (path==='/api/shop/moderation' && ['GET','PUT'].includes(method)) return moderation(env,user,request);
  const shipment=path.match(/^\/api\/shop\/tracking\/([a-f0-9-]{36})$/);
  if (shipment && ['GET','PUT'].includes(method)) return tracking(env,user,shipment[1],request,ctx);
  const review=path.match(/^\/api\/shop\/reviews\/(\d{1,30})$/);
  if (review && ['GET','POST'].includes(method)) return reviews(env,user,review[1],request);
  const file=path.match(/^\/api\/shop\/media\/([a-f0-9-]{36})$/);
  if (file && method==='GET') return reviewMedia(env,user,file[1]);
  fail(404,'Unknown request.');
}
