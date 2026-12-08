/* Tapa los datos personales de un registro antes de copiarlo, guardarlo o mandarlo a soporte:
   el usuario de Windows/macOS/Linux en las rutas, direcciones IP, UUID de cuentas, correos y el nick.
   Los tokens ya los quita el proceso principal (lib/redact.js) antes de que el texto llegue aquí. */
(function (root) {
  const PATH_RES = [
    [/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"'<>|:]+/gi, '$1•••'],
    [/(\/Users\/)[^/\s"'<>|:]+/g, '$1•••'],
    [/(\/home\/)[^/\s"'<>|:]+/g, '$1•••']
  ];
  const IPV4 = /\b(?!127\.0\.0\.1\b)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
  const IPV6 = /\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi;
  const UUID = /\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi;
  const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function tapar(text, opts = {}) {
    let out = String(text == null ? '' : text);
    for (const [re, rep] of PATH_RES) out = out.replace(re, rep);
    out = out.replace(EMAIL, '•••@•••').replace(UUID, '•••uuid•••').replace(IPV4, '•.•.•.•').replace(IPV6, '•:•:•');
    const nick = String(opts.nick || '');
    if (/^[A-Za-z0-9_]{3,16}$/.test(nick)) out = out.replace(new RegExp(`\\b${escapeRe(nick)}\\b`, 'g'), 'Jugador');
    return out;
  }

  const api = { tapar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NovaPrivacidad = api;
}(typeof window !== 'undefined' ? window : globalThis));
