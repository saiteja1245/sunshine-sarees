'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const money = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', minimumFractionDigits:0, maximumFractionDigits:2});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const home = $('#home');
const storefrontHeader = $('.storefront-header');
const entranceClass = document.documentElement.classList;
const route = $('#route');
const panel = $('#panel');
const panelBody = $('#panel-body');
const nav = $('#departments');
const zoom = $('#zoom');
const productHandle = handle => handle.replace(/-weaverstory$/i,'');
const collectionHandle = handle => handle === 'weaverstory-celebrities'
  ? 'celebrity-closet'
  : handle.replace(/weaverstory/ig,'sunshine-sarees');
let bag = read('sunshine-bag', []).map(item => ({...item,handle:productHandle(item.handle)}));
let saved = read('sunshine-saved', []).map(productHandle);
let routes = 0;
const returningDocument = performance.getEntriesByType('navigation')[0]?.type==='back_forward';
const homepageScrollKey = 'sunshine-homepage-scroll';
let homepageScroll = 0;
if (returningDocument) {
  try { homepageScroll = Number(sessionStorage.getItem(homepageScrollKey)) || 0; } catch {}
}
let noticeTimeout;
let activePanel = '';
const cache = new Map();

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

function persist(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
}

let shopChanges;
function merchandising(){
  return shopChanges??=fetch('/api/storefront',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(info=>{
    const line=document.querySelector('.announcement span');
    if(info.announcement&&line)line.textContent=info.announcement;
    return info.changes||[];
  }).catch(()=>[]);
}
if(typeof applyShopChanges==='function')merchandising();
function json(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(response => {
    if (!response.ok) throw new Error('Content is unavailable');
    if(url.startsWith('/data/')&&typeof applyShopChanges==='function'){
      return Promise.all([response.json(),merchandising()]).then(([data,changes])=>applyShopChanges(url.split('?')[0],data,changes));
    }
    return response.json();
  }).catch(error => {
    cache.delete(url);
    throw error;
  }));
  return cache.get(url);
}

const retouchedCatalogPhotos = new Map([
  ['20240904_WeaverStory_0719_5e39ca0c-001c-438e-9d04-c0fe60bc33d1.jpg','8608164512001-1'],
  ['20240904_WeaverStory_0709_37c148a0-13c6-4b4a-8fcf-555984864a4b.jpg','8608164512001-2'],
  ['20240904_WeaverStory_0713_6bb1bf2c-db8f-4ea0-8b14-954d030abc06.jpg','8608164512001-3'],
  ['20240904_WeaverStory_0703_974484b9-1512-4f83-b30b-b9cc68e55348.jpg','8608164512001-4'],
  ['20240904_WeaverStory_0705_73a16c65-f8ec-4538-9ba8-1756f04f1dd2.jpg','8608164512001-5'],
  ['SRN19226_1_9b520827-92ae-46d9-a297-ae7d6ee001a7.jpg','8953504104705-1'],
  ['SRN19226_2_6caa6d46-575e-4a8f-b97e-1e52ef4cc5ce.jpg','8953504104705-2'],
  ['SRN19226_3_50e249ec-301b-45d5-b8fc-b1ff324c54f1.jpg','8953504104705-3'],
  ['SRN19226_4_b590fea4-396e-49e8-a085-405ae13c590f.jpg','8953504104705-4'],
  ['SRN19226_5_7c42b85d-53bd-44ef-a63c-e79883d7f813.jpg','8953504104705-5'],
  ['MTO-202627J_1.jpg','9347276505345-1'],
  ['MTO-202627J_2.jpg','9347276505345-2'],
  ['MTO-202627J_3.jpg','9347276505345-3'],
  ['MTO-202627J_4.jpg','9347276505345-4']
]);
const catalogPhotoDirectory = '/s/files/1/1027/2035/files/';

// These source photos carry a supplier mark near the bottom edge.
const catalogPhotoTopCrops = new Map([
  ["/s/files/1/1027/2035/files/Untitled_design_1_c27c47fc-c0cb-4f59-b2bd-c4073731c18d.png", 0.96],
  ["/s/files/1/1027/2035/products/SR71272.jpg", 0.933],
  ["/s/files/1/1027/2035/products/SR71273.jpg", 0.933],
  ["/s/files/1/1027/2035/products/SR71274.jpg", 0.933],
  ["/s/files/1/1027/2035/files/Untitled_design_4_799453cc-d77b-4e24-9525-db385f1b1910.png", 0.96],
  ["/s/files/1/1027/2035/products/JANSR00122.jpg", 0.933],
  ["/s/files/1/1027/2035/products/JANSR00123.jpg", 0.933],
  ["/s/files/1/1027/2035/products/JANSR00124.jpg", 0.933],
  ["/s/files/1/1027/2035/files/ABSR003SET-2_04b31f84-e761-4944-ad88-b1ed0a214129.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-1_e3a1f4e6-2be5-4c24-971e-28868614af81.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-3_76a8498e-cea5-43ba-9ce4-862aefd3a930.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-4_a2a7414e-0101-4e0c-b851-4bea87fe892d.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-5_6893fd32-3ff2-43db-93c4-d3d2bc1f977f.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-6_dda87a57-bbbc-4a57-91ed-b7878b82a391.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-7_cfa2dff6-b752-495e-84ad-57e83df4edc2.jpg", 1.044],
  ["/s/files/1/1027/2035/files/ABSR003SET-8.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202626J_1.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202626J_2.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202626J_3.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202626J_4.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202613J_1.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202613J_2.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202613J_3.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202613J_4.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202620J_1.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202620J_2.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202620J_3.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202620J_4.jpg", 1.044],
  ["/s/files/1/1027/2035/files/MTO-202620J_5.jpg", 1.044],
  ["/s/files/1/1027/2035/files/SKU_SR7128.png", 0.96],
  ["/s/files/1/1027/2035/products/SR71282.jpg", 0.933],
  ["/s/files/1/1027/2035/products/SR71283.jpg", 0.933],
  ["/s/files/1/1027/2035/products/SR71284.jpg", 0.933]
]);

function resizeImage(value, width) {
  if (!value) return '';
  const url = new URL(value, location.origin);
  if (url.host === 'cdn.shopify.com') {
    if (url.pathname.startsWith(catalogPhotoDirectory)) {
      const file = url.pathname.slice(catalogPhotoDirectory.length);
      const replacement = retouchedCatalogPhotos.get(file);
      if (replacement) return new URL(`/media/saree-edit/${replacement}.webp?retouch=1`, location.origin).href;
    }
    const frame = sareeFrames.get(url.pathname.split('/2035/')[1]) ?? catalogPhotoTopCrops.get(url.pathname);
    const [cropRatio, maxWidth] = Array.isArray(frame) ? frame : [frame, 1000];
    if (cropRatio) {
      // The CDN skips the crop if the request exceeds the original dimensions.
      const croppedWidth = Math.min(width,maxWidth);
      url.searchParams.set('width', String(croppedWidth));
      url.searchParams.set('height', String(Math.floor(croppedWidth*cropRatio)));
      url.searchParams.set('crop', 'top');
      return url.href;
    }
    url.searchParams.set('width', width);
  }
  return url.href;
}

function photo(url, label, width, className = '') {
  if (!url) return '';
  return `<img class="${className}" src="${safe(resizeImage(url, width))}" alt="${safe(label)}" loading="lazy">`;
}

function contains(query, text) {
  return query.toLowerCase().trim().split(/\s+/).every(term => text.toLowerCase().includes(term));
}

function notify(message) {
  const notice = $('#notice');
  notice.textContent = message;
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => { notice.textContent = ''; }, 2900);
}

const slideRoot = $('.hero');
const slides = $$('.hero-slide');
const campaignPictures = slides.map(item => $('.hero-suits-frame, picture',item));
const dots = $$('[data-slide]');
const pause = $('#pause-campaigns');
const revealProgress = .90;
let entranceComplete = !entranceClass.contains('entrance-home');
let slide = 0;
let playing = !reducedMotion.matches;
let slideTimer;
let gateHasOpened = false;
let carouselStarted = false;
slideRoot.dataset.ready = '';

function revealCampaignPhoto() {
  if (!routes || home.hidden || reducedMotion.matches || (!entranceComplete && !gateHasOpened)) return;
  const picture = campaignPictures[slide];
  const motion = carouselStarted ? 'campaign-pullback' : 'photo-entered';
  if (!$('img',picture).naturalWidth || picture.classList.contains(motion)) return;
  // Measure after clearing the incoming frame's old animation so it can replay.
  const {top,bottom} = picture.getBoundingClientRect();
  if (bottom > 0 && top < window.innerHeight) picture.classList.add(motion);
}

function showSlide(index) {
  const nextSlide = (index + slides.length) % slides.length;
  if (nextSlide !== slide) {
    if (entranceComplete) {
      carouselStarted = true;
      campaignPictures[nextSlide].classList.remove('photo-entered','campaign-pullback');
    } else {
      // Keep the outgoing banner under the incoming one as it fades in.
      slides.forEach((item,i) => item.classList.toggle('gate-previous', i === slide));
    }
  }
  slide = nextSlide;
  slides.forEach((item,i) => {
    item.classList.toggle('active', i === slide);
    item.inert = i !== slide;
  });
  dots.forEach((dot,i) => dot.setAttribute('aria-current', String(i === slide)));
  revealCampaignPhoto();
}

function restartSlides() {
  clearInterval(slideTimer);
  pause.textContent = playing ? 'Ⅱ' : '▶';
  pause.setAttribute('aria-label', playing ? 'Pause campaigns' : 'Play campaigns');
  if (playing && !home.hidden && !document.hidden && !reducedMotion.matches && entranceComplete) {
    slideTimer = setInterval(() => {
      const {top,bottom} = slideRoot.getBoundingClientRect();
      if (top >= 0 && bottom > 0 && top < window.innerHeight && !slideRoot.contains(document.activeElement)) {
        showSlide(slide+1);
      }
    }, 5700);
  }
}

