'use strict';
// Fetch original license files at the exact published upstream revision.
// Evidence only: a reviewer must confirm scope and copyright before clearing gaps.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const reviewed = require('../native/reviewed-upstream-notices.json');
const names = ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT','LICENSE-MIT.md','LICENSE-APACHE','LICENSE-ZLIB','COPYING','COPYRIGHT','NOTICE'];
function githubRepo(value) {
  const url = typeof value === 'string' ? value : value?.url;
  const match = url?.match(/^(?:git\+)?https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?\/?$/);
  return match && !match.slice(1).some(v => v === '.' || v === '..') ? match.slice(1).join('/') : null;
}
async function get(url) {
  const response = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(15000)});
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('HTTP '+response.status);
  const reader=response.body.getReader();
  const parts=[];let bytes=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.length;
      if(bytes>2*1024*1024)throw new Error('Response too large');
      parts.push(Buffer.from(value));
    }
  } finally {await reader.cancel();}
  return Buffer.concat(parts);
}
const cache=new Map();
async function recover(repo,sha,subdir) {
  if (!repo || !/^[a-f0-9]{40}$/i.test(sha||'')) return [];
  const segments=(subdir||'').split('/').filter(Boolean);
  if(segments.length>12||segments.some(p=>! /^[a-zA-Z0-9_.-]+$/.test(p)||p==='.'||p==='..'))return [];
  const result=[];
  for(let n=segments.length;n>=0;n--){
    const prefix=segments.slice(0,n).join('/');
    const files=await Promise.all(names.map(async name=>{
      const relative=[prefix,name].filter(Boolean).join('/');
      const url='https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+relative;
      if(!cache.has(url))cache.set(url,get(url).catch(()=>null));
      const data=await cache.get(url);
      return data?.length ? {url,path:relative,sha256:crypto.createHash('sha256').update(data).digest('hex'),text:data.toString('utf8')} : null;
    }));
    result.push(...files.filter(Boolean));
  }
  return result;
}
async function main(){
  const root=path.resolve(__dirname,'..');
  const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));
  const results=[];
  for(const name of ['checksum','lazy-val','tr46']){
    const entry=lock.packages['node_modules/'+name];
    if(!entry || entry.resolved?.startsWith('file:'))continue;
    const item={name,version:entry.version,files:[]};
    try{
      const data=await get('https://registry.npmjs.org/'+name+'/'+entry.version);
      const meta=JSON.parse(data.toString('utf8'));
      if(meta.version!==entry.version||meta.dist?.integrity!==entry.integrity)throw new Error('Registry integrity metadata mismatch');
      item.repo=githubRepo(meta.repository);item.revision=meta.gitHead;
      item.files=await recover(item.repo,item.revision,meta.repository?.directory);
    }catch(error){item.error=error.message;}
    results.push(item);
  }
  const seen=new Set();
  for(const filename of process.argv.slice(2)){
    const meta=JSON.parse(fs.readFileSync(filename,'utf8'));
    const missing=require('./collect-rust-notices').collect(meta).missing;
    for(const pkg of meta.packages){
      if(!missing.includes(pkg.name+'@'+pkg.version)||seen.has(pkg.id))continue;
      seen.add(pkg.id);
      const item={name:pkg.name,version:pkg.version,license:pkg.license,files:[]};
      try{
        const vcs=JSON.parse(fs.readFileSync(path.join(path.dirname(pkg.manifest_path),'.cargo_vcs_info.json'),'utf8'));
        if(vcs.git?.dirty)throw new Error('Dirty upstream revision');
        item.revision=vcs.git?.sha1;
        const pin=reviewed.find(entry=>entry.name===pkg.name&&entry.version===pkg.version&&entry.revision===item.revision);
        item.repo=githubRepo(pkg.repository) || pin?.repo;
        item.files=await recover(item.repo,item.revision,vcs.path_in_vcs);
      }catch(error){item.error=error.message;}
      results.push(item);
    }
  }
  for(const item of results)console.error('NOVA_UPSTREAM_NOTICE '+item.name+'@'+item.version+' files='+item.files.length);
  process.stdout.write(JSON.stringify(results,null,2)+'\n');
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={githubRepo};
