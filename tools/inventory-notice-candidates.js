'use strict';
// Evidence only: inventory original files and license-bearing source headers.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
function inspect(root) {
  const base = fs.realpathSync(root);
  const stack = [base];
  const candidates = [];
  let visited = 0;
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
      if (++visited > 100000) throw new Error('Inventory limit exceeded');
      const file = path.join(dir,entry.name);
      if (entry.isDirectory() && !['node_modules','.git','target'].includes(entry.name)) stack.push(file);
      if (!entry.isFile()) continue;
      const size = fs.statSync(file).size;
      if (!size || size > 1024 * 1024) continue;
      if (!/^(?:licen[cs]e|copying|notice|copyright|unlicense|readme|authors|legal)/i.test(entry.name) && !/\.(?:rs|js|ts|c|h|md|txt)$/i.test(entry.name)) continue;
      const data = fs.readFileSync(file);
      const body = data.toString('utf8');
      if (!/copyright|permission is hereby granted|redistribution and use|mozilla public license|apache license|spdx-license-identifier|licensed under/i.test(body)) continue;
      candidates.push({path:path.relative(base,file).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(data).digest('hex'),text:body});
    }
  }
  return candidates.sort((a,b)=>a.path.localeCompare(b.path));
}
function collect(root, metadataFiles) {
  const results=[];
  const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));
  for (const name of ['assert-plus','checksum','lazy-val','tr46']) {
    const key='node_modules/'+name;
    results.push({name,version:lock.packages[key].version,source:lock.packages[key].resolved,integrity:lock.packages[key].integrity,candidates:inspect(path.join(root,key))});
  }
  const seen=new Set();
  for (const file of metadataFiles) {
    const meta=JSON.parse(fs.readFileSync(file,'utf8'));
    const missing=require('./collect-rust-notices').collect(meta).missing;
    for (const pkg of meta.packages) {
      if (!missing.includes(pkg.name+'@'+pkg.version)||seen.has(pkg.id)) continue;
      seen.add(pkg.id);
      results.push({name:pkg.name,version:pkg.version,source:pkg.source,candidates:inspect(path.dirname(pkg.manifest_path))});
    }
  }
  return results;
}
if(require.main===module){
  if(process.argv.length!==4) throw new Error('Expected native and desktop metadata paths');
  const result=collect(path.resolve(__dirname,'..'),process.argv.slice(2));
  for(const entry of result) console.error('NOVA_NOTICE_CANDIDATES '+entry.name+'@'+entry.version+' files='+entry.candidates.length);
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
}
module.exports={inspect};
