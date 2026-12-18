'use strict';
// Learn a local preference vector from saved sarees and explicit feedback.
// Catalogue documents are weighted by inverse document frequency and L2 normalised.
const StudioFit=(()=>{
  const terms=t=>String(t).toLowerCase().replace(/\b(kanjeevaram|kanchipuram)\b/g,'kanjivaram')
     .replace(/\b(benarasi|banarsi)\b/g,'banarasi').match(/[a-z]{3,}/g)||[];
  const ignore=new Set('saree sarees with for the and this that under from any silk'.split(' '));
  function model(ids,all,attrs){
    const docs=new Map(),counts=new Map();
    for(const id of ids){
      const f=attrs[id]||{};
      const words=new Set(terms([all[id][1],...f.colour||[],...f.fabric||[],...f.craft||[]].join(' ')).filter(w=>!ignore.has(w)));
      docs.set(id,words);
      for(const w of words)counts.set(w,1+(counts.get(w)||0));
    }
    function vector(words){
      const pairs=[...words].filter(w=>counts.has(w)).map(w=>[w,1+Math.log((1+ids.length)/(1+counts.get(w)))]);
      const len=Math.hypot(...pairs.map(p=>p[1]))||1;
      return pairs.map(([k,v])=>[k,v/len]);
    }
    const embeddings=new Map([...docs].map(([id,words])=>[id,vector(words)]));
    return (saved,more,less,brief)=>{
      const profile=new Map();
      const add=(pairs,strength)=>{for(const [k,v] of pairs||[])profile.set(k,(profile.get(k)||0)+strength*v);};
      add(vector(new Set(terms(brief))),3);
      for(const [group,strength] of [[saved,1],[more,3],[less,-1.5]])for(const k of group)add(embeddings.get(k),strength/Math.sqrt(group.length||1));
      return id=>embeddings.get(id)?.reduce((s,[k,v])=>s+v*(profile.get(k)||0),0)||0;
    };
  }
  function interpret(input,colours,occasions){
    let text=input.toLowerCase().replace(/off[ -]?white/g,'ivory').replace(/\bbridal\b/g,'wedding').replace(/\bwine\b/g,'maroon');
    const match=values=>values.find(label=>new RegExp('\\b'+label.toLowerCase()+'\\b').test(text));
    const money=text.match(/(?:\b(?:under|below|within|upto|up to|budget|maximum|max|less than)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*|₹\s*|\b(?=\d[\d,]*(?:\.\d+)?\s*(?:k|lakh)\b))(\d[\d,]*(?:\.\d+)?)\s*(k\b|lakhs?\b)?/);
    const amount=money?Number(money[1].replaceAll(',',''))*(money[2]==='k'?1000:money[2]?100000:1):0;
    return {event:match(occasions),colour:match(colours),budget:amount?Math.max(1,Math.floor(amount)-(/^(under|below|less than)/.test(money[0])?1:0)):null};
  }
  function standard(title,skus){
    return !/\b(?:pre[ -]?order|made[ -]to[ -]order|customi[sz]ed|on order)\b/i.test(title)&&!skus.some(s=>/^(?:MTO|PRE)/i.test(s));
  }
  return {model,interpret,standard};
})();
