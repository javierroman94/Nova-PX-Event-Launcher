'use strict';
/*
 * Límite de velocidad de descarga (como Epic o Steam): un solo «cubo de fichas» compartido por todas las
 * descargas del launcher a la vez, así el total no pasa del límite aunque bajen 4 mods en paralelo.
 * limitMBps() devuelve el límite en MB/s (0 = sin límite) y se lee en cada trozo: cambiarlo en Ajustes vale al instante.
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function crearLimitador(limitMBps, { now = () => Date.now(), sleep = wait } = {}) {
  let fichas = 0;
  let ultimo = now();
  let cola = Promise.resolve();
  // Espera hasta poder pasar `bytes`. Los pedidos se atienden en orden.
  function tomar(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    const paso = cola.then(async () => {
      const mbps = Number(limitMBps()) || 0;
      if (mbps <= 0 || !n) { ultimo = now(); fichas = 0; return; }
      const porMs = (mbps * 1024 * 1024) / 1000;
      const t = now();
      fichas = Math.min(porMs * 1000, fichas + (t - ultimo) * porMs); // como mucho 1 s acumulado
      ultimo = t;
      fichas -= n;
      if (fichas < 0) {
        const ms = Math.ceil(-fichas / porMs);
        await sleep(ms);
        ultimo = now();
        fichas = 0;
      }
    });
    cola = paso.catch(() => {});
    return paso;
  }
  return { tomar };
}

// Lee el cuerpo de una respuesta respetando el límite. max: bytes como máximo (error si se pasa).
async function leerConLimite(res, limitador, { max = Infinity, onChunk } = {}) {
  const chunks = [];
  let got = 0;
  for await (const chunk of res.body) {
    const c = Buffer.from(chunk);
    got += c.length;
    if (got > max) throw new Error('El archivo a descargar es demasiado grande.');
    await limitador.tomar(c.length);
    chunks.push(c);
    if (onChunk) onChunk(got);
  }
  return Buffer.concat(chunks);
}

module.exports = { crearLimitador, leerConLimite };
