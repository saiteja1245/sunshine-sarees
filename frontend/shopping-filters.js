// The storefront loads this module only on product lists. It never edits catalogue rows.
const colours = {
  Red:'#b72737', Pink:'#ec96b2', Maroon:'#701c32', Orange:'#e07939', Peach:'#f2b399',
  Yellow:'#e9b832', Green:'#47754e', Teal:'#187a7c', Blue:'#3a659b', Purple:'#835795',
  Ivory:'#f4ead5', White:'#fff', Beige:'#d2b092', Brown:'#7b5040',
  Gold:'linear-gradient(120deg,#ac7732,#f0d589 52%,#ae7930)',
  Silver:'linear-gradient(120deg,#92969f,#edf0f4 52%,#9b9da5)',
  Grey:'#85868a', Black:'#201f22',
  Multi:'conic-gradient(#b72737,#e9b832,#47754e,#3a659b,#835795,#b72737)'
};
const groups = {colour:'Colour',occasion:'Occasion',fabric:'Fabric & material',craft:'Weave & craft'};
const keys = Object.keys(groups);
const empty = () => ({colour:[],occasion:[],fabric:[],craft:[],min:null,max:null});
const countText = n => n.toLocaleString('en-IN');
const rupees = n => '₹'+countText(n);
const cross = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 4l12 12m0-12L4 16"/></svg>';
const icon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 7h5m5 0h10M2 17h10m5 0h5"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>';

export function matchesFilters([id,product],index,selection,except) {
  const price = product[2];
  if (selection.min !== null || selection.max !== null) {
    if (!(price>0) || price<(selection.min ?? 0) || price>(selection.max ?? Infinity)) return false;
  }
  return keys.every(key => key===except || !selection[key].length ||
    selection[key].some(value => index[id]?.[key]?.includes(value)));
}

// Ignore the current group when counting its options so a second colour can be added.
export function optionCounts(rows,index,selection,key) {
  const counts = new Map();
  for (const row of rows) {
    if (!matchesFilters(row,index,selection,key)) continue;
    for (const label of index[row[0]]?.[key] || []) counts.set(label,(counts.get(label)||0)+1);
  }
  return counts;
}

