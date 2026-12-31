import * as T from 'three';
import {picture} from './scene-textures.mjs';

// Light direction matches the visibility pass in siege-local/light.py.
// Indigo quarry moonlight, dust in the sandstone, and sodium lamps in the mill.
const looks={
  map7: [35,0x5e8ca4,0xbdddf3,0x3ca5c5,.006,1.45],
  map11:[164,0xeead74,0xffca71,0x4d7c9e,.005,1.57],
  map17:[15,0xb7767b,0xffc785,0x4c6cba,.005,1.32],
  map22:[-72,0x556bb0,0xdedfff,0x182858,.0055,1.34],
  map23:[110,0x407180,0x96ffe5,0x082334,.008,1.49],
  map26:[-48,0x96afbd,0xffce7b,0x1d67a6,.005,1.15],
  map31:[40,0xd4a374,0xffcd78,0x2a81a8,.006,.99],
  map35:[161,0x7594b1,0xe0f8ff,0x435993,.007,1.15],
  map37:[-135,0x92b89a,0xffdf8e,0x416d73,.006,1.55],
  map38:[13,0xd8805a,0xff9049,0x484877,.008,1.07]
};
const color=n=>new T.Color().setHex(n,T.LinearSRGBColorSpace);

export async function sectorLight(files,id){
  const [degrees,air,rays,horizon,density,strength]=looks[id];
  const light=await picture(files,'ambient.webp');
  light.flipY=false;light.generateMipmaps=false;light.minFilter=T.LinearFilter;
  const a=degrees*Math.PI/180;
  const sun=new T.Vector3(Math.sin(a),.98,Math.cos(a)).normalize();
  const shared={ambientMap:{value:light},sun:{value:sun},haze:{value:color(air)},beam:{value:color(rays)},
    skyTone:{value:color(horizon)},density:{value:density},strength:{value:strength},
    fire:{value:0},muzzle:{value:new T.Vector3()},fine:{value:0}};
  function sky(cube){
    return new T.ShaderMaterial({uniforms:{...shared,cube:{value:cube}},side:T.BackSide,
      depthTest:false,depthWrite:false,defines:cube?{PANORAMA:1}:{},
      vertexShader:`varying vec3 ray;
        void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
      fragmentShader:`varying vec3 ray;uniform samplerCube cube;uniform vec3 sun,haze,beam,skyTone;
        void main(){
          vec3 d=normalize(ray);
          vec3 clear=mix(haze,skyTone,smoothstep(-.04,.68,d.y));
          vec3 c=clear;
          #ifdef PANORAMA
            vec3 src=textureCube(cube,vec3(-d.z,d.y,-d.x)).rgb;
            float l=dot(src,vec3(.22,.68,.10));
            c=mix(clear*(.58+.72*sqrt(l)),pow(max(vec3(.001),src),vec3(.45)),.23);
            c=mix(haze,c,smoothstep(-.04,.105,d.y)*.84+.16);
            float v=max(0.,dot(d,sun));
            c+=beam*(.26*pow(v,14.)+.32*pow(v,180.)+.7*smoothstep(.9995,.99981,v));
          #endif
          gl_FragColor=vec4(c,1.);
        }`});
  }
  function material(mesh,map,lm){
    const metal=/metal|_m[0-9]|_lg|_dd|_tsw|_lt|_q1[34]|_qz|_t1/.test(mesh.name);
    const glass=/sysl_(q16|t1|q1[02]|zx)|sh_(q3|gz|gd|wj|ga|qd)|_zz2|_hb/.test(mesh.name);
    return new T.ShaderMaterial({
      side:T.DoubleSide,vertexColors:!!mesh.geometry.attributes.color,
      uniforms:{...shared,albedo:{value:map},lm:{value:lm},metal:{value:metal?1:.18},glow:{value:glass?.44:0}},
      vertexShader:`attribute vec2 uv1;
        varying vec2 st,bake;varying vec3 p,n,vertexLight;
        void main(){
          st=uv;bake=uv1;p=(modelMatrix*vec4(position,1.)).xyz;
          n=normalize(mat3(modelMatrix)*normal);vertexLight=vec3(1.);
          #ifdef USE_COLOR
            vertexLight=color;
          #endif
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform sampler2D albedo,ambientMap,lm;
        uniform vec3 haze,beam,skyTone,sun,muzzle;
        uniform float density,strength,fine,metal,fire,glow;
        varying vec2 st,bake;varying vec3 p,n,vertexLight;
        float lum(vec3 c){return dot(c,vec3(.24,.66,.10));}
        void main(){
          vec3 ink=texture2D(albedo,st).rgb;
          vec3 baked=texture2D(lm,bake).rgb;
          vec3 ao=texture2D(ambientMap,bake).rgb;
          #ifdef USE_COLOR
            baked=max(vec3(.26),vertexLight*.95);ao=vec3(.82,.08,.5);
          #endif
          vec3 v=cameraPosition-p;
          float d=length(v);v/=max(d,.001);
          vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
          float h=lum(ink);
          vec3 dx=dFdx(p),dy=dFdy(p);
          vec3 r1=cross(dy,N),r2=cross(N,dx);
          float det=dot(dx,r1);
          vec3 dp=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)/max(abs(det),.000001);
          N=normalize(N-clamp(dp,vec3(-9.),vec3(9.))*.029*fine*(1.-smoothstep(11.,35.,d)));
          float facing=max(0.,dot(N,v));
          vec3 diffuse=clamp(baked*strength,vec3(.13),vec3(1.4));
          diffuse=mix(diffuse,vec3(lum(diffuse)),.13);
          vec3 sky=mix(vec3(.065),skyTone*.17,.42+.45*N.y);
          vec3 local=diffuse*(.40+.55*ao.r)+sky*.97+beam*ao.g*.38;
          float spec=pow(max(0.,dot(N,normalize(sun+v))),mix(15.,58.,metal));
          vec3 c=ink*local;
          c+=fine*(beam*spec*ao.g*(.055+.24*metal)+skyTone*metal*.075*pow(1.-facing,3.7)*ao.r);
          c+=glow*ink*smoothstep(.5,.79,max(ink.g,ink.b));
          vec3 delta=muzzle-p;float range=length(delta);
          c+=vec3(1.,.59,.23)*min(.44,fire*.13)*max(dot(N,delta/max(.01,range)),0.)*max(0.,1.-.24*range);
          c=mix(vec3(lum(c)),c,1.12);
          c=max(vec3(.032),c*1.145-.047);
          c=mix(c,haze,clamp(1.-exp(-max(0.,d-5.)*density),0.,.5));
          c=min(c,vec3(.83))+.17*(1.-exp(-max(c-.83,vec3(0.))/.17));
          gl_FragColor=vec4(c,1.);
        }`
    });
  }
  return {sun,sky,material,setQuality(q){shared.fine.value=q==='high'?1:0;},
    flash(p,f){shared.fire.value=f;shared.muzzle.value.copy(p);},dispose(){light.dispose();}};
}