dots.forEach((dot,i) => dot.addEventListener('click', () => { showSlide(i); restartSlides(); }));
$$('[data-step]').forEach(button => button.addEventListener('click', () => { showSlide(slide+Number(button.dataset.step)); restartSlides(); }));
pause.addEventListener('click', () => { playing = !playing; restartSlides(); });
slideRoot.addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showSlide(slide + (event.key === 'ArrowLeft' ? -1 : 1));
  restartSlides();
});
let swipeStart;
slideRoot.addEventListener('touchstart', event => { swipeStart = event.changedTouches[0]; }, {passive:true});
slideRoot.addEventListener('touchend', event => {
  if (!swipeStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - swipeStart.clientX;
  const dy = touch.clientY - swipeStart.clientY;
  swipeStart = null;
  if (Math.abs(dx) < 52 || Math.abs(dx) < 1.4*Math.abs(dy)) return;
  showSlide(slide + (dx > 0 ? -1 : 1));
  restartSlides();
}, {passive:true});
document.addEventListener('visibilitychange', restartSlides);
reducedMotion.addEventListener('change', event => { playing = !event.matches; restartSlides(); });
campaignPictures.forEach(picture => $('img',picture).addEventListener('load',revealCampaignPhoto));
showSlide(0);
restartSlides();

const gateTrack = $('#gate-track');
const gateSticky = $('.gate-sticky',gateTrack);
const heroStage = $('#hero-stage');
const gateOverlay = $('#gate-overlay');
const gateLeft = $('#gate-left');
const gateRight = $('#gate-right');
const heroType = $('#hero-type');
const campaignTitle = $('#campaign-title',heroType);
const heroWords = $$('.hero-word',campaignTitle);
const scrollCue = $('#scroll-to-enter');
const scrollCopy = $('[data-scroll-lit]');
const copyWords = scrollCopy.textContent.trim().split(/\s+/).map(word => {
  const span = document.createElement('span');
  span.className = 'word';
  span.textContent = word;
  return span;
});
scrollCopy.replaceChildren(...copyWords.flatMap((word,i) => i ? [' ',word] : [word]));
const clamp = value => Math.max(0, Math.min(1,value));
let motionFrame = 0;
let illuminated = -1;

function scheduleMotion() {
  if (!home.hidden && !motionFrame) motionFrame = requestAnimationFrame(updateScrollMotion);
}

function updateScrollMotion() {
  motionFrame = 0;
  if (home.hidden || reducedMotion.matches) return;
  if (!entranceComplete) {
    const {start,travel} = gateBounds();
    const progress = clamp(-start/travel);
    if (progress >= revealProgress) {
      // Remove the intro's scroll space so returning to the top stays in the shop.
      const extraScroll = Math.max(0,-start-travel*revealProgress);
      finishEntrance({reveal:true});
      window.scrollTo({top:extraScroll,behavior:'instant'});
    } else {
      const separation = clamp(progress/.48);
      const opening = 1-Math.pow(1-clamp(progress/.52),2.5);
      gateHasOpened ||= progress >= .08;
      const campaignProgress = clamp((progress-.14)/(revealProgress-.14));
      const scrollSlide = Math.min(slides.length-1,Math.floor(campaignProgress*slides.length));
      if (scrollSlide !== slide) showSlide(scrollSlide);
      gateLeft.style.transform = `translateX(${-separation*78}%) scaleX(${1-separation*.35})`;
      gateRight.style.transform = `translateX(${separation*78}%) scaleX(${1-separation*.35})`;
      gateOverlay.style.opacity = Math.max(0,1-progress*2.1);
      scrollCue.tabIndex = progress>.35 ? -1 : 0;
      scrollCue.style.pointerEvents = progress>.35 ? 'none' : '';
      heroStage.style.opacity = progress<=.004 ? 0 : clamp(progress*14);
      heroStage.style.clipPath = `inset(${50*(1-opening)}% round ${260*(1-opening)}px ${260*(1-opening)}px 0 0)`;
    }
  }
  revealCampaignPhoto();
  const copyBounds = scrollCopy.getBoundingClientRect();
  const titleTop = heroType.getBoundingClientRect().top;
  const vh = window.innerHeight;
  const headline = clamp((vh*.95-titleTop)/Math.min(180,vh*.22));
  const shift = (1-headline)*24;

  campaignTitle.style.opacity = headline;
  heroWords[0].style.transform = `translate3d(${-shift}px,0,0)`;
  heroWords[1].style.transform = `translate3d(${shift}px,0,0)`;
  heroWords[2].style.transform = `translate3d(${-.7*shift}px,${30*(1-headline)}px,0)`;

  const lit = Math.round(clamp((vh*.88-copyBounds.top)/(vh*.55+copyBounds.height*.5))*copyWords.length);
  if (lit !== illuminated) {
    copyWords.forEach((word,index) => word.classList.toggle('is-lit',index<lit));
    illuminated = lit;
  }
}

function finishEntrance({reveal=false}={}) {
  if (entranceComplete) return;
  entranceComplete = true;
  entranceClass.remove('entrance-home');
  entranceClass.toggle('entrance-revealing',reveal);
  gateTrack.classList.remove('motion-ready');
  storefrontHeader.inert = false;
  heroStage.inert = false;
  heroStage.removeAttribute('style');
  restartSlides();

  const announce = () => {
    entranceClass.remove('entrance-revealing');
    slides.forEach(item => item.classList.remove('gate-previous'));
    document.dispatchEvent(new Event('storefront-intro-finished'));
  };
  const picture = campaignPictures[slide];
  const photoHasFinished = picture.classList.contains('photo-entered') &&
    !picture.getAnimations().some(animation => animation.animationName === 'photo-enter');
  if (!reveal || photoHasFinished) {
    queueMicrotask(announce);
    return;
  }
  const fallback = setTimeout(done, 1600);
  function done() {
    clearTimeout(fallback);
    picture.removeEventListener('animationend',onPullbackEnd);
    announce();
  }
  function onPullbackEnd(event) {
    if (event.target === picture && event.animationName === 'photo-enter') done();
  }
  picture.addEventListener('animationend',onPullbackEnd);
}

function syncMotionMode(skipEntrance = false) {
  if (skipEntrance || home.hidden || reducedMotion.matches) finishEntrance();
  if (home.hidden || reducedMotion.matches) {
    campaignTitle.removeAttribute('style');
    heroWords.forEach(word => word.style.removeProperty('transform'));
    return;
  }
  if (!entranceComplete) {
    gateTrack.classList.add('motion-ready');
    storefrontHeader.inert = true;
    heroStage.inert = true;
  }
  updateScrollMotion();
}

function gateBounds() {
  return {
    start:gateTrack.getBoundingClientRect().top,
    travel:Math.max(1,gateTrack.offsetHeight-gateSticky.offsetHeight)
  };
}

scrollCue.addEventListener('click',() => {
  const {start,travel} = gateBounds();
  scrollCue.blur();
  window.scrollTo({top:Math.ceil(window.scrollY+start+travel*revealProgress),behavior:'smooth'});
});

window.addEventListener('scroll',scheduleMotion,{passive:true});
window.addEventListener('resize',scheduleMotion,{passive:true});
reducedMotion.addEventListener('change',() => {
  const wasInGate = !entranceComplete;
  syncMotionMode();
  if (wasInGate && reducedMotion.matches) window.scrollTo({top:0,behavior:'instant'});
});

function closeMenus() {
  $$('.nav-group[open]',nav).forEach(menu => { menu.open = false; });
  nav.classList.remove('is-open');
  $('#open-menu').setAttribute('aria-expanded','false');
}

$('#open-menu').addEventListener('click', () => {
  const opened = nav.classList.toggle('is-open');
  $('#open-menu').setAttribute('aria-expanded', String(opened));
});

$$('.nav-group',nav).forEach(menu => {
  menu.addEventListener('toggle', () => {
    if (menu.open) $$('.nav-group[open]',nav).forEach(other => { if (other !== menu) other.open = false; });
  });
});

const desktopNavigation = matchMedia('(min-width: 800px)');
desktopNavigation.addEventListener('change', closeMenus);
window.addEventListener('scroll', () => {
  if (desktopNavigation.matches && $('.nav-group[open]',nav)) closeMenus();
}, {passive:true});

document.addEventListener('click', event => {
  if (!event.target.closest('.header') || event.target.closest('a[href^="#/"]')) closeMenus();
});

document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenus(); });

function isCatalogPhoto(url) {
  return typeof url === 'string' && (
    (/^\/media\/approved\/[a-z0-9._/-]+$/i.test(url) && !url.includes('..')) ||
    /^\/api\/catalog-image\/[a-f0-9-]{36}$/.test(url)||
    url.startsWith('https://cdn.shopify.com/s/files/1/1027/2035/')
  );
}

function productImages(images) {
  return (images || []).filter(isCatalogPhoto);
}

const canOrderVariant = variant => variant?.available === true && Number.isFinite(variant.price) && variant.price > 0;
const catalogPrice = price => price > 0 ? money.format(price) : 'Price unavailable';

function card(id, item, quickAdd = false) {
  const [handle,title,price,,available,images] = item;
  const link = '#/products/'+safe(handle);
  const photos = productImages(images);
  return `<article class="item-card"><a class="item-link" href="${link}"><div class="item-image">${photos.length?photo(photos[0],title,680,'primary')+photo(photos[1],'',680,'alternate'):'<span class="photo-pending">Photo coming soon</span>'}</div><h3>${safe(title)}</h3></a><p class="price">${catalogPrice(price)}</p>${quickAdd && available && price>0?`<button type="button" class="item-button add-to-cart" data-quick-add="${safe(id)}">Add to cart</button>`:`<a class="item-button" href="${link}">View product</a>`}</article>`;
}

function addToCart(id, item, variant, image, showBag=true) {
  const name = variant.name === 'Default Title' ? '' : variant.name;
  const variantIndex = variant.index;
  const key = `${id}:${variant.sku}:${name}`;
  const old = bag.find(row => row.key === key);
  if (old) {
    old.qty = Math.min(99, old.qty+1);
    Object.assign(old, { productId:id, variantIndex, image, price:variant.price });
  } else {
    bag.push({key,handle:item[0],title:item[1],name,price:variant.price,qty:1,image,productId:id,variantIndex});
  }
  storeBag();
  if (showBag) openBag();
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-quick-add]');
  if (!button || button.disabled) return;
  const fromPanel = panel.contains(button);
  const id = button.dataset.quickAdd;
  button.disabled = true;
  try {
    const products = await json('/data/products.json');
    const item = products[id];
    if (!item?.[4] || item[2] <= 0) return;
    const detail = (await json(`/data/details/${item[7]}.json`))[id];
    if (!button.isConnected || (fromPanel && !panel.open)) return;
    const variants = detail?.variants ?? [];
    if (variants.length !== 1 || !canOrderVariant(variants[0])) {
      if (fromPanel) panel.close();
      location.hash = '#/products/'+item[0];
      return;
    }
    addToCart(id,item,{...variants[0],index:0},productImages(detail.images ?? item[5])[0]);
  } catch {
    if (button.isConnected && (!fromPanel || panel.open)) {
      notify('Could not add this item. Open its product page to try again.');
    }
  } finally {
    button.disabled = false;
  }
});

function paging(current, total, size) {
  const pages = Math.max(1, Math.ceil(total/size));
  if (pages===1) return '';
  return `<div class="pager"><button data-page="${current-1}" ${current<=1?'disabled':''}>Previous</button><span>Page ${current} of ${pages}</span><button data-page="${current+1}" ${current>=pages?'disabled':''}>Next</button></div>`;
}

function listings(kind, items, options = {}) {
  let page = 1;
  const directory = kind === 'collections';
  const size = 24;
  const results = $('#results');
  const filters = $('#filter-listings');
  const sorting = $('#sorting');
  const availability = $('#availability');

  let refine = null;
  function candidates() {
    return items.filter(entry => directory
      ? contains(filters.value,entry.title)
      : (options.searchPage || contains(filters.value,entry[1][1])) && (!availability?.checked || (entry[1][4] && entry[1][2]>0)));
  }

  function update() {
    const base = candidates();
    const list = refine ? base.filter(refine) : base;
    if (sorting?.value === 'title') list.sort((a,b) => (directory?a.title:a[1][1]).localeCompare(directory?b.title:b[1][1]));
    if (sorting?.value === 'low') list.sort((a,b) => a[1][2]-b[1][2]);
    if (sorting?.value === 'high') list.sort((a,b) => b[1][2]-a[1][2]);
    page = Math.max(1, Math.min(page, Math.ceil(list.length/size)));
    const itemsHtml = list.slice((page-1)*size,page*size).map(entry => directory
      ? `<article class="cover"><a href="#/collections/${entry.handle}">${isCatalogPhoto(entry.image)?photo(entry.image,entry.title,720):'<div class="cover-empty" aria-hidden="true"><span class="collection-mark">SS</span></div>'}<h3>${safe(entry.title)}</h3></a>${entry.listed?`<p>${entry.listed.toLocaleString('en-IN')} listed</p>`:''}</article>`
      : card(entry[0],entry[1],true));
    $('#result-count').textContent = `${list.length.toLocaleString('en-IN')} ${directory?'collections':(list.length===1?'product':'products')}`;
    const fallback = directory ? 'No collections match your search.' : 'No products match your selection.';
    results.innerHTML = itemsHtml.length ? `<div class="${directory?'collection-covers':'products'}">${itemsHtml.join('')}</div>${paging(page,list.length,size)}` : `<p class="status">${safe(options.empty || fallback)}</p>`;
  }

  function reset() { page = 1; update(); }
  if (!options.searchPage) filters.addEventListener('input',reset);
  sorting?.addEventListener('change',reset);
  availability?.addEventListener('change',reset);
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;
    page = Number(button.dataset.page);
    update();
    $('#result-count').scrollIntoView({block:'center',behavior:reducedMotion.matches?'auto':'smooth'});
  });
  update();
  if (!directory && items.length) {
    // Preserve plain browsing, search and sorting if the optional filter assets fail.
    Promise.all([import('/shopping-filters.js?v=1'),json('/data/shopping-filters.json?v=2')])
      .then(([module,index]) => {
        if (!results.isConnected) return;
        module.mountFilters({toolbar:filters.closest('.toolbar'),items,index,candidates,safe,
          apply(predicate) { refine=predicate; reset(); }});
      }).catch(() => console.warn('Advanced filters are unavailable.'));
  }
}

