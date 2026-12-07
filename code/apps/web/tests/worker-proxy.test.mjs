import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('API requests preserve method, query, headers and body when forwarded', async () => {
    let forwarded;
    const env = { SERVER: { fetch: async request => { forwarded = request; return new Response('upstream', { status: 201 }); } } };
    const request = new Request('https://rfidtool.app/api/device/data?source=van', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"packets":[]}' });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 201);
    assert.equal(await response.text(), 'upstream');
    assert.equal(forwarded.url, 'https://rfidtool.app/device/data?source=van');
    assert.equal(forwarded.method, 'POST');
    assert.equal(forwarded.headers.get('content-type'), 'application/json');
    assert.equal(await forwarded.text(), '{"packets":[]}');
});

test('only the API prefix is forwarded, including its bare root', async () => {
    let url;
    const env = { SERVER: { fetch: async request => { url = request.url; return new Response('ok'); } } };
    await worker.fetch(new Request('https://rfidtool.app/api?test=1'), env);
    assert.equal(url, 'https://rfidtool.app/?test=1');
    const response = await worker.fetch(new Request('https://rfidtool.app/apiary'), env);
    assert.equal(response.status, 404);
    assert.equal(url, 'https://rfidtool.app/?test=1');
});

test('Danish aerial photo tiles are fetched with the server-side key and never leak it', async t => {
    const requested = [];
    t.mock.method(globalThis, 'fetch', async url => {
        requested.push(String(url));
        return String(url).includes('/20/') ? new Response('{"detail":"apikey=secret"}', { status: 401 }) : new Response('jpeg', { headers: { 'content-type': 'image/jpeg' } });
    });
    const env = { DATAFORDELER_API_KEY: 'secret', SERVER: { fetch: () => assert.fail('tiles must not reach the API') } };

    const response = await worker.fetch(new Request('https://rfidtool.app/tiles/orto/17/69148/40122.jpg'), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'jpeg');
    assert.match(response.headers.get('cache-control'), /max-age=\d+/);
    assert.match(requested[0], /DFD_GoogleMapsCompatible\/17\/40122\/69148\.jpg\?apikey=secret$/, 'WMTS wants row (y) before column (x)');

    const failed = await worker.fetch(new Request('https://rfidtool.app/tiles/orto/20/553185/320981.jpg'), env);
    assert.equal(failed.status, 502);
    assert.doesNotMatch(await failed.text(), /secret/);

    assert.equal((await worker.fetch(new Request('https://rfidtool.app/tiles/orto/21/1/1.jpg'), env)).status, 404, 'deeper than the service goes');
    assert.equal((await worker.fetch(new Request('https://rfidtool.app/tiles/orto/17/65536/43690.jpg'), env)).status, 404, 'outside Denmark');
    assert.equal((await worker.fetch(new Request('https://rfidtool.app/tiles/orto/2/9/1.jpg'), env)).status, 404, 'too far out');
    assert.equal((await worker.fetch(new Request('https://rfidtool.app/tiles/orto/17/69148/40122.jpg'), { SERVER: env.SERVER })).status, 404, 'no key configured');
    assert.equal(requested.length, 2);
});
