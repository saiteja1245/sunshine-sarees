import './build-filters.mjs';
import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const client = new URL('dist/client/', root);
const server = new URL('dist/server/', root);

// Recreate the hosting layout without committing a second copy of the source.
await rm(client, {recursive: true, force: true});
await cp(new URL('frontend/', root), client, {recursive: true});
await cp(new URL('database/', root), new URL('drizzle/', root), {recursive: true});
await cp(new URL('development/hosting/', root), new URL('.openai/', root), {recursive: true});
await mkdir(server, {recursive: true});

// Deploy as one Worker module, keeping feature-specific source separate.
const modules = ['index', 'shopping', 'studio', 'try-on', 'admin', 'returns', 'notifications', 'order-email'];
const parts = await Promise.all(modules.map(name =>
  readFile(new URL(`backend/${name}.js`, root), 'utf8')));
parts.push(await readFile(new URL('catalog-changes.js', client), 'utf8'));
await writeFile(new URL('index.js', server), parts.join('\n'));
