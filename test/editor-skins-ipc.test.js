'use strict';

// Canales del editor de skins: solo aceptan un PNG de 64x64 y lo dejan como skin pendiente (aplicar o guardar).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

function png(w, h) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'npx-editor-'));
const handlers = {};
const ctx = {
  GAME_DIR: tmp, apiRequest: async () => ({}), app: { getPath: () => tmp }, cleanStr: (s) => String(s || ''), content: {}, crypto,
  dialog: { showSaveDialog: async () => ({ canceled: false, filePath: path.join(tmp, 'mi-skin') }) },
  downloadBuffer: async () => Buffer.alloc(0), fetchJson: async () => ({}), fs, ipcMain: { handle: (n, fn) => { handlers[n] = fn; } }, path,
  saveAccount: () => {}, send: () => {}, skinsApi: require('../lib/skins'), mainWindow: null, pendingSkin: null
};
require('../lib/main/ipc-skins')(ctx);

(async () => {
  const set = handlers['skins:editor:set'];
  const exp = handlers['skins:editor:export'];
  assert.ok(set && exp, 'faltan los canales del editor');

  // Cualquier cosa que no sea un PNG de 64x64 se rechaza y no toca la skin pendiente.
  for (const bad of [null, 'texto', new Uint8Array(0), new Uint8Array(300 * 1024), new Uint8Array(png(64, 32)), new Uint8Array(png(32, 32)), new Uint8Array([1, 2, 3])]) {
    await assert.rejects(Promise.resolve().then(() => set({}, bad)));
    assert.strictEqual(ctx.pendingSkin, null);
  }

  const good = new Uint8Array(png(64, 64));
  const r = await set({}, good);
  assert.ok(Buffer.isBuffer(ctx.pendingSkin) && ctx.pendingSkin.equals(Buffer.from(good)), 'la skin editada queda pendiente');
  assert.ok(r.dataUrl.startsWith('data:image/png;base64,'));

  // Exportar escribe un .png (agrega la extensión si falta) y solo donde el jugador eligió.
  assert.strictEqual(await exp({}, good), true);
  assert.ok(fs.readFileSync(path.join(tmp, 'mi-skin.png')).equals(Buffer.from(good)));
  await assert.rejects(Promise.resolve().then(() => exp({}, new Uint8Array(png(64, 32)))));

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('editor-skins-ipc: ok');
})().catch((e) => { console.error(e); process.exit(1); });
