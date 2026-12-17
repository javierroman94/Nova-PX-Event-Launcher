'use strict';
const { sanitizeServers } = require('./remote');

// El catálogo remoto solo etiqueta direcciones ya autorizadas en la lista firmada.
function markOfficial(list, catalog) {
  const official = new Set(catalog?.schemaVersion === 1 ? sanitizeServers(catalog.servers).map(x => x.address) : []);
  return list.map((x, i) => ({ i, name: x.name, address: x.address, description: x.description || '', mc: x.mc || '', official: official.has(x.address) }));
}
let cached = null;
let expires = 0;
let pending = null;
async function getCatalog(base, fetcher = fetch) {
  if (!base) return null;
  if (Date.now() < expires) return cached;
  if (pending) return pending;
  pending = (async () => {
    try {
      const response = await fetcher(base + '/api/v1/servers', { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(3000) });
      if (!response.ok || !response.body) return null;
      const reader = response.body.getReader();
      let size = 0;
      const chunks = [];
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 16384) return null;
          chunks.push(Buffer.from(value));
        }
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } finally { await reader.cancel().catch(() => {}); }
    } catch { return null; }
  })();
  try { cached = await pending; expires = Date.now() + 60000; return cached; }
  finally { pending = null; }
}
module.exports = { markOfficial, getCatalog };
