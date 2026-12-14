'use strict';

// Internal development-only bridge; never expose this function through IPC.
// The executable must be locally built and trusted before any real token is sent.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');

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

function trustedExecutable() {
  const root = path.resolve(__dirname, '..', 'native', 'target', 'release');
  const executable = path.join(root, process.platform === 'win32' ? 'nova-native.exe' : 'nova-native');
  try {
    if (!fs.lstatSync(executable).isFile() || fs.realpathSync(executable) !== path.join(fs.realpathSync(root), path.basename(executable))) {
      throw new Error('Binario inválido');
    }
  } catch {
    throw new Error('Binario local no disponible');
  }
  return { root, executable };
}

const horizonStages = new Map([
  ['platform', 'Plataforma no compatible'],
  ['horizon_zip', 'El ZIP no coincide con el Nightly fijado de Horizon (2026-11-22) o no se puede leer'],
  ['horizon_package', 'No se pudo verificar o extraer el paquete Horizon'],
  ['minecraft_paths', 'No se encontraron los archivos requeridos en la instalación de Minecraft 26.3'],
  ['minecraft_manifest', 'El manifiesto de Minecraft 26.3 no es compatible con el Horizon fijado. Selecciona la copia histórica verificada'],
  ['minecraft_client', 'No se pudo verificar el JAR del cliente de Minecraft 26.3'],
  ['minecraft_server', 'No se pudo verificar el JAR oficial del servidor de Minecraft 26.3'],
  ['workspace', 'No se pudo preparar un directorio privado separado de las entradas'],
  ['session_input', 'Nova Native no pudo validar el formato de la sesión'],
  ['session_authorization', 'Mojang no confirmó el acceso a Java Edition y el perfil de la cuenta'],
  ['jdk_catalog', 'No se pudo resolver un JDK 25 compatible'],
  ['jdk_install', 'No se pudo verificar o instalar el JDK 25'],
  ['jdk_probe', 'El JDK 25 no superó la prueba de arranque'],
  ['horizon_preparer', 'Falló la preparación de recursos de Horizon'],
  ['generated_output', 'Los recursos generados no superaron la validación de Horizon'],
  ['horizon_client_setup', 'No se pudo preparar la instancia privada del cliente Horizon'],
  ['horizon_client', 'Falló la ejecución del cliente Horizon'],
  ['preflight', 'Falló la comprobación previa de Horizon'],
  ['cache_busy', 'Ya se está comprobando o preparando esa caché de Horizon'],
  ['cancelled', 'Se canceló la operación de Horizon']
]);

function horizonFailure(code, diagnostic) {
  const exit = Number.isInteger(code) ? String(code) : 'sin código';
  // Accept a single fixed record from the trusted native executable. Do not
  // display arbitrary stderr, file names, or process/credential details.
  const record = /^NOVA_HORIZON_LAUNCH FAIL stage=([a-z_]+) kind=([A-Za-z]+)(?: child_exit=(none|-?\d{1,10}))?\r?\n?$/.exec(diagnostic);
  const message = record && horizonStages.get(record[1]);
  if (!message) return `Nova Native terminó sin un diagnóstico válido (salida ${exit}).`;
  const child = record[3] && record[3] !== 'none' ? `; proceso Horizon/JDK ${Number(record[3])}` : '';
  return `${message} (salida Nova Native ${exit}${child}).`;
}

const progressLabels = new Map([
  ['verify_inputs', 'Verificando el ZIP y los archivos oficiales'],
  ['authorize', 'Comprobando el acceso con Mojang'],
  ['cache_verify', 'Comprobando la integridad de la caché'],
  ['cache_hit', 'Reutilizando Horizon, JDK y recursos verificados'],
  ['cache_miss', 'Preparando por primera vez'],
  ['cache_rebuild', 'Reconstruyendo una caché incompatible o dañada'],
  ['extract_horizon', 'Extrayendo el cliente Horizon verificado'],
  ['resolve_jdk', 'Buscando un JDK 25 compatible'],
  ['install_jdk', 'Descargando y verificando el JDK 25'],
  ['verify_jdk', 'Probando Java y su compilador'],
  ['prepare_resources', 'Generando recursos y sonidos de Minecraft'],
  ['verify_resources', 'Validando los recursos generados'],
  ['resources_ready', 'Recursos preparados'],
  ['cache_seal', 'Sellando la generación verificada de la caché'],
  ['reauthorize', 'Confirmando el acceso justo antes de jugar'],
  ['client_start', 'Creando la instancia privada'],
  ['client_started', 'Proceso de Horizon iniciado']
]);

function progressRecord(line) {
  const match = /^NOVA_HORIZON_PROGRESS stage=([a-z_]+) ms=(\d{1,10})\r?$/.exec(line);
  const text = match && progressLabels.get(match[1]);
  return text ? { text, elapsedMs: Number(match[2]), stage: match[1] } : null;
}

