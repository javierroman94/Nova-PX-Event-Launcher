'use strict';
// «Aplicar cambios» de un código compartido: no borra lo que no pudo reemplazar, no borra un archivo recién
// sobrescrito con el mismo nombre y «Deshacer» quita el reemplazo y devuelve la revisión anterior.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const content = require('../lib/content');
const reparar = require('../lib/reparar-perfil');

const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const V = (id, project, filename, data) => ({ id, project_id: project, files: [{ primary: true, filename, url: `https://cdn.modrinth.com/data/${project}/${filename}`, hashes: { sha1: sha1(data) } }] });

function setup({ versions, blobs, pack, rev, files, entryFiles }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'npx-share-'));
  fs.mkdirSync(path.join(root, 'mods'));
  for (const [f, d] of Object.entries(files)) fs.writeFileSync(path.join(root, 'mods', f), d);
  let modpackList = [{ id: 'mp', title: 'Pack', mcVersion: '1.21.1', loader: { type: 'fabric', version: '' }, shareCode: 'ABCDEFG', shareRev: 1, shareFiles: entryFiles }];
  const handlers = {};
  global.fetch = async () => ({ status: 200, ok: true, json: async () => ({ pack, rev }) });
  require('../lib/main/ipc-extras')({
    ipcMain: { handle: (n, fn) => { handlers[n] = fn; } }, fs, path, app: { getPath: () => root }, shell: {}, dialog: {}, clipboard: {}, nativeImage: {},
    GAME_DIR: root, USAGE_URL: 'https://worker.test', readModpacks: () => modpackList, writeModpacks: (l) => { modpackList = l; },
    packRoot: (id) => ({ entry: modpackList.find((x) => x.id === id), root }), instanceDir: () => root, instanceId: () => 'mp', loadData: () => ({}),
    readSettings: () => ({}), send: () => {}, pushLog: () => {}, cachedSha1: async () => '', content, planAllUpdates: async () => [], assertEditable: () => {},
    getMainWindow: () => null, packEntryFrom: () => ({}), safeStorage: null,
    apiRequest: async (u) => { const ids = JSON.parse(decodeURIComponent(u.split('ids=')[1])); return ids.map((i) => versions[i]).filter(Boolean); },
    downloadBuffer: async (u) => { const b = blobs[path.basename(u)]; if (!b) throw new Error('404'); return b; }
  });
  return { root, handlers, entry: () => modpackList[0] };
}

(async () => {
  const MOD = 'AANobbMI';
  const old = Buffer.from('old');
  const pack = { v: 1, n: 'Pack', mc: '1.21.1', l: { t: 'fabric', v: '' }, c: [['mod', MOD, 'newv0001']] };
  const prev = [{ t: 'mod', p: MOD, v: 'oldv0001', f: 'sodium-old.jar' }];

  // 1) La descarga nueva falla (huella distinta): el viejo se queda y la revisión no avanza.
  {
    const s = setup({ versions: { newv0001: V('newv0001', MOD, 'sodium-new.jar', Buffer.from('bueno')) }, blobs: { 'sodium-new.jar': Buffer.from('malo') }, pack, rev: 2, files: { 'sodium-old.jar': old }, entryFiles: prev });
    const r = await s.handlers['share:apply']({}, 'mp');
    assert.strictEqual(r.failed, 1);
    assert.ok(fs.existsSync(path.join(s.root, 'mods', 'sodium-old.jar')), 'el viejo sigue');
    assert.strictEqual(s.entry().shareRev, 1, 'se puede reintentar');
    assert.deepStrictEqual(s.entry().shareFiles.map((x) => x.f), ['sodium-old.jar']);
  }

  // 2) Mismo nombre de archivo en las dos versiones: queda instalado el nuevo.
  {
    const neu = Buffer.from('nuevo');
    const s = setup({ versions: { newv0001: V('newv0001', MOD, 'sodium.jar', neu) }, blobs: { 'sodium.jar': neu }, pack, rev: 2, files: { 'sodium.jar': old }, entryFiles: [{ ...prev[0], f: 'sodium.jar' }] });
    const r = await s.handlers['share:apply']({}, 'mp');
    assert.strictEqual(r.failed, 0);
    assert.strictEqual(fs.readFileSync(path.join(s.root, 'mods', 'sodium.jar'), 'utf8'), 'nuevo');
    assert.strictEqual(s.entry().shareRev, 2);
  }

  // 3) Reemplazo con otro nombre y luego «Deshacer»: vuelve el viejo, se va el nuevo y la revisión anterior.
  {
    const neu = Buffer.from('nuevo');
    const s = setup({ versions: { newv0001: V('newv0001', MOD, 'sodium-new.jar', neu) }, blobs: { 'sodium-new.jar': neu }, pack, rev: 2, files: { 'sodium-old.jar': old }, entryFiles: prev });
    await s.handlers['share:apply']({}, 'mp');
    assert.deepStrictEqual(fs.readdirSync(path.join(s.root, 'mods')), ['sodium-new.jar']);
    const u = reparar.undoLast(s.root);
    assert.deepStrictEqual(fs.readdirSync(path.join(s.root, 'mods')), ['sodium-old.jar']);
    assert.strictEqual(u.meta.share.shareRev, 1);
    assert.deepStrictEqual(u.meta.share.shareFiles.map((x) => x.f), ['sodium-old.jar']);
  }
  const instancias = fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', 'ipc-instancias.js'), 'utf8');
  assert.ok(instancias.includes('const sh = r.meta && r.meta.share;'), 'Deshacer restaura el perfil compartido');
  console.log('compartir-aplicar.test OK');
})().catch((e) => { console.error(e); process.exit(1); });
