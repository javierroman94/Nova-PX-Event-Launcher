'use strict';
// Consola: las fichas «Avisos» y «Errores» muestran cuántos hay, y la cuenta no se desfasa al recortar el registro.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '06-consola-ajustes.js'), 'utf8').replace(/\r\n/g, '\n');
assert.match(js, /logTally\(line, 1\);\n {2}if \(logLines\.length > MAX_LOG_LINES\) logTally\(logLines\.shift\(\), -1\);/, 'al recortar se descuenta la línea que sale');
assert.match(js, /function logRender\(\) \{\n {2}logRecount\(\);/, 'al redibujar se recuenta todo (p. ej. al restaurar el registro)');
assert.match(js, /logLines\.length = 0;\n {2}logRecount\(\);/, 'Limpiar pone la cuenta a cero');

// Comportamiento de la cuenta con el mismo logLevel del launcher.
const start = js.indexOf('function logLevel(line)');
const body = js.slice(start, js.indexOf('\n}\n', start) + 3) + js.slice(js.indexOf('const logLevels'), js.indexOf('function logCount()'));
const run = new Function('logLines', `${body}; return { logLevels, logTally, logRecount };`);
const lines = ['[INFO] ok', '[WARN] lento', '[ERROR] falla', 'java.lang.Exception: x'];
const c = run(lines);
c.logRecount();
assert.deepStrictEqual({ ...c.logLevels }, { warn: 1, error: 2 });
c.logTally('[WARN] otro', 1);
c.logTally('[ERROR] falla', -1);
assert.deepStrictEqual({ ...c.logLevels }, { warn: 2, error: 1 });
console.log('consola-conteo: ok');