// The five home cards share the regular collection controls. Curated collections
// include alternative weave names as well as other garments, so check the type first.
const editCollections = new Map([
  ['banarasi', {name:'Banarasi', handle:'banarasi-sadiyan', match:/\bb[ae]nar[ae]s[iy]?\b/i}],
  ['kanjivaram', {name:'Kanjivaram', handle:'kanjivaram-sarees', match:/\b(?:kanji[vw]ara?m|kanchi(?:puram|varam)?|kanjeevaram)\b/i}],
  ['chanderi', {name:'Chanderi', match:/\bchanderi\b/i}],
  ['organza', {name:'Organza', match:/\borganza\b/i}],
  ['tissue', {name:'Tissue', match:/\btissue\b/i}]
]);

async function editCollectionItems({handle, match, name}) {
  const [products, ids, attributes] = await Promise.all([
    json('/data/products.json'),
    handle ? json('/data/collections/'+handle+'.json') : [],
    json('/data/shopping-filters.json?v=2').catch(()=>({}))
  ]);
  const curated = new Set(ids);
  return Object.entries(products).filter(([id,item]) => {
    if (item[6] !== 'Saree') return false;
    // A border alone does not determine the fabric of the saree.
    const body = item[1].split(/\s+(?:with|featuring)\s+/i)[0];
    return curated.has(id) || match.test(body) || attributes[id]?.fabric?.includes(name);
  });
}

const featuredCollections = new Map([
  ['new-arrivals-the-timeless-banarasi-edit', {
    title:'The Banarasi Edit', description:'Katan and tissue silks with zari and meenakari details.',
    photo:'/media/saree-edit/9725391831297-1.webp',
    alt:'Ice-blue Banarasi tissue silk saree with a gold zari border'
  }],
  ['kanjivaram-sarees', {
    title:'Kanjivaram Silks', description:'Pure silk drapes with contrasting borders and distinct pallus.',
    photo:'/media/saree-edit/8953504104705-1.webp?retouch=1',
    alt:'Off-white silk Kanjivaram saree with a red Korvai border'
  }],
  ['antique-zari-borders-saris', {
    title:'The Heirloom Vault', description:'Organza and silk sarees framed by vintage zari borders.',
    photo:'/media/saree-edit/9347276505345-1.webp?retouch=1',
    alt:'Magenta silk organza saree with a vintage Banarasi zari border'
  }]
]);

function featuredCollectionMarkup(collections) {
  const cards = [...featuredCollections].filter(([handle]) =>
    collections.some(collection => collection.handle === handle && collection.listed)
  ).map(([handle, edit]) => `<a class="collection-edit-card" href="#/collections/${handle}">
    <img src="${edit.photo}" alt="${edit.alt}" width="1000" height="1200" decoding="async">
    <div class="collection-edit-copy"><h3>${edit.title}</h3><p>${edit.description}</p><span aria-hidden="true">Explore collection →</span></div>
  </a>`).join('');
  return cards ? `<section class="collection-edit" aria-labelledby="collection-edit-title"><h2 id="collection-edit-title">Featured saree collections</h2><div class="collection-edit-grid">${cards}</div></section>` : '';
}

function listingMarkup(title, mode, note = '', query = '', banner = '', featured = '') {
  const directory = mode === 'collections';
  const searchPage = mode === 'search';
  banner = isCatalogPhoto(banner) ? banner : '';
  const cover = banner ? `<section class="collection-banner">${photo(banner,'',1700)}<h1>${safe(title)}</h1></section>` : '';
  return `${cover}<div class="route-inner"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="#/">Home</a> / ${directory?'Collections':'<a href="#/collections">Collections</a>'}</nav>${banner?'':`<h1 class="collection-heading">${safe(title)}</h1>`}
    ${note?`<p class="note">${safe(note)}</p>`:''}
    ${featured}
    <div class="toolbar"><${searchPage?'form id="route-search"':'div'}><label class="sr" for="filter-listings">Find ${directory?'a collection':'a product'}</label><input id="filter-listings" type="search" placeholder="${directory?'Find a collection':'Find a product'}" value="${safe(query)}">${searchPage?'<button class="button" type="submit">Search</button></form>':'</div>'}
    ${directory?'':'<label><input id="availability" type="checkbox"> Available to order</label>'}
    <span id="result-count" role="status"></span><label>Sort <select id="sorting"><option value="">Featured</option><option value="title">Name, A to Z</option>${directory?'':'<option value="low">Price, low to high</option><option value="high">Price, high to low</option>'}</select></label></div><div id="results"></div></div>`;
}

const detailGroups = [
  { title:'Materials & design', keys:['Colour','Fabric','Material','Body','Border','Motifs','Pallu','Metal','Stones','Occasion'] },
  { title:'Weaving & craftsmanship', keys:['Technique','Weaving Cluster','Craft'] },
  { title:'Measurements & what’s included', keys:['Length','Width','Dimensions','Weight','Blouse Piece','Includes','Fit','Closure'] }
];
const techniqueNotes = [
  [/korvai/i,'Korvai joins the separately woven body and border on the loom.'],
  [/ikat/i,'Ikat patterns come from yarns that are resist-dyed before weaving.'],
  [/kadhwa|kadwa/i,'In Kadhwa weaving, extra weft threads form each motif individually.'],
  [/cutwork|phekwa/i,'Cutwork weaving uses extra weft threads for the motifs. The loose threads between motifs are trimmed from the reverse.'],
  [/sozni|soznikari/i,'Sozni is a fine needle embroidery tradition associated with Kashmir.'],
  [/jamdani/i,'Jamdani motifs are formed by adding extra weft threads by hand as the fabric is woven.'],
  [/meenakari/i,'Meenakari introduces coloured threads into the woven motifs.'],
  [/zardozi/i,'Zardozi uses decorative metallic threads to create raised embroidery.']
];

// Saree descriptions and view labels are matched by product, never by price or collection position.
const sareeEdit = new Map([
  ['9725392027905', {
    paragraphs: [
      'A fine network of zari vines, leaves and flowers runs across the golden yellow Katan silk. Look closely at the blossoms and you’ll see little touches of red and green meenakari among the gold threads.',
      'In Banaras, the weaver works the floral jaal into the silk using cutwork. At the edge, the flowers give way to a denser paisley pattern. The pallu finishes in narrow stripes of zari and a row of tassels.'
    ],
    styling: 'Pick up the red in the flowers with a vermilion silk blouse and a pair of gold jhumkas.',
    views: ['Full front drape', 'Meenakari and blouse detail', 'Back view', 'Zari border and tassels', 'Silk and zari detail']
  }],
  ['9725391831297', {
    paragraphs: [
      'Small gold circles stand out against ice blue tissue silk. Their shape recalls a ginni, a traditional gold coin. Each booti is woven separately, leaving space for the sheen of the silk to show through.',
      'Floral vines trace the gold zari border. The denser ornament on the pallu brings the gold to the shoulder when the saree is draped.'
    ],
    styling: 'For a daytime wedding, try an ice blue blouse with antique gold earrings.',
    views: ['Full front drape','Ginni booti and border detail']
  }],
  ['8953504104705', {
    paragraphs: [
      'The deep red border draws a crisp line around the off-white mulberry silk. This contrast is the defining feature of the Kanjivaram saree.',
      'Weavers in Kanchipuram interlock the two colours on the loom using the Korvai technique. The join follows the full length of the drape, from the pleats to the shoulder.'
    ],
    styling: 'A red blouse echoes the border. Keep the pleats narrow to show the contrast at the hem.'
  }],
  ['8608164512001', {
    paragraphs: [
      'Rich purple Chanderi silk forms the body of this saree. A handwoven Sanjab border follows the edge of the drape and frames the shoulder.',
      'Choose the saree on its own or select the option with a matching purple Chanderi silk blouse.'
    ],
    styling: 'A short necklace and a stack of bangles keep the border in view.'
  }],
  ['9347276505345', {
    paragraphs: [
      'Tilottama pairs translucent magenta silk organza with a vintage handwoven border from Banaras. The body is plain, so the colour deepens wherever the pleats overlap.',
      'Pink and orange meenakari highlights the leaves and blossoms in the zari. The pattern continues across a broad pallu. This saree comes without a blouse piece.'
    ],
    styling: 'Wear the pallu open to show the woven flowers. A plain magenta blouse leaves the focus on the border.'
  }]
]);

const weaveNotes = [
  [/double ikat/i,'The warp and weft yarns are both tied and dyed before weaving. The weaver aligns the two sets of coloured threads on the loom to bring the pattern into focus.'],
  [/kadhwa|kadwa/i,'The weaver uses separate lengths of pattern yarn for each motif. The thread turns back at its edge, leaving no long strands to cut between the motifs on the reverse.'],
  [/cutwork/i,'A supplementary weft runs across the width of the fabric to form the design. Once the cloth comes off the loom, the weaver trims the loose threads between the motifs on the reverse.'],
  [/korvai/i,'The weaver works the border and body with separate shuttles, interlocking the threads at each turn. The join is part of the weave and needs no seam.'],
  [/tanchoi/i,'Fine coloured weft threads form the pattern and the ground together. This gives the surface a finely detailed, almost embroidered appearance.'],
  ...techniqueNotes.filter(([pattern])=>!pattern.test('meenakari sozni zardozi'))
];
const designNotes = [
  [/parsi gara/i,'Parsi Gara embroidery builds up each motif in fine stitches. Changes in stitch direction and thread colour give the design its shading.'],
  [/madhubani/i,'In Madhubani work, outlines define the main shapes. Fine lines and small repeated patterns fill the spaces inside them.'],
  [/zardozi/i,'Metallic threads are laid over the fabric and held in place with fine stitches, creating a raised design.'],
  [/sozni/i,'Fine needlework in closely placed stitches gives Sozni motifs their intricate outlines.'],
  [/bandhej|bandhani/i,'Small sections of the cloth are bound before dyeing. When the ties are opened, the protected areas appear as a pattern of dots.'],
  [/batik/i,'Wax protects selected parts of the fabric as it is dyed. Once the wax is removed, the lighter areas reveal the pattern.'],
  [/shibori/i,'The fabric is gathered and bound before dyeing. The folds resist the dye in different amounts, giving the pattern its variation.'],
  [/hand embroidery/i,'The embroidery is worked onto the finished cloth with a needle and thread. The stitched motifs sit on the surface of the base fabric.']
];

// Fill only attributes the listing itself names. Never infer measurements,
 // fibre content, origin or included pieces from similar products.
