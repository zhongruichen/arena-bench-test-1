import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const src=resolve(root,'src');
const mime={ '.jpg':'image/jpeg', '.svg':'image/svg+xml' };
const assetUrl=file=>{
  const type=mime[extname(file)];
  if(!type)throw new Error(`Unknown asset type for ${basename(file)}`);
  return `data:${type};base64,${readFileSync(file).toString('base64')}`;
};

/**
 * Dependency-free packager for the project's deliberately small module conventions:
 * one-line named imports, named class/function/const exports, and no cyclic imports.
 * Each module stays in its own lexical scope. Files use primitives, not a remote loader
 * or data-URL import chain, so the resulting HTML runs directly from file:// offline.
 */
export function packModules(entry) {
  const moduleIds=new Map(), emitted=[], inProgress=new Set();
  function visit(file) {
    if(inProgress.has(file))throw new Error(`Circular import involving ${basename(file)}`);
    if(moduleIds.has(file))return moduleIds.get(file);
    const id=`__module${moduleIds.size}`;
    moduleIds.set(file,id);inProgress.add(file);
    const exported=[];
    const code=readFileSync(file,'utf8')
      .replace(/^import \{ ([\w, ]+) \} from ['"](\.\/[\w-]+\.mjs)['"];\r?$/gm,(_,names,reference)=>`const { ${names} } = ${visit(resolve(dirname(file),reference))};`)
      .replace(/^export (const|function|class) ([\w$]+)\b/gm,(_,kind,name)=>{exported.push(name);return `${kind} ${name}`;});
    if(/^\s*(?:import|export)\s/m.test(code))throw new Error(`Unsupported module syntax in ${basename(file)}`);
    emitted.push(`/* ${basename(file)} */\nconst ${id} = (() => {\n${code}\nreturn { ${exported.join(', ')} };\n})();`);
    inProgress.delete(file);
    return id;
  }
  visit(entry);
  return `'use strict';\n${emitted.join('\n\n')}`;
}

export function makeStandalone() {
  const cssFile=resolve(src,'style.css');
  const css=readFileSync(cssFile,'utf8').replace(/url\(['"]?(\.\.\/assets\/[\w.-]+)['"]?\)/g,(_,url)=>`url('${assetUrl(resolve(src,url))}')`);
  const js=packModules(resolve(src,'app.mjs')).replace(/<\/script/gi,'<\\/script');
  return readFileSync(resolve(root,'index.html'),'utf8')
    .replace(/(src|href)="(assets\/[\w.-]+)"/g,(_,attr,url)=>`${attr}="${assetUrl(resolve(root,url))}"`)
    .replace('<link rel="stylesheet" href="src/style.css">',()=>`<style>\n${css}\n</style>`)
    .replace('<script type="module" src="src/app.mjs"></script>',()=>`<script>\n${js}\n</script>`);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const dist=resolve(root,'dist');
  mkdirSync(dist,{recursive:true});
  const html=makeStandalone(), file=resolve(dist,'CrownAndClay.html');
  writeFileSync(file,html);
  console.log(`Standalone: dist/CrownAndClay.html (${Math.round(Buffer.byteLength(html)/1024)} KiB).`);
}
