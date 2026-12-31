import {talonShape} from './talons.mjs';
import * as T from 'three';
import {pbrHost} from './specimen.mjs';
import {sculpt,rigFor,skin} from './sculpt.mjs';
import {forms} from './mutations.mjs';
import {palettes} from './carapace.mjs';

// A single articulated right hand, reflected for the other side. Finger
// segments, cuticles and the hooked nail follow the same hinge.
function handShape(id){
  const m=sculpt(),{bone,loft,shell,fang,line}=m;
  const [dark,flesh,plate,edge,horn]=palettes[id];
  const hot=forms[id].color,hide=[dark,flesh],large=[plate,edge],boneTip=[edge,horn];
  const guard=id==='guard',wisp=id==='mist',rush=id==='rush',spore=id==='spore';
  const k=guard?1.2:wisp?.88:1;
  bone('arm',null,0,0,.071);
  loft(hide,[[0,0,.046,.047,.032],[0,-.008,.088,.054,.047],
    [.008,-.025,.168,.073*k,.056*k],[.025,-.044,.236,.09*k,.069*k],
    [.036,-.059,.355,.093*k,.074*k],[.03,-.076,.57,.105*k,.082*k],
    [.014,-.119,.935,.119*k,.103*k]],14,.08);
  for(const d of [-1,1]){
    fang(large,[d*.022,.001,.226],[d*.086,.03,.179],[d*.043,.018,.057],.044*k,.7);
    line(hot,.003,[d*.037,.024,.089],[d*.055,.019,.17],[d*.057,.017,.23]);
    if(d>0||guard)for(let i=0;i<3;i++){
      const z=.098+.042*i;
      fang(guard?large:boneTip,[d*.037,.001,z],[d*.075,.047,z+.021],
        [d*(wisp?.136:.114),.08,z+(wisp?.127:.084)],guard?.041:.019,.56);
    }
  }
  for(let i=0;i<4;i++){
    const z=.11+i*.041,y=.026-i*.005;
    shell(large,.005,y,z,.052*k,.019,.041,0,-.019,.13,12);
    line(hot,.002,[-.035,y+.015,z+.008],[0,y+.019,z+.022],[.041,y+.007,z+.007]);
  }
  bone('palm','arm',0,0,.06);
  loft(hide,[[0,0,-.079,.051,.021],[0,.007,-.056,.074,.026],
    [.001,.002,.001,.066,.032],[.003,0,.041,.054,.032],[0,-.003,.081,.049,.031,.72]],14,.07);
  shell(large,0,.021,-.002,.058,.018,.064,0,.008,.12,12);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.034;
    fang(large,[x*.6,.018,.041],[x*.95,.058,-.013],[x,.021,-.097],.017,.7);
    line(hot,.0018,[x*.6,.03,.037],[x*.75,.042,-.004],[x,.036,-.061]);
  }
  if(spore||id==='howl'){
    for(let j=-1;j<=1;j++){
      const x=j*.031,z=.015-Math.abs(j)*.031;
      shell(dark,x,.04,z,.019,.023,.023);
      shell([flesh,hot],x,.047,z,.017,.018,.02,0,0,.02,10,1.1);
      shell(0xfff4eb,x-.004,.061,z+.006,.004,.003,.005,0,0,.02,6,.7);
    }
  }else if(guard){
    for(let j=0;j<3;j++){
      const z=.036-.043*j;
      shell(large,0,.037,z,.069,.018,.033,0,.008,.18,8);
      line(hot,.002,[-.039,.052,z+.008],[0,.056,z+.013],[.039,.052,z+.008]);
    }
  }else{
    fang(large,[0,.022,.055],[0,.066,.015],[0,.031,-.072],.03,.36);
    line(hot,.003,[-.021,.042,.01],[0,.046,-.023],[.021,.042,.01]);
  }
  for(let i=-1;i<4;i++){
    const thumb=i<0,x=thumb?-.056:(i-1.5)*.034;
    const y=thumb?-.013:.006,z=thumb?.013:-.073+Math.abs(i-1.4)*.008;
    const len=thumb?.047:i===3?.043:i===1?.067:.057;
    const w=thumb?.021:i===3?.015:.017,dx=thumb?-.05:(i-1.5)*.011;
    bone('finger'+i,'palm',x,y,z);
    loft(hide,[[x*.89,y,z+.028,w*.83,w*.95,.42],[x,y,z+.002,w*1.21,w*1.05],
      [x+dx*.61,y+.01,z-len*.56,w*.88,w*.92],[x+dx,y+.018,z-len,w,w]],10,.084);
    shell(large,x,y+.01,z+.002,w*1.087,w*.82,w*1.12,0,-.004,.1);
    line(hot,.0016,[x,y+.026,z],[x+dx*.6,y+.026,z-len*.55],[x+dx,y+.034,z-len]);
    const u=x+dx,v=y+.018,f=z-len;
    bone('knuckle'+i,'finger'+i,u,v,f);
    shell(large,u,v,f,w*1.059,w*.99,w*1.151);
    const ax=u+dx*.45;
    loft(hide,[[u,v,f,w,w],[ax,v+.003,f-.024,w*.82,w*.85],[ax,v-.004,f-.049,w*.71,w*.72]],10,.06);
    shell(plate,ax,v,f-.041,w,w*.88,w*1.28);
    const L=(rush?.132:wisp?.122:guard?.096:.113)*(i===3?.83:1);
    const tip=thumb?ax+.034:ax-.012;
    fang([edge,horn],[ax,v+.003,f-.038],[ax,v+.007,f-.038-L*.73],
      [tip,v-.072,f-.044-L],w*1.055,.72,10,.057,.14);
    fang([edge,horn],[ax-.003,v+.011,f-.044],[ax-.003,v+.012,f-.047-L*.62],
      [tip,v-.07,f-.045-L],.004,.6,6,.12,.25);
  }
  return m.finish();
}

