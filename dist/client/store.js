'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const money = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0});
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

function json(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(response => {
    if (!response.ok) throw new Error('Content is unavailable');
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
    const cropRatio = catalogPhotoTopCrops.get(url.pathname);
    if (cropRatio) {
      // The CDN skips the crop if the request exceeds the original dimensions.
      const croppedWidth = Math.min(width,1000);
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

const desktopNavigation = matchMedia('(min-width:700px)');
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

function addToCart(id, item, variant, image) {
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
  openBag();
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

  function update() {
    const list = items.filter(entry => directory
      ? contains(filters.value,entry.title)
      : (options.searchPage || contains(filters.value,entry[1][1])) && (!availability?.checked || (entry[1][4] && entry[1][2]>0)));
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
  const related = suggestedSarees(products,[item[1]],new Set([item[0]]));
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

function productOverview(facts) {
  const highlights = [
    [facts.Fabric ? 'Fabric' : 'Material', facts.Fabric || facts.Material || facts.Metal],
    ['Weaving region', facts['Weaving Cluster']],
    [facts.Technique ? 'Technique' : 'Craft', facts.Technique || facts.Craft]
  ].filter(([,value]) => value);
  return highlights.length ? `<dl class="pdp-overview" aria-label="At a glance">${highlights.map(([label,value]) =>
    `<div><dt>${label}</dt><dd>${safe(value)}</dd></div>`
  ).join('')}</dl>` : '';
}

function productAccordion(title, content, open = false) {
  return `<details${open?' open':''}><summary>${safe(title)}</summary>
    <div class="pdp-detail-body" role="region" aria-label="${safe(title)}" tabindex="0">${content}</div>
  </details>`;
}

function renderProductDetails(facts, type, sku) {
  const panels = detailGroups.map((group,index) => {
    const fields = group.keys.filter(key => facts[key]).map(key => (
      `<div><dt>${safe(key)}</dt><dd>${safe(facts[key])}</dd></div>`
    ));
    if (index === 0) fields.push(`<div id="product-sku-row"${sku?'':' hidden'}><dt>SKU</dt><dd id="product-sku">${safe(sku)}</dd></div>`);
    if (!fields.length) return '';
    const techniqueNote = index === 1
      ? techniqueNotes.find(([pattern]) => pattern.test(facts.Technique || ''))?.[1]
      : '';
    return productAccordion(group.title,
      `<dl class="product-facts">${fields.join('')}</dl>${techniqueNote?`<p class="product-detail-copy">${techniqueNote}</p>`:''}`,
      index === 0);
  });
  const care = facts.Care || (/jewell?ery/i.test(type)
    ? 'Wipe gently with a soft, dry cloth after wearing. Keep away from water and perfume, and store in a separate pouch.'
    : 'Follow the care label. For silk, zari or embroidery, consult a cleaner who works with handloom textiles. Store away from moisture and direct sunlight.');
  return `<div class="pdp-details" aria-label="Product details">
    ${panels.join('')}
    ${productAccordion('Care instructions',`<p class="product-detail-copy">${safe(care)}</p>`)}
    ${productAccordion('Shipping & returns','<p class="product-detail-copy">Review delivery charges at checkout. <a href="#/help">Contact Sunshine Sarees</a> for return enquiries.</p>')}
    ${productAccordion('About the photos','<p class="product-detail-copy">Colour can vary with lighting and screen settings. Check the included pieces above when listed.</p>')}
  </div>`;
}

async function renderProduct(handle, token) {
  const all = await json('/data/products.json');
  if (token !== routes) return;
  const match = Object.entries(all).find(([,item]) => item[0] === productHandle(handle));
  if (!match) return renderMissing('This item is no longer in the captured catalogue.');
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
  const facts = detail.facts || {};
  const story = productStories.get(id);
  const describeView = index => story?.views[index] || '';
  const imageAlt = index => describeView(index) ? `${title} — ${describeView(index)}` : title;
  document.title = `${title} | Sunshine Sarees`;
  route.innerHTML = `<div class="route-inner pdp-page"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="#/">Home</a> / <a href="#/collections">Collections</a></nav><div class="pdp">
    <div class="pdp-gallery" aria-label="Product photos">${images.length?`<button type="button" id="open-zoom" aria-label="Enlarge product photo"><img class="main-photo" src="${safe(resizeImage(images[0],1320))}" alt="${safe(imageAlt(0))}" fetchpriority="high"><span class="pdp-zoom-icon" aria-hidden="true">+</span></button>${images.length>1?`
      <div class="pdp-photo-nav">
        <button type="button" data-photo-step="-1" aria-label="Previous photo" disabled>←</button>
        <p id="pdp-photo-caption" aria-live="polite">${safe(describeView(0))}${describeView(0)?' · ':''}1 of ${images.length}</p>
        <button type="button" data-photo-step="1" aria-label="Next photo">→</button>
      </div><div class="thumbs">${images.map((im,i)=>`<button type="button" data-image="${i}" aria-label="Photo ${i+1}${describeView(i)?`: ${safe(describeView(i))}`:''}" aria-pressed="${i===0}">${photo(im,'',140)}</button>`).join('')}</div>`:''}`:'<div class="item-image"><span class="photo-pending">Photo coming soon</span></div>'}</div>
    <section class="pdp-info"><p class="pdp-category">${safe(type)}</p><h1>${safe(title)}</h1><p class="price" id="variant-price">${catalogPrice(price)}</p>
    ${story?`<p class="pdp-description">${safe(story.text)}</p>`:''}
    ${variants.length>1?`<label for="variant">Choose an option</label><select id="variant">${variants.map((v,i)=>`<option value="${i}" ${i===firstAvailable?'selected':''}>${safe(v.name)}${canOrderVariant(v)?'':' - unavailable'}</option>`).join('')}</select>`:''}
    <div class="pdp-actions"><button class="button add-to-cart" type="button" id="add-item" disabled>Currently unavailable</button>
    <button class="item-button" id="save-item" type="button">${saved.includes(handle)?'Remove from saved items':'Save for later'}</button></div>
    <p class="note">Review your order total and delivery charge at checkout.</p>
    ${productOverview(facts)}
    ${renderProductDetails(facts,type,variants[firstAvailable]?.sku)}</section></div>
    ${productDiscovery(all,item)}</div>`;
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
  }
  previousPhoto?.addEventListener('click', () => showPhoto(currentImage-1));
  nextPhoto?.addEventListener('click', () => showPhoto(currentImage+1));
  $('.thumbs')?.addEventListener('click', event => {
    const button = event.target.closest('[data-image]');
    if (button) showPhoto(Number(button.dataset.image));
  });
  $('#open-zoom')?.addEventListener('click', () => {
    $('img',zoom).src = resizeImage(images[currentImage],1800);
    $('img',zoom).alt = imageAlt(currentImage);
    zoom.showModal();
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
    addButton.textContent = addButton.disabled?'Currently unavailable':'Add to cart';
  }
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
  if (!mode) return;
  route.innerHTML = '<p class="status" role="status">Loading…</p>';
  try {
    if (mode === 'order-confirmation') {
      await renderOrderConfirmation(segment,token);
    } else if (mode === 'collections') {
      const collections = await json('/data/collections.json');
      if (token !== routes) return;
      if (!segment) {
        route.innerHTML = listingMarkup('Collections','collections','','','',featuredCollectionMarkup(collections));
        listings('collections',collections);
        return;
      }
      const collection = collections.find(c => c.handle===collectionHandle(segment));
      if (!collection) return renderMissing('This collection link is currently unavailable.');
      if (segment !== collection.handle) history.replaceState(null,'',`#/collections/${collection.handle}`);
      const note = featuredCollections.get(collection.handle)?.description ||
        (collection.expected>collection.listed && collection.listed ? 'Showing the products captured for this collection.' : '');
      const [all, ids] = collection.listed ? await Promise.all([json('/data/products.json'),json(`/data/collections/${collection.handle}.json`)]) : [{},[]];
      if (token !== routes) return;
      document.title = `${collection.title} | Sunshine Sarees`;
      route.innerHTML = listingMarkup(collection.title,'products',note,'',collection.banner);
      listings('products',ids.filter(id=>all[id]).map(id=>[id,all[id]]),{empty:collection.listed ? '' : 'No products were available to import into this collection.'});
    } else if (mode === 'products') {
      await renderProduct(segment,token);
    } else if (mode === 'search') {
      let query = '';
      try { query = decodeURIComponent(segment); } catch {}
      const all = await json('/data/products.json');
      if (token !== routes) return;
      route.innerHTML = listingMarkup('Search','search','',query);
      $('#route-search').addEventListener('submit', event => { event.preventDefault(); submitSearch($('#filter-listings').value); });
      listings('products',Object.entries(all).filter(([,p])=>contains(query,`${p[1]} ${p[6]}`)),{searchPage:true});
    } else if (mode === 'journal') {
      const {journal} = await json('/editorial.json');
      if (token !== routes) return;
      const article = journal.find(j=>j.handle===segment);
      route.innerHTML = article ? `<article class="route-inner"><a class="breadcrumb" href="#/journal">Journal</a><h1>${safe(article.title)}</h1><p>${journalText[journal.indexOf(article)]}</p>${photo(article.photo,article.title,1100)}</article>` : `<section class="route-inner"><h1 class="collection-heading">From Our Blog</h1><div class="journal">${journal.map(j=>`<article><a href="#/journal/${j.handle}">${photo(j.photo,'',740)}<h3>${safe(j.title)}</h3></a></article>`).join('')}</div></section>`;
    } else if (mode === 'about' || mode === 'help' || mode === 'privacy') {
      const pages = {
        about:['Our Journey','Sunshine Sarees celebrates India’s weaving traditions through handloom sarees, silk ensembles, and artisanal jewellery.'],
        help:['Client Care','This storefront preview lets you browse collections and save a bag on your device. Sign in to manage your saved addresses and view your orders. Checkout is available for confirmed stock once payments are enabled.'],
        privacy:['Privacy','Your bag, saved products and newsletter interest stay in this browser. When you sign in and create an account, we store your account name, email, saved addresses and any order records to manage your account and fulfil purchases. If you choose Continue with Google, Google shares your account identifier, name and email with Sunshine Sarees to create or sign in to your store account. Your payment details are entered on the payment provider’s site.']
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
    <input id="search-input" class="panel-input" required type="search" placeholder="Search">
  </form>`);
  $('#search-input').focus();
  $('#panel-search').addEventListener('submit', event => { event.preventDefault(); submitSearch($('#search-input').value); });
});

async function wishlistContent() {
  if (!saved.length) return '<p>Your wishlist is empty.</p>';
  const all = await json('/data/products.json');
  const items = Object.entries(all).filter(([,item]) => saved.includes(item[0]));
  return items.length ? `<ul class="account-wishlist">${items.map(([id,item]) =>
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