export function mountFilters({toolbar,items,index,candidates,apply,safe}) {
  const saved = history.state?.shoppingFilters;
  const initial = saved?.path===location.hash ? saved.selection : null;
  let selection = empty();
  const options = {};
  for (const key of keys) {
    const counts = optionCounts(items,index,selection,key);
    options[key] = key==='colour' ? Object.keys(colours).filter(n=>counts.has(n))
      : [...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a) || a.localeCompare(b));
  }
  if (initial) {
    for (const key of keys) selection[key] = options[key].filter(n=>initial[key]?.includes?.(n));
    for (const key of ['min','max']) if (Number.isSafeInteger(initial[key]) && initial[key]>=0) selection[key]=initial[key];
  }

  const open = document.createElement('button');
  open.type='button';
  open.className='sf-open';
  open.setAttribute('aria-haspopup','dialog');
  open.innerHTML=icon+'Filters <span hidden></span>';
  const badge = open.querySelector('span');
  const chips = document.createElement('div');
  chips.className='sf-chips';
  chips.hidden=true;
  const dialog = document.createElement('dialog');
  dialog.className='sf-dialog';
  dialog.setAttribute('aria-labelledby','sf-title');

  function section(key) {
    if (!options[key].length) return '';
    return '<details data-group="'+key+'" '+(key==='colour'||key==='occasion'?'open':'')+'>'+
      '<summary>'+safe(groups[key])+'<span></span></summary>'+
      '<div class="sf-options sf-'+key+'">'+options[key].map(label=>{
        const swatch = key==='colour' ? '<i aria-hidden="true" style="--shade:'+colours[label]+'"></i>' : '';
        return '<button type="button" aria-pressed="false" data-key="'+key+'" data-value="'+safe(label)+'">'+
          swatch+'<span>'+safe(label)+'</span><small></small></button>';
      }).join('')+'</div></details>';
  }
  dialog.innerHTML = '<form novalidate>'+
    '<header><h2 id="sf-title">Filters</h2><button class="sf-close" type="button" aria-label="Close filters" autofocus>'+cross+'</button></header>'+
    '<div class="sf-body">'+section('colour')+section('occasion')+
    '<details open><summary>Price range</summary><div class="sf-budget">'+
      '<label>Minimum<span>₹<input name="min" type="number" inputmode="numeric" min="0" step="1" placeholder="0"></span></label>'+
      '<label>Maximum<span>₹<input name="max" type="number" inputmode="numeric" min="0" step="1" placeholder="Any"></span></label>'+
    '</div></details>'+section('fabric')+section('craft')+'</div>'+
    '<footer><p role="alert" hidden></p><button class="sf-reset" type="button">Reset</button>'+
      '<button type="submit" class="sf-apply" aria-live="polite"></button></footer></form>';
  toolbar.classList.add('sf-toolbar');
  toolbar.querySelector('#result-count').before(open);
  toolbar.after(chips,dialog);
  const find = selector => dialog.querySelector(selector);
  const form=find('form');
  const min=form.elements.namedItem('min'), max=form.elements.namedItem('max');
  const error=find('[role=alert]');
  const submit=find('.sf-apply');
  const buttons=[...dialog.querySelectorAll('[data-key]')];
  let draft, basis;

  function preview() {
    draft.min=min.value==='' ? null : min.valueAsNumber;
    draft.max=max.value==='' ? null : max.valueAsNumber;
    const invalid = [min,max].some(input => !input.validity.valid ||
      (input.value!=='' && !Number.isSafeInteger(input.valueAsNumber)));
    const reversed = draft.min!==null && draft.max!==null && draft.min>draft.max;
    const issue = invalid ? 'Enter prices in whole rupees, zero or more.'
      : reversed ? 'Minimum price must be at or below the maximum.' : '';
    const count = issue ? 0 : basis.filter(row=>matchesFilters(row,index,draft)).length;
    error.textContent = issue || (count ? '' : 'No matches. Try a wider price range or remove a filter.');
    error.hidden = !error.textContent;
    submit.disabled = !count;
    submit.textContent = issue ? 'Check prices' : 'Show '+countText(count)+(count===1?' product':' products');
    const counts = {};
    for (const key of keys) {
      counts[key]=optionCounts(basis,index,issue ? {...draft,min:null,max:null} : draft,key);
      const indicator=find('[data-group="'+key+'"] summary span');
      if (indicator) indicator.textContent=draft[key].length || '';
    }
    for (const button of buttons) {
      const {key,value}=button.dataset;
      const checked=draft[key].includes(value);
      const amount=counts[key].get(value) || 0;
      button.setAttribute('aria-pressed',String(checked));
      button.disabled=!checked && !amount;
      button.querySelector('small').textContent=countText(amount);
    }
  }

  function fill(next) {
    draft=structuredClone(next);
    min.value=draft.min ?? '';
    max.value=draft.max ?? '';
    preview();
  }
  function refresh(persist=true) {
    chips.replaceChildren();
    function chip(label,remove) {
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-label','Remove '+label);
      button.innerHTML=safe(label)+cross;
      button.onclick=()=>{ remove(); refresh(); open.focus({preventScroll:true}); };
      chips.append(button);
    }
    for (const key of keys) for (const label of selection[key]) {
      chip(label,()=>{selection[key]=selection[key].filter(v=>v!==label);});
    }
    const {min:low,max:high}=selection;
    if (low!==null || high!==null) {
      chip(low===null?'Up to '+rupees(high):high===null?'From '+rupees(low):rupees(low)+' – '+rupees(high),
        ()=>{selection.min=selection.max=null;});
    }
    const n=chips.childElementCount;
    badge.hidden=chips.hidden=!n;
    badge.textContent=n;
    if (n) {
      const clear=document.createElement('button');
      clear.type='button';
      clear.textContent='Clear all';
      clear.className='sf-clear';
      clear.onclick=()=>{selection=empty(); refresh(); open.focus({preventScroll:true});};
      chips.append(clear);
    }
    if (persist) {
      try { history.replaceState({...history.state,shoppingFilters:{path:location.hash,selection}},''); } catch {}
    }
    if (persist || n) apply(n ? row=>matchesFilters(row,index,selection) : null);
  }
  open.onclick=()=>{
    basis=candidates();
    fill(selection);
    for (const section of dialog.querySelectorAll('[data-group]')) {
      if (selection[section.dataset.group].length) section.open=true;
    }
    dialog.showModal();
    find('.sf-body').scrollTop=0;
  };
  find('.sf-close').onclick=()=>dialog.close();
  dialog.onclick=event=>{
    if (event.target===dialog) dialog.close();
    const button=event.target.closest('[data-key]');
    if (!button || button.disabled) return;
    const {key,value}=button.dataset;
    draft[key]=draft[key].includes(value) ? draft[key].filter(v=>v!==value) : [...draft[key],value];
    preview();
  };
  form.addEventListener('input',preview);
  find('.sf-reset').onclick=()=>{fill(empty());};
  form.onsubmit=event=>{
    event.preventDefault();
    if (submit.disabled) return;
    selection=draft;
    dialog.close();
    refresh();
  };
  refresh(false);
}
