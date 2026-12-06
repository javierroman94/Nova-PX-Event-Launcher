const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const loaders = require('../lib/loaders');

function make(responses) {
  const GAME_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-fab-'));
  const calls = [];
  const fetchJson = async (url) => { calls.push(url); if (url in responses) return responses[url]; throw new Error('404'); };
  const { ensureFabric } = require('../lib/main/loader-fabric')({ loaders, fetchJson, path, GAME_DIR, fs });
  return { ensureFabric, calls, GAME_DIR };
}

test('Fabric oficial: usa su meta cuando soporta la versión', async () => {
  const { ensureFabric, calls, GAME_DIR } = make({
    'https://meta.fabricmc.net/v2/versions/loader/1.21.1': [{ loader: { version: '0.16.9', stable: true } }],
    'https://meta.fabricmc.net/v2/versions/loader/1.21.1/0.16.9/profile/json': { id: 'fabric-loader-0.16.9-1.21.1' }
  });
  assert.equal(await ensureFabric('1.21.1'), 'fabric-loader-0.16.9-1.21.1');
  assert.ok(calls.every((u) => u.includes('meta.fabricmc.net')));
  assert.ok(fs.existsSync(path.join(GAME_DIR, 'versions', 'fabric-loader-0.16.9-1.21.1', 'fabric-loader-0.16.9-1.21.1.json')));
});

test('Versiones antiguas: cae a Legacy Fabric', async () => {
  const { ensureFabric, calls } = make({
    'https://meta.fabricmc.net/v2/versions/loader/1.8.9': [],
    'https://meta.legacyfabric.net/v2/versions/loader/1.8.9': [{ loader: { version: '0.20.1', stable: true } }],
    'https://meta.legacyfabric.net/v2/versions/loader/1.8.9/0.20.1/profile/json': { id: 'fabric-loader-0.20.1-1.8.9' }
  });
  assert.equal(await ensureFabric('1.8.9'), 'fabric-loader-0.20.1-1.8.9');
  assert.ok(calls.some((u) => u.includes('legacyfabric') && u.endsWith('/profile/json')));
});

test('Sin soporte en ninguno: error claro', async () => {
  const { ensureFabric } = make({
    'https://meta.fabricmc.net/v2/versions/loader/1.2.3': [],
    'https://meta.legacyfabric.net/v2/versions/loader/1.2.3': []
  });
  await assert.rejects(() => ensureFabric('1.2.3'), /Fabric no soporta Minecraft 1\.2\.3/);
});

test('Perfil ya descargado con versión fijada: no usa la red', async () => {
  const { ensureFabric, calls, GAME_DIR } = make({});
  const dir = path.join(GAME_DIR, 'versions', 'fabric-loader-0.17.3-1.8.9');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'fabric-loader-0.17.3-1.8.9.json'), '{}');
  assert.equal(await ensureFabric('1.8.9', '0.17.3'), 'fabric-loader-0.17.3-1.8.9');
  assert.equal(calls.length, 0);
});
