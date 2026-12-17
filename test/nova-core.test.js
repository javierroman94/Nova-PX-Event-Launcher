'use strict';
const assert = require('node:assert/strict');
(async () => {
  const { default: worker } = await import('../worker/index.mjs');
  const response = await worker.fetch(new Request('https://example.test/api/v1/servers'), {}, {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { schemaVersion: 1, servers: [] });
  const denied = await worker.fetch(new Request('https://example.test/api/v1/servers', { method: 'POST' }), {}, {});
  assert.equal(denied.status, 404);
})().catch((err) => { console.error(err); process.exitCode = 1; });
