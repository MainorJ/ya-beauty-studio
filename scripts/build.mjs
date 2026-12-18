import {mkdir,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
// Precreate route output folders sequentially for Windows virtual filesystems.
if(process.platform==='win32'){
 const folders=['_not-found','_global-error','index','manifest.webmanifest'];
 async function walk(dir,relative=''){
  const items=await readdir(dir,{withFileTypes:true});
  if(items.some(i=>i.isFile()&&/^(page|route)\.[tj]sx?$/.test(i.name)))folders.push(relative);
  for(const item of items)if(item.isDirectory())await walk(path.join(dir,item.name),relative?`${relative}/${item.name}`:item.name);
 }
 await walk('src/app');
 for(const route of folders.filter(Boolean)){
  await mkdir(path.join('.next/server/app',route),{recursive:true});
  await mkdir(path.join('.next/server/app',`${route}.segments`,route),{recursive:true});
 }
}
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{stdio:'inherit',env:process.env});
child.on('error',e=>{console.error(e.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
