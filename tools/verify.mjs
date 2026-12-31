import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';

const which=process.argv[2]??'game';
assert(['dist','game'].includes(which));
const root=fileURLToPath(new URL('..',import.meta.url));
const dir=join(root,which);
const manifest=JSON.parse(readFileSync(join(root,which+'.json'),'utf8'));
const reference=JSON.parse(readFileSync(join(root,'game.json'),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const required=['map7','map11','map17','map22','map23','map26','map31','map35','map37','map38','map34','wind'];
assert.deepEqual(manifest.ids.toSorted(),required.toSorted());
assert.deepEqual(Object.keys(manifest.siege).sort(),[...required,'cast'].sort());
assert.equal(manifest.mode,'standalone-siege');

function walk(base,rel=''){
  return readdirSync(base,{withFileTypes:true}).flatMap(e=>{
    assert(e.isDirectory()||e.isFile(),'Unexpected link or special file '+e.name);
    const file=join(base,e.name),key=rel+e.name;
    if(e.isDirectory())return walk(file,key+'/');
    const data=readFileSync(file);
    return [{name:key,size:data.length,sha256:sha(data)}];
  });
}
const files=walk(dir).sort((a,b)=>a.name.localeCompare(b.name,'en'));
assert.deepEqual(files,manifest.files,'Files do not match '+which+'.json');
assert.equal(files.length,new Set(files.map(e=>e.name.toLowerCase())).size);
assert.equal(files.reduce((v,f)=>v+f.size,0),manifest.bytes);
assert(manifest.bytes<=50_000_000);
const inventory=new Map(files.map(f=>[f.name,f]));
for(const id of required)assert(inventory.has('assets/siege-'+id+'.webp'),'Missing preview '+id);
const chunks=new Set();
for(const [key,group] of Object.entries(manifest.siege)){
  const raw=gunzipSync(Buffer.concat(group.parts.map(([hash,size])=>{
    const name='assets/sectors/'+hash+'.bin';
    const file=inventory.get(name);
    assert(file && file.sha256===hash && file.size===size,'Bad sector '+key);
    chunks.add(name);
    return readFileSync(join(dir,name));
  })),{maxOutputLength:group.bytes});
  assert.equal(raw.length,group.bytes);
  assert.equal(sha(raw),group.hash);
  const header=4+raw.readUInt32LE();
  const list=JSON.parse(raw.subarray(4,header).toString());
  assert.equal(header+list.reduce((sum,[,n])=>sum+n,0),raw.length);
  if(key!=='cast')for(const file of ['world.json','level.glb','brushes.bin','lightmap0.png'])
    assert(list.some(([k,n])=>k===file && n>0), key+' lacks '+file);
}
for(const hash of Object.values(manifest.wires)){
  const name='assets/pack/'+hash+'.bin';
  assert.equal(inventory.get(name)?.sha256,hash);
  chunks.add(name);
}
const effects=files.filter(f=>/^assets\/dusk-fx-[0-9a-f]{8}-toy\.bin$/.test(f.name));
assert.equal(effects.length,1);
chunks.add(effects[0].name);
assert.deepEqual(chunks,new Set(files.filter(f=>f.name.endsWith('.bin')).map(f=>f.name)));
for(const page of ['index.html','private.html']){
  const text=readFileSync(join(dir,page),'utf8');
  assert(text.includes('<title>网页生化危机---最后45秒</title>'));
  assert(text.includes("connect-src 'self'") && text.includes("frame-src 'self'"));
}
const menu=readFileSync(join(dir,'menu.js'),'utf8');
assert(menu.includes('toy.checkInputSafety(') && menu.includes('checkSiegeImport'));
const unchanged=JSON.stringify(files)===JSON.stringify(reference.files);
console.log(which,files.length,'files,',manifest.bytes,'bytes. 12 maps, cast and equipment verified.');
console.log(unchanged?'Matches v172496.':'Local development build differs from v172496.');
