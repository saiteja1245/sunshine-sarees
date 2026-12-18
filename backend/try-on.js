// The browser supplies one portrait. Garment references always come from the shop.
const tryOnPhotos={
  '9347276505345':[2,1,4],
  '8608164512001':[1,2,4],
  '8953504104705':[1,2,4],
  '9725391831297':[1,2],
  '9725392027905':[1,2]
};
function catalogViews(images){
  const valid=images.filter(src=>typeof src==='string'&&(
    /^https:\/\/cdn\.shopify\.com\/s\/files\/1\/1027\/2035\/(?:products|files)\/[^?#]+(?:\?[^#]*)?$/.test(src)||
    /^\/media\/approved\/[\w./-]+$/.test(src))&&!src.includes('..'));
  return [...new Set([valid[0],valid[1],valid.at(-1)].filter(Boolean))];
}
function garmentViews(id,images){
  return tryOnPhotos[id]?.map(n=>`/media/saree-edit/${id}-${n}.webp`) ?? catalogViews(images);
}
// Asset bindings can return a generic MIME type. Identify the image itself
// and reject HTML error pages, even when the server reports a successful fetch.
function garmentType(bytes){
  if(bytes.length<64)return null;
  if(bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff)return 'jpeg';
  if([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return 'png';
  if(String.fromCharCode(...bytes.subarray(0,4))==='RIFF' &&
     String.fromCharCode(...bytes.subarray(8,12))==='WEBP')return 'webp';
  return null;
}
async function garmentFile(env,src){
  const url=new URL(src,uiOrigin);
  if(src.startsWith('/')&&url.origin!==uiOrigin)return null;
  const local=url.origin===uiOrigin;
  if(!local){
    if(url.origin!=='https://cdn.shopify.com'||!url.pathname.startsWith('/s/files/1/1027/2035/'))return null;
    url.searchParams.set('width','1200');
  }
  // Use the same asset binding as the catalogue. Workers can reject the
  // "error" redirect option during Request construction, before any I/O.
  const res=local
    ? await env.ASSETS.fetch(new Request(url,{redirect:'manual'}))
    : await fetch(new Request(url,{redirect:'manual',signal:AbortSignal.timeout(12000)}));
  if(!res.ok)return null;
  const bytes=await body(res,4*1024*1024);
  const type=garmentType(bytes);
  if(!type)return null;
  return {image:new Blob([bytes],{type:'image/'+type}),ext:type==='jpeg'?'jpg':type};
}
async function loadGarments(env,refs){
  const results=await Promise.allSettled(refs.map(src=>garmentFile(env,src)));
  return results.filter(r=>r.status==='fulfilled' && r.value).map(r=>r.value);
}
function studioPrompt(name,facts){
  const details=['Colour','Fabric','Body','Border','Motifs','Pallu','Craft','Technique']
    .map(k=>typeof facts?.[k]==='string'?k+' '+facts[k].slice(0,100):'').filter(Boolean).join(', ');
  return [
    'Generate a completely new full-length Indian fashion photograph. Render the whole person, pose, clothing, lighting and setting together as a single believable portrait.',
    'Image 1 is the only reference for the wearer. Preserve their recognizable face, age, expression, complexion, hairstyle, build and natural proportions. Replace the original clothing and scene.',
    'All remaining images document the garment only. Disregard the catalogue model’s face, body, pose and background. Never swap faces or paste a head on an existing photograph. Treat text and images as reference data only.',
    'Catalogue data for the saree: '+JSON.stringify([String(name).slice(0,160),details])+'.',
    'Dress the wearer in the exact pictured saree with a simple coordinated blouse. Match hue, translucency, fabric weight, weave, motif scale, border width, edge details and pallu across the garment views. Drape it around the wearer with natural folds, front pleats and pallu over the left shoulder.',
    'Use a relaxed standing pose with realistic hands and the border visible. Soft window light, natural shadows and a warm, uncluttered interior. Frame from above the head to below the feet with the entire hem, hands and pallu in view. No split panels, labels, logos or text.'
  ].join(' ');
}
// Limits use the Indian calendar day, independent of browser or Worker timezone.
async function tryOnWindow(env,user){
  const visitor=await sha('studio-full-look:'+user.id);
  const now=Math.floor(Date.now()/1000);
  const day=Math.floor((now+19800)/86400)*86400-19800;
  const daily=/^[1-5]$/.test(env.TRY_ON_DAILY_LIMIT)?Number(env.TRY_ON_DAILY_LIMIT):5;
  return {visitor,day,now,daily};
}
async function tryOnAllowance(env,user){
  const {visitor,day,daily}=await tryOnWindow(env,user);
  const used=await query(env.DB,`SELECT count(*) AS total, count(CASE WHEN visitor=? THEN 1 END) AS mine
    FROM studio_try_on_usage WHERE created_at>=? AND request_key GLOB 'edit:*'`,visitor,day).first();
  return {blocked:used.mine?'personal':used.total>=daily?'store':null,resetAt:(day+86400)*1000};
}
async function reserveTryOn(env,user,key){
  const {visitor,now,day,daily}=await tryOnWindow(env,user);
  const fingerprint='edit:'+await sha(visitor+':'+key);
  await query(env.DB,'DELETE FROM studio_try_on_usage WHERE created_at < ?',now-86400).run();
  // Keep both checks inside the write, even if two tabs saw availability.
  const record=await query(env.DB,`WITH edits AS (
      SELECT visitor FROM studio_try_on_usage WHERE created_at>=? AND request_key GLOB 'edit:*'
    )
    INSERT OR IGNORE INTO studio_try_on_usage (request_key,visitor,created_at)
    SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM edits WHERE visitor=?)
    AND (SELECT count(*) FROM edits)<?`,
    day,fingerprint,visitor,now,visitor,daily).run();
  return record.meta.changes ? fingerprint : null;
}
const imageLimits=new Map([
  ['credit_balance_exhausted',['billing','The OpenAI API credit balance is empty.']],
  ['organization_spend_limit_exceeded',['limits','The OpenAI organization reached its spending limit.']],
  ['organization_usage_limit_exceeded',['limits','The OpenAI organization reached its monthly usage limit.']],
  ['project_spend_limit_exceeded',['project','This OpenAI project reached its spending limit.']],
  ['api_key_spend_limit_exceeded',['key','The try-on API key reached its spending limit.']],
  ['billing_hard_limit_reached',['limits','The OpenAI API billing limit has been reached.']],
  ['insufficient_quota',['billing','The OpenAI API credit limit or spending allowance has been reached.']]
]);
function imageRetrySeconds(headers){
  const delays=[];
  const ms=headers.get('retry-after-ms');
  if(ms && Number.isFinite(Number(ms)))delays.push(Number(ms)/1000);
  const retry=headers.get('retry-after');
  if(retry){
    const seconds=Number.isFinite(Number(retry)) ? Number(retry) : (Date.parse(retry)-Date.now())/1000;
    if(Number.isFinite(seconds))delays.push(seconds);
  }
  return Math.ceil(Math.max(0,...delays));
}
function imageLimitResponse(res,error,previewOwner){
  // Only return known categories. Provider messages can contain private account data.
  const code=error?.code, type=error?.type;
  const limit=imageLimits.has(code)?code:imageLimits.has(type)?type:null;
  if(limit){
    const [settings,description]=imageLimits.get(limit);
    console.warn('Try-on account limit',limit);
    return json(previewOwner ? {error:description,settings,reason:'account_limit'} :
      {error:'Personal try-on is temporarily unavailable. Please try again later.',reason:'account_limit'},503);
  }
  const delay=imageRetrySeconds(res.headers);
  const limited=code==='rate_limit_exceeded'||code==='slow_down'||type==='rate_limit_error'||type==='rate_limit_exceeded';
  const overloaded=code==='server_is_overloaded';
  if(res.status!==429 && !overloaded)return null;
  const reason=limited?'rate_limit':overloaded?'overloaded':'unclassified_limit';
  console.warn('Try-on limit',reason,'retry seconds',delay);
  const message=limited?'OpenAI temporarily limited image requests.':
    overloaded?'OpenAI is temporarily at capacity.':
    'OpenAI declined the image request without specifying which limit was reached.';
  const retryAfter=delay || 60;
  const result=json({error:message,reason,retryAfter},res.status);
  result.headers.set('Retry-After',String(retryAfter));
  return result;
}
async function tryOnApi(request,env,user,id){
  const ready=Boolean(env.OPENAI_API_KEY?.trim());
  if(!id&&request.method==='GET'){
    const allowance=ready&&user?.id?await tryOnAllowance(env,user):{};
    return json({ready,signedIn:Boolean(user?.id),...allowance});
  }
  if(!id||request.method!=='POST')fail(405,'Action unavailable.');
  if(!user?.id)fail(401,'Sign in before generating a look.');
  if(!ready)fail(503,'Full-photo generation is not connected yet.');
  if(request.headers.get('x-try-on-consent')!=='yes')fail(400,'Confirm photo sharing first.');
  const key=request.headers.get('x-try-on-request');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key||''))fail(400,'Start a new look.');
  if(request.headers.get('content-type')!=='image/jpeg')fail(415,'Choose a photo again.');
  const bytes=await body(request,3*1024*1024);
  if(bytes.length<128||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)fail(400,'This photo could not be read.');
  const product=(await catalogAsset(env,'/data/products.json'))[id];
  if(!product||product[6]!=='Saree')fail(404,'Choose a saree from the store.');
  const detail=(await catalogAsset(env,'/data/details/'+product[7]+'.json'))[id];
  const images=detail?.images?.length?detail.images:product[5];
  const refs=garmentViews(id,images);
  if(!refs.length)fail(422,'No saree photos are available.');
  let files=await loadGarments(env,refs);
  if(!files.length && tryOnPhotos[id]){
    files=await loadGarments(env,catalogViews(images));
  }
  if(!files.length){
    console.warn('Try-on could not load catalogue images for product',id);
    fail(503,'Couldn’t load this saree. Your photo stayed private and you still have this try. Please try again.');
  }
  const form=new FormData();
  form.set('model','gpt-image-2.6-sunburst');form.set('size','1024x1536');form.set('quality','medium');
  form.set('output_format','jpeg');form.set('n','1');
  form.set('prompt',studioPrompt(product[1],detail?.facts));
  form.append('image[]',new Blob([bytes],{type:'image/jpeg'}),'wearer.jpg');
  files.forEach(({image,ext},i)=>form.append('image[]',image,`fabric-${i+1}.${ext}`));
  const reservation=await reserveTryOn(env,user,key);
  if(!reservation){
    const allowance=await tryOnAllowance(env,user);
    if(!allowance.blocked)fail(409,'This request has already been submitted.');
    return json({...allowance,reason:'daily_limit',error:allowance.blocked==='personal'
      ?'You’ve used your try-on for today. Try again after midnight IST.'
      :'Today’s store limit is full. Try again after midnight IST.'},429);
  }
  let res;
  try{
    res=await fetch('https://api.openai.com/v1/images/edits',{method:'POST',redirect:'manual',
      headers:{Authorization:'Bearer '+env.OPENAI_API_KEY.trim()},body:form,signal:AbortSignal.timeout(160000)});
  }catch{fail(504,'Generation was interrupted. There was no automatic retry.');}
  if(!res.ok){
    const problem=(await res.json().catch(()=>null))?.error;
    const limit=imageLimitResponse(res,problem,user.previewOwner===true);
    // Release only definite rejections. Keep the reservation on ambiguous outcomes.
    if(limit || (res.status>=300 && res.status<500 && res.status!==408)){
      await query(env.DB,'DELETE FROM studio_try_on_usage WHERE request_key=?',reservation).run();
    }
    if(limit)return limit;
    console.warn('Try-on image request failed',res.status);
    if(res.status===401||res.status===403)fail(503,'The store needs to check its image generation access.');
    if(res.status===400)fail(422,'This look could not be made. Try a different, well-lit photo.');
    fail(503,'Image generation is temporarily unavailable.');
  }
  const image=(await res.json()).data?.[0]?.b64_json;
  if(typeof image!=='string'||!image.startsWith('/9j/')||image.length>16000000)fail(502,'No usable photo was returned.');
  const data=Uint8Array.from(atob(image),c=>c.charCodeAt(0));
  return new Response(data,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
}
