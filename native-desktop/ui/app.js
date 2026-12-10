/* global window, document */
'use strict';
const invoke = window.__TAURI__?.core?.invoke;
const version = document.getElementById('version');
const javaResult = document.getElementById('java-result');
const profile = document.getElementById('profile');
const profileResult = document.getElementById('profile-result');
document.getElementById('java-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    if (!invoke) throw new Error('native unavailable');
    const java = await invoke('java_required', { version: version.value.trim() });
    javaResult.textContent = java ? 'Java requerido: ' + java : 'Versión no reconocida.';
  } catch { javaResult.textContent = 'Núcleo nativo no disponible.'; }
});
profile.value = JSON.stringify({schema:1,name:'Nova PvP',minecraft:'1.21.11',loader:'fabric',mods:[]},null,2);
document.getElementById('validate').addEventListener('click', async () => {
  try {
    if (!invoke) throw new Error('native unavailable');
    const valid = await invoke('validate_profile', { json: profile.value });
    profileResult.textContent = valid ? 'Perfil válido. No se instalaron archivos.' : 'Perfil inválido.';
  } catch { profileResult.textContent = 'Núcleo nativo no disponible.'; }
});

async function smoke() {
  if (!invoke || !await invoke('smoke_enabled')) return;
  let passed = false;
  try {
    passed = await invoke('java_required', {version:'1.21.11'}) === 21
      && await invoke('java_required', {version:'invalid'}) === null
      && await invoke('validate_profile', {json:profile.value}) === true
      && await invoke('validate_profile', {json:'{}'}) === false;
  } finally {
    await invoke('smoke_result', {passed});
  }
}
smoke().catch(() => { profileResult.textContent = 'Error en comprobación de arranque.'; });
