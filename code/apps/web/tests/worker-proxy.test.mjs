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
