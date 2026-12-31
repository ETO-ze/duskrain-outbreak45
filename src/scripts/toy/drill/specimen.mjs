import * as T from 'three';
import {sculpt} from './sculpt.mjs';

// The creature's native UVs and three PBR images are shared by all five
// forms and the hands. Growths are part of the same skinned draw call.
export function pbrHost(t,tile){
  const [map,packed,normalMap,extras=map,facets=normalMap]=t.textures;
  const material=new T.MeshStandardMaterial({
    vertexColors:true,map,roughnessMap:packed,metalnessMap:packed,normalMap,
    roughness:.98,metalness:.62,normalScale:new T.Vector2(.97,.97)
  });
  const fade={value:0},glow={value:1},rim={value:new T.Color(0x172536)};
  material.customProgramCacheKey=()=>t.park?'park-quarantine-2':'vega-quarantine-1';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{tension:glow,edgeFill:rim,dissolve:fade,pores:{value:tile},equipment:{value:extras},overlayNormal:{value:facets}});
    shader.vertexShader=`attribute float substrate;attribute float heat;
      varying vec3 hostPoint;varying vec2 hostSurface;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        hostPoint=position;hostSurface=vec2(substrate,heat);
      `);
    shader.fragmentShader=`uniform float tension;uniform float dissolve;uniform vec3 edgeFill;uniform sampler2D pores;
      uniform sampler2D equipment;uniform sampler2D overlayNormal;
      varying vec3 hostPoint;varying vec2 hostSurface;\n`+shader.fragmentShader
      .replace('#include <map_fragment>',`
        if(dissolve>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<dissolve)discard;
        vec3 detail=texture2D(pores,(hostPoint.xy+hostPoint.z*vec2(.63,.33))*2.19).rgb;
        float graft=1.-step(.5,abs(hostSurface.x-1.));
        float item=1.-step(.5,abs(hostSurface.x-2.));
        float growth=1.-graft-item;
        vec3 cloth=texture2D(equipment,vMapUv).rgb;
        vec3 nd=texture2D(overlayNormal,vNormalMapUv).rgb*2.-1.;
        vec2 knots=fract((hostPoint.xy+hostPoint.z*vec2(.83,.16))*2.41)*.95+.025;
        vec3 scales=texture2D(equipment,(vec2(2.,1.)+knots)/vec2(4.,2.)).rgb;
        vec3 flecks=texture2D(equipment,(vec2(3.,1.)+knots.yx)/vec2(4.,2.)).rgb;
        vec3 host=texture2D(map,vMapUv).rgb;
        float grey=dot(host,vec3(.2126,.7152,.0722));
        host=mix(vec3(grey),host,1.27);
        host*=vec3(1.18,1.12,1.09)*(.88+flecks.g*.48);
        float marbling=smoothstep(.03,.32,scales.r);
        float bruise=pow(1.-marbling,3.)*smoothstep(.36,.84,detail.r);
        host*=mix(vec3(1.),vec3(.6,.31,.29),bruise*.56);
        vec3 hue=mix(vec3(.44+.93*detail.r),max(vec3(.002),host),graft);
        hue*=mix(vec3(1.),vec3(.5)+2.1*scales,growth);
        diffuseColor.rgb*=mix(hue,cloth*1.54,item)*(.93+.13*detail.g);
        ${t.park?`
        // A second, coarser octave runs along the limbs. Object positions
        // are bind-space so that the scars do not slide across the skin.
        vec2 tissueUV=vec2(hostPoint.x-.39*hostPoint.z,hostPoint.y+.21*hostPoint.z);
        vec2 poresLG=texture2D(pores,tissueUV*vec2(1.54,.68)+vec2(.371,.137)).rg;
        float veins=(1.-smoothstep(.45,.588,poresLG.g))*(1.-smoothstep(.31,.57,poresLG.r));
        vec3 oxidised=mix(vec3(1.08,1.04,1.),vec3(.78,.36,.32),veins*.86);
        vec3 weather=mix(vec3(.88,.91,.95),vec3(1.24,1.21,1.07),smoothstep(.34,.88,detail.g));
        diffuseColor.rgb*=mix(weather,oxidised,graft);
        diffuseColor.rgb*=1.+graft*.14;
        `:''}

      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(mix(mix(roughnessFactor,.46+.23*detail.g,growth),.62,item),.34,.84);
        ${t.park?`roughnessFactor=clamp(roughnessFactor-.12*graft-.18*step(6.5,hostSurface.x)+.075*(1.-detail.g),.27,.78);`:''}
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,step(6.5,hostSurface.x)*.32,growth)*(1.-item)+item*.15;
      `).replace('#include <normal_fragment_maps>',`
        vec3 bareN=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(mix(bareN,normal,graft),normalize(tbn*nd),item));
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 ax=cross(dy,normal),ay=cross(normal,dx);
        float area=dot(dx,ax);
        vec3 grain=sign(area)*(dFdx(detail.g+flecks.r*.62+scales.g*.48)*ax+dFdy(detail.g+flecks.r*.62+scales.g*.48)*ay);
        normal=normalize(max(abs(area),1e-10)*normal-(.00067+.00095*growth)*grain);
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        totalEmissiveRadiance+=vColor.rgb*hostSurface.y*tension+edgeFill*rim*rim*${t.park?'.29':'.47'};
        ${t.park?`totalEmissiveRadiance+=vec3(.14,.20,.26)*pow(rim,4.)*step(6.5,hostSurface.x);`:''}
      `);
  };
  return {material,fade,glow,rim};
}
const clamp=x=>Math.max(0,Math.min(1,x));
const profiles={
  rush: [1.01,.95,0xdae1cc,0xffbd68],
  guard:[1.34,1.27,0x97b1b8,0x8eccff],
  mist: [.85,.885,0x908cb3,0x82f8da],
  howl: [1.185,1.17,0xe89e86,0xff6723],
  spore:[1.01,1.10,0xc2d685,0xefa547]
};
export function infectedBody(t,id){
  const m=sculpt(),[width,depth,dye]=profiles[id];
  function shape(x,y,z){
    const head=clamp((y-1.52)*6),upper=clamp((y-.97)*3.3);
    const arm=clamp((Math.abs(x)-.275)*17)*clamp((y-.31)*10);
    const weight=Math.max(arm*.76,upper*(1-head*.72));
    const skull=clamp((y-1.53)*7)*clamp((-z-.031)*9);
    const chest=1+(width-1)*weight+(id==='howl'?.19*skull:0);
    const ankle=clamp((.91-y)*1.6)*(1-arm);
    x*=chest*(1-ankle*(id==='guard'?.11:.21));
    z=(z-.117)*(1+(depth-1)*weight);
    if(id==='guard')y+=.05*upper;
    if(id==='rush'){z-=.088*upper;y-=.053*upper;}
    if(id==='mist')y-=.037*upper;
    if(id==='spore'){z-=.036*upper;y-=.072*upper;y+=.058*x*upper;}
    return [x,y,z];
  }
  for(const [name,parent,x,y,z] of t.bones)m.bone(name,parent,...shape(x,y,z));
  function tissue(x,y,z){
    // Tuck the underlying foot and ankle inside the separate boot.
    if((id==='guard'||id==='mist')&&t.pieces?.boot&&y<.194){
      const w=clamp((.194-y)*24);
      x+=(Math.sign(x)*.266-x)*.56*w;
      z+=(.149-z)*.47*w;
      y+=.018*w;
    }
    return shape(x,y,z);
  }
  m.append(t.layers[0],tissue,t.park?.pigment[id]??dye,(x,y,z)=>{
    const fore=clamp((Math.abs(x)-.313)*8)*clamp((1.35-y)*2)*clamp((y-.32)*8);
    const top=clamp((y-1.27)*5);
    const tip=clamp((.628-y)*8)*fore;
    return [1+.14*top-.32*fore-.53*tip,1-.4*fore-.39*tip,1-.41*fore-.38*tip];
  });
  traits(m,shape,id,t);
  t.park?.dress(m,shape,id);
  return m.finish();
}
export function infectedArm(t,id){
  const m=sculpt(),[width,depth,dye]=profiles[id];
  const shape=(x,y,z)=>[x*(1.29+.4*(width-1)),y*(1.082+.42*(depth-1))-.22*Math.max(0,z-.105),z+1.66*Math.max(0,z-.11)];
  for(const [name,parent,x,y,z] of t.armBones)m.bone(name,parent,...shape(x,y,z));
  m.append(t.arm,shape,t.park?.pigment[id]??dye,(x,y,z)=>{
    const fade=clamp((-z-.116)*4.7);
    return [1-.58*fade,.89-.56*fade,.86-.55*fade];
  });
  armDetails(m,shape,id,t);
  t.park?.wrist(m,shape,id);
  return m.finish();
}

