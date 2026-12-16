'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname,'../ui/app.js'),'utf8');
const start = source.indexOf('// Native account center:');
const end = source.indexOf("const version = document.getElementById('version');",start);
assert(start >= 0 && end > start);
const region = source.slice(start,end);
const guest = ['1','guest','','','0','false','blocked'];
const active = ['1','active','Nova_Test','0123456789abcdef0123456789abcdef','120','true','blocked'];
const expired = ['1','expired',active[2],active[3],'0','false','blocked'];
const calls = [];
const elems = new Map();
function get(id){
  if(!elems.has(id)) elems.set(id,{textContent:'',hidden:false,disabled:false,events:{},addEventListener(k,f){this.events[k]=f}});
  return elems.get(id);
}
let consent = false;
let handler = async()=>guest;
const context = vm.createContext({
  document:{getElementById:get},
  window:{confirm:()=>consent},
  invoke:(...args)=>{calls.push(args);return handler(...args);}
});
vm.runInContext(region,context);
const evaluate = code=>vm.runInContext(code,context);
const tick = ()=>new Promise(setImmediate);
(async()=>{
  await tick();
  assert.equal(get('account-state').textContent,'Invitado');
  assert(get('account-login').disabled && get('account-restore').disabled && get('account-logout').disabled);
  assert.equal(calls.length,1);
  for(const action of ['login','restore','forget','unknown']) await evaluate('runAccount('+JSON.stringify(action)+')');
  assert.equal(calls.length,1);
  for(const bad of [
    ['1','guest','unexpected','','0','false','blocked'],
    ['1','guest','','','0','false','enabled'],
    ['1','active','<script>','0123456789abcdef0123456789abcdef','120','true','blocked'],
    ['1','active','Nova','00000000000000000000000000000000','120','true','blocked'],
    ['1','expired','Nova',active[3],'90','true','blocked'],
    [...active,'secret']
  ]) assert.equal(evaluate('decodeAccount('+JSON.stringify(bad)+')'),null);
  handler=async()=>active;await evaluate('runAccount()');
  assert.equal(get('account-state').textContent,'Perfil verificado');
  assert.equal(get('account-shortcut-name').textContent,'Nova_Test');
  assert(!get('account-logout').disabled && get('account-login').disabled);
  assert.equal(get('account-uuid').textContent,'UUID: '+active[3]);
  handler=async()=>expired;await evaluate('runAccount()');
  assert.equal(get('account-state').textContent,'Sesión caducada');
  const before=calls.length;
  await evaluate('runAccount("logout")');assert.equal(calls.length,before);
  consent=true;
  handler=async()=>{throw Error('private fixture token');};
  await evaluate('runAccount("logout")');
  assert(!get('account-logout').disabled && !get('account-result').textContent.includes('private fixture token'));
  handler=async()=>guest;await evaluate('runAccount()');
  assert(!get('account-logout').disabled && get('account-result').textContent.includes('sin confirmarse'));
  await evaluate('runAccount("logout")');
  assert.deepEqual(calls.at(-1)[0],'account_action');
  assert.equal(calls.at(-1)[1].request,'logout');assert.equal(calls.at(-1)[1].confirmed,true);
  assert(get('account-logout').disabled);
  handler=async()=>['bad'];await evaluate('runAccount()');
  assert.equal(get('account-state').textContent,'Estado no confirmado');
  assert(get('account-uuid').hidden && get('account-logout').disabled);
  console.log('NOVA_ACCOUNT_CENTER PASS: guest, policy, profile, expiry, confirmation, retry, redaction');
})().catch(error=>{console.error(error);process.exitCode=1;});
