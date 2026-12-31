import * as THREE from 'three';
export const clamp=x=>Math.max(0,Math.min(1,x));
export const smooth=x=>x*x*(3-2*x);
function hash(x,y){
  let v=Math.imul(x+79,374761393)+Math.imul(y+159,668265263);
  v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;
}
function field(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j);
  return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b;
}
export const fractal=(x,y)=>field(x,y)*.56+field(x*2.12+4,y*2.12-3)*.29+field(x*4.26-3,y*4.26+1)*.15;
export function texture(width,height,paint){
  const data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const color=paint((x+.5)/width,(y+.5)/height);
    for(let c=0;c<4;c++)data[(y*width+x)*4+c]=Math.round(clamp(color[c])*255);
  }
  const map=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
  map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;return map;
}
// Tileable linear turbulence for advected fire, shared by all active
// patches. Use integer periods so bilinear filtering across the seam is safe.
function tile(u,v,n,x,y){
  const ax=u*n,ay=v*n,i=Math.floor(ax),j=Math.floor(ay);
  const a=smooth(ax-i),b=smooth(ay-j),r=(i+1)%n,t=(j+1)%n;
  return (hash(i+x,j+y)*(1-a)+hash(r+x,j+y)*a)*(1-b)
       + (hash(i+x,t+y)*(1-a)+hash(r+x,t+y)*a)*b;
}
export function flameFlow(){
  const map=texture(128,128,(u,v)=>[
    tile(u,v,5,0,24)*.58+tile(u,v,11,43,15)*.28+tile(u,v,23,25,32)*.14,
    tile(u,v,6,40,3)*.59+tile(u,v,14,15,17)*.29+tile(u,v,30,92,15)*.12,
    tile(u,v,16,15,62)*.64+tile(u,v,38,32,71)*.36,
    tile(u,v,8,37,65)*.62+tile(u,v,17,23,2)*.38
  ]);
  map.colorSpace=THREE.NoColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}

export function smokeBillow(burst=false){
  return texture(128,128,(u,v)=>{
    const x=2*u-1,y=2*v-1,n=fractal(u*5.3,v*4.7),fine=field(u*20,v*20);
    const r=Math.hypot(x,y),density=smooth(clamp((.81-r+(n-.5)*.48)/.24));
    const light=.50+.16*y-.09*x+.19*n+.05*fine;
    // The detonation batch needs isotropic noise without the fake sun ramp.
    const grain=burst?n*.52+fine*.19+.29*fractal(u*12+5,v*14-7):light*.99;
    return [light*1.035,light*1.016,grain,density*(.84+.16*n)];
  });
}