function textileFacts(title, raw) {
  const f={...raw};
  const match=re=>title.match(re)?.[0];
  if (!f.Colour) f.Colour=title.match(/^(.+?) (?:Handloom|Handwoven)/i)?.[1] || match(/peach|beige/i);
  if (!f.Technique) f.Technique=match(/double ikat|single ikat|baluchari|chikankari|zardozi|bandh[ae][jn]i?|jamdani|shibori|batik|meenakari|kadhwa|korvai|tanchoi|cutwork/i);
  if (!f.Craft) f.Craft=match(/handloom|handwoven|hand embroidered|hand painted|handcrafted|embroider(?:y|ed)/i);
  const motif=match(/ginni bootis?|floral (?:jaal|bootis?)|temple motifs?|paisleys?|parrots?|elephants?|fish|shikargah|geometric motifs?|floral motifs?|birds?|lotus|peacocks?|checks|stripes|bootis?|jaal|jangla|kalka|bel motifs?/i);
  if (!f.Motifs && motif) f.Motifs=motif[0].toUpperCase()+motif.slice(1);
  if (!f.Border) f.Border=match(/(?:(?:gold|silver|contrast|red|offwhite|floral|bel|zari|temple|sanjab|korvai|woven|broad|narrow) )+border/i);
  if (!f.Pallu) f.Pallu=match(/(?:(?:elephant|kalka|striped|floral|gold|silver|zari|contrast|brocade) )+pallu/i);
  return f;
}
function designDetail(title,f) {
  const style=`${title} ${f.Motifs||''} ${f.Border||''} ${f.Pallu||''}`;
  const detail=[
    [/chikankari/i,'The fine stitches of chikankari trace the pattern across the cloth. Look closely at the changes in stitch direction along each outline.'],
    [/elephant.*pallu/i,'The elephant motif sits on the pallu. Wear it open over the shoulder to show the full scene.'],
    [/ginni booti/i,'Round ginni bootis take their shape from a gold coin. The spaces between the circles let the ground colour show through.'],
    [/meenakari.*jaal|jaal.*meenakari/i,'Small areas of coloured thread pick out the details in the continuous jaal pattern. Follow a single branch to see how the design repeats.'],
    [/shikargah/i,'The shikargah pattern places animals and foliage together in a landscape that unfolds across the drape.'],
    [/meenakari/i,'In meenakari, coloured threads accent individual parts of a woven motif. The details are easiest to see in the close-up views.'],
    [/temple border/i,'A row of pointed shapes along the border recalls the stepped outline of a temple tower.'],
    [/jangla|jaal/i,'The linked motifs form a continuous pattern. An open pallu shows how the repeat travels across the width of the cloth.'],
    [/kadhwa.*booti|booti/i,'Each booti sits apart from its neighbours. The ground colour frames the repeating motifs and shows between the pleats.'],
    [/checks/i,'Crossing bands of colour divide the cloth into checks. Line up the bands at the waist for even pleats.'],
    [/stripe/i,'The stripes form a rhythm of narrow lines when pleated and wider bands when worn open.'],
    [/floral|flower/i,'The floral repeat is easiest to follow across the open drape. The pleats bring individual blooms closer together.'],
    [/korvai/i,'A distinct line separates the border from the body, framing the lower edge of the drape.'],
    [/baluchari/i,'Look along the pallu for the most detailed part of the Baluchari pattern. A broad shoulder fold leaves more of the scene visible.'],
    [/ikat|patola/i,'Slightly soft edges are characteristic of ikat motifs. Look where the colours meet to see the alignment of the dyed yarns.'],
    [/zari|tissue/i,'Turn a fold towards the light to see how the metallic accents change against the ground colour.'],
    [/organza|kora/i,'Overlapping layers deepen the shade of the translucent cloth. Compare the open pallu with the folds at the waist.'],
    [/chanderi/i,'The light ground shows changes in colour where the folds overlap. A wide shoulder pleat brings out the surface texture.'],
    [/jamdani/i,'Individual motifs sit against open stretches of the ground fabric. The space between them is part of the pattern.'],
    [/appliqu/i,'Separate pieces of cloth form the surface pattern. Look for the fine stitched edges that hold each piece in place.']
  ];
  return designNotes.find(([re])=>re.test([f.Technique,f.Craft,title].join(' ')))?.[1] ||
    detail.find(([re])=>re.test(style))?.[1] || (f.Motifs ? `Look at the ${f.Motifs.toLowerCase()} pattern in the close-up photographs, then compare its scale on the full drape.` :
      `Compare the ${(f.Colour||'').toLowerCase()} shade across the open drape and the pleats. The close-ups show how the surface of the cloth catches light.`);
}
function fabricDetail(title,f) {
  const name=`${f.Fabric||''} ${title}`;
  const lines=[
    [/organza|kora/i,'The sheer ground gives the saree a light, structured drape. Broad pleats hold their shape and show the changes in shade between layers.'],
    [/tissue/i,'The fine metallic sheen of tissue changes along each fold. A loosely draped pallu lets the light move across a wider area.'],
    [/katan/i,'Twisted silk yarns give Katan a smooth surface and enough body to hold a crisp pleat.'],
    [/georgette|crepe/i,'The fine, textured surface falls into soft folds. The fabric follows the movement of the wearer at the hem.'],
    [/satin/i,'The smooth satin face reflects the light in broad highlights along the folds.'],
    [/tussar|tuss[aeh]r/i,'The slight variations in the silk yarn give tussar a textured surface and a muted lustre.'],
    [/cotton|malmal/i,'The soft cotton ground lends itself to small, even pleats and a relaxed shoulder drape.'],
    [/chanderi/i,'The fine Chanderi ground keeps the folds light, with a subtle sheen where the cloth turns towards the light.'],
    [/silk/i,'Light falls differently on the raised folds and the flatter sections of silk, bringing out the depth of the colour.']
  ];
  return lines.find(([re])=>re.test(name))?.[1];
}
function sareeDescription(title,f) {
  const place=f['Weaving Cluster'];
  const ground=[f.Colour,f.Fabric].filter(s=>s&&s.length<38&&!s.includes(' - ')).join(' ').toLowerCase();
  const subject=ground?'This '+ground+' saree':'This saree';
  const origin=place&&/^[\p{L} ]{3,23}$/u.test(place)?' in '+place:'';
  const process=f.Technique?.length<37 ? f.Technique : '';
  const weave=/^(kadhwa|cutwork|tanchoi|korvai|jamdani|double ikat|single ikat|kimkhab|ek ?naliya|kadiyal)$/i.test(process)?process:'';
  let lead;
  if(/handloom|handwoven/i.test(f.Craft||'')) lead=subject+' is handwoven'+origin+(weave?' using the '+weave+' technique':'')+'.';
  else if(/zardozi/i.test(title)) lead=`Raised zardozi work brings texture to the ${ground} ground.${origin?' The embroidery is worked'+origin+'.':''}`;
  else if(/embroid/i.test(f.Craft||'')) lead=subject+' features '+(/hand/i.test(f.Craft)?'hand embroidery':'embroidery')+(origin?' from '+place:'')+'.';
  else if(process && ground) lead=subject+' features '+process+' work.';
  else lead=subject+' takes its character from the interplay of colour and texture across the drape.';
  const scene=[f.Motifs&&f.Motifs.length<35?f.Motifs:'',f.Border&&f.Border.length<40?f.Border:'',f.Pallu&&f.Pallu.length<40?f.Pallu:''].filter(Boolean);
  if(scene.length && !scene.some(s=>/^(no|none|plain)$/i.test(s)))lead+=' Look for the '+[...new Set(scene.map(s=>s.toLowerCase()))].join(' and ')+'.';
  const second=fabricDetail(title,f) || (f.Occasion?`For a ${f.Occasion.toLowerCase()}, open the pallu over the shoulder to show more of the pattern.`:'A single broad fold at the shoulder shows the pattern at its full width.');
  return [lead,second];
}

function stylingNote(title) {
  const notes=[
    [/korvai|contrast(ing)? border/i,'Match the blouse to the border to carry its colour up to the shoulder.'],
    [/broad.*border|temple border/i,'Keep the pleats even at the hem so the border forms a continuous line.'],
    [/pallu|meenakari|jaal|ikat|gara|madhubani/i,'Try a plain blouse and let the pallu fall open to show the pattern.'],
    [/embroid|zardozi|gota|sanjab/i,'Pair the saree with a simple blouse so the embroidery stands out.'],
    [/gold zari/i,'Warm gold earrings pick up the colour of the zari.'],
    [/silver zari/i,'Pair with small silver earrings to echo the zari.'],
    [/organza|tissue/i,'A tonal blouse keeps the focus on the layers of the drape.'],
    [/striped|checks|booti|floral/i,'Choose a solid blouse in one of the colours of the pattern.']
  ];
  return notes.find(([pattern])=>pattern.test(title))?.[1];
}


function sareeMeta(facts, sku, id, type) {
  const origin = sareeEdit.has(id) ? '<span><span class="origin-label">Country of origin: </span>India</span>' : '<span>'+safe(type==='Saree'?'Sarees':type||'Collection')+'</span>';
  return `<div class="saree-meta"><a href="#/">Sunshine Sarees</a>${origin}<span id="product-sku-row"${sku?'':' hidden'}>SKU: <span id="product-sku">${safe(sku)}</span></span></div>`;
}

function sareeMarks(facts) {
  const loom='<path d="M5 6h26v24H5zM8 3v30m5-30v30m5-30v30m5-30v30m5-30v30M3 10h30M3 15h30M3 20h30M3 25h30"/>';
  const thread='<path d="M5 26C5 17 12 7 29 4c1 12-4 25-18 26M3 33 26 9M12 24V14m5 5V10m-5 14 10-1m-5-4 9-2M9 27 19 8M9 27l12-1"/>';
  const pin='<path d="M29 14c0 8-11 18-11 18S7 22 7 14a11 11 0 0 1 22 0Z"/><circle cx="18" cy="14" r="4"/>';
  const gem='<path d="M3 13 10 5h16l7 8-15 18zM3 13h30M10 5l3 8 5 18 5-18 3-8M13 13l5-8 5 8"/>';
  const blossom='<circle cx="18" cy="18" r="5"/><path d="M18 13C4 0 32 0 18 13M23 18C36 4 36 32 23 18M18 23C32 36 4 36 18 23M13 18C0 32 0 4 13 18"/>';
  const marks=[],used=new Set();
  for(const [label,icon] of [[facts.Craft,loom],[facts.Fabric,thread],[facts.Material||facts.Metal,gem],[facts['Weaving Cluster'],pin],[facts.Technique,loom],[facts.Colour,blossom],[facts.Occasion,blossom]]){
    if(label && label.length<=24 && !label.includes(' - ') && !used.has(label)){
      marks.push([label,icon]);used.add(label);
      if(marks.length===3)break;
    }
  }
  return marks.length ? `<ul class="saree-marks">${marks.map(([label,icon])=>`<li><svg viewBox="0 0 36 36" aria-hidden="true">${icon}</svg><span>${safe(label)}</span></li>`).join('')}</ul>` : '';
}

const returnGuide='After delivery, sign in with the account you used to order. Open <button type="button" data-track-orders class="ss-text">My orders</button> and choose <strong>Return or exchange</strong>. Include all affected items in one request. Wait for approval and instructions before sending anything back.';

