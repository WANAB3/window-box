import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ASSET_CACHE, clearAssetCache, fetchCachedBytes, type AssetProgress } from '../../src/inputs/asset-cache.js';
import { fakeCaches, stub } from './util.js';

const URL_OF_FILE = 'https://example.com/model.task';

/** A browser with a `CacheStorage` and a server with one file. */
function browser(t: TestContext) {
  const { caches, stores } = fakeCaches(), asked: string[] = [];
  const server = { status: 200, body: 'one', headers: { etag: '"1"', 'content-type': 'application/octet-stream' } as Record<string, string>, offline: false };
  stub(t, {
    caches,
    async fetch(_: string, { method = 'GET' }: RequestInit = {}) {
      asked.push(method);
      if (server.offline) throw new TypeError('offline');
      return new Response(method === 'HEAD' ? null : server.body, server);
    },
  });
  return { stores, server, asked: () => asked.splice(0) };
}
const textOf = async (...args: Parameters<typeof fetchCachedBytes>) => {
  const bytes = await fetchCachedBytes(...args);
  return bytes && new TextDecoder().decode(bytes);
};

test('a file is loaded once, and then kept until it is cleared', async t => {
  const { asked, stores } = browser(t), told: AssetProgress[] = [], onProgress = (progress: AssetProgress) => told.push(progress);
  assert.deepEqual([await textOf(URL_OF_FILE, { onProgress }), await textOf(URL_OF_FILE, { onProgress }), asked()], ['one', 'one', ['GET']]);
  assert.deepEqual(told, [{ cameBytes: 3, totalBytes: null, cached: false }, { cameBytes: 3, totalBytes: 3, cached: true }]);
  assert.deepEqual([...stores.keys()], [ASSET_CACHE]);
  await clearAssetCache();
  assert.deepEqual([await textOf(URL_OF_FILE), asked()], ['one', ['GET']]);
});

test('a file that may change is loaded anew only when the server has another version', async t => {
  const { asked, server } = browser(t), load = async () => [await textOf(URL_OF_FILE, { revalidate: true }), asked()];
  assert.deepEqual(await load(), ['one', ['GET']]);
  assert.deepEqual(await load(), ['one', ['HEAD']]);
  Object.assign(server, { body: 'two', headers: { etag: '"2"' } });
  assert.deepEqual(await load(), ['two', ['HEAD', 'GET']]);
  server.offline = true;
  assert.deepEqual(await load(), ['two', ['HEAD']]);
  Object.assign(server, { offline: false, headers: {} });
  assert.deepEqual(await load(), ['two', ['HEAD']], 'a server without versions');
  server.status = 404;
  assert.deepEqual(await load(), [null, ['HEAD', 'GET']]);
  Object.assign(server, { status: 200, body: 'three' });
  assert.deepEqual(await load(), ['three', ['GET']], 'the one that was gone was not kept');
});

test('a file that must fit others is loaded anew when the server tells no version, but not when it is out of reach', async t => {
  const { asked, server } = browser(t), load = async () => [await textOf(URL_OF_FILE, { revalidate: true, strict: true }), asked()];
  assert.deepEqual([await load(), await load()], [['one', ['GET']], ['one', ['HEAD']]]);
  Object.assign(server, { body: 'two', headers: {} });
  assert.deepEqual([await load(), await load()], [['two', ['HEAD', 'GET']], ['two', ['HEAD', 'GET']]]);
  server.offline = true;
  assert.deepEqual(await load(), ['two', ['HEAD']]);
});

test('neither a missing file nor a page in its place is kept', async t => {
  const { server, stores } = browser(t);
  server.headers = { 'content-type': 'text/html; charset=utf-8' };
  assert.equal(await textOf(URL_OF_FILE), null);
  server.headers = {};
  server.status = 503;
  await assert.rejects(textOf(URL_OF_FILE), /503/);
  assert.equal(stores.get(ASSET_CACHE)!.size, 0);
});

test('without a cache, or with one that fails, the file is loaded all the same', async t => {
  t.mock.method(console, 'warn', () => { });
  const { asked } = browser(t);
  const failing = async () => { throw new DOMException('full', 'QuotaExceededError'); };
  for (const caches of [undefined, { open: failing }, { open: async () => ({ match: async () => undefined, put: failing }) }]) {
    stub(t, { caches });
    assert.deepEqual([await textOf(URL_OF_FILE), asked()], ['one', ['GET']]);
  }
  stub(t, { caches: undefined });
  await clearAssetCache();
});

test('a sandboxed frame, where already asking for the store throws, loads the file each time', async t => {
  const { asked } = browser(t), was = Object.getOwnPropertyDescriptor(globalThis, 'caches')!;
  Object.defineProperty(globalThis, 'caches', { configurable: true, get() { throw new DOMException('sandboxed', 'SecurityError'); } });
  t.after(() => Object.defineProperty(globalThis, 'caches', was));
  t.mock.method(console, 'warn', () => { });
  assert.deepEqual([await textOf(URL_OF_FILE), await textOf(URL_OF_FILE), asked()], ['one', 'one', ['GET', 'GET']]);
  await clearAssetCache();
});
