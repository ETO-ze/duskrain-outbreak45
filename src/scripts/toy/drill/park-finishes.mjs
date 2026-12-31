import * as T from 'three';
import {picture} from './scene-textures.mjs';

// Per-map recipes. Keep object UVs for landmarks and broad colour. Project
// the small-scale pattern in metres, so it won't stretch across tall walls.
// layer / relief / specular / emissive trim / kind / albedo tint
const park={
  c_mdky_metal1:[3,.48,.38,0,2,0xffece1], // gift wrap, paint, ribbons
  c_mdky1_db:[3,.59,.27,.12,2,0xfff3de],
  c_mdky_d2:[0,.88,.82,0,1,0xedf5ff],
  c_mdky_q9:[1,.59,.18,0,0,0xffddc9],
  c_mdky_q2:[1,.46,.18,0,3,0xffe9d8],
  c_mdky_q0a:[1,.44,.17,0,4,0xf6e8e2],
  c_mdky_q4:[1,.48,.33,0,5,0xfff0d9],
  c_mdky_sn1:[3,.33,.13,.6,0,0xd6eaff],
  c_mdky_db:[2,.72,.28,0,0,0xffddb4],
  c_mdky_sn:[2,.50,.18,0,0,0xffe5c9],
  c_mdky_q5:[2,.54,.16,0,0,0xffe6ce],
  c_mdky_ch:[2,.43,.17,0,0,0xffefdc],
  c_mdky_tf:[3,.23,.37,1,0,0xffddb9],
  c_mdky_dt:[3,.48,.07,0,0,0xffdfbc],
  c_mdky_hb:[3,.14,.06,0,0,0xffffff],
  c_mdky_ht:[1,.18,.19,.23,0,0xffefdb],
  c_mdky_q8:[1,.32,.28,.57,0,0xffecde],
  c_mdky_zz2:[1,.23,.2,.2,0,0xfff7e5],
  mdkycl:[3,.46,.14,.78,0,0xffe4c8],
  c_mdky_ss:[1,.23,.14,.71,0,0xd7ffe0],
  shengdanshu:[1,.19,.15,.98,6,0xcbffe0]
};
const shaft={
  c_fd_q8:[0,.75,.96,.10,0,0xc2e2fa],
  c_fd_q4:[2,.67,.72,.08,0,0xc4e1ed],
  c_fd_q14:[0,.42,.67,.12,0,0xffe1b5],
  c_fd_q12:[0,.30,.91,.47,9,0xffdeaf],
  c_fd_q2:[2,.28,.90,.41,0,0xffdda0],
  c_fd_q21:[0,.37,.71,.18,0,0xf7d5aa],
  c_fd_q22:[0,.39,.70,.18,10,0xffe0b4],
  c_fd_d2:[3,.35,.85,.76,0,0xf4e0bf],
  c_fd_d1:[1,.47,.62,.06,0,0xd6e7f0],
  c_fd_d5:[3,.75,.78,.01,0,0xb3d2df],
  c_fd_d8:[3,.44,.56,0,0,0xc7dfeb],
  c_fd_q15:[0,.43,1,.8,7,0x99f8ff],
  c_fd_q16:[0,.54,.92,.53,7,0xa1efff],
  c_hcz_d01:[3,.15,.52,.81,0,0xffda92],
  c_fd_q17:[0,.13,.32,.54,11,0xffdfb0],
  c_sysl_q4:[1,.10,.26,.51,8,0xffdeaa]
};
const meters=[[[2.58,2.58],[2.06,2.10],[2.4,1.68],[1.47,1.22]],[[1.73,1.83],[3.04,2.56],[2.48,2.68],[2.4,2.4]]];
export function recipe(name,wind){
  if(wind)return shaft[name]||(/q(7|9|11|18|19)$/.test(name)?[2,.62,.61,.04,0,0xffbf94]:[1,.52,.56,.05,0,0xd4deea]);
  return park[name]||[1,.54,.17,.04,0,0xffecdf];
}
const vertex=String.raw`
  varying vec2 uv0,chart,grainUV;
  varying vec3 world,n,tangent,bitangent;
  #ifndef TREE
   attribute vec2 uv1;
  #endif
  uniform vec2 repeatScale;
  void main(){
    uv0=uv;
    #ifndef TREE
     chart=uv1;
    #else
     chart=vec2(0.);
    #endif
    n=normalize(mat3(modelMatrix)*normal);
    world=(modelMatrix*vec4(position,1.)).xyz;
    vec3 a=abs(n);
    tangent=a.y>max(a.x,a.z)?vec3(1.,0.,0.):
      a.z>a.x?vec3(sign(n.z),0.,0.):vec3(0.,0.,-sign(n.x));
    bitangent=normalize(cross(n,tangent));
    grainUV=vec2(dot(tangent,world),dot(bitangent,world))*repeatScale;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
const fragment=String.raw`
  // As with the source lightmaps, all palette chips are display-referred.
  varying vec2 uv0,chart,grainUV;
  varying vec3 world,n,tangent,bitangent;
  uniform sampler2D albedo,atlas,surface,receiver;
  #ifdef TREE
    uniform sampler2D treeAlt;
  #endif
  uniform float toggle,bright,quality,fire;
  uniform vec3 pigment,muzzle;
  uniform vec4 finish;
  float grey(vec3 c){return dot(c,vec3(.27,.62,.11));}
  float rect(vec2 xy,vec2 size){
    vec2 d=smoothstep(size,size+.012,abs(xy));
    return (1.-d.x)*(1.-d.y);
  }
  void main(){
    vec3 base=texture2D(albedo,uv0).rgb;
    #ifdef TREE
      base=mix(base,texture2D(treeAlt,uv0).rgb,toggle);
      vec3 light=vec3(.645),occ=vec3(1.,.58,0.);
    #else
      vec3 light=texture2D(atlas,chart).rgb;
      vec3 occ=texture2D(receiver,chart).rgb;
    #endif
    vec3 v=cameraPosition-world;
    float dst=max(.001,length(v)); v/=dst;
    vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
    vec3 grain=texture2D(surface,grainUV).rgb;
    float relief=finish.x,shine=finish.y,kind=finish.w;
    float value=grey(base);
    vec3 colour=mix(vec3(value),base,1.12);
    colour*=mix(vec3(1.),pigment,.70);
    colour*=1.+(grain.r*2.-1.)*relief;
    float contact=mix(.46,1.,smoothstep(.08,1.,occ.r));
    // No chart reaches the unused black padding on planar surfaces.
    // Avoid dark seams on the few almost degenerate faces of the fans.
    contact=mix(1.,contact,smoothstep(0.,.11,occ.r));
    float emission=finish.z*smoothstep(.68,.985,max(value,.88*max(base.r,base.g)));
    vec3 glow=vec3(0.);
    #ifdef FOUNDRY
      vec3 sun=normalize(vec3(-.43,.82,.37));
      float teal=smoothstep(.06,.29,base.g-base.r)*step(6.5,kind);
      float pane=(step(7.5,kind)*step(kind,8.5)+step(10.5,kind))*smoothstep(.48,.95,value);
      if(quality>.5&&kind>8.5){
        vec2 st=fract(uv0);
        if(kind<9.5)colour*=mix(.23,1.,smoothstep(.19,.252,length(st-vec2(.544,.461))));
        else if(kind<10.5){
          float hub=min(length(st-vec2(.334,.39)),length(st-vec2(.714,.742))/.538);
          colour=mix(vec3(.077,.067,.066)+grain.r*.043,colour,smoothstep(.29,.311,hub));
        }else{
          float dial=length(st-vec2(.499,.599));
          colour=mix(vec3(.82,.71,.53)+grain.r*.092,colour,smoothstep(.092,.105,dial));
        }
      }
      vec3 grade=mix(vec3(.83,.92,1.04),vec3(1.16,.99,.84),smoothstep(.39,.87,grey(light))*.7+occ.g*.27);
      grade+=occ.b*vec3(.06,.29,.44);
      vec3 key=vec3(1.,.78,.46);
      vec3 fog=vec3(.28,.36,.42);
      glow+=vec3(.03,.33,.42)*teal+vec3(.37,.19,.045)*pane;
      // Separate brass plates and dark blue-grey steel without recolouring the signage.
      colour+=vec3(.029,.012,-.009)*smoothstep(.035,.3,base.r-base.b);
    #else
      vec3 sun=normalize(vec3(-.48,.73,-.48));
      vec3 key=vec3(.7,.86,1.);
      vec3 fog=vec3(.26,.37,.52);
      vec3 grade=mix(vec3(.75,.86,1.04),vec3(1.11,1.08,1.),occ.g*.84);
      grade+=occ.b*vec3(.36,.20,.03);
      bool snow=abs(kind-1.)<.25;
      if(snow){
        // Compressed snow is light and blue in shade. Preserve the large
        // footprints and ridges while varying the pattern across long paths.
        float drift=texture2D(surface,grainUV.yx*.315+vec2(.28,.54)).r;
        colour=mix(colour,vec3(.865,.921,.981),.25);
        colour*=.9+.18*drift;
        grade=mix(grade,vec3(.83,.92,1.12),.15);
      }
      if(kind>2.5&&kind<5.5){
        vec2 q=fract(uv0);
        vec2 mid=kind<3.5?vec2(.25,.54):(kind<4.5?vec2(.125,.29):vec2(.25,.52));
        float stride=kind>3.5&&kind<4.5?.25:.5;
        q=vec2(mod(q.x,stride),q.y)-mid;
        float pane=rect(q,kind<3.5?vec2(.084,.133):(kind<4.5?vec2(.04,.063):vec2(.116,.161)));
        float lightOn=smoothstep(-.86,.01,sin(floor(world.x*.241+world.z*.243)+floor(world.y*.24)*3.));
        float bar=smoothstep(.002,.009,abs(q.x))*(.25+.75*smoothstep(.003,.012,abs(q.y)));
        glow+=vec3(.68,.387,.106)*bar*lightOn*pane*(1.-smoothstep(.35,.67,value));
      }
      if(kind>5.5){
        glow+=vec3(.38,.23,.062)*smoothstep(.74,.985,base.r);
        colour.g*=1.12;
      }
    #endif
    vec3 rgb=colour*(light*bright*.86+vec3(.098,.106,.126))*grade*contact;
    rgb+=glow+emission*(.16+.34*base)*vec3(1.,.85,.63);
    if(quality>.5){
      vec2 slope=(grain.gb-.5)*1.14*relief;
      vec3 perturbed=normalize(normal+tangent*slope.x+bitangent*slope.y);
      // Anchor a second fine relief to the actual painted brick joints,
      // ribbon seams and plate edges. Surface gradients in world space
      // also work on mirrored faces and fade at oblique viewing angles.
      vec3 px=dFdx(world),py=dFdy(world);
      vec3 sx=cross(py,normal),sy=cross(normal,px);
      float det=dot(px,sx);
      float ridge=dot(base,vec3(.17,.73,.10));
      float width=max(length(px),length(py));
      float reliefMM=mix(.005,.014,relief)*(1.-smoothstep(.02,.12,width));
      vec3 stepN=(dFdx(ridge)*sx+dFdy(ridge)*sy)*sign(det)*reliefMM/max(.000001,abs(det));
      perturbed=normalize(perturbed-stepN*min(1.,.52/max(.001,length(stepN))));
      float edge=1.-abs(dot(v,perturbed));
      float gloss=pow(max(.001,dot(perturbed,normalize(sun+v))),26.);
      float diffuse=dot(perturbed-normal,sun);
      float rim=edge*edge*edge;
      rgb+=contact*(diffuse*.16*colour+shine*(.15*gloss+.072*rim)*key);
      #ifdef FOUNDRY
       // A long brushed reflection streak follows the viewing angle.
       vec3 r=reflect(-v,perturbed);
       float stripe=pow(max(.001,1.-abs(r.y-.30)),14.);
       rgb+=contact*shine*stripe*(vec3(.074,.102,.127)+occ.b*vec3(.025,.22,.29));
      #else
       if(snow)rgb+=key*.098*gloss*smoothstep(.50,.62,grain.r);
      #endif
      if(fire>.002){
        vec3 d=muzzle-world;
        float l=max(.04,length(d));
        rgb+=vec3(1.,.59,.28)*fire*max(0.,dot(perturbed,d/l))*max(0.,1.-l*.225)/(1.+l*l*.55);
      }
    }
    float haze=smoothstep(14.,67.,dst)*.205;
    rgb=mix(rgb,fog,haze);
    vec3 over=max(rgb-.805,vec3(0.));
    gl_FragColor=vec4(max(vec3(.016),min(rgb,vec3(.805))+.195*(1.-exp(-over/.195))),1.);
  }
