'use strict';
/*
 * ¿Esta dirección es de una red privada, local o reservada? Sirve para no hacer ping desde el PC del jugador
 * a equipos de su propia red con una lista que venga de internet (servidores recomendados).
 */
const net = require('net');

function ipv4Privada(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}
function ipv6Privada(ip) {
  const t = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (t === '::' || t === '::1') return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (mapped) return ipv4Privada(mapped[1]);
  const first = parseInt(t.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}
// Dirección IP o nombre: true si es privada, local o reservada (o no se entiende).
function esPrivada(host) {
  const h = String(host || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h) return true;
  if (net.isIPv4(h)) return ipv4Privada(h);
  if (net.isIPv6(h)) return ipv6Privada(h);
  return h === 'localhost' || /\.(localhost|local|lan|internal|home|corp|intranet)$/.test(h) || !h.includes('.');
}

module.exports = { esPrivada };