// Attach a cropped mesh to one named joint. A negative determinant (the
// opposite arm) requires the opposite winding as well as mirrored points.
function fit(m,bones,t,name,joint,place,tint=0xffffff,mirror=false){
  const piece=t.pieces?.[name];
  if(!piece)return;
  const k=bones.findIndex(b=>b[0]===joint);
  if(k<0)throw Error('No joint '+joint);
  const skin=new Uint8Array(8*piece.n);
  for(let i=0;i<skin.length;i+=8){skin[i]=k;skin[i+4]=255;}
  const ix=mirror?piece.ix.slice():piece.ix;
  if(mirror)for(let i=0;i<ix.length;i+=3){
    const q=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=q;
  }
  m.append({...piece,skin,ix,material:1},place,tint);
}
function attire(m,t,id,p){
  const item=(name,joint,pos,tint,mirror)=>fit(m,t.bones,t,name,joint,(x,y,z)=>p(...pos(x,y,z)),tint,mirror);
  if(id==='guard'){
    item('visor','skull',(x,y,z)=>[x*.998,1.762+(y-1.746)*.951,z*1.086-.126+(y-1.724)*.155],0x9fc4da);
    item('vest','rib',(x,y,z)=>[x*1.18,1.33+(y-1.25)*.941,z*1.11+.03],0xfde6c3);
    for(const d of [-1,1]){
      item('shin','shin'+d,(x,y,z)=>[d*(.256+(x-.278)*.836+(y-.32)*.078),.312+(y-.315)*1.014,.125+(z-.014)*.825-(y-.32)*.245],0x97b1c5,d<0);
      item('pauldron','upper'+d,(x,y,z)=>[d*(.278+(x-.4)*.835),1.543+(y-1.51)*.77,z*.79+.069],0xb9cce0,d<0);
      item('vambrace','arm'+d,(x,y,z)=>[d*(.452+(x-.542)*.78-(y-1.0)*.36),1.013+(y-1.0)*1.08,(z+.06)*.88+.023+(y-1.0)*.44],0xb8d4ec,d<0);
    }
  }
  if(['mist','guard'].includes(id)){
    for(const d of [-1,1])item('boot','foot'+d,(x,y,z)=>[d*(.264+(x-.163)*1.13),.007+y*.86,.084+(z-.012)*1.18],id==='mist'?0x615979:0x65717d,d<0);
  }
  if(['mist','guard','rush'].includes(id))
    item('belt','base',(x,y,z)=>[x*1.11,.973+(y-.945)*.72,z*1.24+.078],id==='mist'?0xbac1db:0xffebcf);
  if(id==='mist'){
    item('mantle','rib',(x,y,z)=>[x*1.022,1.259+(y-1.252)*1.173,z*1.18+.125+(1.252-y)*.262],0x827198);
    item('hood','skull',(x,y,z)=>[x*1.08,1.745+(y-1.695)*1.027,z*1.41-.132+.125*(1.695-y)],0xbecae4);
    item('mask','skull',(x,y,z)=>[x*.195,1.714+(y-.95)*.21,z*.177-.226],0xd9e0eb);
  }
  if(id==='spore'){
    item('crown','skull',(x,y,z)=>[-.060+x*.094,1.743+y*.121+z*.032,z*.108-.099],0xb5935d);
    item('crown','arm1',(x,y,z)=>[.454+x*.126,1.018+y*.107,.039+z*.108],0xd1a26d);
    item('crown','rib',(x,y,z)=>[x*.251+.109,1.422+y*.201+z*.082,z*.245+.208],0xc39054);
    for(const d of [-1,1]){
      item('bracket','upper'+d,(x,y,z)=>[d*(.23-z*.257),1.274+y*.37,x*.235+.056],0xb4b596,d>0);
    }
  }
}
function armDetails(m,p,id,t){
  if(id==='guard'){
    fit(m,t.armBones,t,'vambrace','arm',(x,y,z)=>p((x-.565)*.76,.015-(z+.054)*.77,(y-.825)*1.08),0xa1c6e2);
  }
  if(id==='spore')fit(m,t.armBones,t,'bracket','arm',(x,y,z)=>p(x*.19,-z*.14,(y-.172)*.246),0x997f59);
  if(t.armTips)for(let i=0;i<t.armTips.length;i++){
    const base=t.armBones.find(row=>row[0]==='nail'+(i-1));
    m.use(base[0]);
    hook(m,p,id,base.slice(2),t.armTips[i],i);
  }
  m.use('arm');
  if(id==='rush'||id==='howl'){
    for(let i=0;i<3;i++){
      const x=(i-1)*.032;
      m.fang([0x482526,id==='rush'?0xaf9981:0x8f4841],
        p(x,.018,.017+i*.017),p(x*1.56,.074,.056+i*.024),p(x*2.07,.085,.154+i*.037),.017,.59,9);
    }
  }
}
function traits(m,p,id,t){
  attire(m,t,id,p);
  const [, , ,iris]=profiles[id];
  for(const d of [-1,1]){
    const limb=(x,y,z)=>p(d*x,y,z);
    if(t.digits){
      m.use('hand'+d);
      t.digits.forEach((path,i)=>hook(m,limb,id,path[2],path[3],i,true));
    }
    marks(m,limb,id,d,iris);
    if(id!=='mist'&&id!=='guard'){
      m.use('skull');
      m.shell(0x281715,...p(.046*d,1.735,-.27),.019,.013,.014,-d*.002,0,.012,12);
      m.shell(iris,...p(.046*d,1.736,-.281),.008,.008,.006,0,0,.013,12,.98);
    }
  }
}

