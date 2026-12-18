'use strict';
const Studio=(()=>{
  let all,attrs,ids,host,cleanup;
  const root='#/studio',base='/api/studio/',sample='4939841339523';
  const occasions={
    Wedding:/wedding|kanjivaram|banarasi|patola/i,
    Engagement:/pink|peach|lavender|lilac|organza|tissue/i,
    Reception:/cocktail|zardozi|velvet|black|wine|sequin/i,
    Haldi:/yellow|mustard|marigold|turmeric|lemon/i,
    Sangeet:/sangeet|georgette|chiffon|bandhej/i,
    Festive:/chanderi|silk|bandhani|jamdani|zari|ikat/i
  };
  const day=(n=0)=>new Date(Date.now()+330*60000+n*86400000).toISOString().slice(0,10);
  const dateText=s=>new Date(s+'T12:00:00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
  const href=id=>'#/products/'+safe(all[id][0]);
  const link=(path,text,cls='sun-link')=>`<a class="${cls}" href="${root}/${path}">${safe(text)}</a>`;
  const picture=id=>photo(all[id][5][0],all[id][1],850);
  const product=id=>`<a class="sun-product" href="${href(id)}">${picture(id)}<span>${safe(all[id][1])}<b>${catalogPrice(all[id][2])}</b></span></a>`;
  const tag=(id,k)=>attrs[id]?.[k]||[];
  const pick=(name,label,items)=>`<label>${label}<select name="${name}">${items.map(x=>`<option>${safe(x)}</option>`).join('')}</select></label>`;
  const active=id=>all[id]?.[4] && all[id][2]>0 && all[id][5]?.length;
  const tools=id=>`<nav class="sun-tools" aria-label="Saree styling">${link('look/'+id,'Complete the look')}${link('film/'+id,'Watch the drape')}${link('tailoring/'+id,'Blouse & finishing')}${link('book/'+id,'Video appointment')}</nav>`;
  function leave(){
    cleanup?.();cleanup=null;
    if(!/^#\/studio\/try-on(?:\/\d+(?:\/example)?)?$/.test(location.hash)) Portrait.clear();
  }
  function issue(node,error){
    node.textContent=error.message;
    if(error.status===401){
      const b=document.createElement('button');b.type='button';b.className='sun-link';b.textContent='Sign in';b.onclick=()=>openAccount();
      node.append(' ',b);
    }
  }
  function shell(label,content,id){
    document.title=label+' | Sunshine Sarees';
    host.innerHTML=`<nav class="sun-path"><a href="#/">Home</a> / <a href="${root}">Styling studio</a>${id?` / <a href="${href(id)}">Back to saree</a>`:''}</nav>
      <h1>${safe(label)}</h1>${content}`;
  }
  function grid(items,target,action=()=>'',caption=()=>''){
    let cursor=0;
    target.innerHTML='<div class="sun-results"></div><button type="button" class="sun-linebtn">Show more</button>';
    const cards=$('.sun-results',target),more=$('button',target);
    function append(){
      cards.insertAdjacentHTML('beforeend',items.slice(cursor,cursor+12).map(id=>
        `<div class="sun-result">${caption(id)}${product(id)}${action(id)}</div>`).join(''));
      cursor+=12;more.hidden=cursor>=items.length;
    }
    more.onclick=append;append();
  }
  function selected() {
    const recent=read('sunshine-recent',[]);
    return (Array.isArray(recent)?recent:[]).find(id=>ids.includes(id)) || sample;
  }
  const studies=['9347276505345','8953504104705','8608164512001'];
  const editPhotos=['9347276505345','8953504104705','8608164512001','9725391831297','9725392027905'];
  function shot(id,view=1){return '/media/saree-edit/'+id+'-'+view+'.webp';}
  const playIcon='<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor"/><path fill="currentColor" d="M10 7.5 17 12 10 16.5Z"/></svg>';
  function landing(){
    const id=selected();
    const paths=[
      ['occasion','Shop by occasion','8953504104705',2],
      ['date','Shop by event date','9725391831297',2],
      ['look/'+id,'Complete the look','8608164512001',1],
      ['try-on','Virtual try-on','9347276505345',2],
      ['film/'+studies[0],'Video shopping','9347276505345',4],
      ['book/'+id,'Personal shopping','9725392027905',2],
      ['family','Family wishlist','8953504104705',3],
      ['tailoring/'+id,'Blouse & finishing','8608164512001',3]
    ];
    document.title='The Styling Studio | Sunshine Sarees';
    host.innerHTML=`<div class="sun-intro">
      <div class="sun-copy"><small>Personal styling</small><h1>The Styling Studio</h1>
      <p>Start with your occasion, favourite colours and budget. Find a saree, then make the look your own.</p>
      <div class="sun-actions">${link('stylist','Find my saree','sun-btn')}<a class="sun-watch" href="${root}/film/${studies[0]}">${playIcon} Watch the drape</a></div></div>
      <div class="sun-cover"><a href="${href(studies[0])}"><img src="${shot(studies[0])}" alt="${safe(all[studies[0]][1])}" fetchpriority="high"></a>
       <div class="sun-caption"><a href="${href(studies[0])}">Magenta organza</a><div>${studies.map((s,i)=>`<button type="button" aria-label="Feature ${safe(all[s][1])}" aria-pressed="${i===0}"></button>`).join('')}</div></div>
      </div></div>
      <div class="sun-heading"><h2>Explore the studio</h2>${link('requests','My requests')}</div>
      <div class="sun-directory">${paths.map(([path,title,pid,view])=>`<a href="${root}/${path}"><div><img loading="lazy" src="${shot(pid,view)}" alt=""></div><span>${safe(title)}</span></a>`).join('')}</div>
      <p class="sun-centre"><a href="#/collections/all-sarees-view-our-collection-of-finest-handloom-sarees-from-india" class="sun-link">Browse all sarees</a></p>`;
    const dots=$$('.sun-caption button',host);
    dots.forEach((button,i)=>button.onclick=()=>{
      const pid=studies[i],image=$('.sun-cover img',host);
      image.src=shot(pid,i===1?2:1);image.alt=all[pid][1];
      $$('.sun-cover a',host).forEach(a=>a.href=href(pid));
      $('.sun-caption a',host).textContent=['Magenta organza','Ivory Kanjivaram','Purple Chanderi'][i];
      $('.sun-watch',host).href=root+'/film/'+pid;
      dots.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    });
  }
  function picker(mode,id){
    const area=document.createElement('div');area.className='sun-switch';
    area.innerHTML=`<button type="button" class="sun-link" aria-expanded="false">Change saree</button><div class="sun-picker" hidden>
      <label>Choose a saree<input type="search" placeholder="Colour, weave, name or SKU"></label>
      <div class="sun-choices"></div><button type="button" class="sun-link">Show more</button></div>`;
    const h=$('h1',host);h.after(area);
    const [btn,more]=$$('button',area),panel=$('.sun-picker',area),q=$('input',area),results=$('.sun-choices',area);
    const label=mode==='try-on'?'Change saree · Browse all '+ids.length:'Change saree';
    btn.textContent=label;
    const ordered=[...new Set([id,...ids.filter(k=>saved.includes(all[k][0])),...editPhotos,...ids])].filter(k=>ids.includes(k));
    function draw(count=8){
      const words=q.value.trim().toLowerCase().split(/\s+/);
      const found=ordered.filter(k=>{const source=[all[k][1],...tag(k,'skus'),...tag(k,'colour'),...tag(k,'fabric')].join(' ').toLowerCase();return words.every(w=>source.includes(w));});
      results.innerHTML=found.slice(0,count).map(k=>`<a href="${root}/${mode}/${k}" class="sun-choice" ${k===id?'aria-current="true"':''}>${photo(all[k][5][0],'',160)}<span>${safe(all[k][1])}<b>${catalogPrice(all[k][2])}</b></span></a>`).join('')||'<p>No match. Try a colour or SKU.</p>';
      const current=$('[aria-current]',results);if(current)current.onclick=e=>{e.preventDefault();btn.click();};
      more.hidden=found.length<=count;more.onclick=()=>draw(count+8);
    }
    btn.onclick=()=>{panel.hidden=!panel.hidden;btn.setAttribute('aria-expanded',!panel.hidden);btn.textContent=panel.hidden?label:'Close selection';if(!panel.hidden){draw();q.focus({preventScroll:true});}};
    area.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden){btn.click();btn.focus();}};
    q.oninput=()=>draw();
  }

  function matches(id,event){return !Object.hasOwn(occasions,event)||occasions[event].test([all[id][1],...tag(id,'occasion'),...tag(id,'colour')].join(' '));}
  const occasionAdvice={Wedding:'Silks with a woven border and room for statement jewellery.',Engagement:'Soft shades and luminous weaves for the ring ceremony.',Reception:'Rich colours, texture and embroidery for an evening celebration.',Haldi:'A palette of turmeric, mustard and bright yellows.',Sangeet:'Look for light folds and fabrics that move easily.',Festive:'Woven motifs, jewel tones and touches of zari.'};
  function browse(mode,param){
    const date=mode==='date',occasion=mode==='occasion',stylist=mode==='stylist';
    if(occasion&&!Object.hasOwn(occasions,param))param='Wedding';
    const palette=[...new Set(ids.flatMap(id=>tag(id,'colour')))].sort();
    const model=StudioFit.model(ids,all,attrs);
    const readIds=name=>{const list=read('ss-style-'+name,[]);return new Set(Array.isArray(list)?list.filter(x=>ids.includes(x)):[]);};
    const likes=readIds('likes'),skip=readIds('skip');
    const examples=['Pink silk for a wedding up to ₹35,000','Yellow for haldi','Organza for a reception'];
    shell(date?'Shop by event date':occasion?'Shop by occasion':'Your saree stylist',`
      ${occasion?`<nav class="sun-occ">${Object.keys(occasions).map(k=>link('occasion/'+k,k,k===param?'sun-btn':'sun-linebtn')).join('')}</nav><p>${occasionAdvice[param]}</p>`:''}
      <form class="sun-form sun-filters">
        ${stylist?`<div class="sun-brief"><label>What are you looking for?<input type="search" name="brief" maxlength="180" placeholder="Try “Wedding silk under ₹35k”"></label>
          <div>${examples.map(x=>`<button type="button" class="sun-link">${x}</button>`).join('')}</div></div>`:''}
        ${date?`<label>Event date<input type="date" name="day" min="${day(1)}" required></label><label>Delivery PIN<input type="text" inputmode="numeric" pattern="[1-9][0-9]{5}" name="pin" required maxlength="6" placeholder="6-digit PIN"></label>`:''}
        ${occasion?'':pick('occasion','Occasion',['Any occasion',...Object.keys(occasions)])}
        ${pick('colour','Colour',['Any colour',...palette])}
        <label>Maximum budget in ₹<input placeholder="No limit" name="budget" type="number" min="1" step="1"></label>
        <button class="sun-btn">${date?'Check dates':occasion?'Update':'Find my sarees'}</button>
      </form><div class="sun-report"><p class="sun-info" role="status"></p>${stylist?'<button type="button" class="sun-link" hidden>Reset preferences</button>':''}</div><div class="sun-output"></div>`);
    const form=$('form',host),result=$('.sun-output',host),status=$('[role=status]',host),reset=$('.sun-report button',host);
    let rev=0;
    const update=async e=>{
      e?.preventDefault();const n=++rev;result.replaceChildren();
      const data=Object.fromEntries(new FormData(form)), event=occasion?param:data.occasion;
      let info='';
      if(date){
        status.textContent='Checking delivery…';
        try{
          const r=await customerApi('/api/shop/delivery','POST',{pin:data.pin});
          if(n!==rev)return;
          if(!r.available)return status.textContent='Delivery is unavailable for this PIN.';
          const [first,last]=r.dates;
          info=`Estimated delivery ${dateText(first)} – ${dateText(last)} if ordered today. `;
          if(last>=data.day)return status.textContent=info+'The full delivery window must end before your event. Try a later date.';
          const days=Math.round((Date.parse(data.day)-Date.parse(last))/86400000);
          info+=`${days} ${days===1?'day':'days'} between the latest estimate and your event. Standard orders only. Pre-orders and custom work are excluded. `;
        }catch(err){if(n===rev)issue(status,err);return;}
      }
      const favourites=ids.filter(k=>saved.includes(all[k][0]));
      const score=model(favourites,stylist?[...likes]:[],stylist?[...skip]:[],data.brief||'');
      const fabrics=stylist?[...new Set(ids.flatMap(k=>tag(k,'fabric')))].filter(x=>data.brief.toLowerCase().includes(x.toLowerCase())):[];
      const found=ids.filter(id=>matches(id,event)&&(!data.budget||all[id][2]<=Number(data.budget))&&
        (data.colour==='Any colour'||tag(id,'colour').includes(data.colour))&&
        (!stylist||!skip.has(id))&&(!fabrics.length||fabrics.every(f=>tag(id,'fabric').includes(f)||all[id][1].toLowerCase().includes(f.toLowerCase())))&&
        (!date||StudioFit.standard(all[id][1],tag(id,'skus'))));
      const scored=found.map(id=>[id,score(id)+(studies.includes(id) ? .03 : 0)+(tag(id,'occasion').includes(event) ? .35 : 0)+(stylist&&likes.has(id)?8:0)]);
      scored.sort((a,b)=>b[1]-a[1]);
      if(stylist){
        reset.hidden=!likes.size&&!skip.size;
        info+=likes.size||skip.size?'Adjusted to your choices. ':favourites.length?'Personalised using your saved sarees. ':'';
      }
      status.textContent=info+(found.length?`${found.length} ${found.length===1?'saree':'sarees'}`:'No matches. Try another colour, fabric or budget.');
      if(found.length)grid(scored.map(([id])=>id),result,id=>`${stylist?`<div class="sun-taste"><button class="sun-link" type="button" data-like="${id}" aria-pressed="${likes.has(id)}">${likes.has(id)?'Selected ✓':'More like this'}</button><button class="sun-link" type="button" data-skip="${id}">Hide</button></div>`:''}${link('look/'+id,'Complete the look')}`,
        id=>`<small>${safe([tag(id,'colour')[0],tag(id,'fabric').at(-1),tag(id,'craft')[0]].filter(Boolean).join(' · '))}</small>`);
    };
    form.onsubmit=update;form.oninput=()=>{rev++;result.replaceChildren();status.textContent='';};
    if(stylist){
      const choose=()=>{
        const fields=form.elements;
        const parsed=StudioFit.interpret(fields.brief.value,palette,Object.keys(occasions));
        fields.occasion.value=parsed.event||'Any occasion';fields.colour.value=parsed.colour||'Any colour';fields.budget.value=parsed.budget||'';
      };
      form.elements.brief.addEventListener('input',choose);
      $$('.sun-brief button',form).forEach(b=>b.onclick=()=>{form.elements.brief.value=b.textContent;choose();update();});
      const learn=()=>{
        persist('ss-style-likes',[...likes]);persist('ss-style-skip',[...skip]);update();
        $('.sun-report',host).scrollIntoView({block:'center',behavior:'instant'});
      };
      result.onclick=e=>{
        const b=e.target.closest('button[data-like],button[data-skip]');if(!b)return;
        const id=b.dataset.like||b.dataset.skip;
        if(b.dataset.like){if(likes.has(id))likes.delete(id);else likes.add(id);}
        else{likes.delete(id);skip.add(id);}
        learn();
      };
      reset.onclick=()=>{likes.clear();skip.clear();form.reset();learn();};
    }
    if(!date)update();else status.textContent='Enter the event date and PIN to see sarees estimated to arrive beforehand.';
  }

  function pairing(id,token){
    const own=tag(id,'colour'),warm=own.some(c=>['Red','Pink','Orange','Maroon','Yellow'].includes(c)),neutral=warm?['Gold','Ivory','Beige']:['Gold','Black','Silver'];
    const score=k=>tag(k,'colour').reduce((v,c)=>v+(own.includes(c)?9:neutral.includes(c)?3:0),0)
      +tag(k,'occasion').filter(c=>tag(id,'occasion').includes(c)).length*2
      +tag(k,'fabric').filter(c=>tag(id,'fabric').includes(c)).length*3
      +own.filter(c=>all[k][1].toLowerCase().includes(c.toLowerCase())).length*5;
    const sets=['Blouses/ Crop Tops','Jewellery','Accessories'].map(category=>Object.keys(all).filter(k=>all[k][6]===category&&active(k)).sort((a,b)=>score(b)-score(a)||all[a][2]-all[b][2]).slice(0,6));
    const groups=['Saree','Blouse','Jewellery','Accessory'];
    const data=[[id],...sets].map((keys,i)=>({keys,label:groups[i],index:0,include:true,variant:null,revision:0})).filter(d=>d.keys.length);
    shell('Complete the look',`<div class="sun-split"><div class="sun-featured">${product(id)}</div>
       <div class="sun-styles"><p>${safe(stylingNote(all[id][1])||'Start with the colour of the border and build a look around it.')}</p>
       <form class="sun-form sun-look-form">${data.map(d=>`<section><div class="sun-row"><label class="sun-check"><input type="checkbox" checked>${d.label}</label>
         ${d.keys.length>1?`<button type="button" class="sun-link" aria-label="Change ${d.label.toLowerCase()}">Another pairing</button>`:''}</div>
         <div class="sun-pair"></div><div class="sun-variants"></div></section>`).join('')}
       <p id="look-total" aria-live="polite"></p><button class="sun-btn" disabled>Add selection to bag</button><p role="status"></p></form></div></div>`,id);
    picker('look',id);
    const form=$('.sun-look-form',host),total=$('#look-total',form),submit=$('.sun-btn',form);
    const sync=()=>{
      const picked=data.filter(d=>d.include);
      const ready=picked.length>0&&picked.every(d=>d.variant&&canOrderVariant(d.variant));
      total.textContent=!picked.length?'Select at least one item.':ready?
        picked.length+' '+(picked.length===1?'item':'items')+' · '+money.format(picked.reduce((sum,d)=>sum+d.variant.price,0)):'Choose the options for your selection.';
      submit.disabled=!ready;
    };
    data.forEach((d,i)=>{
      const row=$$('section',form)[i],item=$('.sun-pair',row),options=$('.sun-variants',row),include=$('input',row),next=$('button',row);
      include.onchange=()=>{d.include=include.checked;options.hidden=!d.include;sync();};
      const load=async()=>{
        const key=d.keys[d.index],v=all[key],rev=++d.revision;
        d.variant=null;sync();
        item.innerHTML=i?product(key):'';options.textContent='Checking options…';
        try{
          const detail=(await json('/data/details/'+v[7]+'.json'))[key];
          if(rev!==d.revision||token!==routes)return;
          const choices=detail.variants.map((opt,index)=>({...opt,index})).filter(canOrderVariant);
          d.image=productImages(detail.images)[0]||v[5][0];
          options.replaceChildren();
          if(!choices.length){options.textContent='Unavailable. Choose another pairing or untick this item.';return;}
          if(choices.length===1){d.variant=choices[0];if(d.variant.name!=='Default Title')options.textContent=d.variant.name;}
          else{
            const label=d.label==='Blouse'?'Blouse size':d.label+' option';
            options.innerHTML=`<label>${label}<select><option value="">Select an option</option>${choices.map((c,n)=>`<option value="${n}">${safe(c.name)} · ${catalogPrice(c.price)}</option>`).join('')}</select></label>`;
            const select=$('select',options);
            select.onchange=()=>{d.variant=choices[select.value]||null;sync();};
          }
          sync();
        }catch{options.textContent='Options could not be loaded. Please try another pairing.';}
      };
      if(next)next.onclick=()=>{d.index=(d.index+1)%d.keys.length;load();};
      load();
    });
    form.onsubmit=e=>{
      e.preventDefault();sync();if(submit.disabled)return;
      const picked=data.filter(d=>d.include);
      for(const d of picked){const key=d.keys[d.index];addToCart(key,all[key],d.variant,d.image,false);}
      openBag();
    };
  }

  function wardrobe(){
    shell('Virtual try-on',`<div class="sun-wardrobe"><div class="sun-wardrobe-head"><h2>Choose your saree</h2>${Portrait.hasPhoto()?'<button type="button" class="sun-link sun-clear">Remove photo</button>':''}</div>
      <a class="sun-wardrobe-example" href="#/studio/try-on/9347276505345/example"><img src="/media/try-on/ivory.webp" alt=""><img src="/media/try-on/magenta.webp" alt=""><span>See the same wearer in ivory and magenta</span></a>
      <div class="sun-find"><input type="search" aria-label="Search sarees" placeholder="Search by colour, fabric, name or SKU">
      <span role="status"></span></div><div class="sun-results"></div>
      <button type="button" class="sun-linebtn">Show more sarees</button></div>`);
    const q=$('input',host),results=$('.sun-results',host),more=$('.sun-wardrobe>.sun-linebtn',host),status=$('[role=status]',host);
    const discard=$('.sun-clear',host);
    if(discard)discard.onclick=()=>{Portrait.clear();discard.remove();q.focus();};
    const recent=read('sunshine-recent',[]);
    const ordered=[...new Set([...(Array.isArray(recent)?recent:[]).filter(k=>ids.includes(k)),...ids.filter(k=>saved.includes(all[k][0])),...editPhotos,...ids])].filter(k=>ids.includes(k));
    function draw(){
      const words=q.value.trim().toLowerCase().split(/\s+/);
      const found=ordered.filter(k=>{
        const desc=[all[k][1],...tag(k,'skus'),...tag(k,'colour'),...tag(k,'fabric'),...tag(k,'craft')].join(' ').toLowerCase();
        return words.every(w=>desc.includes(w));
      });
      status.textContent=found.length?`${found.length} ${found.length===1?'saree':'sarees'}`:'No results. Try another colour or SKU.';
      results.replaceChildren();
      let next=0;
      more.onclick=()=>{
        results.insertAdjacentHTML('beforeend',found.slice(next,next+12).map(k=>`<a class="sun-product" href="${root}/try-on/${k}">
          <div class="sun-wardrobe-image">${photo(all[k][5][0],'',850)}</div><span>${safe(all[k][1])}<b>${catalogPrice(all[k][2])}${active(k)?'':' · Out of stock'}</b></span></a>`).join(''));
        next+=12;more.hidden=next>=found.length;
      };
      more.onclick();
    }
    q.oninput=draw;draw();
  }
  function tryOn(id,images,example) {
    shell('Virtual try-on','<div class="sun-portrait"></div>',id);
    picker('try-on',id);
    const choices=[...new Set([id,...editPhotos,selected()])].filter(k=>ids.includes(k)).slice(0,6);
    const quick=choices.map(k=>`<a href="${root}/try-on/${k}" aria-label="${safe(all[k][1])}" ${k===id?'aria-current="true"':''}>${photo(all[k][5][0],'',170)}</a>`).join('');
    cleanup=Portrait.mount($('.sun-portrait',host),{
      id,urls:images.map(url=>resizeImage(url,1000)),name:all[id][1],price:catalogPrice(all[id][2]),
      href:href(id),available:active(id),quick,example
    });
  }

  async function film(id,images,token) {
    shell('Video shopping',`<div class="sun-split"><div class="sun-player"></div><div>
      <h2>${safe(all[id][1])}</h2><p>${catalogPrice(all[id][2])}</p><div class="sun-playbar"></div>
      <p><a class="sun-btn" href="${href(id)}">Shop this saree</a></p>
      ${link('book/'+id,'Request a live video appointment')}<div class="sun-upload"></div></div></div>`,id);
    picker('film',id);
    const shelf=document.createElement('div');shelf.className='sun-film-shelf';
    shelf.innerHTML='<h2>Watch another saree</h2><div>'+studies.filter(k=>k!==id&&ids.includes(k)).map(k=>`<a href="${root}/film/${k}"><img src="${shot(k)}" alt=""><span>${playIcon}${safe(all[k][1])}</span></a>`).join('')+'</div>';
    host.append(shelf);
    const url=base+'film/'+id, player=$('.sun-player',host),bar=$('.sun-playbar',host);
    const data=await customerApi(url).catch(()=>({}));
    if(token!==routes)return;
    if(data.available||studies.includes(id)){
      const local=!data.available;
      const src=local?'/media/drape/'+id+'.mp4':url+'/play';
      player.innerHTML=`<video playsinline controls preload="metadata" aria-label="${safe(all[id][1])}" poster="${safe(resizeImage(images[0],850))}" src="${src}"></video>`;
      const clip=$('video',player);
      if(local){
        bar.innerHTML=`<small>Photo study · 16 seconds</small>
        <div class="sun-chapters">${['The drape','Fabric','Border','Pallu'].map((name,i)=>`<button class="sun-linebtn" data-second="${i*4+(i ? .5 : 0)}" aria-pressed="${!i}">${name}</button>`).join('')}</div>`;
        const chapters=$$('button',bar);
        for(const b of chapters)b.onclick=()=>{clip.currentTime=Number(b.dataset.second);clip.play().catch(()=>{});};
        clip.ontimeupdate=()=>chapters.forEach((b,i)=>b.setAttribute('aria-pressed',i===Math.min(3,Math.floor(clip.currentTime/4))));
      }
      clip.onerror=()=>{player.innerHTML=photo(images[0],all[id][1],840);bar.textContent='This film could not play. View the gallery on the product page.';};
      cleanup=()=>clip.pause();
    }
    else {
      let timer=0,pos=0;
      player.innerHTML='<img alt="">';
      const image=$('img',player);
      bar.innerHTML='<small></small><div class="sun-occ"><button class="sun-link">Previous</button><button class="sun-linebtn">Play</button><button class="sun-link">Next</button></div>';
      const [back,play,next]=$$('button',bar);
      function go(i){
        pos=(i+images.length)%images.length;
        image.src=resizeImage(images[pos],900);image.alt=all[id][1]+' · View '+(pos+1);
        $('small',bar).textContent=`Photo reel  ·  ${pos+1} / ${images.length}`;
        if(!reducedMotion.matches)image.animate([{opacity:.5},{opacity:1}],{duration:320});
      }
      const stop=()=>{clearInterval(timer);timer=0;play.textContent='Play';};
      play.onclick=()=>{if(timer)return stop();play.textContent='Pause';timer=setInterval(()=>{if(!document.hidden)go(pos+1);},3000);};
      next.onclick=()=>{stop();go(pos+1);};back.onclick=()=>{stop();go(pos-1);};go(0);
      if(!reducedMotion.matches)play.click();cleanup=stop;
    }
    if(data.manager){
      const place=$('.sun-upload',host);
      place.innerHTML=`<form class="sun-form"><label>Product film · MP4 or WebM, up to 16 MB<input type="file" name="clip" accept="video/mp4,video/webm" required></label><button class="sun-linebtn">${data.available?'Replace film':'Upload film'}</button>${data.available?'<button type="button" class="sun-link">Remove film</button>':''}<p role="status"></p></form>`;
      const form=$('form',place);
      const send=async method=>{
        const out=$('p',form);out.textContent='Saving…';
        try{await customerApi(url,method,method==='POST'?new FormData(form):undefined);if(token===routes)renderRoute();}
        catch(e){issue(out,e);}
      };
      form.onsubmit=e=>{e.preventDefault();send('POST');};
      if(data.available)$('[type=button]',form).onclick=()=>{if(confirm('Remove this product film?'))send('DELETE');};
    }
  }
  async function family(key,token){
    const stored=read('ss-family-links',[]);
    const previous=Array.isArray(stored)?stored.filter(x=>x&&/^[0-9a-f-]{36}$/.test(x.key)&&x.until>Date.now()):[];
    if(key){
      const url=base+'family/'+key;
      const list=await customerApi(url);
      if(token!==routes)return;
      const local='sun-vote-'+key;
      shell('The family wishlist',`<div class="sun-centre"><p>Pick your favourite. You can change your vote on this device until ${dateText(new Date(list.expires*1000).toISOString().slice(0,10))}.</p>
        <button class="sun-btn">Copy family link</button> <a class="sun-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent('Help me choose a saree! '+location.href)}">Share on WhatsApp</a>
        <p role="status"></p><div class="sun-poll-actions"><a class="sun-link" href="#/studio/family">New shortlist</a><button class="sun-link" id="refresh-poll">Refresh votes</button></div></div><div class="sun-output"></div>`);
      const out=$('[role=status]',host),result=$('.sun-output',host);
      $('.sun-btn',host).onclick=async()=>{try{await navigator.clipboard.writeText(location.href);out.textContent='Link copied.';}catch{out.textContent=location.href;}};
      let voter=read(local,null)||{id:crypto.randomUUID()};
      function draw(data){
        grid(data.items.filter(id=>all[id]),result,id=>`<button data-vote="${id}" class="sun-linebtn" aria-pressed="${voter.choice===id}">${voter.choice===id?'Your pick':'Vote'} · ${data.votes[id]||0}</button>`);
      }
      draw(list);
      const refresh=$('#refresh-poll',host);
      refresh.onclick=async()=>{refresh.disabled=true;try{const r=await customerApi(url);if(token===routes){draw(r);out.textContent='Votes updated.';}}catch(err){issue(out,err);}finally{refresh.disabled=false;}};
      result.onclick=async e=>{
        const choice=e.target.closest('[data-vote]')?.dataset.vote;if(!choice)return;
        $$('[data-vote]',result).forEach(b=>b.disabled=true);
        try{const data=await customerApi(url,'PUT',{product:choice,voter:voter.id});voter.choice=choice;persist(local,voter);draw(data);out.textContent='Vote saved.';}
        catch(error){issue(out,error);$$('[data-vote]',result).forEach(b=>b.disabled=false);}
      };return;
    }
    shell('Family wishlist',`<form class="sun-form"><p>Pick 2–12 sarees. Anyone with the link can vote for 14 days. Only the chosen products and vote counts are shared.</p>
      <div class="sun-heading"><label>Find a saree<input type="search" placeholder="Name or SKU"></label><button class="sun-btn">Create family link</button></div><p role="status"></p><div class="sun-output"></div></form>`);
    const form=$('form',host),out=$('[role=status]',host),result=$('.sun-output',host),input=$('input',form),btn=$('.sun-btn',form);
    const favorites=ids.filter(id=>saved.includes(all[id][0]));
    const choices=new Set(favorites.slice(0,12));
    if(previous.length){
      const panel=document.createElement('div');panel.className='sun-occ';
      panel.innerHTML='<small>Recent lists on this device</small>'+previous.map((x,i)=>link('family/'+x.key,'List '+(previous.length-i)+' · '+x.count+' sarees')).join('');
      form.before(panel);
    }
    const report=()=>{out.textContent=choices.size+' selected';btn.disabled=choices.size<2;};
    function list(){
      const query=input.value.toLowerCase().trim();
      const items=[...new Set([...choices,...favorites,...ids])].filter(id=>[all[id][1],...tag(id,'skus')].join(' ').toLowerCase().includes(query));
      grid(items,result,id=>`<label class="sun-check"><input type="checkbox" value="${id}" ${choices.has(id)?'checked':''}> Include in list</label>`);
      if(!items.length)result.textContent='No matching sarees.';
    }
    report();list();input.oninput=list;
    result.onchange=e=>{const box=e.target;if(box.checked && choices.size>=12){box.checked=false;out.textContent='Choose up to 12 sarees.';return;}if(box.checked)choices.add(box.value);else choices.delete(box.value);report();};
    form.onsubmit=async e=>{
      e.preventDefault();if(btn.disabled)return;btn.disabled=true;
      try{const value=await customerApi(base+'family','POST',{items:[...choices]});persist('ss-family-links',[{key:value.id,count:choices.size,until:Date.now()+14*86400000},...previous].slice(0,5));if(token===routes)location.hash=root+'/family/'+value.id;}
      catch(err){issue(out,err);btn.disabled=false;}
    };
  }
  function service(id,mode,detail){
    const book=mode==='book';
    const blouse=detail.facts?.['Blouse Piece'];
    shell(book?'Personal shopping':'Blouse & finishing',`<div class="sun-split"><div>${product(id)}</div>
      <form class="sun-form">
      ${book?`<h2>WhatsApp video appointment</h2><p>Choose a preferred time in India. Our team will confirm availability before calling.</p>
        <label>Preferred day<input type="date" name="day" min="${day(1)}" max="${day(90)}" required></label>
        ${pick('time','Preferred time (IST)',['10 am – 12 pm','12 pm – 3 pm','3 pm – 6 pm'])}
        ${pick('interest','What would you like to see?',['Fabric and colour','Wedding styling','Blouse pairing','Gifting'])}`:
        `<h2>Request a tailoring quote</h2>
          <p>${blouse?`Blouse piece · ${safe(/^no\.?$/i.test(blouse)?'Not included':blouse)}. `:''}We’ll confirm fabric, measurements, cost and lead time before stitching. This request adds no charge to your order.</p>
          ${pick('stitching','Blouse',['Custom blouse','No stitching'])}
          <div class="sun-double">${pick('neckline','Neckline',['Round','V-neck','Boat','Square','Sweetheart'])}${pick('sleeves','Sleeves',['Sleeveless','Short','Elbow','Three-quarter','Full'])}</div>
          ${pick('finish','Saree finishing',['None','Fall','Pico','Fall and pico'])}`}
      <label>WhatsApp number (+91)<input type="tel" name="phone" placeholder="10-digit mobile number" pattern="[6-9][0-9]{9}" maxlength="10" required></label>
      <label class="sun-check"><input type="checkbox" required>I agree to be contacted on WhatsApp about this request.</label>
      <button class="sun-btn">${book?'Request appointment':'Request quote'}</button><p role="status"></p>${link('requests','My requests')}</form></div>`,id);
    picker(mode,id);
    const form=$('form',host),out=$('[role=status]',form),btn=$('.sun-btn',form);
    const summary=document.createElement('div');summary.className='sun-summary';summary.setAttribute('aria-live','polite');
    form.querySelector('input[type=tel]').closest('label').before(summary);
    const revise=()=>{
      const fields=form.elements;
      if(book){
        summary.textContent=fields.day.value?'Preferred appointment · '+dateText(fields.day.value)+' · '+fields.time.value+' IST · '+fields.interest.value:'Choose a day to review your preferred appointment.';
        return;
      }
      const custom=fields.stitching.value==='Custom blouse';
      $('.sun-double',form).hidden=!custom;
      const edges={'Round':'Q50 77 66 18','V-neck':'L50 54 L66 18',Boat:'Q50 30 66 18',Square:'V43 H66 V18',Sweetheart:'Q28 34 50 46 Q72 34 66 18'};
      const sleeve=['Sleeveless','Short','Elbow','Three-quarter','Full'].indexOf(fields.sleeves.value);
      const hem=[0,35,55,72,90][sleeve];
      const cloth=sleeve?`M24 21 L12 28 L3 ${hem} L18 ${hem+3} L24 44 M76 21 L88 28 L97 ${hem} L82 ${hem+3} L76 44`:'';
      const drawing=`<svg viewBox="0 0 100 100" width="84" height="84" aria-label="Blouse sketch" role="img"><g fill="#643149" stroke="#452036" stroke-width="1.6" stroke-linejoin="round"><path d="${cloth}"/><path d="M34 18 ${edges[fields.neckline.value]} L76 21 Q74 32 79 42 L74 77 Q50 81 26 77 L21 42 Q26 32 24 21 Z"/></g><path d="M34 18 ${edges[fields.neckline.value]} M26 72 Q50 76 74 72" fill="none" stroke="#edc387" stroke-width="2"/></svg>`;
      const finish=fields.finish.value==='None'?'No finishing':fields.finish.value;
      const spec=custom?[fields.neckline.value+' neckline',fields.sleeves.value==='Sleeveless'?'Sleeveless':fields.sleeves.value+' sleeves',finish].join(' · '):finish;
      summary.innerHTML=(custom?drawing:'')+'<div><small>Your selection</small><div>'+safe(spec)+'</div></div>';
      btn.disabled=!custom&&fields.finish.value==='None';
      if(btn.disabled)summary.textContent='Select fall, pico or both to request finishing without a blouse.';
    };
    form.addEventListener('change',revise);revise();
    form.onsubmit=async e=>{
      e.preventDefault();btn.disabled=true;out.textContent='Saving…';
      try{
        await customerApi(base+'requests','POST',{...Object.fromEntries(new FormData(form)),consent:true,product:id,kind:book?'consultation':'tailoring'});
        form.innerHTML='<h2>Request received</h2><p>Awaiting confirmation from Sunshine Sarees. No payment has been taken.</p>'+link('requests','View my requests');
      }catch(err){btn.disabled=false;issue(out,err);}
    };
  }
  async function requests(manage,token){
    const url=base+(manage?'manage':'requests');
    const {rows,manager}=await customerApi(url);if(token!==routes)return;
    shell(manage?'Studio enquiries':'My requests',`<div class="sun-requests">
      ${manager&&!manage?link('manage','Review customer enquiries'):''}
      ${!rows.length?'<p>No requests yet.</p>'+link('book/'+selected(),'Book a video appointment'):''}
      ${rows.map(r=>`<article><small>${safe(r.kind)} · ${safe(r.state)}</small><h2>${all[r.product_id]?`<a href="${href(r.product_id)}">${safe(all[r.product_id][1])}</a>`:'Archived saree'}</h2>
      ${Object.entries(JSON.parse(r.choices)).map(([name,value])=>`<span>${safe(name)} · ${safe(value)}${name==='time'?' IST':''}</span>`).join('')}
      <div class="sun-occ">${manage&&/^(pending|contacted)$/.test(r.state)?
        `<a class="sun-link" href="https://wa.me/91${safe(r.phone)}" target="_blank" rel="noopener noreferrer">Open WhatsApp</a>`+
        ['contacted','confirmed','declined'].map((s,i)=>`<button class="sun-linebtn" data-id="${safe(r.id)}" data-state="${s}">${['Mark contacted','Confirm','Decline'][i]}</button>`).join(''):
        !manage&&r.state==='pending'?`<button class="sun-link" data-id="${safe(r.id)}">Cancel request</button>`:''}</div><p role="status"></p></article>`).join('')}</div>`);
    $$('[data-id]',host).forEach(b=>b.onclick=async()=>{
      if(!confirm(manage?'Update this request?':'Cancel this request?'))return;
      try{await customerApi(url,manage?'PUT':'DELETE',{id:b.dataset.id,state:b.dataset.state});if(token===routes)renderRoute();}
      catch(e){issue($('[role=status]',b.closest('article')),e);}
    });
  }
  async function render([mode,arg,view],token){
    const [catalog,info]=await Promise.all([json('/data/products.json'),json('/data/shopping-filters.json')]);
    if(token!==routes)return;
    all=catalog;attrs=info;ids=Object.keys(all).filter(k=>all[k][6]==='Saree'&&(mode==='try-on'||active(k)));
    route.innerHTML='<div class="sun-studio"><p role="status">Loading…</p></div>';host=$('.sun-studio',route);
    try{
      if(!['stylist','occasion','date','family','requests','manage','look','film','book','tailoring','try-on'].includes(mode))return landing();
      if(mode==='try-on'&&!arg)return wardrobe();
      if(['stylist','occasion','date'].includes(mode))return browse(mode,arg||'Wedding');
      if(mode==='family'){if(arg&&!/^[0-9a-f-]{36}$/.test(arg))throw new Error('Invalid family link.');return await family(arg,token);}
      if(['requests','manage'].includes(mode))return await requests(mode==='manage',token);
      const id=arg||selected();
      if(!ids.includes(id))throw new Error('This saree is unavailable.');
      if(mode==='look')return pairing(id,token);
      const detail=(await json('/data/details/'+all[id][7]+'.json'))[id];
      if(token!==routes)return;
      const images=productImages(detail?.images?.length?detail.images:all[id][5]);
      if(mode==='film')return await film(id,images,token);
      if(mode==='try-on')return tryOn(id,images,view==='example');
      if(['book','tailoring'].includes(mode))return service(id,mode,detail);
      landing();
    }catch(e){
      if(token!==routes)return;
      shell('Styling studio','<p role="status"></p>'+link('','Explore the studio'));
      issue($('[role=status]',host),e);
    }
  }
  return {render,leave,tools};
})();
