'use strict';
const assert = require('assert');
const r = require('../lib/remote');

const empty = r.sanitize(null);
assert.strictEqual(empty.features.nonPremium, true);
assert.strictEqual(empty.maintenance.enabled, false);

const c = r.sanitize({
  brand: { name: ' Nova PX ', subtitle: 'x'.repeat(200) },
  theme: { preset: 'hack', accent: 'red', season: 'navidad' },
  announcement: { enabled: true, level: 'bad', text: 'Hola', url: 'javascript:alert(1)' },
  links: { discord: 'https://discord.gg/abc', x: 'http://x.com', youtube: '"><script>' },
  defaults: { ramGb: 99 }, minVersion: '1.0', features: { nonPremium: false }
});
assert.strictEqual(c.brand.name, 'Nova PX');
assert.strictEqual(c.brand.subtitle.length, 60);
assert.strictEqual(c.theme.preset, '');
assert.strictEqual(c.theme.accent, '');
assert.strictEqual(c.theme.season, 'navidad');
assert.strictEqual(c.announcement.level, 'info');
assert.strictEqual(c.announcement.url, '');
assert.strictEqual(c.links.discord, 'https://discord.gg/abc');
assert.strictEqual(c.links.x, '');
assert.strictEqual(c.links.youtube, '');
assert.strictEqual(c.defaults.ramGb, 0);
assert.strictEqual(c.minVersion, '');
assert.strictEqual(c.features.nonPremium, false);
assert.strictEqual(r.sanitize({ theme: { accent: '#AABBCC' }, defaults: { ramGb: 6 } }).theme.accent, '#aabbcc');
assert.strictEqual(r.sanitize({ defaults: { ramGb: 6 } }).defaults.ramGb, 6);

assert.ok(r.versionLt('1.0.9', '1.0.10'));
assert.ok(!r.versionLt('1.2.0', '1.1.9'));
assert.ok(!r.versionLt('1.0.40', '1.0.40'));

const m = r.sanitize({ maintenance: { enabled: true, text: 'Vuelvo luego' }, minVersion: '1.0.50' });
assert.ok(/ya no se puede/.test(r.blockReason(m, '1.0.40')));
assert.strictEqual(r.blockReason(r.sanitize({ maintenance: { enabled: true, text: 'Vuelvo luego' } }), '1.0.40'), 'Vuelvo luego');
assert.strictEqual(r.blockReason(r.sanitize({ maintenance: { enabled: true } }), '1.0.40', { admin: true }), '');
assert.strictEqual(r.blockReason(empty, '1.0.40'), '');

const rec = r.sanitizeRecommended([{ id: 'Fabulously-Optimized', note: 'ok' }, { id: 'fabulously-optimized' }, { id: '../x' }, { id: 'a' }, null]);
assert.deepStrictEqual(rec.map((x) => x.id), ['fabulously-optimized']);
console.log('remote.test OK');

// Secciones ocultas desde el panel: solo las de la lista, sin repetir, y nunca Inicio, Ajustes ni Admin.
{
  const r = require('../lib/remote');
  assert.deepStrictEqual(r.sanitize({}).features.hide, ['pexy'], 'sin lista publicada, Pexy queda oculto');
  assert.deepStrictEqual(r.sanitize({ features: { hide: [] } }).features.hide, [], 'el dueño puede volver a mostrar Pexy');
  assert.deepStrictEqual(r.sanitize({ features: { hide: 'modpacks' } }).features.hide, []);
  const h = r.sanitize({ features: { hide: ['pexy', 'home', 'settings', 'admin', 'modpacks', 'modpacks', 7, null, '<b>'] } }).features.hide;
  assert.deepStrictEqual(h, ['modpacks', 'pexy']);
  for (const k of ['home', 'settings', 'admin']) assert.ok(!r.HIDEABLE_SECTIONS.includes(k), k + ' no se puede ocultar');
  // El launcher (renderer/remote.js) y el panel (renderer/admin-ext.js) usan la misma lista.
  const fs = require('fs'); const path = require('path');
  const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const list = JSON.stringify(r.HIDEABLE_SECTIONS).replace(/"/g, "'").replace(/,/g, ', ');
  assert.ok(rd('renderer/remote.js').includes('const SECCIONES = ' + list), 'renderer/remote.js usa otra lista');
  const labels = rd('renderer/admin-ext.js').match(/const SECTION_LABELS = \{([^}]*)\}/)[1];
  assert.deepStrictEqual(labels.match(/(\w+):/g).map((x) => x.slice(0, -1)), r.HIDEABLE_SECTIONS, 'el panel usa otra lista');
}

// Solo el dueño cambia las secciones visibles; otro rol puede publicar lo demás si no las toca.
{
  const r = require('../lib/remote');
  const cfg = (hide, name) => r.sanitize({ brand: { name: name || 'Nova' }, features: { hide } });
  assert.deepStrictEqual(r.hideForRole(true, ['skins'], cfg(['modpacks'])).features.hide, ['modpacks'], 'el dueño cambia lo que quiera');
  assert.strictEqual(r.hideForRole(false, ['modpacks'], cfg(['modpacks'], 'Otro')).brand.name, 'Otro', 'un admin publica otros cambios si no toca las secciones');
  assert.throws(() => r.hideForRole(false, [], cfg(['modpacks'])), /Solo el dueño/);
  assert.throws(() => r.hideForRole(false, ['modpacks'], cfg([])), /Solo el dueño/);
  const restored = r.hideForRole(false, ['pexy'], cfg(['modpacks'], 'Vieja'), { keep: true });
  assert.deepStrictEqual(restored.features.hide, ['pexy'], 'al restaurar se conservan las secciones publicadas');
  assert.strictEqual(restored.brand.name, 'Vieja');
  // Los dos caminos de publicación de data/launcher.json pasan por la regla.
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'main', 'ipc-admin.js'), 'utf8');
  assert.ok(/'admin:saveLauncher'[\s\S]{0,200}ownerOnlyHide\(/.test(src), 'publicar la configuración debe pasar por ownerOnlyHide');
  assert.ok(/if \(name === 'launcher'\) clean = await ownerOnlyHide\(r, clean, \{ keep: true \}\)/.test(src), 'restaurar la configuración debe conservar las secciones');
  assert.ok(!/putJson\('data\/launcher\.json'[\s\S]{0,40}raw/.test(src));
}

