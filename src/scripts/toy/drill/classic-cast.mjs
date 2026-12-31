import * as T from 'three';
import {picture} from './scene-textures.mjs';
import {scaleOf} from './mutations.mjs';

const base={rush:'doun',guard:'metalman',mist:'phantom',howl:'petrified',spore:'twine'};
const promoted={rush:'doun_master',mist:'phantom_master'};
const names=[...Object.values(base),...Object.values(promoted),'death','queen','hero','herowoman','howitzer','howitzerwoman','nurse','nurse_rage'];
const clamp=t=>Math.max(0,Math.min(1,t));
const dist=new T.Vector3(),height=new T.Vector3();
export function appearance(id,a){
  if(a.presentation&&names.includes(a.presentation))return a.presentation;
  if(a.hero){
    const blade=a.fighter?a.fighter.mode==='blade':a.weapon==='knife';
    return blade?(a.female?'herowoman':'hero'):(a.female?'howitzerwoman':'howitzer');
  }
  if(a.apex)return 'queen';
  if(a.mother)return 'death';
  return (a.level>=3&&promoted[id])||base[id]||'doun';
}
export function readRig(files,name){
  const data=files.buffer(name+'.bin'),view=new DataView(data);
  let at=4+view.getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,at-4)));
  const {vertices:n,joints,indices,groups}=info;
  if(info.version!==1||info.id!==name||n<1||n>10000||indices%3||!joints.length||joints.length>128)throw Error('角色骨架无效');
  function attr(Type,k,count=n){
    const array=new Type(data,at,k*count);at+=array.byteLength;
    return new T.BufferAttribute(array,k);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',attr(Float32Array,3));
  geo.setAttribute('normal',attr(Float32Array,3));
  geo.setAttribute('uv',attr(Float32Array,2));
  geo.setAttribute('skinIndex',attr(Uint8Array,4));
  geo.setAttribute('skinWeight',attr(Float32Array,4));
  geo.setIndex(attr(Uint16Array,1,indices));
  if(at!==data.byteLength)throw Error('角色数据长度不符');
  for(const group of groups)geo.addGroup(...group);
  geo.computeBoundingSphere();
  return {geo,joints,groups,name};
}
function instance(source){
  const {geo,joints,maps}=source;
  const materials=maps.map(map=>new T.MeshStandardMaterial({map,roughness:.76,metalness:.04,
    side:T.DoubleSide,alphaTest:.28,emissiveMap:map,emissive:0x454545}));
  const body=new T.SkinnedMesh(geo,materials);
  const rig={},bones=joints.map(([name,,x,y,z])=>{
    const b=new T.Bone();b.name=name;b.position.set(x,y,z);rig[name]=b;return b;
  });
  joints.forEach(([,parent],i)=>(parent<0?body:bones[parent]).add(bones[i]));
  body.updateMatrixWorld(true);
  body.bind(new T.Skeleton(bones));
  body.castShadow=true;body.receiveShadow=true;body.frustumCulled=false;
  const hips=rig.Pelvis,rest=hips.position.clone();
  // The blade and launcher exports use different grip axes. Orient their
  // authored weapon anchors in the chest frame after posing the wrists.
  const grip=rig.Weaponanchor||rig.WeaponAnchor||rig.dummy001;
  const launcher=source.name.startsWith('howitzer');
  const equipped=launcher||source.name.startsWith('hero');
  const axis=launcher?(source.name==='howitzer'?new T.Vector3(.47,-.87,-.15):new T.Vector3(.30,-.93,-.19)):
    new T.Vector3(.05,-.04,-1);
  axis.normalize();
  const up=new T.Vector3(),right=new T.Vector3(),top=new T.Vector3(),vertical=new T.Vector3(0,1,0);
  const arms=['L','R'].map((s,i)=>{
    const get=k=>rig[s+'_'+k],upper=get('UpperArm'),side=i?1:-1;
    // This side of the spore rig uses a tentacle branching from UpperArm.
    // Its empty Hand helper does not drive any of the skinned vertices.
    const tendril=source.name==='twine'&&s==='L';
    const lower=tendril?rig.Bone01:get('Forearm'),hand=tendril?rig.Bone02:get('Hand');
    // The exported bind poses vary from T to A. First aim the upper arm at
    // the elbow target, then solve the forearm relative to it, in body axes.
    const u=lower.position.clone().normalize(),v=hand.position.clone().normalize();
    const aim=new T.Vector3(),q=new T.Quaternion(),undo=new T.Quaternion();
    const thigh=get('Thigh'),calf=get('Calf'),foot=get('Foot'),shin=get('HorseLink');
    const fingers=bones.filter(b=>b.name.startsWith(s+'_Finger'));
    return (beat,moving,air,ready,wind,hit,ward,down,breath,power,hero)=>{
      const stride=side*beat,bend=Math.max(0,Math.cos(beat)*side)*moving;
      thigh.rotation.set(.08+Math.sin(stride)*moving*.61+(side<0?.68:.18)*air+down*.57,side*.035,side*(.035+.034*down));
      calf.rotation.x=-.15-bend*.83-air*(side>0?.91:.44)-.92*down;
      if(shin)shin.rotation.x=.12+bend*.26;
      foot.rotation.x=.065+.29*bend+.2*air;
      const wave=-Math.sin(stride)*moving;
      const reach=side>0?hit:.35*hit;
      const opened=wind*(side>0?1:.56);
      aim.set(side*(.32+.16*ready+.26*opened+.19*air),
        -.92+.18*ready+.71*reach+.23*opened+.25*ward-.22*down,
        -.03-.38*wave-.21*ready-.88*reach+.65*opened-.37*ward-.3*power+.022*breath);
      if(hero&&launcher)aim.set(side*(side>0?.29:-.17),-.79,-.5+.12*wave);
      upper.quaternion.setFromUnitVectors(u,aim.normalize());
      undo.copy(upper.quaternion).invert();
      aim.set(side*(.09+.28*opened-.21*ward-.17*hit),
        -.61+.52*ready+.23*wave+.21*hit+.32*ward+.25*power+.04*breath,
        -.67-.25*ready-.45*reach+.29*opened);
      if(hero&&launcher)aim.set(side>0?-.57:.49,side>0?.18:.15,-.9);
      q.setFromUnitVectors(v,aim.normalize());
      lower.quaternion.multiplyQuaternions(undo,q);
      hand.rotation.set(.1+.18*reach+.04*breath,side*(.14-.26*reach),side*(hero?.07:.16));
      if(tendril){
        hand.rotation.set(.13*wave+.045*breath+.22*hit,-.14*opened,-.11*power);
        rig.Bone03.rotation.set(-.14*wave+.04*breath+.26*hit,.14*power,.09*ready);
        rig.Bone04.rotation.set(-.2*wave+.05*breath+.17*hit,-.08*opened,.13*power);
      }
      if(equipped&&grip&&side>0){
        if(launcher)aim.set(-.23,.054+.027*breath,-1);
        else aim.set(.63+opened*.32-1.61*hit,.61+.04*breath-.16*hit,-.46-.57*hit);
        q.setFromUnitVectors(axis,aim.normalize());
        if(launcher){
          up.set(0,0,-1).applyQuaternion(q);
          const direction=aim;
          right.crossVectors(direction,vertical).normalize();
          top.crossVectors(right,direction);
          q.premultiply(undo.setFromAxisAngle(direction,-Math.atan2(up.dot(right),up.dot(top))));
        }
        grip.quaternion.copy(undo.copy(upper.quaternion).multiply(lower.quaternion).multiply(hand.quaternion).invert()).multiply(q);
      }
      for(const b of fingers)b.rotation.x=hero?0:.045+.085*ready+.045*breath;
    };
  });
  function pose(a,t,beat,moving,down){
    const hero=!!a.hero,air=a.grounded===false?1:0,ready=hero?1:.51+.26*moving;
    const wind=a.heavyWind?clamp((.5-a.heavyWind)*3):clamp((a.attack||a.ray||0)/.38);
    const hit=a.heavySwing?1.22*clamp(a.heavySwing/.32):Math.sin(Math.PI*clamp((a.fighter?.swing||a.lash||a.swing||0)/.35));
    const flinch=clamp((a.flash||0)/.12)+.52*clamp((a.fighter?.kick||0)/.26),ward=a.guard?1:0,power=a.charge||a.ray||a.castFx?1:0;
    const breath=Math.sin(t*2.46),sway=Math.sin(beat)*moving;
    hips.position.copy(rest);hips.position.y+=breath*.005-.061*moving+.036*Math.cos(2*beat)*moving-.45*down;
    hips.rotation.set(-.035-.06*moving+.36*down,-sway*.115,-.03*sway);
    rig.Spine.rotation.set(-.02-.1*moving-.19*hit+.14*flinch+.012*breath-.4*down,
      .19*sway+.43*wind-.55*hit,.025*sway);
    rig.Spine1.rotation.set(-.03-.055*power+.01*breath,.05*sway,-.05*flinch);
    rig.Head.rotation.set(.055+.12*moving+.1*hit-.03*breath,-.08*sway-.25*wind+.28*hit+.04*Math.sin(t),.06*flinch);
    for(const arm of arms)arm(beat,moving,air,ready,wind,hit,ward,down,breath,power,hero);
    for(const mat of materials){
      const invisible=!!a.veil;
      if(invisible!==mat.transparent){mat.transparent=invisible;mat.depthWrite=!invisible;mat.needsUpdate=true;}
      mat.opacity=invisible?.115:1;
      mat.color.setRGB(1+.7*flinch,1-.42*flinch,1-.42*flinch);
    }
    body.castShadow=!a.veil;
  }
  return {body,rig,pose,dispose(){
    body.removeFromParent();body.skeleton.dispose();
    for(const material of materials)material.dispose();
  }};
}
export async function loadCast(files){
  const library=new Map(),textures=[];
  // Limit parallel decoders on mobile. GPU upload is lazy and every actor
  // using a particular body shares its geometry, weights and texture.
  let i=0;
  async function load(){
    while(i<names.length){
      const key=names[i++],src=readRig(files,key);
      src.maps=await Promise.all(src.groups.map(async (_,n)=>{
        const map=await picture(files,key+n+'.webp');
        map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
        textures.push(map);return map;
      }));
      library.set(key,src);
    }
  }
  await Promise.all([load(),load(),load()]);
  function make(parent,id){
    const mesh=new T.Group();parent.add(mesh);
    let body=null,last='',cycle=0;
    function update(a,t,dt,preview=false,fall=-1){
      const key=appearance(id,a);
      if(key!==last){
        body?.dispose();body=instance(library.get(key));mesh.add(body.body);
        mesh.name=last=key;
      }
      const k=preview&&a.presentation?1:scaleOf(a);
      const moving=clamp((a.speed||0)/4.65),down=clamp(fall/.75);
      cycle+=dt*(a.speed||0)*2.62;
      mesh.scale.setScalar(k);
      mesh.position.set(a.x,a.y+(down*.36)-Math.max(0,fall-1.03)*1.8,a.z);
      mesh.rotation.set(-1.22*down,a.look??a.yaw??0,.32*down,'YXZ');
      body.pose(a,t+(a.i||0)*.432,cycle,moving,down);
      mesh.updateMatrixWorld(true);
      if(!preview){
        body.rig.Head.localToWorld(height.set(0,.051,-.025));mesh.getWorldPosition(dist);
        const h=a.head??(a.head={});
        h.x=height.x-dist.x;h.y=height.y-dist.y;h.z=height.z-dist.z;
      }
    }
    return {mesh,id,update,dispose(){body?.dispose();parent.remove(mesh);}};
  }
  const template={classic:true,textures,atlas:library.get('doun').maps[0]};
  return {make,template,library,warm(){},get count(){return library.size;},dispose(){
    for(const s of library.values())s.geo.dispose();
    for(const t of textures)t.dispose();
    library.clear();
  }};
}
