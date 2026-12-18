// Return photos stay under a separate private prefix, outside review and catalogue routes.
const returnReasons = ['Damaged or defective','Wrong item','Different from description',
  'Colour or fit','Changed my mind','Other'];
const returnPhotoKey = (uploadId,index) => 'returns/'+uploadId+'/'+index+'.jpg';

async function returnPhoto(env,id,index) {
  const row=await query(env.DB,'SELECT customer_request FROM boutique_returns WHERE order_id=?',id).first();
  const submission=row?.customer_request && JSON.parse(row.customer_request);
  if (!submission || index>=submission.photoCount) fail(404,'Photo unavailable.');
  const file=await env.REVIEW_MEDIA?.get(returnPhotoKey(submission.uploadId,index));
  if (!file) fail(404,'Photo unavailable.');
  return new Response(file.body,{headers:{
    'Content-Type':'image/jpeg','Content-Length':String(file.size),'Cache-Control':'private, no-store',
    'Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin'
  }});
}

async function selectedReturnLines(db,id,raw) {
  let selection;
  try { selection=JSON.parse(raw); } catch { fail(400,'Check your selected items.'); }
  const {results}=await query(db,`SELECT product_id,variant_index,title,variant_name,quantity
    FROM order_items WHERE order_id=?`,id).all();
  if (!Array.isArray(selection) || !selection.length || selection.length>results.length)
    fail(400,'Select the items you want to return.');
  const purchased=new Map(results.map(line=>[JSON.stringify([line.product_id,line.variant_index]),line]));
  return selection.map(entry=>{
    const key=JSON.stringify([entry?.productId,entry?.variantIndex]);
    const line=purchased.get(key);
    if (!line || !Number.isInteger(entry.quantity) || entry.quantity<1 || entry.quantity>line.quantity)
      fail(400,'Check the items and quantities against your order.');
    purchased.delete(key);
    return {...line,quantity:entry.quantity};
  });
}

async function requestReturn(request,env,user,id,ctx) {
  if (!user) fail(401,'Sign in to request a return.');
  const db=env.DB;
  // A shared order history grants viewing only. The buyer must submit the request.
  const eligible=`FROM orders o JOIN shipments s ON s.order_id=o.id
    WHERE o.id=? AND o.customer_id=? AND o.status IN ('paid','cod_confirmed') AND s.stage='delivered'`;
  const order=await query(db,`SELECT EXISTS(SELECT 1 FROM boutique_returns WHERE order_id=o.id) AS submitted
    ${eligible}`,id,user.id).first();
  if (!order) fail(404,'Open a delivered order in the account used to buy it.');
  const duplicate=()=>fail(409,'This order already has a request.','case_exists');
  if (order.submitted) duplicate();
  await rateLimit(env,'returns:'+user.id,12,15);
  const type=request.headers.get('content-type') || '';
  if (!/^multipart\/form-data;/i.test(type)) fail(415,'Use the return form.');
  const maxPhoto=2*1024*1024;
  const bytes=await body(request,3*maxPhoto+32768);
  let form;
  try { form=await new Response(bytes,{headers:{'Content-Type':type}}).formData(); }
  catch { fail(400,'Check the return form and try again.'); }
  const kind=form.get('kind'), reason=form.get('reason'), details=asText(form.get('details'),451);
  if (!['Refund','Exchange'].includes(kind) || !returnReasons.includes(reason))
    fail(400,'Choose a reason and either refund or exchange.');
  if (details.length>450 || (reason==='Other' && !details)) fail(400,'Describe the issue in up to 450 characters.');
  const items=await selectedReturnLines(db,id,form.get('items'));
  const photos=form.getAll('photo');
  if (photos.length>3) fail(400,'Attach up to three photos.');
  if (photos.length && !env.REVIEW_MEDIA) fail(503,'Photo storage is unavailable. Try later or remove the photos.');
  // The store resizes and re-encodes uploads as JPEG before transmission.
  for (const photo of photos) {
    if (photo.type!=='image/jpeg' || photo.size<32 || photo.size>maxPhoto) fail(415,'Choose a valid photo.');
    const head=new Uint8Array(await photo.slice(0,3).arrayBuffer());
    const end=new Uint8Array(await photo.slice(-2).arrayBuffer());
    if (head[0]!==255 || head[1]!==216 || head[2]!==255 || end[0]!==255 || end[1]!==217)
      fail(415,'Choose a readable photo.');
  }
  const uploadId=crypto.randomUUID();
  const submission=JSON.stringify({items,details,photoCount:photos.length,uploadId});
  const keys=[];
  let saved;
  try {
    for (const [index,photo] of photos.entries()) {
      const key=returnPhotoKey(uploadId,index);
      keys.push(key);
      await env.REVIEW_MEDIA.put(key,await photo.arrayBuffer(),{httpMetadata:{contentType:'image/jpeg'}});
    }
    saved=await query(db,`INSERT INTO boutique_returns(order_id,kind,reason,state,customer_request)
      SELECT o.id,?,?,'Requested',? ${eligible} ON CONFLICT(order_id) DO NOTHING RETURNING *`,
      kind,reason,submission,id,user.id).first();
    if (!saved) duplicate();
  } catch (error) {
    // A lost database response can follow a committed insert. Never remove its photos.
    const stored=await query(db,'SELECT * FROM boutique_returns WHERE order_id=?',id).first();
    if (stored?.customer_request!==submission) {
      await Promise.allSettled(keys.map(key=>env.REVIEW_MEDIA.delete(key)));
      throw error;
    }
    saved=stored;
  }
  scheduleUpdate(env,ctx,id,'requested');
  return json({returnCase:customerReturn(saved)},201);
}