function cacheKey(root, safeStorage) {
  if (!fs.lstatSync(root).isDirectory()) throw new Error('El directorio privado de Horizon no es válido.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Horizon necesita un almacén seguro para verificar la caché.');
  const file = path.join(root, 'cache-key.enc');
  try {
    const info = fs.lstatSync(file);
    if (!info.isFile() || info.size > 4096) throw new Error('Clave inválida');
    const hex = safeStorage.decryptString(fs.readFileSync(file));
    if (!/^[a-f0-9]{64}$/.test(hex)) throw new Error('Clave inválida');
    return Buffer.from(hex, 'hex');
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('No se pudo verificar la clave protegida de la caché.');
  }
  const key = randomBytes(32);
  try {
    const encrypted = safeStorage.encryptString(key.toString('hex'));
    fs.writeFileSync(file, encrypted, { flag: 'wx', mode: 0o600 });
    return key;
  } catch {
    key.fill(0);
    throw new Error('No se pudo guardar la clave protegida de la caché.');
  }
}

function callNative(session, args, timeoutMs, managed) {
  const { root, executable } = trustedExecutable();
  const payload = encodeAccess(session);
  return new Promise((resolve, reject) => {
    const horizon = Boolean(managed);
    const env = {};
    for (const key of ['SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    let child;
    try {
      child = spawn(executable, args, {
        cwd: root, env, shell: false, windowsHide: true, stdio: ['pipe', horizon ? 'pipe' : 'ignore', horizon ? 'pipe' : 'ignore']
      });
    } catch {
      payload.fill(0);
      reject(new Error('No se pudo iniciar Nova Native'));
      return;
    }
    let diagnostic = '';
    let oversized = false;
    let pipeFailed = false;
    let progressLine = '';
    let discardLine = false;
    child.stdout?.on('data', (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\n') {
          const progress = discardLine ? null : progressRecord(progressLine);
          if (progress) managed.onProgress(progress);
          progressLine = '';
          discardLine = false;
        } else if (!discardLine) {
          if (progressLine.length >= 256) discardLine = true;
          else progressLine += char;
        }
      }
    });
    child.stderr?.on('data', (chunk) => {
      if (oversized || diagnostic.length + chunk.length > 512) {
        oversized = true;
        diagnostic = '';
        return;
      }
      diagnostic += chunk.toString('utf8');
    });
    const cancel = () => child.stdin.end();
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Nova Native agotó el plazo')); }, timeoutMs);
    child.once('error', () => { clearTimeout(timeout); payload.fill(0); reject(new Error('Nova Native no disponible')); });
    child.once('close', (code) => {
      clearTimeout(timeout);
      managed?.signal.removeEventListener('abort', cancel);
      payload.fill(0);
      if (code === 0 && !pipeFailed) resolve(true);
      else if (code === 0) reject(new Error('Canal privado interrumpido (salida Nova Native 0).'));
      else if (horizon && code === 5) resolve(false);
      else if (horizon) reject(new Error(horizonFailure(code, diagnostic)));
      else reject(new Error(code === 3 ? 'Acceso Java no autorizado' : 'Nova Native no completó la operación'));
    });
    child.stdin.on('error', () => {
      payload.fill(0);
      pipeFailed = true;
      // A rejected preflight can exit before reading stdin. Wait for its
      // bounded diagnostic and exit code instead of killing it on EPIPE.
    });
    if (managed) {
      const frame = Buffer.alloc(36 + payload.length);
      managed.key.copy(frame);
      frame.writeUInt32BE(payload.length, 32);
      payload.copy(frame, 36);
      payload.fill(0);
      child.stdin.write(frame, () => frame.fill(0));
      managed.signal.addEventListener('abort', cancel, { once: true });
      if (managed.signal.aborted) cancel();
    } else {
      child.stdin.end(payload, () => payload.fill(0));
    }
  });
}

async function verifyNativeAccess(session) {
  if (process.env.NOVA_NATIVE_DEV_PREFLIGHT !== '1') throw new Error('Preflight nativo deshabilitado');
  return callNative(session, ['verify-java-access-pipe'], 75000);
}

async function launchHorizon(session, archive, minecraft, server, root, { safeStorage, signal, onProgress } = {}) {
  if (process.platform !== 'win32' || process.arch !== 'x64' || process.env.NOVA_NATIVE_DEV_HORIZON !== '1') {
    throw new Error('Horizon experimental deshabilitado');
  }
  if (![archive, minecraft, server, root].every(value => typeof value === 'string' && path.isAbsolute(value))) {
    throw new Error('Rutas locales inválidas');
  }
  const key = cacheKey(root, safeStorage);
  try {
    return await callNative(session, ['launch-horizon-managed', '--confirmo-uso-local-autorizado', archive, minecraft, server, root],
      9 * 60 * 60 * 1000, { key, signal, onProgress });
  } finally {
    key.fill(0);
  }
}

module.exports = { encodeAccess, verifyNativeAccess, launchHorizon, horizonFailure, progressRecord };
