'use strict';
const assert = require('node:assert/strict');
const { encodeAccess, verifyNativeAccess, launchHorizon, horizonFailure, progressRecord } = require('../lib/native-access');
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
  assert.match(horizonFailure(2, 'NOVA_HORIZON_LAUNCH FAIL stage=horizon_zip kind=InvalidData child_exit=none\r\n'), /ZIP.*salida Nova Native 2/);
  assert.match(horizonFailure(3, 'NOVA_HORIZON_LAUNCH FAIL stage=minecraft_manifest kind=Unsupported\n'), /manifiesto.*salida Nova Native 3/);
  assert.match(horizonFailure(1, 'NOVA_HORIZON_LAUNCH FAIL stage=horizon_client kind=Other child_exit=101\n'), /ejecución.*Horizon\/JDK 101/);
  assert.match(horizonFailure(1, 'NOVA_HORIZON_LAUNCH FAIL stage=horizon_preparer kind=Other child_exit=2\n'), /preparación.*Horizon\/JDK 2/);
  assert.deepEqual(progressRecord('NOVA_HORIZON_PROGRESS stage=cache_hit ms=240\r'), {
    text: 'Reutilizando Horizon, JDK y recursos verificados', elapsedMs: 240, stage: 'cache_hit'
  });
  assert.strictEqual(progressRecord('NOVA_HORIZON_PROGRESS stage=fixture_token ms=0'), null);
  assert.strictEqual(progressRecord('NOVA_HORIZON_PROGRESS stage=client_started ms=50 fixture-token'), null);
  for (const stderr of ['fixture-token', 'NOVA_HORIZON_LAUNCH FAIL stage=horizon_client kind=Other\nfixture-token']) {
    assert.strictEqual(horizonFailure(1, stderr), 'Nova Native terminó sin un diagnóstico válido (salida 1).');
  }
  console.log('Native access fixture tests passed');
}
main().catch(() => { console.error('Native access fixture tests failed'); process.exitCode = 1; });
