import {copyFile, mkdir} from 'node:fs/promises';

const server = new URL('../dist/server/',import.meta.url);
await mkdir(server,{recursive:true});
await copyFile(new URL('../worker/index.js',import.meta.url),new URL('index.js',server));
