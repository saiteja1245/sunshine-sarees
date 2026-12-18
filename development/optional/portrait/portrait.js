'use strict';
// The source photo and generated result are transient browser objects, never store assets.
const Portrait=(()=>{
  const sample='9347276505345';
  const api='/api/studio/try-on';
  const platformSettings=new Map([
    ['billing',['Check API billing','https://platform.openai.com/settings/organization/billing/overview']],
    ['limits',['Check API limits','https://platform.openai.com/settings/organization/limits']],
    ['project',['Check project limits','https://platform.openai.com/settings/organization/projects']],
    ['key',['Check key limits','https://platform.openai.com/api-keys']]
  ]);
  let retryAt=0;
  let wearer=null,look=null;
  function clearResult(){if(look)URL.revokeObjectURL(look.url);look=null;}
  function clear(){
    clearResult();
    if(wearer)URL.revokeObjectURL(wearer.url);
    wearer=null;
  }
  const canvasBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Unable to prepare this photo.')),'image/jpeg',.94));
  async function photograph(file){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)
      throw Error('Choose a JPG, PNG or WebP under 16 MB.');
    let photo;
    try{photo=await createImageBitmap(file,{imageOrientation:'from-image'});}
    catch{throw Error('This photo could not be opened. Try a different JPG, PNG or WebP.');}
    try{
      if(Math.min(photo.width,photo.height)<240)throw Error('Choose a larger photo with a clear view of your face.');
      const size=Math.min(1,1600/Math.max(photo.width,photo.height)),canvas=document.createElement('canvas');
      canvas.width=Math.round(photo.width*size);canvas.height=Math.round(photo.height*size);
      const g=canvas.getContext('2d');
      g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);
      g.imageSmoothingQuality='high';g.drawImage(photo,0,0,canvas.width,canvas.height);
      const blob=await canvasBlob(canvas);
      canvas.width=canvas.height=1;
      if(blob.size>3145728)throw Error('Choose a smaller photo.');
      return blob;
    }finally{photo.close();}
  }
  function imageAt(src){
    const img=new Image();img.crossOrigin='anonymous';img.src=src;
    return img.decode().then(()=>img);
  }
  function mount(root,{id,urls,name,price,href,available,quick,example}){
    if(!urls.length)throw Error('No photos are available for this saree.');
    const isSample=id===sample;
    const first=isSample&&urls.length>1?1:0;
    let index=first,mode=look?.id===id?'look':example&&isSample?'example':'original';
    let live=true,state=null,busy=false,revision=0,active=null;
    root.innerHTML=`<div class="sun-viewer">
      <div class="sun-photo">
        <img class="sun-full-img" alt="" fetchpriority="high">
        <span class="sun-img-label" hidden></span>
        <button type="button" class="sun-enlarge" aria-label="Open full photo" title="Open full photo">
          <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6"/></svg>
        </button>
      </div>
      <div class="sun-angles" role="group" aria-label="Original saree photos"></div>
      <dialog class="sun-lightbox" aria-label="Full-length photo"><img alt=""><button type="button" aria-label="Close full photo">×</button></dialog>
    </div>
    <div class="sun-config">
      <div class="sun-style-title">
        <a href="${href}"><h2>${safe(name)}</h2></a>
        <div>${price}${available?'':' · Out of stock'}</div>
      </div>
      <div class="sun-views" role="group" aria-label="Image selection">
        <button type="button" data-view="original">Saree photos</button>
        ${isSample?'<button type="button" data-view="example">AI example</button>':''}
        <button type="button" data-view="look" hidden>Your look</button>
      </div>
      <div class="sun-example-note" hidden><img src="/media/saree-edit/9725392027905-2.webp" alt="Sample wearer in her original outfit">
        <p>We used this model’s portrait and the Tilottama saree photos to generate a new full-length look.</p></div>
      <div class="sun-unavailable" hidden>
        <p>Personal try-on is temporarily unavailable.</p>
        ${isSample?'':'<a class="sun-link" href="#/studio/try-on/9347276505345/example">See a sample try-on</a>'}
      </div>
      <div class="sun-personal" hidden>
        <h3>See the full drape on you</h3>
        <p class="sun-tip">Use a clear photo of yourself facing the camera. A head-to-toe photo works best.</p>
        <div class="sun-selection">
          <img class="sun-wearer" alt="Your selected photo" hidden>
          <label class="sun-btn sun-file"><span>Choose your photo</span><input type="file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" class="sun-link sun-remove" hidden>Remove</button>
        </div>
        <p class="sun-feedback" role="status" hidden></p>
        <a class="sun-settings sun-link" target="_blank" rel="noopener noreferrer" hidden></a>
        <div class="sun-generation" hidden>
          <label class="sun-consent"><input type="checkbox"> <span>I agree to send my photo and this saree’s images to OpenAI to generate my look.</span></label>
          <button type="button" class="sun-btn sun-generate" disabled>Generate my look</button>
        </div>
        <button type="button" class="sun-linebtn sun-signin" hidden>Sign in to generate</button>
        <a class="sun-linebtn sun-save-look" hidden download="Sunshine-Sarees-look.jpg">Save your look</a>
        <p class="sun-privacy"></p>
      </div>
      <div class="sun-other"><h3>Try another saree</h3>
        <nav aria-label="More sarees">${quick}</nav>
        <div><a href="#/studio/try-on" class="sun-link">Browse all sarees</a><a href="${href}" class="sun-link">View product</a></div>
      </div>
    </div>`;
    const find=s=>root.querySelector(s);
    const pane=find('.sun-photo'),img=find('.sun-full-img'),badge=find('.sun-img-label'),rail=find('.sun-angles');
    const dialog=find('dialog'),views=[...root.querySelectorAll('[data-view]')];
    const input=find('.sun-file input'),small=find('.sun-wearer'),remove=find('.sun-remove'),feedback=find('.sun-feedback');
    const consent=find('.sun-consent input'),generate=find('.sun-generate');
    const saveLook=find('.sun-save-look');
    const settings=find('.sun-settings');
    let countdown=null,accountLimit=false;
    function message(value='',error=false){
      feedback.hidden=!value;feedback.textContent=value;feedback.classList.toggle('is-error',error);
    }
    function updateGenerate(){
      clearTimeout(countdown);
      const remaining=Math.ceil((retryAt-Date.now())/1000);
      const waiting=remaining>0;
      generate.disabled=busy||waiting||!consent.checked||accountLimit;
      consent.disabled=busy||waiting||accountLimit;
      const duration=remaining>=60?Math.floor(remaining/60)+'m '+remaining%60+'s':remaining+'s';
      generate.textContent=waiting?'Try again in '+duration:'Generate my look';
      if(waiting&&live)countdown=setTimeout(updateGenerate,1000);
    }
    function showLimit(detail){
      if(Number.isFinite(detail.retryAfter)&&detail.retryAfter>0){
        retryAt=Date.now()+1000*detail.retryAfter;
      }
      if(detail.reason==='account_limit'){
        accountLimit=true;
        const destination=platformSettings.get(detail.settings);
        if(destination){
          [settings.textContent,settings.href]=destination;
          settings.hidden=false;
        }
      }
    }
    function reveal(){
      const top=(document.querySelector('header.header')?.getBoundingClientRect().height||0)+10;
      const rect=pane.getBoundingClientRect();
      if(rect.top<top-2||rect.top>innerHeight*.35)window.scrollTo({top:Math.max(0,scrollY+rect.top-top),behavior:'instant'});
    }
    function show(next,focus=false){
      mode=next==='look'&&look?.id!==id?'original':next;
      if(mode==='example'&&!isSample)mode='original';
      img.alt=(mode==='look'?'Your AI-generated look':mode==='example'?'AI-generated full-length example':'Saree photo '+(index+1))+' · '+name;
      img.src=mode==='look'?look.url:mode==='example'?'/media/try-on/tilottama.png':urls[index];
      badge.hidden=mode==='original';badge.textContent=mode==='example'?'AI example':'Your AI look';
      find('.sun-unavailable').hidden=!state||state.ready||mode==='example';
      find('.sun-example-note').hidden=mode!=='example';
      for(const b of views){
        b.hidden=b.dataset.view==='look'&&look?.id!==id;
        b.setAttribute('aria-pressed',String(mode===b.dataset.view));
      }
      find('.sun-views').hidden=!isSample&&look?.id!==id;
      rail.hidden=mode!=='original'||urls.length<2;
      [...rail.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(n===index)));
      if(focus)reveal();
    }
    views.forEach(b=>b.onclick=()=>show(b.dataset.view,true));
    function select(n){
      index=(n+urls.length)%urls.length;show('original',true);
      rail.children[index]?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      reveal();
    }
    for(const [i,url] of urls.entries()){
      const b=document.createElement('button'),thumb=new Image();
      thumb.src=url;thumb.alt='';b.type='button';b.setAttribute('aria-label','Photo '+(i+1));
      b.append(thumb);b.onclick=()=>select(i);rail.append(b);
    }
    function enlarge(){
      const zoom=find('dialog img');zoom.src=img.src;zoom.alt=img.alt;
      dialog.showModal();
    }
    find('.sun-enlarge').onclick=enlarge;
    dialog.onclick=()=>dialog.close();
    dialog.onclose=()=>find('dialog img').removeAttribute('src');
    let start=null;
    pane.ontouchstart=e=>{start=e.touches[0];};
    pane.ontouchend=e=>{
      if(start&&mode==='original'){
        const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
        if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4){e.preventDefault();select(index+(dx<0?1:-1));}
      }
      start=null;
    };
    img.onclick=e=>{
      if(mode!=='original'||urls.length===1)return enlarge();
      const r=img.getBoundingClientRect();select(index+(e.clientX-r.left<r.width/2?-1:1));
    };
    function update(){
      const chosen=Boolean(wearer),generated=look?.id===id;
      if(chosen)small.src=wearer.url;else small.removeAttribute('src');
      small.hidden=!chosen;remove.hidden=!chosen&&!busy;
      find('.sun-file span').textContent=chosen?'Change photo':'Choose your photo';
      find('.sun-file').classList.toggle('is-busy',busy);input.disabled=busy||!state?.ready||accountLimit;
      find('.sun-personal').hidden=!state?.ready;
      find('.sun-unavailable').hidden=!state||state.ready||mode==='example';
      find('.sun-generation').hidden=!chosen||!state?.ready||!state.signedIn||generated||accountLimit;
      find('.sun-signin').hidden=!chosen||!state?.ready||state.signedIn;
      updateGenerate();
      saveLook.hidden=!generated;
      if(generated)saveLook.href=look.url;else saveLook.removeAttribute('href');
      const note='Your photo is sent only when you confirm and generate.';
      find('.sun-privacy').textContent=note+' AI may vary the colour, details and fit.';
    }
    function discard(){
      revision++;active?.abort();busy=false;clear();consent.checked=false;message();
      settings.hidden=true;accountLimit=false;
      if(dialog.open)dialog.close();
      show('original');update();
    }
    input.onchange=async()=>{
      const file=input.files[0];input.value='';
      if(!file||busy||!state?.ready||accountLimit)return;
      const ticket=++revision;
      busy=true;message('Preparing your photo…');update();
      try{
        const blob=await photograph(file);if(!live||ticket!==revision)return;
        clear();wearer={blob,url:URL.createObjectURL(blob)};consent.checked=false;
        message();show('original');
      }catch(e){if(live&&ticket===revision)message(e.message,true);}
      finally{if(live&&ticket===revision){busy=false;update();}}
    };
    remove.onclick=discard;
    consent.onchange=update;
    find('.sun-signin').onclick=()=>openAccount();
    generate.onclick=async()=>{
      if(busy||!wearer||!consent.checked||!state?.ready||!state.signedIn||accountLimit||retryAt>Date.now())return;
      const ticket=++revision;
      active=new AbortController();
      const timer=setTimeout(()=>active?.abort(),180000);
      busy=true;message('Creating your full-length look. Keep this page open while it’s being made.');update();
      try{
        const response=await fetch(api+'/'+id,{method:'POST',credentials:'same-origin',cache:'no-store',
          headers:{'Content-Type':'image/jpeg','X-Try-On-Consent':'yes','X-Try-On-Request':crypto.randomUUID()},
          body:wearer.blob,signal:active.signal});
        if(!response.ok){
          const detail=await response.json().catch(()=>({}));
          if(!live||ticket!==revision)return;
          if(response.status===401)state.signedIn=false;
          if(response.status===429||response.status>=500)showLimit(detail);
          throw Error(detail.error||'Your look could not be generated.');
        }
        if(response.headers.get('content-type')!=='image/jpeg')throw Error('No image was returned.');
        const result=await response.blob();
        if(!live||ticket!==revision)return;
        const url=URL.createObjectURL(result);
        try{await imageAt(url);}catch{URL.revokeObjectURL(url);throw Error('The returned image could not be opened.');}
        if(!live||ticket!==revision){URL.revokeObjectURL(url);return;}
        clearResult();look={id,url};message();show('look',true);
      }catch(e){
        if(live&&ticket===revision)message(e.name==='AbortError'?'Generation timed out. No automatic retry was made.':e.message,true);
      }finally{
        clearTimeout(timer);
        if(live&&ticket===revision){busy=false;active=null;consent.checked=false;update();}
      }
    };
    async function status(){
      const info=await fetch(api,{cache:'no-store',credentials:'same-origin'}).then(r=>r.ok?r.json():null).catch(()=>null);
      if(!live)return;
      state={ready:info?.ready===true,signedIn:info?.signedIn===true};update();
    }
    show(mode);update();status();
    window.addEventListener('pagehide',discard);
    return ()=>{
      live=false;revision++;active?.abort();window.removeEventListener('pagehide',discard);
      clearTimeout(countdown);
      if(dialog.open)dialog.close();root.replaceChildren();
    };
  }
  window.addEventListener('pagehide',clear);
  return {mount,clear,hasPhoto:()=>Boolean(wearer)};
})();
