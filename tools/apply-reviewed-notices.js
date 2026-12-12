'use strict';
// Apply only exact, explicitly reviewed upstream evidence to the review draft.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
function apply(report,upstream,reviewed){
  const accepted=[];
  for(const pin of reviewed){
    const key=pin.name+'@'+pin.version;
    if(!report.missing.includes(key))continue;
    const section=report.sections.find(s=>s.name===pin.name&&s.version===pin.version);
    if(!section||!section.license?.split(/\s+OR\s+/).includes(pin.license))continue;
    const url='https://raw.githubusercontent.com/'+pin.repo+'/'+pin.revision+'/'+pin.file;
    const item=upstream.find(s=>s.name===pin.name&&s.version===pin.version&&s.repo?.toLowerCase()===pin.repo.toLowerCase()&&s.revision===pin.revision);
    const file=item?.files.find(f=>f.url===url&&f.path===pin.file&&f.sha256===pin.sha256&&typeof f.text==='string'&&f.text.trim()&&crypto.createHash('sha256').update(f.text,'utf8').digest('hex')===pin.sha256);
    if(!file)continue;
    section.notices.push({file:url+' (reviewed '+pin.license+'; SHA-256 '+pin.sha256+')',text:file.text});
    report.missing=report.missing.filter(k=>k!==key);
    accepted.push(key);
  }
  return accepted;
}
if(require.main===module){
  const dir=process.argv[2];
  if(!dir||process.argv.length!==3)throw new Error('Usage: apply-reviewed-notices.js REPORT_DIRECTORY');
  const reviewed=JSON.parse(fs.readFileSync(path.join(__dirname,'../native/reviewed-upstream-notices.json'),'utf8'));
  const upstream=JSON.parse(fs.readFileSync(path.join(dir,'upstream-notices.json'),'utf8'));
  for(const name of ['rust-native-notices.json','rust-desktop-notices.json']){
    const file=path.join(dir,name);
    const report=JSON.parse(fs.readFileSync(file,'utf8'));
    const accepted=apply(report,upstream,reviewed);
    fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
    console.log('NOVA_REVIEWED_NOTICES '+name+' accepted='+accepted.length+' unresolved='+report.missing.length);
    for(const key of accepted)console.log('NOVA_REVIEWED_NOTICE '+key);
  }
}
module.exports={apply};