function sareeDetails(id,title,raw) {
  const facts=textileFacts(title,raw);
  const editorial=sareeEdit.get(id);
  const story=editorial?.paragraphs || sareeDescription(title,facts);
  const styling=editorial?.styling || stylingNote(title) ||
    (/ikat|patola/i.test(title)?'Pair the geometric weave with a plain blouse in one of its quieter colours.':
    /embroid|hand paint/i.test(facts.Craft||'')?'Pin the pallu at the shoulder and keep the neckline simple to frame the detailed work.':
    /red|maroon|pink|orange|rust/i.test(facts.Colour)?'Try a warm ivory blouse and small gold earrings to balance the colour.':
    'For a tonal look, match a plain blouse to the body of the saree and finish with a pair of drop earrings.');
  const fields=[['Color',facts.Colour],['Fabric',facts.Fabric],['Craft',facts.Craft],['Technique',facts.Technique!==facts.Craft?facts.Technique:''],
    ['Weaving Cluster',facts['Weaving Cluster']],['Body',facts.Body],['Border',facts.Border],['Motifs',facts.Motifs],['Pallu',facts.Pallu]];
  if (facts.Dimensions) fields.push(['Dimensions',facts.Dimensions]);
  for (const [key,name] of [['Length','Saree length'],['Width','Width'],['Weight','Weight'],['Blouse Piece','Blouse piece']]) {
    if(facts[key]) fields.push([name,/^no[.]?$/i.test(facts[key])?'Not included':facts[key]]);
  }
  if(facts.Occasion) fields.push(['Occasion',facts.Occasion]);
  const body=`<p class="saree-detail-title">${safe(title)}</p>
    ${story.map(p=>`<p>${safe(p)}</p>`).join('')}
    ${styling?`<p><strong>Styling tip</strong> – ${safe(styling)}</p>`:''}
    <dl class="saree-specs">${fields.filter(([,v])=>v).map(([k,v])=>`<div><dt>${safe(k)}</dt><dd>${safe(v)}</dd></div>`).join('')}</dl>`;

  const weaving=weaveNotes.find(([re])=>re.test(facts.Technique||''))?.[1] ||
    (facts.Craft==='Handloom'?'On a handloom, the weaver guides the weft across the lengthwise warp threads, setting each row in place by hand.':'');
  const design=designDetail(title,facts);
  const care=facts.Care || (/silk|zari|organza|embroid/i.test(title+' '+facts.Fabric)
    ? 'Have the saree professionally dry cleaned. Keep perfume and sprays away from the fabric. Air it in the shade, then wrap it in a clean cotton cloth. Change the folds occasionally and press on the reverse using low heat.'
    : 'Follow the care label for this fabric. Keep the saree away from moisture and direct sunlight, and store it loosely folded in a cotton cover.');
  const info=(name,content)=>content?productAccordion(name,`<p>${content}</p>`):'';
  return `<div class="pdp-details saree-details" aria-label="Product details">
    ${productAccordion('Details',body)}
    ${info(weaving?'The Weaving Technique':'The Fabric',safe(weaving || fabricDetail(title,facts) || 'Refer to the close-up photographs for the texture of the fabric. Ask our stylist to confirm the fibre before ordering.'))}
    ${info('The Design Technique',safe(design))}
    ${info('Shipping',/pre[ -]?order|made[ -]to[ -]order/i.test(title)?'Contact client care to confirm the production and dispatch date before ordering this piece.':'Delivery is ₹50 per order. Allow 3–7 calendar days from the order date. Check your PIN above for the estimated delivery dates.')}
    ${info('Return',returnGuide)}
    ${info('Wash & Care',safe(care))}
    ${info('Disclaimer','Lighting and screen settings can affect how a shade appears. Accessories shown for styling are sold separately unless listed with your selection.')}
    ${info('Sold by','<a href="#/about">Sunshine Sarees</a> · <a href="#/help">Client care</a>')}
  </div>`;
}

function sareeOptions(variants,selectedIndex) {
  if (variants.length < 2) return '';
  const groups=variants.map(v=>v.name.split(' / '));
  const names=groups[0].map((v,idx)=>idx===0 && /^(?:Free Size|[XSML0-9]+)$/i.test(v)?'Size':'Product');
  return `<div class="saree-options">${names.map((name,idx)=>{
    const choices=[...new Set(groups.map(row=>row[idx]))];
    if(choices.length<2) return '';
    return `<fieldset class="option-${name.toLowerCase()}"><legend>${name}</legend>${choices.map(choice=>
      `<button type="button" data-dimension="${idx}" data-choice="${safe(choice)}" aria-pressed="${groups[selectedIndex][idx]===choice}">${safe(choice)}</button>`
    ).join('')}</fieldset>`;
  }).join('')}</div>`;
}

function bindSareeOptions(variants,select) {
  if (!select) return;
  const groups=variants.map(v=>v.name.split(' / '));
  const buttons=$$('[data-dimension]',route);
  if (!buttons.length) return;
  const reflect=()=>{
    const current=groups[Number(select.value)];
    buttons.forEach(button=>{
      const {dimension,choice}=button.dataset;
      button.setAttribute('aria-pressed',String(current[dimension]===choice));
      button.disabled=!groups.some(row=>row[dimension]===choice);
    });
  };
  buttons.forEach(button=>button.addEventListener('click',()=>{
    const {dimension,choice}=button.dataset;
    const target=[...groups[Number(select.value)]];
    target[dimension]=choice;
    let idx=groups.findIndex(row=>row.every((v,i)=>v===target[i]));
    if (idx<0) idx=groups.findIndex(row=>row[dimension]===choice);
    if (idx<0) return;
    select.value=String(idx);
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }));
  reflect();
  select.addEventListener('change',reflect);
  select.hidden=true;
  $('label[for="variant"]',route).hidden=true;
}

// Leave the centre and keyboard activation for zoom. The outer two fifths
// follow the same photo order and end stops as the thumbnail arrows.
function photoStep(clientX,box,count) {
  if (count<2 || !box.width) return 0;
  const x=(clientX-box.left)/box.width;
  return x<0.4 ? -1 : x>0.6 ? 1 : 0;
}

function bindSareeGallery({mainPhoto,images,showPhoto,active,imageAlt}) {
  if (!mainPhoto) return;
  const trigger=mainPhoto.parentElement;
  const nav=(step)=>showPhoto(active()+step);
  const onArrow=e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      nav(e.key==='ArrowLeft'?-1:1);
    }
  };
  trigger.addEventListener('keydown',onArrow);
  let initial;
  trigger.addEventListener('touchstart',event=>{
    initial=event.touches.length===1?event.touches[0]:null;
  },{passive:true});
  trigger.addEventListener('touchend',event=>{
    if (!initial || !event.changedTouches.length) return;
    const dx=event.changedTouches[0].clientX-initial.clientX;
    const dy=event.changedTouches[0].clientY-initial.clientY;
    initial=null;
    if (Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.35) {
      if(event.cancelable) event.preventDefault();
      nav(dx<0?1:-1);
    }
  },{passive:false});
  trigger.addEventListener('touchcancel',()=>{initial=null;});
  const plus=$('.pdp-zoom-icon',trigger);
  trigger.addEventListener('pointerleave',()=>trigger.classList.remove('photo-edge'));
  trigger.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse') return;
    const box=trigger.getBoundingClientRect();
    const step=photoStep(event.clientX,box,images.length);
    trigger.classList.toggle('photo-edge',step!==0);
    if (step) return;
    plus.style.left=Math.max(19,Math.min(box.width-19,event.clientX-box.left))+'px';
    plus.style.top=Math.max(19,Math.min(box.height-19,event.clientY-box.top))+'px';
  });
  trigger.addEventListener('click',event=>{
    const step=event.detail && photoStep(event.clientX,trigger.getBoundingClientRect(),images.length);
    if (step) {
      nav(step);
      return;
    }
    const full=$('img',zoom);
    zoom.classList.add('saree-zoom');
    const tools=document.createElement('div');
    tools.className='saree-zoom-tools';
    tools.innerHTML='<button type="button" aria-label="Previous large photo">Previous</button><span aria-live="polite"></span><button type="button" aria-label="Next large photo">Next</button>';
    const [prev,next]=$$('button',tools);
    tools.hidden=images.length<2;
    zoom.append(tools);
    function render() {
      delete full.dataset.triedOriginal;
      full.removeAttribute('style');
      full.src=resizeImage(images[active()],1800);
      full.alt=imageAlt(active());
      $('span',tools).textContent=`${active()+1} / ${images.length}`;
      prev.disabled=active()===0;
      next.disabled=active()===images.length-1;
      zoom.classList.remove('magnified');
      full.style.transformOrigin='';
    }
    function arrow(e){
      if(e.key==='ArrowLeft'||e.key==='ArrowRight') { onArrow(e); render(); }
    }
    prev.onclick=()=>{nav(-1);render();};
    next.onclick=()=>{nav(1);render();};
    const position=e=>{
      const b=zoom.getBoundingClientRect();
      full.style.transformOrigin=`${100*(e.clientX-b.left)/b.width}% ${100*(e.clientY-b.top)/b.height}%`;
    };
    full.onclick=e=>{
      const step=!zoom.classList.contains('magnified') && e.detail && photoStep(e.clientX,full.getBoundingClientRect(),images.length);
      if (step) {nav(step);render();return;}
      position(e);
      zoom.classList.toggle('magnified');
    };
    full.onpointermove=e=>{if (zoom.classList.contains('magnified')) position(e);};
    zoom.addEventListener('keydown',arrow);
    zoom.addEventListener('close',()=>{
      zoom.removeEventListener('keydown',arrow);
      full.onclick=full.onpointermove=null;
      full.style.transformOrigin='';
      zoom.classList.remove('saree-zoom','magnified');
      tools.remove();
    },{once:true});
    render();
    zoom.showModal();
  });
}

const productStories = new Map([
  ['9725392027905', {
    text:'A warm yellow Katan silk saree with a meenakari jaal that brings touches of colour into the weave. The Banarasi cutwork gives the all-over pattern definition, while the draped view shows how the border frames the pleats.',
    views:['Full drape','Silk and meenakari detail']
  }],
  ['9725391831297', {
    text:'Ice-blue tissue silk picks up a soft metallic sheen as it moves. Small ginni bootis punctuate the body, and a gold zari border gives the cool-toned saree a warmer edge. The motifs are made using the Kadhwa weaving technique.',
    views:['Full drape','Ginni booti and border detail']
  }],
  ['8953504104705', {
    text:'An off-white silk body sets off the deep red border of this Kanjivaram. The Korvai join brings the contrasting weaves together, leaving a clear line of colour along the drape. A blouse piece of approximately 70 cm is included.',
    views:['Full drape','Red Korvai border']
  }],
  ['8608164512001', {
    text:'Deep purple Chanderi silk gives the Sanjab border room to stand out. The hand embroidery is easiest to see at the shoulder and along the edge, where the border follows the folds of the drape.',
    views:['Sanjab embroidery detail','Full drape']
  }],
  ['9347276505345', {
    text:'Tilottama pairs a plain magenta silk organza body with a vintage Banarasi zari border. Pink and orange meenakari accents sit among the floral and leaf motifs and carry through to the broad pallu. Style it with a blouse of your choice.',
    views:['Draped front','Full drape','Back and pallu','Meenakari border detail']
  }]
]);

function suggestedSarees(products, titles, excluded) {
  const styles = /\b(?:banarasi|kanjivaram|chanderi|organza|tissue|katan|meenakari|korvai|zari|cutwork)\b/gi;
  const relatedStyles = new Set(titles.join(' ').toLowerCase().match(styles) || []);
  return [...productStories.keys()].map(id => [id,products[id]])
    .filter(([,item]) => item?.[4] && item[2] > 0 &&
      !excluded.has(item[0]) && productImages(item[5]).length)
    .map(([id,item]) => ({
      id, item,
      relevance: (item[1].toLowerCase().match(styles) || []).filter(style => relatedStyles.has(style)).length
    }))
    .sort((a,b) => b.relevance-a.relevance || b.item[2]-a.item[2])
    .slice(0,4);
}

