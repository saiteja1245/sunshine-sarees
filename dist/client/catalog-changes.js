// Same product data for storefront display and server-side quoting.
function applyShopChanges(path,data,changes){
  if(!changes?.length)return data;
  for(const item of changes){
    const {id,base,variants,added,photo,colour,fabric}=item;
    if(path==='/data/products.json')data[id]=base;
    else if(path==='/data/stock.json')data[id]=variants.map(v=>v.available);
    else if(path==='/data/shopping-filters.json'){
      const attrs=data[id]||{};
      data[id]={...attrs,skus:variants.map(v=>v.sku).filter(Boolean),
        ...(colour?{colour:[colour]}:{}),...(fabric?{fabric:[fabric]}:{})};
    }else if(path==='/data/details/'+base[7]+'.json'){
      const before=data[id]||{images:[],facts:{}};
      data[id]={...before,variants,images:photo?[photo,...before.images.filter(x=>x!==photo)]:before.images,
        facts:{...before.facts,...(colour?{Colour:colour}:{}),...(fabric?{Fabric:fabric}:{})}};
    }else if(added&&Array.isArray(data)&&!data.includes(id)&&(
      path==='/data/collections/all.json'||path==='/data/collections/new-arrivals.json'||
      (base[6]==='Saree'&&path==='/data/collections/all-sarees-view-our-collection-of-finest-handloom-sarees-from-india.json')
    ))data.unshift(id);
  }
  return data;
}
