import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const work=mkdtempSync(join(tmpdir(),'marchlands-atlas-'));
const engine=join(work,'terrain');
const run=(command,args,input)=>{
  const r=spawnSync(command,args,{cwd:root,input,maxBuffer:16*1024*1024});
  if(r.error)throw r.error;
  if(r.status!==0)throw new Error(`${command} exited with status ${r.status}\n${r.stderr.toString()}`);
  return r.stdout;
};
try {
  run('g++',['-std=c++17','-O3','-Wall','-Wextra','tools/terrain.cpp','-o',engine]);
  const image=run('go',['run','tools/jpeg.go'],run(engine,[]));
  const grid=run(engine,['grid']);
  writeFileSync(join(root,'assets/marchlands.jpg'),image);
  writeFileSync(join(root,'src/terrain-grid.mjs'),grid);
  console.log(`Atlas and walkability grid regenerated (${Math.round(image.length/1024)} KiB).`);
} finally { rmSync(work,{recursive:true,force:true}); }
