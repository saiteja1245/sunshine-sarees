// Derive filter families without changing product names, prices, availability or descriptions.
import {readFile, writeFile} from 'node:fs/promises';

const folder = new URL('../../frontend/data/',import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path,folder),'utf8'));
const products = await read('products.json');
const buckets = new Map();
const groups = {
  colour: {
    Red: /\b(red|crimson|scarlet|vermilion|ruby|cherry|sindoori)\b/i,
    Pink: /\b(pink|magenta|fuchsia|fuschia|rani|blush|rose(?! gold))\b/i,
    Maroon: /\b(maroon|mahroon|burgundy|wine|oxblood)\b/i,
    Orange: /\b(orange|rust|tangerine|saffron|carrot)\b/i,
    Peach: /\b(peach|salmon|coral)\b/i,
    Yellow: /\b(yellow|mustard|lemon|amber|ochre|haldi)\b/i,
    Green: /\b(green|emerald|pista|pistachio|mint|mehendi|mehndi|olive|jade|sage|henna|heena)\b/i,
    Teal: /\b(teal|turquoise|aqua)\b/i,
    Blue: /\b(blue|navy|indigo|cobalt|azure)\b/i,
    Purple: /\b(purple|lavender|mauve|violet|plum|lilac|aubergine|orchid)\b/i,
    Ivory: /\b(ivory|cream|off[ -]?white|ecru)\b/i,
    White: /(?<!off[ -])\bwhite\b/i,
    Beige: /\b(beige|sand|almond|nude|badami|champagne|khaki)\b/i,
    Brown: /\b(brown|chocolate|coffee|tan|mocha|taupe|camel)\b/i,
    Gold: /\b(gold|golden|antique gold)\b/i,
    Silver: /\b(silver|silvery)\b/i,
    Grey: /\b(grey|gray|charcoal|slate)\b/i,
    Black: /\bblack\b/i,
    Multi: /\b(multi[ -]?(colou?re?d?)?|rangkat|rainbow)\b/i,
  },
  occasion: {
    Wedding: /\b(weddings?|bridal)\b/i, Sangeet: /\bsangeet\b/i, Cocktail: /\bcocktail\b/i,
    Festive: /\b(festive|diwali|celebrations?)\b/i, Everyday: /\b(daily|casual|everyday)\b/i,
    Haldi: /\bhaldi\b/i, Mehendi: /\bmeh[ae]?ndi\b/i, Engagement: /\bengagements?\b/i,
  },
  fabric: {
    Silk: /\bsilk\b/i, 'Katan silk': /\bkatan\b/i, Organza: /\b(organza|kora silk)\b/i,
    Chanderi: /\bchanderi\b/i, Cotton: /\bcotton\b/i, Tissue: /\btissue\b/i,
    'Raw silk': /\braw silk\b/i, Tussar: /\btuss[ae]r\b/i, Georgette: /\bgeorgette\b/i,
    Pashmina: /\bpashmina\b/i, Velvet: /\bvelvet\b/i, Linen: /\blinen\b/i,
    Satin: /\bsatin\b/i, Crepe: /\bcrepe\b/i, Chiffon: /\bchiffon\b/i, Wool: /\bwool\b/i,
    'Pure silver': /\bpure silver\b/i, 'Gold plated': /\bgold[ -]plated\b/i,
    'Mixed metal': /\bmix(ed)? (metal|alloy)\b/i,
  },
  craft: {
    Handloom: /\b(handloom|handwoven|hand woven)\b/i, Kadhwa: /\bkadh?wa\b/i, Cutwork: /\bcut[ -]?work\b/i,
    Tanchoi: /\btanchoi\b/i, Ikat: /\bi[ck]at\b/i, Korvai: /\bkorvai\b/i, Kimkhab: /\bkimkhab\b/i,
    'Ek Naliya': /\bek ?naliya\b/i, Bandhej: /\b(bandhej|bandhani)\b/i, Jamdani: /\bjamdani\b/i,
    'Parsi Gara': /\bparsi gara\b/i, Zardozi: /\bzardozi\b/i, 'Hand embroidery': /\bhand[ -]?embroider(y|ed)\b/i,
    'Block print': /\bblock print/i, Sozni: /\bsozni/i, 'Hand setting': /\bhand setting\b/i,
    'Gota patti': /\bgota patti\b/i, Meenakari: /\bmeenakari\b/i, Brocade: /\bbrocade\b/i,
  }
};
const index = {};
for (const [id, row] of Object.entries(products)) {
  const bucket = row[7];
  if (!buckets.has(bucket)) buckets.set(bucket,await read('details/'+bucket+'.json'));
  const facts = buckets.get(bucket)[id]?.facts || {};
  const value = {
    colour:facts.Colour, occasion:facts.Occasion, fabric:facts.Fabric || facts.Material,
    craft:[facts.Technique,facts.Craft].filter(Boolean).join(' ')
  };
  const tags = {};
  for (const [key,rules] of Object.entries(groups)) {
    const result = Object.keys(rules).filter(label => rules[label].test(value[key] || ''));
    if (result.length) tags[key] = result;
  }
  const skus = (buckets.get(bucket)[id]?.variants||[]).map(v=>v.sku).filter(Boolean);
  index[id] = {...tags,skus:[...new Set(skus)]};
}
await writeFile(new URL('shopping-filters.json',folder),JSON.stringify(index)+'\n');
// Small, per-variant stock snapshot for customers returning to their watchlist.
const stock = Object.fromEntries(Object.entries(products).map(([id,row])=>[id,
  (buckets.get(row[7])[id]?.variants||[]).map(v=>Boolean(row[4]&&v.available&&v.price>0))
]));
await writeFile(new URL('stock.json',folder),JSON.stringify(stock)+'\n');