function productDiscovery(products, item) {
  const tokens=new Set(item[1].toLowerCase().split(/\W+/).filter(word=>word.length>3));
  const related=Object.entries(products).filter(([,v])=>v[0]!==item[0]&&v[6]===item[6]&&v[4]&&v[2]>0&&v[5].length)
    .map(([id,v])=>({id,item:v,score:v[1].toLowerCase().split(/\W+/).filter(w=>tokens.has(w)).length}))
    .sort((a,b)=>b.score-a.score||Math.abs(a.item[2]-item[2])-Math.abs(b.item[2]-item[2])).slice(0,4);
  return `${related.length ? `<section class="pdp-recommendations" aria-labelledby="pdp-recommendations-title">
    <h2 id="pdp-recommendations-title">You May Also Like</h2>
    <div class="products">${related.map(({id,item}) => card(id,item,true)).join('')}</div>
  </section>` : ''}
  <section class="pdp-about" aria-labelledby="pdp-about-title">
    <div class="pdp-about-photo"><img src="/media/saree-edit/9725392027905-2.webp" alt="Close-up of gold silk and meenakari motifs on a Sunshine Sarees drape" loading="lazy" decoding="async"></div>
    <div class="pdp-about-copy">
      <h2 id="pdp-about-title">Know More About Sunshine Sarees</h2>
      <p>Sunshine Sarees brings together Indian handloom traditions, from the zari motifs of Banaras to the contrasting Korvai borders of Kanjivaram and the light drape of Chanderi.</p>
      <a class="item-button" href="#/about">Read our story</a>
    </div>
  </section>`;
}

function productAccordion(title, content, open = false) {
  return `<details${open?' open':''}><summary>${safe(title)}</summary>
    <div class="pdp-detail-body" role="region" aria-label="${safe(title)}" tabindex="0">${content}</div>
  </details>`;
}

function itemStyle(title,type){
  const tips=[
    [/choker|necklace|haar/i,'Choose a simple, open neckline so the necklace sits clear of the fabric.'],
    [/earring|chandbali|jhumk/i,'Sweep your hair back and keep the neckline simple to frame the earrings.'],
    [/bangle|bracelet|kada/i,'Pair with a shorter sleeve to leave the wrist visible.'],
    [/ring/i,'Keep other jewellery on the same hand minimal.'],
    [/brooch/i,'Try this at the shoulder on a reinforced fold of fabric.'],
    [/blouse|crop top/i,'Pair it with a plain drape and keep the pallu narrow to show the blouse.'],
    [/potli|bag|pouch/i,'Pick up one colour in the embroidery or border of your outfit to tie the look together.'],
    [/dupatta/i,'Let one end fall loose over the shoulder to show the border against a plain kurta.'],
    [/shawl|stole|pashmina/i,'Drape it loosely across the shoulders or fold it lengthwise for a narrower scarf.'],
    [/lehenga/i,'Keep the dupatta to one shoulder to let the skirt move freely.'],
    [/kurta|tunic/i,'Try straight trousers in a complementary solid colour.'],
    [/fabric|suit set/i,'Check the fabric width and pattern direction with your tailor before choosing a cut.']
  ];
  const source=type+' '+title;
  return tips.find(([re])=>re.test(source))?.[1] || 'Pair with a plain, tonal layer and a single contrasting accessory.';
}

function catalogueDetails(title,type,facts,variants){
  const jewel=type==='Jewellery'||/jewellery/i.test(title);
  const gift=/gift voucher|draping course/i.test(title);
  const wool=/pashmina/i.test(type);
  const fabric=type==='Fabric'||type==='Unstitched Suit Set';
  const shade=facts.Colour,material=facts.Material||facts.Fabric||facts.Metal;
  const cluster=facts['Weaving Cluster'];
  const technique=facts.Technique||facts.Craft;
  const common=`${title} ${technique||''}`;
  const optionNames=variants.map(v=>v.name).filter(v=>v && v!=='Default Title');
  const sizes=[...new Set(optionNames.map(v=>v.split(' / ')[0]))];
  const sized=sizes.length && sizes.every(v=>/^(?:Free Size|[XSML0-9]+)$/i.test(v));
  const detail=(label,content)=>content?productAccordion(label,'<p>'+safe(content)+'</p>'):'';
  const line=values=>values.filter(Boolean).join(' · ');
  const desc=[];
  const jewelleryType=title.match(/choker set|necklace set|chandbali|jhumk[ai]s?|necklace|bangles?|earrings?|pendant|bracelet|ring\b|brooch/i)?.[0]?.toLowerCase();
  const components=title.match(/\b(?:pearl[s]?|kundan|moissanite|polki|glass enamel|ruby|beads?|emerald|zirconia|enamel|garnet|turquoise|onyx|coral)\b/gi);
  const labels=[...new Set((components||[]).map(s=>s.toLowerCase()))];
  const accents=labels.length>1?labels.slice(0,-1).join(', ')+' and '+labels.at(-1):labels[0];
  if(jewel){
    if(material)desc.push(`The ${jewelleryType||'piece'} ${/s$/.test(jewelleryType||'')?'are':'is'} made from ${material.toLowerCase()}.`);
    if(accents)desc.push(`Look closely at the ${accents} details in the gallery to see how they catch the light.`);
  }else if(!gift){
    const shape=title.match(/anarkali|kaftan|tunic|kurta|blouse|crop top|jacket|lehenga|stole|shawl|dupatta|potli|pouch|bag|shirt|suit|fabric/i)?.[0].toLowerCase();
    const shortMaterial=material&&material.length<=38&&!/[:–-]/.test(material)?material:'';
    const base=line([shade,shortMaterial]).replace(' · ',' ').toLowerCase();
    if(base&&shape)desc.push(`This ${base} ${shape}${technique&&technique.length<24&&!/^(handloom|handwoven|handcrafted)$/i.test(technique)?' features '+technique.toLowerCase()+' work': ' is part of the Sunshine Sarees '+(facts.Occasion?facts.Occasion.toLowerCase()+' ':'')+'collection'}.`);
    const feature=title.match(/keyhole back|back keyhole|scalloped (?:neckline|border)|pleated panel|floral (?:jaal|embroidery)|embroidered cuffs|mandarin collar|puff sleeves|boat neck|v-neck|sweetheart neckline|zari border|hand embroidery|chevron motif|striped panel|paisley motifs?|cutwork border|round neck/i);
    if(feature)desc.push('The '+feature[0].toLowerCase()+' gives this design its distinctive finish.');
    else if(fabric&&facts.Width)desc.push('Use the listed width of '+facts.Width+' to plan your pattern placement before cutting.');
    else if(wool)desc.push('The soft folds of pashmina let you adjust the coverage around the shoulders.');
  }
  if(!desc.length && facts.Occasion)desc.push('Our stylists recommend this piece for a '+facts.Occasion.toLowerCase()+'.');
  const fields=Object.entries(facts).filter(([k,v])=>v&&k!=='Care');
  const specs=fields.map(([k,v])=>`<div><dt>${safe(k==='Weaving Cluster'&&jewel?'Craft centre':k)}</dt><dd>${safe(v)}</dd></div>`).join('');
  const narrative=`<p class="saree-detail-title">${safe(title)}</p>${desc.length?`<p>${safe(desc.join(' '))}</p>`:''}
    ${!gift&&type?`<p><strong>Styling tip</strong> – ${safe(itemStyle(title,type))}</p>`:''}
    ${specs?`<dl class="saree-specs">${specs}</dl>`:''}`;
  const design=designNotes.find(([re])=>re.test(common))?.[1]||weaveNotes.find(([re])=>re.test(common))?.[1];
  const care=facts.Care||(jewel?'Wipe gently with a soft, dry cloth. Keep away from water and perfume. Store each piece separately in a soft pouch.':
    wool?'Air in the shade, fold loosely and store dry. Follow the care label and use a specialist for delicate wool.':
    type==='Accessories'?'Store in a clean pouch, away from direct sunlight. Keep the embellishments clear of rough surfaces.':
    'Follow the garment or fabric care label. Ask a specialist to clean delicate silk, zari and embroidery. Store away from moisture and sunlight.');
  const origin=cluster&&cluster.length<28?cluster:'';
  const craft=technique && technique.length<44?line([technique,origin]):'';
  const measurement=line([facts.Fit,facts.Dimensions,facts.Length&&'Length '+facts.Length,facts.Width&&'Width '+facts.Width,facts.Weight&&'Weight '+facts.Weight]);
  const fit=sized?'Sizes · '+sizes.join(', ')+'. Select a size above to check availability.':optionNames.length>1?optionNames.join(' · '):'';
  return `<div class="pdp-details saree-details" aria-label="Product details">
    ${productAccordion('Details',narrative)}
    ${detail(jewel?'Materials & craftsmanship':'The Design Technique',jewel?line([material,facts.Stones,craft]):design||craft)}
    ${detail(sized?'Size & fit':fit?'Product options':'Measurements',line([fit,measurement]))}
    ${detail('What’s included',facts.Includes)}
    ${gift?detail('Product options',!fit?optionNames.join(' · '):''):detail('Shipping',/pre[ -]?order|made[ -]to[ -]order/i.test(title)?'Please confirm the dispatch date with client care before ordering.':'Delivery is ₹50 per order. Standard delivery takes an estimated 3–7 calendar days. Check your PIN above.')}
    ${productAccordion('Return','<p>'+returnGuide+'</p>')}
    ${gift?'':detail(jewel||type==='Accessories'?'Care instructions':'Wash & Care',care)}
    ${detail('Disclaimer',gift?'Please confirm redemption or service details with client care before purchase.':'Lighting and screen settings affect colour. Check the selected option and listed inclusions for the pieces supplied.')}
    ${productAccordion('Sold by','<p><a href="#/about">Sunshine Sarees</a> · <a href="#/help">Client care</a></p>')}
  </div>`;
}

