'use strict';
// El panel blanco del banner solo va en el inicio de sesión a ventana completa; en Cuenta (ya con sesión) no se muestra.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'workspace.css'), 'utf8');
assert.match(css, /body:not\(\.auth-gate\) #page-account \.login-art \{ display: none; \}/);
assert.match(css, /body\.auth-gate #page-account \.login-art \.login-logo \{ display: none; \}/);
console.log('cuenta-login: ok');
