'use strict';

// Internal development-only bridge; never expose this function through IPC.
// The executable must be locally built and trusted before any real token is sent.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

function encodeAccess(session) {
  if (!session || session.mode !== 'premium' || typeof session.name !== 'string' ||
      !/^[A-Za-z0-9_]{3,16}$/.test(session.name) || typeof session.uuid !== 'string') {
    throw new Error('Cuenta premium requerida');
  }
  const uuid = session.uuid.replace(/-/g, '');
  const token = session.auth && session.auth.access_token;
  if (!/^[a-fA-F0-9]{32}$/.test(uuid) || /^0+$/.test(uuid) ||
      typeof token !== 'string' || !/^[!-~]{1,16384}$/.test(token)) {
    throw new Error('Sesión premium inválida');
  }
  return Buffer.from(JSON.stringify({ schema: 1, name: session.name, uuid, access_token: token }));
}

function verifyNativeAccess(session) {
  const root = path.resolve(__dirname, '..', 'native', 'target', 'release');
  const executable = path.join(root, process.platform === 'win32' ? 'nova-native.exe' : 'nova-native');
  // Explicit development opt-in; never call this with a downloaded binary.
  if (process.env.NOVA_NATIVE_DEV_PREFLIGHT !== '1') {
    return Promise.reject(new Error('Preflight nativo deshabilitado'));
  }
  try {
    if (!fs.lstatSync(executable).isFile() || fs.realpathSync(executable) !== path.join(fs.realpathSync(root), path.basename(executable))) {
      throw new Error('Binario inválido');
    }
  } catch {
    return Promise.reject(new Error('Binario local no disponible'));
  }
  let payload;
  try { payload = encodeAccess(session); } catch (error) { return Promise.reject(error); }
  return new Promise((resolve, reject) => {
    const env = {};
    for (const key of ['SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    let child;
    try {
      child = spawn(executable, ['verify-java-access-pipe'], {
        cwd: root, env, shell: false, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore']
      });
    } catch {
      payload.fill(0);
      reject(new Error('No se pudo iniciar preflight'));
      return;
    }
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Preflight agotó el plazo')); }, 75000);
    child.once('error', () => { clearTimeout(timeout); payload.fill(0); reject(new Error('Preflight no disponible')); });
    child.once('close', (code) => {
      clearTimeout(timeout);
      payload.fill(0);
      if (code === 0) resolve(true);
      else reject(new Error(code === 3 ? 'Acceso Java no autorizado' : 'Preflight no completado'));
    });
    child.stdin.on('error', () => { payload.fill(0); child.kill(); reject(new Error('Canal privado interrumpido')); });
    child.stdin.end(payload, () => payload.fill(0));
  });
}

module.exports = { encodeAccess, verifyNativeAccess };