async function renderProduct(handle, token) {
  const all = await json('/data/products.json');
  if (token !== routes) return;
  const match = Object.entries(all).find(([,item]) => item[0] === productHandle(handle));
  if (!match) return renderMissing('This product is currently unavailable.');
  const [id, item] = match;
  if (handle !== item[0]) history.replaceState(null,'',`#/products/${item[0]}`);
  handle = item[0];
  const [,,price,,available,,type,bucket] = item;
  const detail = (await json(`/data/details/${bucket}.json`))[id] ?? {images:item[5],variants:[],facts:{}};
  if (token !== routes) return;
  const variants = detail?.variants ?? [];
  const images = productImages(detail?.images ?? item[5]);
  const firstAvailable = Math.max(0,variants.findIndex(canOrderVariant));
  const title = item[1];
  const facts = {...(detail.facts || {})};
  if (facts.Fabric) facts.Fabric=facts.Fabric.replace('Chand eri Silk','Chanderi Silk');
  const saree = type==='Saree';
  const story = productStories.get(id);
  const sku = variants[firstAvailable]?.sku;
  const describeView = index => sareeEdit.get(id)?.views?.[index] || story?.views[index] || '';
  const imageAlt = index => describeView(index) ? `${title} — ${describeView(index)}` : title;
  document.title = `${title} | Sunshine Sarees`;
  route.innerHTML = `<div class="route-inner pdp-page saree-page" data-product-type="${safe(type)}"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="#/">Home</a> / <a href="#/collections">Collections</a></nav><div class="pdp">
    <div class="pdp-gallery" aria-label="Product photos">${images.length?`<button type="button" id="open-zoom" aria-label="Enlarge product photo"><img class="main-photo" src="${safe(resizeImage(images[0],1320))}" alt="${safe(imageAlt(0))}" fetchpriority="high"><span class="pdp-zoom-icon" aria-hidden="true">+</span></button>${images.length>1?`
      <div class="pdp-photo-nav">
        <button type="button" data-photo-step="-1" aria-label="Previous photo" disabled>←</button>
        <p id="pdp-photo-caption" aria-live="polite">${safe(describeView(0))}${describeView(0)?' · ':''}1 of ${images.length}</p>
        <button type="button" data-photo-step="1" aria-label="Next photo">→</button>
      </div><div class="thumbs">${images.map((im,i)=>`<button type="button" data-image="${i}" aria-label="Photo ${i+1}${describeView(i)?`: ${safe(describeView(i))}`:''}" aria-pressed="${i===0}">${photo(im,'',140)}</button>`).join('')}</div>`:''}`:'<div class="item-image"><span class="photo-pending">Photo coming soon</span></div>'}</div>
    <section class="pdp-info">
    ${sareeMeta(facts,sku,id,type)}
    <h1>${safe(title)}</h1>
    ${sareeMarks(saree?textileFacts(title,facts):facts)}
    <p class="price" id="variant-price">${catalogPrice(price)}</p>
    <p class="saree-delivery"><a href="#ss-pincode" id="saree-shipping">Shipping</a> calculated at checkout.</p>${sareeOptions(variants,firstAvailable)}
    ${variants.length>1?`<label for="variant">Choose an option</label><select id="variant">${variants.map((v,i)=>`<option value="${i}" ${i===firstAvailable?'selected':''}>${safe(v.name)}${canOrderVariant(v)?'':' - unavailable'}</option>`).join('')}</select>`:''}
    <div class="pdp-actions"><button class="button add-to-cart" type="button" id="add-item" disabled>Currently unavailable</button>
    <button class="item-button" id="save-item" type="button">${saved.includes(handle)?'Remove from saved items':'Save for later'}</button></div>
    ${Shopping.productTools(id,item)}
    ${saree?sareeDetails(id,title,facts):catalogueDetails(title,type,facts,variants)}</section></div>
    ${saree && available?Studio.tools(id):''}
    <section class="ss-reviews" id="product-reviews"><h2>Customer reviews</h2><p role="status">Loading reviews…</p></section>
    ${productDiscovery(all,item)}${Shopping.recent(id,all)}</div>`;
  Shopping.loadReviews(id);
  {
    const strip=$('.thumbs',route);
    if(strip) $('.pdp-photo-nav',route).insertBefore(strip,$('[data-photo-step="1"]',route));
    const tools=$('.ss-tools',route);
    if(tools) {
      const actions=$('.pdp-actions',route);
      tools.insertBefore(actions,$('.ss-links',tools));
      tools.insertBefore($('#ss-pin',tools),actions);
    }
  }
  let currentImage = 0;
  const mainPhoto = $('.main-photo',route);
  const previousPhoto = $('[data-photo-step="-1"]',route);
  const nextPhoto = $('[data-photo-step="1"]',route);
  const caption = $('#pdp-photo-caption',route);
  const thumbs = $$('[data-image]',route);
  function showPhoto(index) {
    if (index<0 || index>=images.length || index===currentImage) return;
    currentImage = index;
    const view = describeView(index);
    delete mainPhoto.dataset.triedOriginal;
    mainPhoto.removeAttribute('style');
    mainPhoto.src = resizeImage(images[index],1320);
    mainPhoto.alt = imageAlt(index);
    caption.textContent = `${view?`${view} · `:''}${index+1} of ${images.length}`;
    previousPhoto.disabled = index===0;
    nextPhoto.disabled = index===images.length-1;
    thumbs.forEach((button,i) => button.setAttribute('aria-pressed',String(i===index)));
    const selected = thumbs[index];
    const strip = selected.parentElement;
    if (selected.offsetLeft < strip.scrollLeft || selected.offsetLeft+selected.offsetWidth > strip.scrollLeft+strip.clientWidth) {
      strip.scrollLeft = selected.offsetLeft;
    }
    if (!zoom.open) {
      const top = mainPhoto.getBoundingClientRect().top;
      const headerBottom = $('.header',storefrontHeader).getBoundingClientRect().bottom;
      // Reveal the new drape if the thumbnails were chosen far down the page.
      const visibleHeight = Math.min(mainPhoto.clientHeight, window.innerHeight-headerBottom);
      if (top+mainPhoto.clientHeight < headerBottom+visibleHeight*.72) {
        window.scrollBy({top:top-headerBottom-8,behavior:reducedMotion.matches?'instant':'smooth'});
      }
    }
  }
  previousPhoto?.addEventListener('click', () => showPhoto(currentImage-1));
  nextPhoto?.addEventListener('click', () => showPhoto(currentImage+1));
  $('.thumbs')?.addEventListener('click', event => {
    const button = event.target.closest('[data-image]');
    if (button) showPhoto(Number(button.dataset.image));
  });
  bindSareeGallery({mainPhoto,images,showPhoto,active:()=>currentImage,imageAlt});
  $('#saree-shipping',route).addEventListener('click',e=>{
    e.preventDefault();
    $('#ss-pincode',route).focus();
  });
  const variantSelect = $('#variant');
  const addButton = $('#add-item');
  const selected = () => variants[Number(variantSelect?.value ?? firstAvailable)];
  function updateVariant() {
    const variant = selected();
    if (!variant) return;
    $('#variant-price').textContent = catalogPrice(variant.price);
    $('#product-sku-row').hidden = !variant.sku;
    $('#product-sku').textContent = variant.sku || '';
    addButton.disabled = !available || !canOrderVariant(variant);
    Shopping.option(id,Number(variantSelect?.value ?? firstAvailable),addButton.disabled,variant.price);
    addButton.textContent = addButton.disabled?'Currently unavailable':'Add to cart';
  }
  bindSareeOptions(variants,variantSelect);
  variantSelect?.addEventListener('change', updateVariant);
  updateVariant();
  addButton.addEventListener('click', () => {
    const v = selected();
    if (!available || !canOrderVariant(v)) return;
    addToCart(id,item,{...v,index:Number(variantSelect?.value ?? firstAvailable)},images[0]);
  });
  $('#save-item').addEventListener('click', event => {
    const exists = saved.includes(handle);
    saved = exists ? saved.filter(h=>h!==handle) : [...saved,handle];
    persist('sunshine-saved',saved);
    event.target.textContent = exists ? 'Save for later' : 'Remove from saved items';
    notify(exists ? 'Removed from saved items' : 'Saved for later');
  });
}

const journalText = [
  'Start with the fabric label and ask for supplier documentation. Natural silk often has small variations in lustre and texture. Look at the fabric in indirect daylight and compare its drape with the swatch. For a high-value purchase, ask the seller for fibre details in writing.',
  'A stitched silk suit is ready to wear and easier to compare by fit and size. An unstitched set allows a tailor to adjust the neckline, sleeve length, and fit. Check the fabric included for the kurta, bottoms, and dupatta before deciding.',
  'Zardozi adds raised metallic embroidery, while thread work can add lighter outlines and colour. Look closely at the borders, motifs, and reverse to understand how the embroidery sits on the fabric. Fold the dupatta with the work facing inward to protect it from abrasion.'
];

function renderMissing(message) {
  route.innerHTML = `<div class="route-inner"><h1>Nothing here yet</h1><p>${safe(message)}</p><a href="#/collections" class="button">All collections</a></div>`;
}

async function renderRoute({enterHome=false}={}) {
  if (location.hash === '#main-start') return;
  Studio.leave();
  const token = ++routes;
  const parts = location.hash.startsWith('#/') ? location.hash.slice(2).split('/') : [''];
  const mode = parts[0];
  const segment = parts[1] || '';
  const returningHome = !mode && (home.hidden || (token===1 && returningDocument));
  const currentHomeScroll = home.hidden ? 0 : window.scrollY;
  if (mode && !home.hidden && token>1) homepageScroll = window.scrollY;
  home.hidden = Boolean(mode);
  route.hidden = !mode;
  if (panel.open) panel.close();
  syncMotionMode(enterHome || returningHome);
  if (!mode && (enterHome || returningHome)) {
    window.scrollTo({top:enterHome?currentHomeScroll:homepageScroll,behavior:'instant'});
  } else scrollTo(0,0);
  if (!mode && !reducedMotion.matches) updateScrollMotion();
  restartSlides();
  document.title = 'Sunshine Sarees';
  if (!mode) {
    if (location.hash === '#saree-edit') $('#saree-edit').scrollIntoView({block:'start',behavior:'instant'});
    return;
  }
  route.innerHTML = '<p class="status" role="status">Loading…</p>';
  try {
    if (mode === 'saree-edit') {
      const selection = editCollections.get(segment);
      if (!selection) return renderMissing('This saree collection is unavailable.');
      const items = await editCollectionItems(selection);
      if (token !== routes) return;
      const title = selection.name+' sarees';
      document.title = title+' | Sunshine Sarees';
      route.innerHTML = listingMarkup(title,'products');
      $('.breadcrumb',route).innerHTML = '<a href="#/">Home</a> / <a href="#saree-edit">The Saree Edit</a>';
      listings('products',items);
    } else if (mode==='studio') {
      await Studio.render(parts.slice(1),token);
    } else if (mode==='compare' || mode==='recent') {
      await Shopping.collection(mode,token);
    } else if (mode === 'order-confirmation') {
      await renderOrderConfirmation(segment,token);
    } else if (mode === 'collections') {
      const collections = await json('/data/collections.json');
      if (token !== routes) return;
      if (!segment) {
        const populated = collections.filter(collection => collection.listed > 0);
        route.innerHTML = listingMarkup('Collections','collections','','','',featuredCollectionMarkup(populated));
        listings('collections',populated);
        return;
      }
      const collection = collections.find(c => c.handle===collectionHandle(segment));
      if (!collection) return renderMissing('This collection link is currently unavailable.');
      if (segment !== collection.handle) history.replaceState(null,'',`#/collections/${collection.handle}`);
      const [all, ids] = collection.listed
        ? await Promise.all([json('/data/products.json'),json('/data/collections/'+collection.handle+'.json')])
        : [{},[]];
      if (token !== routes) return;
      document.title = collection.title+' | Sunshine Sarees';
      const items = ids.filter(id => all[id]).map(id => [id,all[id]]);
      if (!items.length) {
        route.innerHTML = `<section class="route-inner"><h1 class="collection-heading">${safe(collection.title)}</h1>
          <p class="status">This collection is currently empty.</p>
          <a class="button" href="#/collections">Browse other collections</a></section>`;
        return;
      }
      const note = featuredCollections.get(collection.handle)?.description || '';
      route.innerHTML = listingMarkup(collection.title,'products',note,'',collection.banner);
      listings('products',items);
    } else if (mode === 'products') {
      await renderProduct(segment,token);
      if(parts[2]==='review' && routes===token)$('#product-reviews')?.scrollIntoView({block:'start'});
    } else if (mode === 'search') {
      let query = '';
      try { query = decodeURIComponent(segment); } catch {}
      const all = await json('/data/products.json');
      if (token !== routes) return;
      route.innerHTML = listingMarkup('Search','search','',query);
      $('#route-search').addEventListener('submit', event => { event.preventDefault(); submitSearch($('#filter-listings').value); });
      const enhanced=await loadProductSearch().catch(()=>null);
      if (token!==routes) return;
      listings('products',enhanced ? enhanced.search(query) : Object.entries(all).filter(([,p])=>contains(query,`${p[1]} ${p[6]}`)),{searchPage:true});
    } else if (mode === 'journal') {
      const {journal} = await json('/editorial.json');
      if (token !== routes) return;
      const article = journal.find(j=>j.handle===segment);
      route.innerHTML = article ? `<article class="route-inner"><a class="breadcrumb" href="#/journal">Journal</a><h1>${safe(article.title)}</h1><p>${journalText[journal.indexOf(article)]}</p>${photo(article.photo,article.title,1100)}</article>` : `<section class="route-inner"><h1 class="collection-heading">From Our Blog</h1><div class="journal">${journal.map(j=>`<article><a href="#/journal/${j.handle}">${photo(j.photo,'',740)}<h3>${safe(j.title)}</h3></a></article>`).join('')}</div></section>`;
    } else if (mode === 'about' || mode === 'help' || mode === 'privacy') {
      const pages = {
        about:['Our Journey','Sunshine Sarees celebrates India’s weaving traditions through handloom sarees, silk ensembles, and artisanal jewellery.'],
        help:['Client Care','Check delivery by PIN on the product page. Estimated delivery is 3–7 calendar days from the order date. Sign in and open Orders to track deliveries or Stock alerts to see when a saved option returns.</p><h2>Returns and exchanges</h2><p>'+returnGuide+'</p><p>Choose a refund or exchange, select the reason and attach up to three photos if helpful. Open the same order to check the status and read our reply.'],
        privacy:['Privacy','Your bag, saved products, comparisons, recently viewed items and newsletter interest stay in this browser. Clear recent items in Recently viewed. Stock alerts are linked to your account. We keep return requests and attached photos private. Only the store owner can open the photos to review your request. Reviews and any attached media are public once approved. We display reviews without your account name. When you sign in and create an account, we store your account name, email, saved addresses and any order records to manage your account and fulfil purchases. If you choose Continue with Google, Google shares your account identifier, name and email with Sunshine Sarees to create or sign in to your store account. Your payment details are entered on the payment provider’s site.']
      };
      const [title,description] = pages[mode];
      route.innerHTML = `<section class="route-inner"><h1>${title}</h1><p>${description}</p></section>`;
    } else renderMissing('This page is unavailable.');
  } catch (error) {
    if (token === routes) renderMissing('The catalogue could not be loaded. Open Collections to try again.');
  }
}

