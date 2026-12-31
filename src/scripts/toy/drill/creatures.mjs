import * as T from 'three';
import {pbrHost} from './specimen.mjs';
import {mutant} from './human.mjs';
import {perform} from './performance.mjs';
import {anatomy} from './carapace.mjs';
import {skin,rigFor,skinTile} from './sculpt.mjs';
import {forms,strains,scaleOf} from './mutations.mjs';

const unit=new T.Vector3(),origin=new T.Vector3(),hue=new T.Color();
const neutral=new T.Color(0x394759);
const clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
// Bones share one indexed mesh per strain. Only the joint transforms,
// damage flash and cloak state belong to an individual player.
export function nursery(template=null){
  const surfaces=new Map(),surface=skinTile();
  function data(id){
    if(!surfaces.has(id))surfaces.set(id,template?mutant(template,id):anatomy(id));
    return surfaces.get(id);
  }
  const warm=()=>{
    if(surfaces.size<strains.length)data(strains.find(id=>!surfaces.has(id)));
  };
  function make(parent,id){
    const dye=template?.specimen?pbrHost(template,surface):skin(surface,template?.atlas),part=rigFor(data(id),dye.material);
    const {mesh,rig}=part;
    parent.add(mesh);
    const coat=dye.material;
    let gait=0,vanish=false;
    function update(a,t,dt,preview=false,down=-1){
      const k=scaleOf(a),moving=Math.min(1,(a.speed||0)/4.35);
      const cloaked=!!a.veil;
      if(vanish!==cloaked){
        vanish=cloaked;
        coat.transparent=cloaked;coat.depthWrite=!cloaked;coat.needsUpdate=true;
        mesh.castShadow=!cloaked;
      }
      const charge=!!(a.boost||a.barrierTime||a.charge||a.castFx||a.wave);
      const hot=a.apex?1.92:charge?1.36:1;
      const dtime=t+a.i*.411;
      const breath=Math.sin(dtime*2.55),wind=Math.sin(dtime*1.55);
      const heavy=id==='guard',ghost=id==='mist',rush=id==='rush';
      const guard=!!a.barrierTime,action=!!a.charge;
      const windup=clamp((a.attack||0)/.38,0,1);
      const strike=a.lash>0?Math.sin(Math.PI*a.lash/.32):0;
      const flinch=a.flash>0?a.flash/.12:0;
      gait+=dt*(a.speed||0)*2.62;
      const step=Math.sin(gait)*moving;
      const stretch=a.grounded===false?1:0;
      mesh.position.set(a.x,a.y,a.z);
      mesh.rotation.y=a.look;
      mesh.scale.setScalar(k);
      const conceal=cloaked?Math.min(1,a.veil*5,(.36-(a.castFx||0))*5):0;
      coat.opacity=1-conceal*(.917-.031*breath);
      hue.set(forms[id].color);
      dye.glow.value=cloaked?.45:(a.mother?1.34:1)*hot+.18*breath;
      dye.rim.value.copy(neutral).lerp(hue,charge?.39:cloaked?.77:.135);
      if(template?.park)coat.emissive.setRGB(.004+flinch*.115,.005+flinch*.015,.006+flinch*.004);
      else coat.emissive.setRGB(.013+flinch*.66,.014+flinch*.08,.021+flinch*.011);
      if(a.mother)coat.emissive.add(hue.multiplyScalar((a.apex?.096:.038)*(template?.park?.43:1)));
      const base=rig.base,body=rig.body,head=rig.skull;
      if(template){
        perform(rig,id,a,dtime,gait,moving,preview,!!template.specimen);
        template.park?.animate(rig,id,a,dtime,gait,moving,dt);
        dye.fade.value=clamp((down-.86)*2,0,1);
        if(down>=0){
          const u=clamp(down/.61,0,1),impact=(u<1?0:Math.sin((down-.61)*20)*Math.exp(-10*(down-.61)));
          const fall=u*u*(2-u)*1.52-impact*.11;
          base.position.y=.208+.725*Math.cos(fall);
          base.rotation.x=fall;
          base.rotation.z+=fall*.094*(a.i%2?1:-1);
          body.rotation.x*=1-.65*u;
          rig.rib.rotation.x*=1-.68*u;
          head.rotation.x-=.22*u;
          rig['upper1'].rotation.z+=.57*u;rig['upper-1'].rotation.z-=.68*u;
        }
      }else{
      base.position.y=.866+(ghost?.022:0)+breath*.006-Math.abs(step)*.058+stretch*.05;
      base.rotation.y=-step*.119;
      const lean=(rush?.105:ghost?.023:.069)+moving*.137+(a.boost?.105:0);
      body.rotation.set(-lean+.026*breath+flinch*.144+windup*.055-strike*.208,
        step*.195+.023*wind+windup*.46-strike*.63,
        .03*step+windup*.07-strike*.09);
      head.rotation.set(lean*.7-breath*.032+(action?.132:0),
        -.066*step+.077*wind+strike*.31-windup*.25,.06*wind-flinch*.134);
      rig.jaw.rotation.x=-(id==='howl'?.5:.12)-.081*breath-(action?.56:0)-strike*.41;
      for(const d of [-1,1]){
        const cycle=step*d,lift=Math.max(0,Math.cos(gait)*d)*moving;
        const splay=preview?-.074*d:0;
        const arm=rig['upper'+d],fore=rig['arm'+d],hand=rig['hand'+d];
        const roll=charge?.13:0;
        const attack=d>0?1:.38;
        arm.rotation.set(
          .16+.04*breath-.49*cycle+(guard?.94:action?.51:roll)+stretch*.32+attack*(strike*1.6-windup*.46),
          splay-.095*d+.113*windup,d*(.104+.039*wind+(ghost?.19:heavy?.04:0)+.23*windup));
        fore.rotation.set(.076+.1*breath+.3*Math.max(-cycle,0)-(guard?.48:0)+strike*.49,
          d*(.215+(guard?.23:0))+.061*wind,d*(.022+roll+windup*.41));
        hand.rotation.set(.064*wind+.11*cycle+roll+.39*strike,d*.05,d*(.15+.072*breath));
        const thigh=rig['thigh'+d],shin=rig['shin'+d],foot=rig['foot'+d];
        const knee=.065+.84*lift+.33*stretch;
        thigh.rotation.set(.13+cycle*.589+lift*.37+.47*stretch+d*(preview?.216:.065),0,d*(heavy?.081:.058));
        shin.rotation.x=-knee;
        foot.rotation.set(knee-thigh.rotation.x+.13*lift,-d*.19,0);
        if(rig['tail'+d])rig['tail'+d].rotation.set(.22*wind-.19*moving,.3*breath*d,.12*Math.cos(dtime*3+d));
      }
      }
      // A local hit proxy follows the skull even in a running/strike pose.
      mesh.updateMatrixWorld(true);
      if(!preview){
        head.localToWorld(template?.specimen?unit.set(0,.043,-.018):template?unit.set(0,.035,-.055):unit.set(0,.079,-.057));mesh.getWorldPosition(origin);
        const point=a.head??(a.head={});
        point.x=unit.x-origin.x;point.y=unit.y-origin.y;point.z=unit.z-origin.z;
      }
    }
    function dispose(){
      parent.remove(mesh);mesh.skeleton.dispose();coat.dispose();
    }
    return {mesh,id,update,dispose};
  }
  function dispose(){
    for(const {geometry} of surfaces.values())geometry.dispose();
    surfaces.clear();surface.dispose();
    if(template)for(const image of template.textures||[template.atlas]){image.image.close();image.dispose();}
  }
  return {make,warm,dispose,template,tile:surface,get count(){return surfaces.size;}};
}
