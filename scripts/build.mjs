import './build-filters.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';

const server = new URL('../dist/server/',import.meta.url);
await mkdir(server,{recursive:true});
// Deploy as one Worker module, keeping feature-specific source separate.
const parts=await Promise.all(['index','shopping','studio','try-on','admin','returns','notifications','order-email'].map(name=>
  readFile(new URL('../worker/'+name+'.js',import.meta.url),'utf8')));
parts.push(await readFile(new URL('../dist/client/catalog-changes.js',import.meta.url),'utf8'));
await writeFile(new URL('index.js',server),parts.join('\n'));
