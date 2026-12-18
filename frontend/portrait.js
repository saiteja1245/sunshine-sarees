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
  // Use the returned JPEG directly. Saving must never submit a new edit.
  function bindSave(sheet){
    const preview=sheet.querySelector('img'),download=sheet.querySelector('a');
    const share=sheet.querySelector('.sun-share-file'),status=sheet.querySelector('[role=status]');
    let file=null;
    const guide='You can also press and hold the photo or right-click it to save it.';
    sheet.querySelector('.sun-close-save').onclick=()=>sheet.close();
    sheet.onclose=()=>{
      preview.removeAttribute('src');download.removeAttribute('href');
      file=null;
    };
    download.onclick=()=>{
      status.textContent='Check your Downloads folder. '+guide;
    };
    share.onclick=async()=>{
      if(!file)return;
      const selected=file;
      try{
        await navigator.share({files:[selected]});
      }catch(error){
        if(file===selected)status.textContent=error.name==='AbortError'
          ?'Sharing cancelled. You can still download the JPG.'
          :'Sharing is unavailable here. '+guide;
      }
    };
    return result=>{
      if(!result)return;
      preview.src=result.url;
      download.href=result.url;
      download.download='Sunshine-Sarees-'+result.id+'.jpg';
      share.hidden=true;
      try{
        if(navigator.share&&navigator.canShare){
          file=new File([result.blob],download.download,{type:'image/jpeg'});
          share.hidden=!navigator.canShare({files:[file]});
        }
      }catch{file=null;}
      status.textContent=share.hidden?guide:'Choose Share to save to Photos or Files on supported phones. '+guide;
      sheet.showModal();
    };
  }
  function mount(root,{id,urls,name,price,href,available,quick,example}){
    if(!urls.length)throw Error('No photos are available for this saree.');
    const isSample=id===sample;
    const first=isSample&&urls.length>1?1:0;
    let index=first,mode=look?.id===id?'look':example&&isSample?'example':'original';
    let live=true,state=null,busy=false,revision=0,active=null,resetTimer=null;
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
      <div class="sun-example-note" hidden>
        <button type="button" class="sun-sample-switch"><img alt=""><span></span></button>
        <p>This example uses a fictional wearer. Viewing it won’t use your daily try-on.</p>
      </div>
      <div class="sun-unavailable" hidden>
        <p>Personal try-on is temporarily unavailable.</p>
        ${isSample?'':'<a class="sun-link" href="#/studio/try-on/9347276505345/example">See a sample try-on</a>'}
      </div>
      <div class="sun-personal" hidden>
        <h3>See the full drape on you</h3>
        <p class="sun-tip">Choose a well-lit photo of yourself facing the camera, ideally from head to toe.</p>
        <p class="sun-allowance" role="status"></p>
        <a class="sun-link sun-return-look" hidden>Return to your generated look</a>
        <div class="sun-selection">
          <img class="sun-wearer" alt="Your selected photo" hidden>
          <label class="sun-btn sun-file"><span>Choose your photo</span><input type="file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" class="sun-link sun-remove" hidden>Remove photo</button>
        </div>
        <p class="sun-feedback" role="status" hidden></p>
        <a class="sun-settings sun-link" target="_blank" rel="noopener noreferrer" hidden></a>
        <div class="sun-generation" hidden>
          <label class="sun-consent"><input type="checkbox"> <span>I agree to send my photo and this saree’s images to OpenAI to generate my look.</span></label>
          <button type="button" class="sun-btn sun-generate" disabled>Generate my look</button>
        </div>
        <button type="button" class="sun-linebtn sun-signin" hidden>Sign in to generate</button>
        <button type="button" class="sun-btn sun-save-look" hidden>Save your look</button>
        <dialog class="sun-save-sheet" aria-label="Save your look">
          <div><h3>Save your look</h3><button type="button" class="sun-close-save" aria-label="Close save options">×</button></div>
          <img alt="Your generated look in ${safe(name)}">
          <div><a class="sun-btn" download>Download JPG</a>
            <button type="button" class="sun-linebtn sun-share-file" hidden>Share</button></div>
          <p role="status"></p>
        </dialog>
        <p class="sun-privacy"></p>
      </div>
      <div class="sun-other"><h3>Try another saree</h3>
        <nav aria-label="More sarees">${quick}</nav>
        <div><a href="#/studio/try-on" class="sun-link">Browse all sarees</a><a href="${href}" class="sun-link">View product</a></div>
      </div>
    </div>`;
    const find=s=>root.querySelector(s);
    const pane=find('.sun-photo'),img=find('.sun-full-img'),badge=find('.sun-img-label'),rail=find('.sun-angles');
    const dialog=find('.sun-lightbox'),views=[...root.querySelectorAll('[data-view]')];
    const input=find('.sun-file input'),small=find('.sun-wearer'),remove=find('.sun-remove'),feedback=find('.sun-feedback');
    const consent=find('.sun-consent input'),generate=find('.sun-generate');
    const saveLook=find('.sun-save-look'),sampleSwitch=find('.sun-sample-switch');
    const sheet=find('.sun-save-sheet'),save=bindSave(sheet);
    saveLook.onclick=()=>{if(look?.id===id)save(look);};
    const quota=find('.sun-allowance'),previous=find('.sun-return-look');
    const settings=find('.sun-settings');
    let countdown=null,accountLimit=false;
    function message(value='',error=false){
      feedback.hidden=!value;feedback.textContent=value;feedback.classList.toggle('is-error',error);
    }
    function updateGenerate(){
      clearTimeout(countdown);
      const remaining=Math.ceil((retryAt-Date.now())/1000);
      const waiting=remaining>0;
      generate.disabled=busy||waiting||!consent.checked||accountLimit||!!state?.blocked;
      consent.disabled=busy||waiting||accountLimit||!!state?.blocked;
      const duration=remaining>=60?Math.floor(remaining/60)+'m '+remaining%60+'s':remaining+'s';
      generate.textContent=active?'Creating your look…':waiting?'Try again in '+duration:'Generate my look';
      if(waiting&&live)countdown=setTimeout(updateGenerate,1000);
    }
    function showLimit(detail){
      if(detail.reason==='daily_limit')state.blocked=detail.blocked;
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
      const demo=isSample&&(mode==='example'||mode==='before');
      const before=mode==='before';
      const ivory='/media/try-on/ivory.webp',magenta='/media/try-on/magenta.webp';
      img.alt=before?'Sample wearer in her original ivory saree':
        (mode==='look'?'Your AI-generated look':demo?'AI-generated full-length example':'Saree photo '+(index+1))+' · '+name;
      img.src=mode==='look'?look.url:demo?(before?ivory:magenta):urls[index];
      badge.hidden=mode==='original';badge.textContent=demo?(before?'Before · Ivory silk':'After · Magenta organza'):'Your AI look';
      find('.sun-unavailable').hidden=!state||state.ready;
      find('.sun-example-note').hidden=!demo;
      if(demo){
        find('.sun-sample-switch img').src=before?magenta:ivory;
        find('.sun-sample-switch span').textContent=before?'See try-on':'See original';
      }
      for(const b of views){
        b.hidden=b.dataset.view==='look'&&look?.id!==id;
        b.setAttribute('aria-pressed',String((demo?'example':mode)===b.dataset.view));
      }
      find('.sun-views').hidden=!isSample&&look?.id!==id;
      rail.hidden=mode!=='original'||urls.length<2;
      [...rail.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(n===index)));
      if(focus)reveal();
    }
    views.forEach(b=>b.onclick=()=>show(b.dataset.view,true));
    sampleSwitch.onclick=()=>show(mode==='before'?'example':'before',true);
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
    dialog.onclose=()=>dialog.querySelector('img').removeAttribute('src');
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
      const chosen=Boolean(wearer),generated=look?.id===id,blocked=state?.blocked;
      if(chosen)small.src=wearer.url;else small.removeAttribute('src');
      small.hidden=!chosen;remove.hidden=!chosen||busy;
      remove.textContent=look?'Remove both photos':'Remove photo';
      previous.hidden=!look||generated;
      if(!previous.hidden)previous.href='#/studio/try-on/'+look.id;
      find('.sun-tip').hidden=!!blocked||chosen;
      quota.hidden=!state?.signedIn;
      quota.textContent=blocked==='store'?'Today’s store limit is full. Try again after midnight IST.':
        blocked?'You’ve used today’s try-on. Your next one is available at midnight IST.':
        'One try-on per day. Browse sarees freely before you generate.';
      find('.sun-file').hidden=!!blocked||!state?.signedIn;
      find('.sun-file span').textContent=chosen?'Change photo':'Choose your photo';
      find('.sun-file').classList.toggle('is-busy',busy);input.disabled=busy||!state?.ready||accountLimit||!!blocked;
      find('.sun-personal').hidden=!state?.ready;
      find('.sun-unavailable').hidden=!state||state.ready;
      find('.sun-generation').hidden=!chosen||!state?.ready||!state.signedIn||!!blocked||accountLimit;
      find('.sun-signin').hidden=!state?.ready||state.signedIn;
      updateGenerate();
      saveLook.hidden=!generated;
      const note=look?'Save your look before leaving try-on. Your photos will clear when you leave.':
        'Your photo stays in this tab until you confirm and generate.';
      find('.sun-privacy').textContent=note+' AI may vary the colour, details and fit.';
    }
    function discard(){
      revision++;active?.abort();busy=false;clear();consent.checked=false;message();
      settings.hidden=true;accountLimit=false;
      if(sheet.open)sheet.close();
      if(dialog.open)dialog.close();
      show('original');update();
    }
    input.onchange=async()=>{
      const file=input.files[0];input.value='';
      if(!file||busy||!state?.ready||state.blocked||accountLimit)return;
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
    find('.sun-signin').onclick=()=>openAccount('',{returnTo:'/#/studio/try-on/'+id});
    generate.onclick=async()=>{
      if(busy||!wearer||!consent.checked||!state?.ready||!state.signedIn||state.blocked||accountLimit||retryAt>Date.now())return;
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
        clearResult();look={id,url,blob:result};state.blocked='personal';message();show('look',true);
      }catch(e){
        if(live&&ticket===revision){
          message(state.blocked?'':e.name==='AbortError'?'Generation timed out. No automatic retry was made.':e.message,true);
          if(!accountLimit&&!state.blocked)status();
        }
      }finally{
        clearTimeout(timer);
        if(live&&ticket===revision){busy=false;active=null;consent.checked=false;update();}
      }
    };
    async function status(){
      const info=await fetch(api,{cache:'no-store',credentials:'same-origin'}).then(r=>r.ok?r.json():null).catch(()=>null);
      if(!live)return;
      if(!info&&state)return;
      state={ready:info?.ready===true,signedIn:info?.signedIn===true,blocked:info?.blocked};
      clearTimeout(resetTimer);
      if(info?.resetAt){
        const delay=info.resetAt-Date.now()+1000;
        resetTimer=setTimeout(status,Math.min(86401000,Math.max(60000,delay)));
      }
      update();
    }
    show(mode);update();status();
    window.addEventListener('pagehide',discard);
    return ()=>{
      live=false;revision++;active?.abort();window.removeEventListener('pagehide',discard);
      clearTimeout(countdown);clearTimeout(resetTimer);
      if(sheet.open)sheet.close();
      if(dialog.open)dialog.close();root.replaceChildren();
    };
  }
  window.addEventListener('pagehide',clear);
  return {mount,clear,hasPhoto:()=>Boolean(wearer)};
})();
