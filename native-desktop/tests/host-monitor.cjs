const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const app=fs.readFileSync(require('node:path').join(__dirname,'../ui/app.js'),'utf8');
const region=app.slice(app.indexOf('// Local administration;'),app.indexOf('async function smoke()'));
const elems=new Map();
function elem(id){if(!elems.has(id))elems.set(id,{checked:false,disabled:false,hidden:false,textContent:'',events:{},addEventListener(k,f){this.events[k]=f}});return elems.get(id)}
const buttons=['start','stop','restart'].map(action=>({...elem(action),dataset:{hostAction:action}}));
const document={hidden:false,getElementById:elem,querySelectorAll:()=>buttons,events:{},addEventListener(k,f){this.events[k]=f}};
let timerId=0;const timers=new Map();
let confirmed=false;
const window={events:{},addEventListener(k,f){this.events[k]=f},setTimeout(fn,ms){assert.equal(ms,10000);timers.set(++timerId,fn);return timerId},clearTimeout(id){timers.delete(id)},confirm(){return confirmed}};
const fixture=['fixture','true','123','','false','32 MiB','1.0 s','<b>literal</b>'];
let calls=[],handler=async()=>fixture;
const ctx=vm.createContext({document,window,invoke:(...args)=>{calls.push(args);return handler(...args)},console});
vm.runInContext(region,ctx);
const evalIn=(code)=>vm.runInContext(code,ctx);
async function tick(){assert.equal(timers.size,1);const [id,fn]=timers.entries().next().value;timers.delete(id);fn();await new Promise(setImmediate)}
(async()=>{
 assert.equal(elem('host-monitor').disabled,true); assert.equal(timers.size,0);assert.equal(calls.length,0);
 await evalIn('runHost()');assert.equal(calls.length,1);assert.equal(elem('host-monitor').disabled,false);assert.equal(timers.size,0);assert.match(elem('host-updated').textContent,/Última consulta confirmada/);
 assert.equal(elem('host-logs').textContent,'<b>literal</b>');
 elem('host-monitor').checked=true;elem('host-monitor').events.change();assert.equal(timers.size,1);
 await tick();assert.equal(calls.length,2);assert.equal(calls.at(-1)[0],'host_snapshot');assert.equal(timers.size,1);
 elem('host').hidden=true;window.events.hashchange();assert.equal(timers.size,0);assert.equal(evalIn('hostCanPoll()'),false);
 elem('host').hidden=false;window.events.hashchange();assert.equal(timers.size,1);
 document.hidden=true;document.events.visibilitychange();assert.equal(timers.size,0);
 document.hidden=false;document.events.visibilitychange();assert.equal(timers.size,1);
 let resolve;handler=()=>new Promise(r=>resolve=r);
 const [id,fn]=timers.entries().next().value;timers.delete(id);fn();
 assert.equal(timers.size,0);assert(buttons.every(b=>b.disabled));await evalIn('runHost("stop")');assert.equal(calls.length,3);
 resolve(fixture);await new Promise(setImmediate);assert.equal(timers.size,1);
 await evalIn('runHost("stop")');assert.equal(calls.length,3); // Cancelled confirmation.
 confirmed=true;handler=async()=>['fixture','false','','0','false','—','—',''];
 await evalIn('runHost("stop")');assert.equal(calls.at(-1)[0],'host_action');assert.equal(calls.at(-1)[1].confirmed,true);assert.equal(buttons[0].disabled,false);
 handler=async()=>{throw Error('fixture token never shown')};await tick();assert.equal(elem('host-monitor').checked,false);assert.equal(elem('host-monitor').disabled,true);assert.equal(timers.size,0);assert(buttons.every(b=>b.disabled));assert(!elem('host-result').textContent.includes('fixture token'));
 handler=async()=>['invalid'];await evalIn('runHost()');assert.equal(timers.size,0);assert(buttons.every(b=>b.disabled));
 console.log('NOVA_HOST_MONITOR PASS: opt-in, interval, visibility, overlap, confirmation, failure, invalid payload');
})().catch(e=>{console.error(e);process.exitCode=1})
