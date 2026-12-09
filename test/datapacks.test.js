'use strict';
// Datapacks por mundo: van en saves/<mundo>/datapacks y se buscan en Modrinth con su propio filtro.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const content = require('../lib/content');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

assert.ok(content.TYPES.datapack.perWorld);
assert.deepStrictEqual(content.INSTANCE_TYPES, ['mod', 'shader', 'resourcepack'], 'los datapacks no se listan en la carpeta de la instancia');

(async () => {
  // Búsqueda: proyecto de tipo datapack y categoría datapack, sin loader de mods.
  let url = '';
  await content.searchContent(async (u) => { url = decodeURIComponent(u); return { hits: [] }; }, { type: 'datapack', mc: '1.21.1', loader: 'fabric', query: 'trees' });
  assert.ok(url.includes('"project_type:datapack"') && url.includes('"categories:datapack"') && url.includes('"versions:1.21.1"'), url);
  assert.ok(!url.includes('categories:fabric'));

  // Instalación dentro del mundo, pidiendo solo la versión datapack.
  const world = fs.mkdtempSync(path.join(os.tmpdir(), 'npx-dp-'));
  const data = Buffer.from('PK datapack');
  const sha1 = require('crypto').createHash('sha1').update(data).digest('hex');
  const asked = [];
  const r = await content.installFromModrinth({
    request: async (u) => { asked.push(decodeURIComponent(u)); return [{ files: [{ primary: true, filename: 'arboles.zip', url: 'https://cdn.modrinth.com/data/x/arboles.zip', hashes: { sha1 } }], dependencies: [{ dependency_type: 'required', project_id: 'otro' }] }]; },
    download: async () => data, root: world, type: 'datapack', projectId: 'abc', mc: '1.21.1', loader: 'fabric'
  });
  assert.deepStrictEqual(r.installed, ['arboles.zip']);
  assert.ok(fs.existsSync(path.join(world, 'datapacks', 'arboles.zip')));
  assert.strictEqual(asked.length, 1, 'no sigue dependencias de mods');
  assert.ok(asked[0].includes('loaders=["datapack"]'), asked[0]);
  assert.deepStrictEqual(content.listContent(world, 'datapack').map((x) => x.file), ['arboles.zip']);
  assert.strictEqual(content.safeFileName('../x.zip', 'datapack'), null);
  fs.rmSync(world, { recursive: true, force: true });

  // main.js: el mundo tiene que existir en la instancia y quedar dentro de saves.
  const main = read('main.js');
  assert.ok(main.includes("if (!name || name.startsWith('.') || name !== path.basename(name)"), 'solo nombres simples');
  assert.ok(main.includes("if (!st || !st.isDirectory()) throw new Error('Elige un mundo de esta instancia.');"), 'el mundo tiene que existir');
  assert.ok(read('renderer/app/04-modpacks.js').includes('if (seq !== dpSeq) return;'), 'descarta respuestas de otro mundo');
  assert.ok(main.includes("if (path.dirname(dir) !== saves) throw new Error('Ese mundo no es válido.');"));
  assert.ok(main.includes("ipcMain.handle('instance:datapacks', (_e, p = {}) => {"));
  assert.ok(main.includes('for (const type of content.INSTANCE_TYPES) {'));
  assert.ok(read('preload.js').includes("instanceDatapacks: (p) => ipcRenderer.invoke('instance:datapacks', p),"));
  const html = read('renderer/index.html');
  assert.ok(html.includes('data-dt="datapack"') && html.includes('data-add-type="datapack"') && html.includes('id="mp-add-world"'));
  console.log('datapacks.test OK');
})().catch((e) => { console.error(e); process.exit(1); });
