'use strict';
// Report resolved platform reachability without claiming binary inclusion or clearance.
const fs=require('node:fs');
const targets=['x86_64-pc-windows-msvc','x86_64-unknown-linux-gnu','aarch64-apple-darwin'];
const relevant=n=>/^(objc2(?:-|$)|block2$|dispatch2$|ndk(?:-|$))/.test(n);
function inspect(meta){
  const ids=new Set(meta.resolve?.nodes?.map(n=>n.id)||[]);
  if(!ids.size)throw new Error('Missing filtered Cargo resolution');
  return meta.packages.filter(p=>ids.has(p.id)&&relevant(p.name)).map(p=>({name:p.name,version:p.version,license:p.license,source:p.source})).sort((a,b)=>(a.name+'@'+a.version).localeCompare(b.name+'@'+b.version));
}
if(require.main===module){
  if(process.argv.length!==5)throw new Error('Expected three target metadata files');
  const report=targets.map((target,i)=>({target,dependencies:inspect(JSON.parse(fs.readFileSync(process.argv[i+2],'utf8')))}));
  for(const r of report)console.error('NOVA_SDK_SCOPE '+r.target+' objc='+r.dependencies.filter(p=>!p.name.startsWith('ndk')).length+' ndk='+r.dependencies.filter(p=>p.name.startsWith('ndk')).length);
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
module.exports={inspect};