`;

// Keep the five compressed images, not a view retaining the whole level.
// Low detail uses the original two-sampler program and never decodes them.
const sheets=['ambient','grain0','grain1','grain2','grain3'].map(k=>k+'.webp');
export function finishSource(files,wind){
  if(!sheets.every(k=>files.has(k)))return null;
  const blobs=new Map(sheets.map(k=>[k,new Blob([files.bytes(k)],{type:'image/webp'})]));
  return ()=>readFinishes({url:k=>URL.createObjectURL(blobs.get(k))},wind);
}
async function readFinishes(files,wind){
  const [light,...tiles]=await Promise.all(sheets.map(k=>picture(files,k)));
  light.flipY=false;light.minFilter=T.LinearFilter;light.generateMipmaps=false;
  for(const t of tiles){
    t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;
    t.minFilter=T.LinearMipmapLinearFilter;
  }
  const quality={value:0},fire={value:0},muzzle={value:new T.Vector3()};
  function material(name,albedo,atlas,treeAlt,toggle,bright,aniso){
    const [slot,rough,spec,glow,kind,colour]=recipe(name,wind);
    const [w,h]=meters[Number(wind)][slot];
    tiles[slot].anisotropy=Math.min(4,aniso);
    const pigment=new T.Color().setHex(colour,T.LinearSRGBColorSpace);
    const defines={};
    if(wind)defines.FOUNDRY=1;
    if(name==='shengdanshu')defines.TREE=1;
    return new T.ShaderMaterial({
      side:T.DoubleSide,defines,uniforms:{albedo:{value:albedo},atlas:{value:atlas},treeAlt:{value:treeAlt},
        surface:{value:tiles[slot]},receiver:{value:light},toggle,bright,quality,fire,muzzle,pigment:{value:pigment},
        finish:{value:new T.Vector4(rough,spec,glow,kind)},repeatScale:{value:new T.Vector2(1/w,1/h)}},
      vertexShader:vertex,fragmentShader:fragment
    });
  }
  return {material,setQuality:q=>{quality.value=+(q==='high');},
    flash(point,power){muzzle.value.copy(point);fire.value=power*.125;},
    dispose(){for(const map of [light,...tiles])map.dispose();}};
}
