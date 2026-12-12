'use strict';
const assert = require('node:assert/strict');
const { encodeAccess, verifyNativeAccess, launchHorizon } = require('../lib/native-access');
const fixture = { mode: 'premium', name: 'Nova_Player', uuid: '01234567-89ab-cdef-0123-456789abcdef', auth: { access_token: 'fixture-token' } };
async function main() {
  const payload = encodeAccess(fixture);
  assert.deepEqual(JSON.parse(payload.toString()), {
    schema: 1, name: 'Nova_Player', uuid: '0123456789abcdef0123456789abcdef', access_token: 'fixture-token'
  });
  payload.fill(0);
  for (const bad of [null, { ...fixture, mode: 'offline' }, { ...fixture, uuid: 'invalid' }, { ...fixture, name: 'invalid name' }, { ...fixture, auth: { access_token: 'bad\nheader' } }]) {
    assert.throws(() => encodeAccess(bad));
  }
  delete process.env.NOVA_NATIVE_DEV_PREFLIGHT;
  await assert.rejects(verifyNativeAccess(fixture), /deshabilitado/);
  delete process.env.NOVA_NATIVE_DEV_HORIZON;
  await assert.rejects(launchHorizon(fixture, 'archive', 'minecraft', 'server', 'root'), /deshabilitado/);
  console.log('Native access fixture tests passed');
}
main().catch(() => { console.error('Native access fixture tests failed'); process.exitCode = 1; });
