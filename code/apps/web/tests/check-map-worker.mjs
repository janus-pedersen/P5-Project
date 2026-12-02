import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const assets = new URL('../dist/client/assets/', import.meta.url);
const files = await readdir(assets);
const workers = files.filter(file => /^maplibre-gl-worker-.+\.mjs$/.test(file));
assert.equal(workers.length, 1, 'The production build must include the MapLibre worker');
const scripts = await Promise.all(files.filter(file => file.endsWith('.js')).map(file => readFile(join(assets.pathname, file), 'utf8')));
assert.ok(scripts.some(script => script.includes(workers[0])), 'The frontend bundle must reference the emitted MapLibre worker');
console.log(`Verified MapLibre worker asset: ${workers[0]}`);
