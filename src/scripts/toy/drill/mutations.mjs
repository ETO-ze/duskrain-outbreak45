// Infection mechanics. One source drives the NPCs,
// selection screen, the first-person HUD and all collision tests.
import {sightHeight} from './siege-motion.mjs';


export const forms={
  rush:{name:'疾风体',skill:'疾驰',tag:'突袭',color:'#bdff70',health:.96,speed:1.03,cd:10,duration:2.4,
    intro:'受伤后移速最多提高 20%，疾驰时击退减半。',counter:'错开冲锋路线，等它接近再用震荡。'},
  guard:{name:'铁甲体',skill:'盾墙',tag:'掩护',color:'#72deff',health:1.16,speed:.87,cd:14,duration:4,
    intro:'展开 620 点正面盾掩护队友，再按技能可收盾。',counter:'绕到侧后方，或集中火力击碎护盾。'},
  mist:{name:'魅影',skill:'潜隐',tag:'渗透',color:'#c5a4ff',health:.84,speed:1.02,cd:13,duration:3.8,
    intro:'隐去身形和雷达信号，受击或抓人时显形。',counter:'留意近处的紫色轮廓，震荡可以破隐。'},
  howl:{name:'咆哮体',skill:'震吼',tag:'控制',color:'#ff975d',health:1.05,speed:.94,cd:13,duration:2.3,
    intro:'蓄力震慑 8 米内可见的人类，降低移速。',counter:'退到掩体后。被减速时可用震荡解除。'},
  spore:{name:'缠绕体',skill:'缚弹',tag:'干扰',color:'#ff7fa4',health:.94,speed:.96,cd:9,duration:1.45,
    intro:'瞄准发射孢子，短暂封锁主副武器。',counter:'横向移动躲开孢子，震荡可以解除束缚。'}
};
export const strains=Object.keys(forms);
export const armor=620, reach=8, shotSpeed=16, shieldOffset=.68, shieldW=1.21, shieldH=1.2;
export const formOf=a=>forms[a.strain]||forms.rush;
export const scaleOf=a=>a.mother?1.115:1;
export const bodyWidth=a=>a.infected?({guard:.347,mist:.209,rush:.239,howl:.286,spore:.231}[a.strain]||.245):.245;
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const facing=a=>a.yaw??a.look??0;
const awake=a=>a.hp>0&&!a.respawning;
// A stalker still has a faint close-range silhouette. A survivor's much
// shorter serum escape is fully hidden from enemies, including up close.
export const hiddenFrom=(a,b)=>a.veil>0&&(a.infected===false?!!b.infected:gap(a,b)>3.35);
// A wounded pouncer gains speed continuously below half health. Healing
// removes the bonus by the same curve. Both the bot and local mover use it.
export const frenzy=a=>a.infected&&a.strain==='rush'&&a.max>0?
  Math.min(1,Math.max(0,1-2*a.hp/a.max)):0;
export const moveScale=a=>a.infected?formOf(a).speed*(a.haste||1)*(a.apex?1.07:a.elite?1.04:1)*(a.curing?.35:1)*
  (a.guard>0?.59:a.veil>0?1.09:1+.2*frenzy(a)):a.slow>0?.52:a.veil>0?1.2:1;