export function claws(camera,tile,template=null){
  const pieces=[],dye=template?.specimen?pbrHost(template,tile):skin(tile,template?.atlas),coat=dye.material,shade=new T.Color();
  let strain='',geo;
  function release(){
    for(const {mesh} of pieces){camera.remove(mesh);mesh.skeleton.dispose();}
    pieces.length=0;geo?.dispose();geo=null;
  }
  function prepare(id){
    if(id===strain)return;
    release();strain=id;const shape=template?talonShape(template,id):handShape(id);geo=shape.geometry;
    for(const sign of [-1,1]){
      const hand=rigFor(shape,coat);
      hand.mesh.visible=false;hand.mesh.castShadow=false;
      pieces.push({...hand,sign});camera.add(hand.mesh);
    }
  }
  function render(p,elapsed,count){
    if(p.infected)prepare(p.strain);
    const charge=p.castFx>0||p.charge>0;
    const boost=p.boost>0;
    const invisible=p.veil>0;
    if(coat.transparent!==invisible){
      coat.transparent=invisible;coat.depthWrite=!invisible;coat.needsUpdate=true;
    }
    coat.opacity=invisible?.26:1;
    dye.glow.value=(charge||boost||p.guard?1.7:.84)+.16*Math.sin(elapsed*3);
    dye.rim.value.copy(shade.set(forms[strain||'rush'].color)).multiplyScalar(invisible?.58:charge?.28:.103);
    for(const {mesh,rig,sign} of pieces){
      mesh.visible=!!p.infected&&!p.respawning;
      if(!mesh.visible)continue;
      const phase=sign===(count%2?1:-1)&&p.swing>0?(.32-p.swing)/.32:0;
      const strike=Math.sin(phase*Math.PI)**1.5;
      const arc=Math.sin(phase*2*Math.PI);
      const guard=p.guard>0;
      const cast=charge&&(!p.chargeAim||sign>0)?Math.sin(Math.PI*Math.min(1,p.castFx/.36)):0;
      const stride=Math.sin(elapsed*11.5)*Math.min(1,Math.hypot(p.vx,p.vz)/5);
      const lift=Math.sin(elapsed*3.1+sign)*.005;
      const k=(p.mother?1.04:.99)*(template?.specimen?.85:template?1.205:1);
      const edge=template?Math.min(.45,Math.max(.219,.173*camera.aspect+.031))+.012*sign:Math.min(.309,Math.max(.104,camera.aspect*.168));
      const baseY=template?-.182+.009*sign:camera.aspect<1?-.171:-.148;
      mesh.scale.set(sign*k,k,k);
      mesh.position.set(sign*(edge-strike*edge*.815-cast*.036+arc*.049),baseY+strike*(template?.121:.063)+arc*.043+cast*.066+sign*.009*stride+lift+(guard?(template?.023:.039):0),
        (template?-.468+sign*.022:-.441)-strike*.179+.012*stride-cast*.038);
      mesh.rotation.set((template?.134+.051*sign:.237)+strike*.083+arc*.128+(guard?.23:0)+.025*stride,sign*((template?.56+.038*sign:.664)+strike*.245-.16*cast),
        sign*((template?.87+.086*sign:.69)+.18*strike-(guard?.39:0)-.29*cast),'YXZ');
      if(template?.specimen){
        // Keep the root beyond the side of the frustum throughout the swipe.
        // Travelling across the frame should reveal fingers, never a cut wrist.
        const span=Math.min(.68,.182*camera.aspect+.118);
        mesh.position.set(sign*(span-strike*span*.69+arc*.062-cast*.046),
          -.204+.011*sign+strike*.124+arc*.039+cast*.076+lift+sign*.01*stride+(guard?.043:0),
          -.463+.012*sign-.14*strike-.034*cast);
        mesh.rotation.set(0.524+sign*.04+.122*strike+arc*.119+(guard?.34:0)+.024*stride,
          sign*(0.61+.037*sign+strike*.51-.27*arc-.05*cast),sign*(-1.35+.085*sign+arc*.15-.48*strike-.26*cast),'YXZ');
        rig.palm.rotation.set(.056+.11*arc+.087*strike,0,0);
        for(let j=-1;j<4;j++){
          const thumb=j<0,wave=Math.sin(j+elapsed*3.05+sign);
          rig['finger'+j].rotation.set((thumb?-.03:0.16)+.035*wave+.05*cast-.124*strike,
            (1-j)*(0.085+.088*cast)+.054*arc,0);
          rig['knuckle'+j].rotation.x=(thumb?.07:-.07)+.036*wave+.143*strike+(guard?.21:0);
          rig['nail'+j].rotation.x=-.11-.05*wave+.09*strike;
        }
        continue;
      }
      if(template){
        rig.palm.rotation.set(.079+arc*.124+strike*.18+lift*2,sign*.015,-.09*strike);
        for(let j=-1;j<4;j++){
          const thumb=j<0;
          rig['finger'+j].rotation.set((thumb?.175:.15)+.041*Math.sin(j+elapsed*3.1)+cast*.24-strike*.36,
            thumb?.067:(1.5-j)*(.036+.034*cast),0);
          rig['knuckle'+j].rotation.x=(thumb?-.104:-.246)+.087*Math.sin(elapsed*4+sign+j)+.234*strike+(guard?.3:0);
          rig['nail'+j].rotation.x=-.1-.065*Math.cos(elapsed*4+sign+j)+.15*strike;
        }
        continue;
      }
      rig.palm.rotation.x=-.05+strike*.309+lift*2;
      for(let j=-1;j<4;j++){
        const thumb=j<0;
        rig['finger'+j].rotation.x=(thumb?.062:.21)+.056*Math.cos(j+elapsed*4)+cast*.16-strike*.39;
        rig['knuckle'+j].rotation.x=(thumb?-.16:-.49)+.084*Math.sin(elapsed*4+sign+j)+.42*strike+(guard?.45:0);
      }
    }
  }
  return {render,prepare,sample:()=>pieces[0].mesh,dispose(){release();coat.dispose();}};
}
