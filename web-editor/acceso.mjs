// Editor de la web: solo entra quien pasó por Cloudflare Access con el correo del dueño.
// Se comprueba la firma del token de Access (Cf-Access-Jwt-Assertion), su audiencia, su emisor, que no
// haya vencido y el correo. Si falta cualquier ajuste (ACCESS_TEAM, ACCESS_AUD, EDITOR_EMAIL), nadie entra.

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

let certs = { team: '', at: 0, keys: [] };
export function _reiniciarCache() { certs = { team: '', at: 0, keys: [] }; }

async function llaves(team, fetchImpl, now) {
  if (certs.team === team && now - certs.at < 10 * 60 * 1000 && certs.keys.length) return certs.keys;
  const r = await fetchImpl(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('No se pudieron leer las llaves de Access.');
  const data = await r.json();
  certs = { team, at: now, keys: Array.isArray(data.keys) ? data.keys : [] };
  return certs.keys;
}

export async function verificarAcceso(request, env, { fetchImpl = fetch, now = Date.now() } = {}) {
  const team = String(env.ACCESS_TEAM || '').trim();
  const aud = String(env.ACCESS_AUD || '').trim();
  const correo = String(env.EDITOR_EMAIL || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{1,63}$/.test(team) || !aud || !correo) return null;
  const token = request.headers.get('Cf-Access-Jwt-Assertion') || '';
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    const cab = json(partes[0]);
    const datos = json(partes[1]);
    if (cab.alg !== 'RS256' || !cab.kid) return null;
    const jwk = (await llaves(team, fetchImpl, now)).find((k) => k.kid === cab.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(partes[2]), new TextEncoder().encode(`${partes[0]}.${partes[1]}`));
    if (!ok) return null;
    const auds = Array.isArray(datos.aud) ? datos.aud : [datos.aud];
    if (!auds.includes(aud)) return null;
    if (datos.iss !== `https://${team}.cloudflareaccess.com`) return null;
    if (!Number.isFinite(datos.exp) || datos.exp * 1000 < now) return null;
    if (String(datos.email || '').toLowerCase() !== correo) return null;
    return correo;
  } catch {
    return null;
  }
}