function openPanel(name, title, body) {
  activePanel = name;
  panel.dataset.kind = name;
  panel.setAttribute('aria-labelledby',name==='bag'?'cart-title':'panel-title');
  $('#panel-title').textContent = title;
  panelBody.innerHTML = body;
  if (!panel.open) panel.showModal();
}

let searchModule;
function loadProductSearch() {
  if (!searchModule) searchModule=Promise.all([
    import('/smart-search.js?v=1'),json('/data/products.json'),json('/data/shopping-filters.json?v=2')
  ]).then(([module,products,facets])=>({
    search:module.createProductSearch(products,facets), attach:module.attachSuggestions
  })).catch(error=>{searchModule=undefined; throw error;});
  return searchModule;
}

function submitSearch(term) {
  const query = term.trim();
  if (!query) return;
  const target = '#/search/'+encodeURIComponent(query);
  if (location.hash === target) renderRoute();
  else location.hash = target;
}

$('#open-search').addEventListener('click', () => {
  openPanel('search','Search Sunshine Sarees',`<form class="search-bar" id="panel-search" role="search">
    <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button>
    <label class="sr" for="search-input">Search Sunshine Sarees</label>
    <input id="search-input" class="panel-input" required type="search" maxlength="180" autocomplete="off" placeholder="Search by colour, fabric, budget or SKU">
  </form><div class="ss-suggest"></div>${Shopping.shortcuts()}`);
  const input=$('#search-input');
  input.focus();
  loadProductSearch().then(({search,attach})=>{
    if (!input.isConnected || !panel.open || activePanel!=='search') return;
    attach({input,target:$('.ss-suggest',panelBody),search,submit:submitSearch,safe,priceText:catalogPrice,
      thumbnail:(_,p)=>photo(productImages(p[5])[0],'',180)||'<span class="ss-swatch"></span>'});
  }).catch(()=>{});
  $('#panel-search').addEventListener('submit', event => { event.preventDefault(); submitSearch($('#search-input').value); });
});

async function wishlistContent() {
  if (!saved.length) return '<p>Your wishlist is empty.</p>';
  const all = await json('/data/products.json');
  const items = Object.entries(all).filter(([,item]) => saved.includes(item[0]));
  return items.length ? `${items.some(([,p])=>p[6]==='Saree')?'<a class="sun-link" href="#/studio/family">Share a family wishlist</a>':''}<ul class="account-wishlist">${items.map(([id,item]) =>
    `<li>${card(id,item)}<button type="button" class="item-button" data-wishlist-remove="${safe(item[0])}" aria-label="Remove ${safe(item[1])} from wishlist">Remove</button></li>`).join('')}</ul>`
    : '<p>Your wishlist is empty.</p>';
}

function storeBag() {
  persist('sunshine-bag',bag);
  const qty = bag.reduce((sum,item)=>sum+item.qty,0);
  $('#bag-count').textContent = qty ? String(qty) : '';
}

async function refreshSavedBagPrices() {
  const products = await json('/data/products.json');
  const updates = await Promise.allSettled(bag.map(async row => {
    const product = products[row.productId];
    if (!product) return false;
    const details = await json(`/data/details/${product[7]}.json`);
    const variant = details[row.productId]?.variants?.[row.variantIndex];
    if (!canOrderVariant(variant) || variant.price===row.price || !bag.includes(row)) return false;
    row.price = variant.price;
    return true;
  }));
  if (updates.some(result => result.status==='fulfilled' && result.value)) {
    storeBag();
    if (panel.open && activePanel==='bag') openBag();
  }
}

function openBag() {
  const sum=bag.reduce((n,row)=>n+row.qty*row.price,0);
  const contents = bag.length ? `<div class="cart-items">${bag.map((row,i)=>`<article class="bag-row">${isCatalogPhoto(row.image)?photo(row.image,'',140):'<span class="bag-row-swatch" aria-hidden="true">SS</span>'}<div><h3><a href="#/products/${safe(row.handle)}">${safe(row.title)}</a></h3><p>${safe(row.name)} ${money.format(row.price)}</p><button data-qty="${i}" data-adjust="-1" aria-label="Decrease quantity">−</button><span>${row.qty}</span><button data-qty="${i}" data-adjust="1" aria-label="Increase quantity">+</button></div></article>`).join('')}</div>
    <div class="cart-footer"><p class="bag-total"><strong>Subtotal</strong><span>${money.format(sum)}</span></p><div class="cart-actions"><button class="button" id="start-checkout" type="button">Checkout</button><button class="item-button" id="download-bag" type="button">Download bag summary</button></div></div>` : '<p>Your bag is empty.</p><a class="button" href="#/collections">Browse collections</a>';
  openPanel('bag','Your cart',`<div class="cart-layout"><section class="cart-contents" aria-labelledby="cart-title">
    <h2 class="cart-column-title" id="cart-title">Your cart</h2>${contents}</section>
    <section class="cart-recommendations" aria-labelledby="cart-recommendations-title" hidden></section></div>`);
  const suggestions = $('.cart-recommendations',panelBody);
  json('/data/products.json').then(products => {
    if (!suggestions.isConnected || !panel.open || activePanel !== 'bag') return;
    const related = suggestedSarees(products,bag.map(row => row.title),new Set(bag.map(row => row.handle)));
    if (!related.length) return;
    suggestions.innerHTML = `<h2 class="cart-column-title" id="cart-recommendations-title">You May Also Like</h2>
      <div class="cart-suggestion-list">${related.map(({id,item}) => `<article class="cart-suggestion">
        <a class="cart-suggestion-photo" href="#/products/${safe(item[0])}" tabindex="-1" aria-hidden="true">${photo(productImages(item[5])[0],'',220)}</a>
        <div class="cart-suggestion-copy"><a class="cart-suggestion-name" href="#/products/${safe(item[0])}">${safe(item[1])}</a>
        <p class="price">${catalogPrice(item[2])}</p>
        <button class="item-button add-to-cart" type="button" data-quick-add="${safe(id)}" aria-label="Add ${safe(item[1])} to cart">Add to cart</button></div>
      </article>`).join('')}</div>`;
    suggestions.hidden = false;
  }).catch(() => {});
}

$('#open-bag').addEventListener('click',openBag);
$('#close-panel').addEventListener('click',() => panel.close());
$('#close-zoom').addEventListener('click',() => zoom.close());
panelBody.addEventListener('click',event => {
  const step = event.target.closest('[data-qty]');
  if (step && activePanel==='bag') {
    const index = Number(step.dataset.qty);
    const row = bag[index];
    row.qty = Math.min(99,row.qty+Number(step.dataset.adjust));
    if (!row.qty) bag.splice(index,1);
    storeBag();
    openBag();
  }
  if (event.target.id==='download-bag') {
    const lines = bag.map(row => `${row.qty} × ${row.title} ${row.name} - ${money.format(row.qty*row.price)}`);
    const url = URL.createObjectURL(new Blob(['Sunshine Sarees bag\n\n'+lines.join('\n')],{type:'text/plain'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Sunshine-Sarees-Bag.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  if (event.target.closest('a[href^="#/"]')) panel.close();
});

$('#newsletter').addEventListener('submit',event => {
  event.preventDefault();
  persist('sunshine-email-interest',$('#email').value.trim());
  event.target.reset();
  notify('Email saved on this device.');
});

function watchPhotoEntrances() {
  const photoGroups = '.item-image, .atelier-feature-image, .film-viewport, .campaign--full picture, .ribbon';
  const observed = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting,intersectionRatio} of entries) {
      if (!isIntersecting || intersectionRatio < .08) continue;
      observer.unobserve(target);
      const image = target.matches('img') ? target : $('img',target);
      if (!image.complete) {
        image.decode().catch(() => {}).then(() => {
          if (target.isConnected) observer.observe(target);
        });
        continue;
      }
      if (image.naturalWidth) target.classList.add('photo-entered');
    }
  },{threshold:.08});

  function targets(root) {
    if (root.nodeType !== Node.ELEMENT_NODE) return [];
    const images = root.matches('img') ? [root] : $$('img',root);
    return images.filter(image => !slideRoot.contains(image)).map(image => image.closest(photoGroups) || image);
  }

  function watch(root) {
    for (const target of targets(root)) {
      if (!observed.has(target) && !target.classList.contains('photo-entered')) {
        observed.add(target);
        observer.observe(target);
      }
    }
  }

  watch(home);
  watch(route);
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) {
        for (const target of targets(node)) {
          if (target.isConnected) continue;
          observer.unobserve(target);
          observed.delete(target);
        }
      }
      record.addedNodes.forEach(watch);
    }
  }).observe(route,{childList:true,subtree:true});
}

watchPhotoEntrances();
document.addEventListener('animationend',event => {
  if (event.animationName === 'photo-enter' && !campaignPictures.includes(event.target)) {
    event.target.classList.remove('photo-entered');
  }
});

const ribbonVisibility = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('is-visible',entry.isIntersecting);
});
for (const ribbon of $$('.marquee-section .ribbon',home)) {
  const track = $('.ribbon-track',ribbon);
  const copy = track.firstElementChild.cloneNode(true);
  copy.setAttribute('aria-hidden','true');
  track.append(copy);
  const toggle = $('.ribbon-toggle',ribbon.parentElement);
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const paused = ribbon.toggleAttribute('data-paused');
    if (!paused) ribbon.scrollLeft = 0;
    toggle.textContent = paused ? 'Play' : 'Pause';
    toggle.setAttribute('aria-label',`${paused?'Play':'Pause'} ${ribbon.getAttribute('aria-label').toLowerCase()}`);
  });
  ribbonVisibility.observe(ribbon);
}

storeBag();
if (bag.length) refreshSavedBagPrices().catch(()=>{});
window.addEventListener('hashchange',renderRoute);
window.addEventListener('pagehide',()=>{
  try { sessionStorage.setItem(homepageScrollKey,String(home.hidden?homepageScroll:window.scrollY)); } catch {}
});
if (!location.hash.startsWith('#/order-confirmation')) renderRoute();
