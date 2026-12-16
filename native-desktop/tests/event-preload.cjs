'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../ui/app.js'),'utf8');
const start=source.indexOf('// Event snapshot:');
const end=source.indexOf('// Favorites remain local;',start);
assert(start>=0&&end>start);
const stamp='2026-11-30T02:44:17.605Z';
const event=['Fixture','Public','2026-11-28','ended','1.21.1','fabric','inactivo','protegido',stamp];
const plan=['local',stamp,'1','inactive','false','true','true','true','0','1.21.1','fabric','0.20.1','21'];
const fixture=[event,plan];
const elems=new Map();const calls=[];
function element(tag='div'){
  return {tag,hidden:false,disabled:false,children:[],textContent:'',dataset:{},events:{},setAttribute(){},addEventListener(k,f){this.events[k]=f},
    append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes;this.textContent=''},
    get childElementCount(){return this.children.length}};
}
function get(id){if(!elems.has(id))elems.set(id,element());return elems.get(id);}
function recursiveText(el){return el.textContent+el.children.map(recursiveText).join(' ');}
const buttons=['current','history','team','news'].map(view=>{const e=element('button');e.dataset.eventView=view;return e;});
const document={getElementById:get,createElement:element,querySelectorAll:()=>buttons};
let handler=async(command,args)=>command==='event_preload_bundle'?fixture:command==='event_snapshot'?[['Historic','date','text']]:[];
const ctx=vm.createContext({document,invoke:(...args)=>{calls.push(args);return handler(...args);}});
vm.runInContext(source.slice(start,end),ctx);
const evaluate=code=>vm.runInContext(code,ctx);
const checks=[
  [event,[...plan.slice(0,1),'2000-01-01T00:00:00.000Z',...plan.slice(2)]],
  [event,[...plan.slice(0,3),'review',...plan.slice(4)]],
  [event,[...plan.slice(0,10),'https://private.invalid',...plan.slice(11)]],
  [event,[...plan,'extra-secret']],
  [event,[...plan.slice(0,8),'999',...plan.slice(9)]],
  [event,[...plan.slice(0,12),'999']]
];
(async()=>{
 await evaluate('eventsReady');
 assert.equal(calls[0][0],'event_preload_bundle');
 assert.equal(calls.length,1);
 assert.equal(get('event-preload').hidden,false);
 assert.match(recursiveText(get('event-preload')),/inactivo o finalizado/);
 assert.match(recursiveText(get('event-preload')),/Protegido: sí/);
 assert.match(recursiveText(get('event-preload')),/no lo ejecuta/);
 assert.match(recursiveText(get('event-preload')),/No descarga, instala ni inicia el juego/);
 for(const invalid of checks)assert.equal(evaluate('decodePreloadBundle('+JSON.stringify(invalid)+')'),null);
 // A slow current snapshot must never overwrite a newer history selection.
 let release;handler=async(command)=>command==='event_preload_bundle'?new Promise(resolve=>release=resolve):[['Historic','date','text']];
 const current=evaluate("loadEventSnapshot('current')");
 await evaluate("loadEventSnapshot('history')");
 release(fixture);await current;
 assert(get('event-preload').hidden);assert.match(recursiveText(get('events-content')),/Historic/);
 // Invalid bundle fails closed instead of displaying old review.
 handler=async()=>checks[0];await evaluate("loadEventSnapshot('current')");
 assert(get('event-preload').hidden);assert.equal(get('events-content').childElementCount,0);
 assert.match(get('events-status').textContent,/firma inválida/);
 // A valid remote bundle updates the reviewed stamp and source together.
 const remote=[event,[...plan.slice(0,0),'remote',...plan.slice(1)]];
 handler=async()=>remote;await evaluate("loadEventSnapshot('current')");
 assert(!get('event-preload').hidden);assert.match(get('events-status').textContent,/copia remota/);
 assert(calls.every(([name])=>['event_preload_bundle','event_snapshot'].includes(name)));
 console.log('NOVA_EVENT_PRELOAD PASS: atomic snapshot, blocked review, race, invalid payload, no download');
})().catch(e=>{console.error(e);process.exitCode=1;});
