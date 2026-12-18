// Local product search. Prices are the displayed catalogue prices in rupees.
const aliases = new Map(Object.entries({
  saris:'saree', sari:'saree', sarees:'saree', sare:'saree', saree:'saree',
  banaras:'banarasi', banarshi:'banarasi', benares:'banarasi', benarasi:'banarasi', banarsi:'banarasi',
  kanchipuram:'kanjivaram', kanchivaram:'kanjivaram', kanjeevaram:'kanjivaram',
  jewelry:'jewellery', jewelery:'jewellery', jewellry:'jewellery', jewellery:'jewellery',
  kurtas:'kurta', blouses:'blouse', lehengas:'lehenga', lehanga:'lehenga', suits:'suit',
  dupattas:'dupatta', dupata:'dupatta', shawls:'shawl', fabrics:'fabric', necklaces:'necklace',
  bangles:'bangle', jhumkas:'jhumka', earrings:'earring', rings:'ring', sets:'set',
  weddings:'wedding', bridal:'wedding', grey:'gray', handwoven:'handloom', multicolour:'multi',
  multicolor:'multi', tussar:'tussar', tusser:'tussar', 'kadhua':'kadhwa', kadwa:'kadhwa'
}));
const filler = new Set('a an the show me find any looking search for in with of to from my please want matching and or budget rupees rs inr priced'.split(' '));
const families = new Set('red pink maroon orange peach yellow green teal blue purple ivory white beige brown gold silver gray black multi'.split(' '));
const departments = new Map([
  ['saree',['Saree']],['dupatta',['Dupatta']],['jewellery',['Jewellery']],['lehenga',['Lehenga','Stitched Lehenga']],
  ['shawl',['Pashmina Shawls']],['blouse',['Blouses/ Crop Tops']],['fabric',['Fabric']]
]);
const amount = String.raw`(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|k\b)?`;
const range = new RegExp(String.raw`(?:\bbetween\s+|\bfrom\s+)?${amount}\s*(?:-|–|\bto\b|\band\b)\s*${amount}`,'ig');
const bound = new RegExp(String.raw`(\b(?:up\s*to|under|below|within|less than|at most|max(?:imum)?|over|above|more than|at least|minimum|exactly|from)\b|<=|>=|<|>|=)\s*${amount}`,'ig');
const exact = new RegExp(String.raw`(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|k\b)?`,'ig');
const price = (n,u) => Number(n.replaceAll(',','')) * (u==='k'?1000:u?100000:1);
const normal = s=>s.toLowerCase().normalize('NFKC').replace(/\boff[\s-]*white\b/g,'ivory');
const words = s=>(normal(s).match(/[\p{L}\p{N}]+/gu)||[]).map(word=>aliases.get(word)||word);

function parseQuery(text) {
  let low=0, high=Infinity, priced=false;
  const limit=(a,b)=>{ low=Math.max(low,a); high=Math.min(high,b); priced=true; return ' '; };
  const input=normal(text)
    .replace(range,(_,a,u,b,v)=>limit(price(a,u||(+a<1000&&v)),price(b,v)))
    .replace(bound,(_,op,n,u)=>{
      const value=price(n,u);
      if (['under','below','less than','<'].includes(op)) return limit(0,value-.01);
      if (['over','above','more than','>'].includes(op)) return limit(value+.01,Infinity);
      if (['>=','at least','minimum','from'].includes(op)) return limit(value,Infinity);
      if (['=','exactly'].includes(op)) return limit(value,value);
      return limit(0,value);
    })
    .replace(exact,(_,n,u)=>limit(price(n,u),price(n,u)));
  const tokens=[...new Set(words(input).filter(w=>!filler.has(w)))];
  const colours=tokens.filter(w=>families.has(w));
  const categories=tokens.filter(w=>departments.has(w));
  const terms=tokens.filter(w=>!colours.includes(w)&&!categories.includes(w));
  return {low,high,priced,colours,categories,terms};
}

export function createProductSearch(products,facets) {
  const rows=Object.entries(products).map(([id,p])=>{
    const {skus=[],...metadata}=facets[id]||{};
    const text=words([p[1],p[6],...Object.values(metadata).flat()].join(' '));
    const codes=skus.map(v=>v.toLowerCase().replace(/[^a-z0-9]/g,''));
    const shades=metadata.colour?.length && p[6]!=='Jewellery' ? words(metadata.colour.join(' ')) : text;
    return {entry:[id,p],text:new Set(text),shades:new Set(shades),title:words(p[1]),codes};
  });
  return term=>{
    term=term.trim().slice(0,180);
    const q=parseQuery(term);
    if (term && !q.priced && !q.terms.length && !q.categories.length && !q.colours.length) return [];
    const key=term.trim().toLowerCase().replace(/[^a-z0-9]/g,'');
    if (key.length>=4 && /\d/.test(key)) {
      const byCode=rows.filter(row=>row.codes.includes(key)||row.entry[0]===key);
      if (byCode.length) return byCode.map(row=>row.entry);
    }
    const matches=[];
    for (const {entry,text,title,shades} of rows) {
      const product=entry[1], value=product[2];
      if (q.priced && (!(value>0)||value<q.low||value>q.high)) continue;
      if (q.categories.length && !q.categories.some(c=>departments.get(c).includes(product[6]))) continue;
      if (q.colours.length && !q.colours.some(c=>shades.has(c))) continue;
      let score=product[4] && value>0 ? 2 : 0;
      if (!q.terms.every(t=>{
        if (text.has(t)) { score+=title.includes(t)?4:2; return true; }
        return t.length>=2 && title.some(w=>w.startsWith(t));
      })) continue;
      if (q.colours.some(c=>title.includes(c))) score+=3;
      matches.push({entry,score});
    }
    return matches.sort((a,b)=>b.score-a.score).map(m=>m.entry);
  };
}

export const quickQueries = ['Red wedding sarees under ₹30,000','Blue Katan silk sarees','Gold earrings under ₹10,000','SRN20148'];

// Both the search drawer and the review page use the same results and submit path.
export function attachSuggestions({input,target,search,submit,thumbnail,safe,priceText}) {
  const quick = '<div class="ss-examples">'+quickQueries.map((phrase,i)=>
    '<button type="button" data-phrase="'+i+'">'+safe(phrase)+'</button>').join('')+'</div>';
  const onInput=()=>{
    const text=input.value.trim();
    if (!text) {
      target.innerHTML='<p class="ss-label">Try a search</p>'+quick;
      return;
    }
    const list=search(text);
    if (!list.length) {
      target.innerHTML='<p class="ss-none" role="status">No matches. Try a different fabric or a wider budget.</p>'+quick;
      return;
    }
    target.innerHTML='<div class="ss-top"><p class="ss-label" role="status">'+list.length.toLocaleString('en-IN')+
      (list.length===1?' match':' matches')+'</p><button type="button" data-submit>View results</button></div>'+
      '<div class="ss-hits">'+list.slice(0,4).map(([id,p])=>
        '<a href="#/products/'+safe(p[0])+'" data-hit="'+safe(id)+'">'+thumbnail(id,p)+'<span>'+safe(p[1])+
        '<b>'+safe(priceText(p[2]))+'</b></span></a>').join('')+'</div>';
  };
  let timer;
  input.addEventListener('input',()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>{if(input.isConnected) onInput();},125);
  });
  target.addEventListener('click',event=>{
    const choice=event.target.closest('[data-phrase]');
    if(choice) {
      input.value=quickQueries[Number(choice.dataset.phrase)];
      input.focus();
      onInput();
    }
    if (event.target.closest('[data-submit]')) submit(input.value);
  });
  onInput();
}