export function lowerShield(a){
  if(!a.guard||a.strain!=='guard'||!awake(a)||a.castFx>0)return false;
  // Manual retraction keeps the cooldown. Breaking the shield is final.
  a.guard=a.guardHit=a.barrierTime=0;
  return true;
}
export const timers=['barrierTime','guardHit','veil','slow','bind','resist','castFx','wave','boost','shimmer'];
export function resetEffects(a){
  for(const k of timers)a[k]=0;
  a.guard=0;a.charge=0;a.chargeAim=null;a.castRange=0;
}
export function clearControl(a){
  if(a.bind||a.slow)a.resist=1.65;
  a.bind=a.slow=0;
}
export function unmask(a){
  if(a.veil)a.shimmer=.32;
  a.veil=0;
}
// Horizontal facing and vertical extents match the rendered energy panel.
// Check every active shield, even for a ray aimed between two characters.
export function blockShot(players,origin,ray,limit){
  let owner=null,distance=limit;
  for(const a of players){
    if(!a.guard||!a.infected||!awake(a))continue;
    const yaw=facing(a),x=-Math.sin(yaw),z=-Math.cos(yaw);
    const dot=ray.x*x+ray.z*z;
    if(dot>=-.036)continue;
    const ox=origin.x-a.x,oz=origin.z-a.z;
    const t=(shieldOffset-ox*x-oz*z)/dot;
    if(t<0||t>=distance)continue;
    const u=Math.abs((ox+ray.x*t)*z-(oz+ray.z*t)*x);
    const v=Math.abs(origin.y+ray.y*t-a.y-shieldH);
    if(u<=shieldW&&v<=shieldH&&u+v<shieldW+shieldH-.33){distance=t;owner=a;}
  }
  return owner?{owner,distance}:null;
}
export function shieldHit(bio,a,amount,attacker){
  const g=bio.g;
  const damage=Math.min(a.guard,Math.max(1,Math.round(amount*(attacker.fighter?1:attacker.hero?2.15:attacker.extra>0?1.45:1))));
  a.guard-=damage;a.guardHit=.18;
  if(!a.guard)a.barrierTime=0;
  if(a===g.p||attacker===g.p)g.emit('blocked',{remaining:a.guard,owner:a===g.p});
}
function aim(a,target){
  if(!target){
    const cos=Math.cos(a.pitch);
    return {x:-Math.sin(a.yaw)*cos,y:Math.sin(a.pitch),z:-Math.cos(a.yaw)*cos};
  }
  const time=Math.min(.82,gap(a,target)/shotSpeed);
  const x=target.x+target.vx*time*.74-a.x,z=target.z+target.vz*time*.74-a.z;
  const y=target.y+(target.crouch?.78:1.21)-a.y-1.48;
  const r=Math.hypot(x,y,z)||1;
  return {x:x/r,y:y/r,z:z/r};
}
export function usePower(bio,a,target=null){
  if(!a.infected||!awake(a)||bio.prep||bio.g.done||a.skill>0||a.charge>0)return false;
  const form=formOf(a);
  a.skill=form.cd;a.castFx=.36;
  switch(a.strain){
    case 'guard':a.guard=armor;a.barrierTime=form.duration;break;
    case 'mist':a.veil=form.duration;break;
    case 'howl':a.charge=.54;break;
    case 'spore':a.charge=.24;a.chargeAim=aim(a,target);break;
    default:a.boost=form.duration;
  }
  if(a===bio.g.p||gap(a,bio.g.p)<13&&bio.zone.sight(a,bio.g.p))bio.g.emit('power',{strain:a.strain,own:a===bio.g.p});
  return true;
}
function afflict(bio,a,status,time,owner){
  if(a.infected||!awake(a)||a.immune>0||a.resist>0||a.bind||a.slow)return;
  // Keep steering, jump, reload and shockwave responsive. Repeated hits
  // cannot extend the effect indefinitely.
  a[status]=time;a.resist=time+1.6;
  if(a===bio.g.p||owner===bio.g.p)bio.g.emit('control',{own:a===bio.g.p,status});
}
export function advancePower(bio,a,dt){
  for(const k of timers)if(a[k]>0)a[k]=Math.max(0,a[k]-dt);
  if(!a.barrierTime)a.guard=0;
  if(!a.charge)return;
  a.charge=Math.max(0,a.charge-dt);
  if(a.charge||!awake(a))return;
  if(a.strain==='howl'){
    a.wave=.58;
    for(const b of bio.players)if(!b.infected&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=reach&&bio.zone.sight(a,b))
      afflict(bio,b,'slow',forms.howl.duration,a);
    if(gap(a,bio.g.p)<13)bio.g.emit('roar');
  }else if(a.strain==='spore'&&a.chargeAim){
    const dir=a.chargeAim;
    bio.spores.push({owner:a,x:a.x,y:a.y+sightHeight(a),z:a.z,dir,life:1.58});
    a.chargeAim=null;
  }
}
export function tickSpores(bio,dt){
  for(let i=bio.spores.length-1;i>=0;i--){
    const s=bio.spores[i],dir=s.dir,travel=dt*shotSpeed;
    s.life-=dt;
    const wall=(bio.zone.sweep||bio.zone.barrier)(s.x,s.y,s.z,dir.x,dir.y,dir.z,travel);
    let target=null,t=wall;
    for(const b of bio.players){
      if(b.infected||!awake(b))continue;
      const dx=b.x-s.x,dz=b.z-s.z;
      const along=Math.max(0,Math.min(t,(dx*dir.x+dz*dir.z)/Math.max(1e-6,dir.x**2+dir.z**2)));
      const y=s.y+along*dir.y-b.y;
      if(y<-.14||y>(b.eyeLevel??1.62)+.27)continue;
      if((dx-along*dir.x)**2+(dz-along*dir.z)**2>.44**2)continue;
      if(wall<travel&&along>=wall)continue;
      t=along;target=b;
    }
    s.x+=dir.x*t;s.y+=dir.y*t;s.z+=dir.z*t;
    if(target)afflict(bio,target,'bind',forms.spore.duration,s.owner);
    if(target||wall<travel||s.life<=0||s.y<0||!bio.zone.inside(s.x,s.z))bio.spores.splice(i,1);
  }
}
// An NPC only spends its ability when the chosen lane is usable.
export function considerPower(bio,b,enemy,d){
  if(b.skill||b.attack||b.immune>.72||!bio.zone.sight(b,enemy))return;
  let ready=false;
  switch(b.strain){
    case 'guard':ready=d>2.3&&d<(b.flash>0?20:14);break;
    case 'mist':ready=d>4.1&&d<16;break;
    case 'howl':ready=d>1.78&&d<7.12&&!enemy.resist;break;
    case 'spore':ready=d>4&&d<19&&!enemy.resist;break;
    default:ready=d>3&&d<10;
  }
  if(ready)usePower(bio,b,enemy);
}