// Curl each keratin sheath out from inside the last phalanx. Third-person
// fingers share the wrist. In first person the five tips curl independently.
function hook(m,shape,id,root,tip,i,standing=false){
  const axis=tip.map((x,k)=>x-root[k]);
  const r=i===4?.012:i===0?.016:.015;
  const k=id==='rush'?1.12:id==='guard'?1.07:.82;
  const point=(f,curl)=>shape(...axis.map((x,j)=>root[j]+f*x+curl*(standing?
    [-.033,.017,-.006]:[.004,-.018,.021])[j]));
  m.loft([0x302124,0x936e55],[
    [...point(-.2,0),r*.94,r*.67],[...point(.28,0),r*1.14,r*.9],
    [...point(.94,.04),r*.84,r*.68],[...point(1+.34*k,.31),r*.51,r*.46],
    [...point(1+.52*k,.84),r*.235,r*.18],[...point(1+.51*k,1.32),.0005,.0006]
  ],10,.088);
}
function marks(m,p,id,d,iris){
  if(id==='rush'){
    // Backward hooks leave the breastbone and elbows clear during a swipe.
    m.use('rib');
    for(let i=0;i<3;i++){
      const x=.132+.061*i, y=1.487-.022*i, z=.072+i*.022;
      m.shell([0x412427,0x856255],...p(x,y,z),.059,.089,.076,.012*d,.028,.12);
      m.fang([0x543330,0xd1ba95],p(x,y,z),p(x+.041,y+.182,z+.033),
        p(x+.086,y+.255-i*.035,z+.215),.049,.74,11,.11);
    }
    m.use('arm'+d);
    for(let i=0;i<2;i++){
      const x=.418+i*.036,y=1.107-i*.075;
      m.fang([0x442123,0xd1a17b],p(x,y,.079),p(x+.103,y+.07,.094),
        p(x+.128,y+.22,.193),.039,.62,10,.09);
    }
  }
  if(id==='guard'){
    m.use('rib');
    m.shell([0x20242b,0x333e46],...p(.153,1.282,.081),.077,.195,.185,-d*.027,-.003,.049,16);
    m.use('shin'+d);
    m.shell([0x1c2834,0x3a4143],...p(.234,.506,-.053),.078,.102,.062,.004*d,-.031,.041,9);
  }
  if(id==='mist'){
    m.use('skull');
    m.shell(0x142827,...p(.055,1.75,-.306),.036,.028,.016,0,0,.015,12);
    m.shell(0x43c2ad,...p(.055,1.755,-.319),.015,.005,.005,-d*.004,0,.016,9,.78);
  }
  if(id==='howl'){
    m.use('rib');
    m.shell([0x290f17,0x793130],...p(.065,1.435,-.089),.099,.166,.095,.038*d,.006,.097,16);
    m.shell([0x9b3020,0xff6022],...p(.046,1.452,-.14),.036,.111,.043,0,.015,.124,11,.34);
    for(let i=0;i<5;i++){
      const h=1.305+i*.054, x=.054+i*.002;
      m.fang([0x312328,0xbc8468],p(x,h,-.134),p(.18,h+.016,-.184),
        p(.276+.016*i,h+.02+.029*i,-.053),.022,.93,10,.07);
      if(i<4)m.fang([0x422628,0xab5144],p(.12,h+.1,.063),p(.272,h+.076,.169),
        p(.35+i*.025,h+.091+i*.035,.276),.059,.82,10,.064);
    }
    m.use('jaw');
    m.fang([0x331116,0xf3c7a2],p(.082,1.518,-.201),p(.139,1.502,-.275),
      p(.119,1.648,-.32),.026,.86,9,.04);
  }
}
