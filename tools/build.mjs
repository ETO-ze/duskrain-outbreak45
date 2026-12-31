import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync,
        unlinkSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {viewportUnits} from './viewport.mjs';

const base = realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const root = join(base,'src');
const kit = join(root,'scripts/toy/siege-local/toy');
const outDir = join(base,'dist');
const indexFile = outDir+'.json';
const read = p => readFileSync(p,'utf8');
const sha = b => createHash('sha256').update(b).digest('hex');
const spec = JSON.parse(read(join(root,'catalog/content.json')));
const {wires,pin,names,ids,siege} = spec;
const original = JSON.parse(read(join(base,'game.json')));
const catalog = Object.fromEntries(['toy-base','toy-pack'].map(k=>[
  'virtual:'+k, read(join(root,'catalog',k+'.mjs'))
]));
const virtual = {
  name:'outbreak45:catalog',
  enforce:'pre',
  resolveId(id) {
    if (id==='virtual:outbreak-storage') return join(kit,'solo-storage.mjs');
    if (id==='virtual:solo-container') return join(root,'scripts/toy/app-viewport.mjs');
    if (Object.hasOwn(catalog,id)) return '\0'+id;
  },
  load(id) {
    if(id.startsWith('\0') && Object.hasOwn(catalog,id.slice(1)))return catalog[id.slice(1)];
  }
};

function list(dir) {
  const result=[];
  for (const e of readdirSync(dir,{withFileTypes:true})) {
    const p=join(dir,e.name);
    assert(!e.isSymbolicLink(), 'Refusing link '+p);
    if(e.isDirectory())result.push(...list(p));
    else {
      assert(e.isFile());
      const data=readFileSync(p);
      result.push({name:relative(outDir,p).replaceAll('\\','/'),size:data.length,sha256:sha(data)});
    }
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name,'en'));
}
// Only replace files created by a previous build, never user edits or a linked directory.
if(existsSync(indexFile))assert(lstatSync(indexFile).isFile() && !lstatSync(indexFile).isSymbolicLink());
if(existsSync(outDir)){
  assert(lstatSync(outDir).isDirectory() && !lstatSync(outDir).isSymbolicLink());
  const previous=list(outDir);
  if(previous.length){
    assert(existsSync(indexFile),'Move existing dist/ aside before building.');
    const meta=JSON.parse(read(indexFile));
    assert(meta.mode==='standalone-siege' && JSON.stringify(previous)===JSON.stringify(meta.files),
           'Existing dist/ was modified. Move it aside before rebuilding.');
    for(const f of previous)unlinkSync(join(outDir,f.name));
  }
}
const common = {root,publicDir:false,configFile:false,logLevel:'error',plugins:[virtual]};
await build({...common,base:'./',
  css:{postcss:{plugins:[viewportUnits]}},
  define:{__TOY_WIRES__:JSON.stringify(wires),__TOY_MAP34__:'true',__TOY_EXTRA_SECTORS__:JSON.stringify(names),
    __TOY_SIEGE_PACKS__:JSON.stringify(siege),__TOY_SIEGE_LOCAL__:'false',__TOY_STATIC__:'false',
    __SUPPLY_PREVIEW__:'false',__TOY_REVIEW__:'false',__TOY_PIN__:JSON.stringify(pin)},
  build:{emptyOutDir:false,outDir,copyPublicDir:false,target:'es2020',chunkSizeWarningLimit:4096,
    rolldownOptions:{input:join(root,'private.html')}}});
const menu=await build({...common,build:{write:false,copyPublicDir:false,target:'es2020',
  rolldownOptions:{input:join(kit,'menu.js'),output:{format:'es'}}}});
assert.equal(menu.output.length,1);

function put(name,data){
  const file=resolve(outDir,name);
  assert(file.startsWith(outDir+'/')||file.startsWith(outDir+'\\'));
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,data,{flag:'wx'});
}
// The shipped game is also the asset library. No previous JS bundle is used.
for (const item of original.files) {
  if(!/^assets\/(?:(?:pack|sectors)\/[a-f0-9]{64}\.bin|dusk-fx-[a-f0-9]{8}-toy\.bin|(?:keyart|siege-[\w-]+)\.webp|[\w-]+-License\.txt)$/.test(item.name)) continue;
  const data=readFileSync(join(base,'game',item.name));
  assert.equal(sha(data),item.sha256,item.name);
  put(item.name,data);
}
put('assets/start.js',readFileSync(join(root,'entry-guard.js')));
put('menu.js',menu.output[0].code);
put('menu.css',readFileSync(join(kit,'menu.css')));
const security='<meta http-equiv="Content-Security-Policy" content="connect-src \'self\' data: blob:; frame-src \'self\'; object-src \'none\'; base-uri \'none\'">';
put('index.html',read(join(kit,'index.html')).replace('<meta charset="utf-8">','<meta charset="utf-8">'+security));
const child=join(outDir,'private.html');
const page=read(child);
assert(page.includes('<script type="module"'));
writeFileSync(child,page.replace('<script type="module"','<script src="./assets/start.js"></script><script type="module"'));
const files=list(outDir);
const bytes=files.reduce((n,f)=>n+f.size,0);
const meta={mode:'standalone-siege',pin,ids,files,bytes,siege,wires};
writeFileSync(indexFile,JSON.stringify(meta,null,2)+'\n');
console.log('dist/', files.length,'files,',bytes,'bytes,',ids.length,'maps.');
if(JSON.stringify(files)===JSON.stringify(original.files))console.log('All files match v172496.');
assert(bytes<=50000000,'The uncompressed Toy exceeds 50,000,000 bytes.');
