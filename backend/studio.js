// No phone numbers or profile information are included in share links.
const studioId=/^\d{1,25}$/;
async function studioProducts(env,ids) {
  if (!ids.every(id=>typeof id==='string' && studioId.test(id))) fail(400,'Choose a saree from the store.');
  const all=await catalogAsset(env,'/data/products.json');
  if (!ids.every(id=>all[id]?.[6]==='Saree' && all[id][4] && all[id][2]>0)) fail(409,'Please select an available saree.');
}
async function studioFamily(request,env,user,id) {
  const db=env.DB;
  if (!id && request.method==='POST') {
    if (!user) fail(401,'Sign in to make a family shortlist.');
    const {items}=await readJson(request);
    if (!Array.isArray(items) || items.length<2 || items.length>12 || new Set(items).size!==items.length) fail(400,'Choose 2 to 12 different sarees.');
    await studioProducts(env,items);
    const key=crypto.randomUUID();
    await query(db,'DELETE FROM studio_lists WHERE id IN (SELECT id FROM studio_lists WHERE expires<=unixepoch() LIMIT 16)').run();
    const result=await query(db,`INSERT INTO studio_lists SELECT ?,?,?,unixepoch()+1209600
      WHERE (SELECT count(*) FROM studio_lists WHERE creator=? AND expires>unixepoch())<25`,key,user.id,JSON.stringify(items),user.id).run();
    if (!result.meta.changes) fail(429,'You have 25 active shortlists. Try again when a list expires.');
    return json({id:key},201);
  }
  const list=await query(db,'SELECT products,expires FROM studio_lists WHERE id=? AND expires>unixepoch()',id).first();
  if(!list)fail(404,'This family link is unavailable or has expired.');
  const items=JSON.parse(list.products);
  if(request.method==='PUT'){
    const {product,voter}=await readJson(request);
    if(!items.includes(product) || typeof voter!=='string' || !/^[0-9a-f-]{36}$/.test(voter))fail(400,'Select one saree from this list.');
    await query(db,`INSERT INTO studio_votes VALUES(?,?,?)
      ON CONFLICT(list_id,voter) DO UPDATE SET product_id=excluded.product_id`,id,await sha(id+'|'+voter),product).run();
  }
  const {results}=await query(db,'SELECT product_id,count(*) AS n FROM studio_votes WHERE list_id=? GROUP BY product_id',id).all();
  return json({items,expires:list.expires,votes:Object.fromEntries(results.map(row=>[row.product_id,row.n]))});
}
function studioSelection(kind,data) {
  const select=(field,values)=>{if(!values.includes(data[field]))fail(400,'Choose a valid '+field+'.');return data[field];};
  if(kind==='consultation') {
    const day=data.day,today=deliveryWindow(Date.now()-3*86400000)[0];
    if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||
      new Date(day).toISOString().slice(0,10)!==day||day<=today||day>deliveryWindow(Date.now()+83*86400000)[1]) fail(400,'Choose a date in the next 90 days, starting tomorrow.');
    return {day,time:select('time',['10 am – 12 pm','12 pm – 3 pm','3 pm – 6 pm']),interest:select('interest',['Fabric and colour','Wedding styling','Blouse pairing','Gifting'])};
  }
  if(kind!=='tailoring') fail(400,'Select a service.');
  const stitch=select('stitching',['Custom blouse','No stitching']);
  const finish=select('finish',['None','Fall','Pico','Fall and pico']);
  if(stitch==='No stitching' && finish==='None')fail(400,'Choose stitching or a saree finishing service.');
  return {stitching:stitch,...(stitch==='Custom blouse'?{neckline:select('neckline',['Round','V-neck','Boat','Square','Sweetheart']),sleeves:select('sleeves',['Sleeveless','Short','Elbow','Three-quarter','Full'])}:{}),finish};
}
async function studioRequests(request,env,user,manage) {
  if(!user)fail(401,'Sign in to view or request a service.');
  if(manage&&!managesShop(env,user))fail(403,'Store access required.');
  const db=env.DB;
  if(request.method==='GET'){
    const fields='id,kind,choices,product_id,created,state';
    const result=await (manage?
      query(db,'SELECT '+fields+',phone FROM studio_requests ORDER BY (state=\'pending\') DESC,created DESC LIMIT 100'):
      query(db,'SELECT '+fields+' FROM studio_requests WHERE customer_id=? ORDER BY created DESC LIMIT 50',user.id)).all();
    return json({rows:result.results,manager:managesShop(env,user)});
  }
  const data=await readJson(request);
  if(manage && request.method==='PUT'){
    if(!['confirmed','declined','contacted'].includes(data.state)||typeof data.id!=='string')fail(400,'Choose a valid status.');
    const row=await query(db,`UPDATE studio_requests SET state=? WHERE id=? AND state IN ('pending','contacted')`,data.state,data.id).run();
    if(!row.meta.changes)fail(409,'This request has already been handled.');
    return json({state:data.state});
  }
  if(!manage && request.method==='DELETE' && typeof data.id==='string'){
    const row=await query(db,`UPDATE studio_requests SET state='cancelled',phone='' WHERE customer_id=? AND id=? AND state='pending'`,user.id,data.id).run();
    if(!row.meta.changes)fail(409,'Only pending requests can be cancelled.');
    return json({state:'cancelled'});
  }
  if(manage||request.method!=='POST')fail(405,'Action unavailable.');
  if(data.consent!==true||typeof data.phone!=='string'||!/^[6-9]\d{9}$/.test(data.phone))fail(400,'Enter a 10-digit WhatsApp number and confirm contact permission.');
  const details=studioSelection(data.kind,data);
  await studioProducts(env,[data.product]);
  const id=crypto.randomUUID();
  const result=await query(db,`INSERT OR IGNORE INTO studio_requests(id,customer_id,product_id,kind,phone,choices)
    SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM studio_requests WHERE customer_id=? AND created>unixepoch()-86400)<12`,
    id,user.id,data.product,data.kind,data.phone,JSON.stringify(details),user.id).run();
  if(!result.meta.changes)fail(409,'Check your pending requests. Submit only one per service and saree, up to 12 a day.');
  return json({id,state:'pending'},201);
}
async function studioFilm(request,env,user,product,stream) {
  const db=env.DB,storage=env.REVIEW_MEDIA;
  const film=await query(db,'SELECT * FROM studio_films WHERE product_id=?',product).first();
  if(request.method==='GET'){
    if(!stream)return json({available:!!film,manager:managesShop(env,user)});
    if(!film)fail(404,'Film unavailable.');
    const range=request.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0, end=range?.[2]?Math.min(Number(range[2]),film.bytes-1):film.bytes-1;
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+film.bytes}});
    const object=await storage?.get(film.location,range?{range:{offset:start,length:end+1}}:undefined);
    if(!object)fail(404,'Film unavailable.');
    return new Response(object.body,{status:range?206:200,headers:{'Content-Type':film.mime,'X-Content-Type-Options':'nosniff','Content-Length':String(end-start+1),'Accept-Ranges':'bytes',...(range?{'Content-Range':`bytes ${start}-${end}/${film.bytes}`}:{})}});
  }
  if(!managesShop(env,user))fail(403,'Store access required.');
  if(!storage) fail(503,'Video storage unavailable.');
  if(request.method==='DELETE'){
    await query(db,'DELETE FROM studio_films WHERE product_id=?',product).run();
  }else if(request.method==='POST'){
    await studioProducts(env,[product]);
    if(Number(request.headers.get('content-length'))>16600000)fail(413,'Choose a video under 16 MB.');
    const clip=(await request.formData()).get('clip');
    if(!clip?.size || clip.size>16000000)fail(400,'Choose an MP4 or WebM under 16 MB.');
    const mime=mediaKind(new Uint8Array(await clip.slice(0,80).arrayBuffer()));
    if(!mime.startsWith('video/'))fail(415,'Choose an MP4 or WebM.');
    const key='studio/'+crypto.randomUUID();
    await storage.put(key,clip.stream());
    try{await query(db,'INSERT OR REPLACE INTO studio_films VALUES(?,?,?,?)',product,key,mime,clip.size).run();}
    catch(e){await storage.delete(key);throw e;}
  }else fail(405,'Action unavailable.');
  if(film)await storage.delete(film.location);
  return json({ok:true});
}
async function studioApi(request,env,user,path) {
  const fitting=path.match(/^\/api\/studio\/try-on(?:\/(\d{1,25}))?$/);
  if(fitting)return tryOnApi(request,env,user,fitting[1]);
  const list=path.match(/^\/api\/studio\/family(?:\/([a-f0-9-]{36}))?$/);
  if(list && (list[1]?['GET','PUT'].includes(request.method):request.method==='POST'))return studioFamily(request,env,user,list[1]);
  const film=path.match(/^\/api\/studio\/film\/(\d{1,25})(\/play)?$/);
  if(film && (!film[2] || request.method==='GET')) return studioFilm(request,env,user,film[1],film[2]);
  if(path==='/api/studio/requests'||path==='/api/studio/manage')return studioRequests(request,env,user,path.endsWith('/manage'));
  fail(404,'This feature is unavailable.');
}
