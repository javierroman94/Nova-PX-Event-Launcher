'use strict';
const assert = require('node:assert/strict');
const { markOfficial, getCatalog } = require('../lib/nova-core');
const list = [{ name: 'Servidor autorizado', address: 'play.example.com' }];
assert.deepEqual(markOfficial(list, null), [{ i: 0, name: 'Servidor autorizado', address: 'play.example.com', description: '', mc: '', official: false }]);
assert.equal(markOfficial(list, { schemaVersion: 1, servers: [{ name: 'Nova', address: 'play.example.com' }, { name: 'Otro', address: 'other.example.com' }] })[0].official, true);
assert.equal(markOfficial(list, { schemaVersion: 1, servers: [{ name: 'Otro', address: 'other.example.com' }] }).length, 1);
assert.equal(markOfficial(list, { schemaVersion: 2, servers: list })[0].official, false);
(async () => {
  const catalog = await getCatalog('https://example.test', async (url, opts) => {
    assert.equal(url, 'https://example.test/api/v1/servers');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    return new Response(JSON.stringify({ schemaVersion: 1, servers: [] }));
  });
  assert.deepEqual(catalog, { schemaVersion: 1, servers: [] });
})().catch(err => { console.error(err); process.exitCode = 1; });
