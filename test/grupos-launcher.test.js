'use strict';
// Chats de grupo en el launcher: valida en main y reutiliza el cuadro de chat.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const main = read('main.js');
assert.match(main, /const GROUP_ACTIONS = \['create', 'send', 'poll', 'add', 'kick', 'rename', 'leave'\];/);
assert.match(main, /if \(!\/\^\[0-9a-f\]\{16\}\$\/\.test\(String\(q\.id \|\| ''\)\)\) throw new Error\('Ese grupo ya no existe\.'\)/);
assert.match(main, /groups: Array\.isArray\(d\.groups\) \? d\.groups\.slice\(0, 20\) : \[\]/);
const chat = read('renderer', 'app', '09-ajustes-menu.js');
assert.match(chat, /if \(chatGroup\) await window\.api\.groupAction\('send', \{ id: chatGroup\.id, text \}\);/);
assert.match(chat, /if \(chatGroup && !mine\) b\.append\(el\('small', 'chat-from', m\.f\)\);/);
const am = read('renderer', 'app', '11-amigos.js');
assert.match(am, /function paintGroups\(r\)/);
assert.doesNotMatch(am.slice(am.indexOf('function paintGroups'), am.indexOf("$('fr-search')")), /innerHTML/);
assert.match(read('lib', 'main', 'ipc-amigos.js'), /evt\.t === 'gmsg'/);
console.log('grupos-launcher: ok');
