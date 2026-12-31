import {knifeDamage,knifeInterval,traceKnife} from '../../../shared/melee.js';
import {smokeRadius,firePulse,FIRE_PERIOD_MS,FIRE_START_MS,blastDamage} from '../../../shared/utility-envelope.js';
import * as terminal from './port-zone.mjs';
import {sightHeight} from './siege-motion.mjs';

const aim=(yaw,pitch)=>({x:-Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)});
const clearPath=(zone,a,b)=>zone.barrier(a.x,a.y+.08,a.z,b.x-a.x,b.y+.92-a.y,b.z-a.z,1)>=.999;
const alive=b=>b.infected&&!b.respawning&&b.hp>0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function occluded(a,b,cloud){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
  const t=Math.min(1,Math.max(0,((cloud.x-a.x)*x+(cloud.y-a.y)*y+(cloud.z-a.z)*z)/(x*x+y*y+z*z||1)));
  return (a.x+t*x-cloud.x)**2+(a.y+t*y-cloud.y)**2+(a.z+t*z-cloud.z)**2<cloud.radius**2;
}
// The port's height field includes the angled ramp surfaces. Test one
// axis at a time to retain tangential speed when grazing a container.
// Continuous line-of-flight against the rendered level, including thin
// railing bars and sloped panels. The short forward extension keeps the
// centre of the projectile one radius outside the struck plane.
function castFlight(m,dt,sweep){
  const radius=.054,hit=m.contact??(m.contact={});
  let left=dt;
  for(let i=0;i<4&&left>1e-6;i++){
    const vx=m.vx,vy=m.vy-m.w.gravity*left*.5,vz=m.vz;
    const speed=Math.hypot(vx,vy,vz);
    if(speed<.00001){m.vy-=m.w.gravity*left;break;}
    const x=vx/speed,y=vy/speed,z=vz/speed;
    const target=speed*left+radius;
    const d=sweep(m.x,m.y,m.z,x,y,z,target,hit,2);
    if(d>=target){
      m.x+=vx*left;m.y+=vy*left;m.z+=vz*left;m.vy-=m.w.gravity*left;
      break;
    }
    const {nx,ny,nz}=hit;
    const travel=Math.max(0,d-radius),t=travel/speed;
    // Offset on the contact normal, even for a grazing shot.
    const depth=radius+.001+(d-travel)*(nx*x+ny*y+nz*z);
    m.x+=x*travel+nx*depth;m.y+=y*travel+ny*depth;m.z+=z*travel+nz*depth;
    m.vy-=m.w.gravity*t;left-=t;
    const closing=Math.max(0,-(m.vx*nx+m.vy*ny+m.vz*nz));
    const friction=ny>.62?.68:.89;
    const bounce=closing*(friction+m.w.bounce);
    m.vx=m.vx*friction+nx*bounce;
    m.vy=m.vy*friction+ny*bounce;
    m.vz=m.vz*friction+nz*bounce;
    m.bounced||=closing>1.4;
    if(ny>.65){
      if(m.w.effect==='fire')return true;
      if(Math.abs(m.vy)<.45&&Math.hypot(m.vx,m.vz)<.6){
        m.rest=true;m.vx=m.vy=m.vz=0;break;
      }
    }
  }
  return false;
}
export function flight(m,dt,zone=terminal){
  const {inside,ground,surface}=zone;
  const span=surface?{}:null;
  const free=(x,z)=>inside(x,z)&&(surface?surface(x,z,.038,m.y,span):ground(x,z)<=m.y+.015);
  m.bounced=false;
  if(m.rest)return false;
  if(zone.sweep)return castFlight(m,dt,zone.sweep);
  const bounce=m.w.bounce;
  const steps=Math.max(1,Math.ceil(Math.hypot(m.vx,m.vy,m.vz)*dt/.14));
  const h=dt/steps;
  for(let i=0;i<steps;i++){
    const x=m.x+m.vx*h,z=m.z+m.vz*h;
    if(free(x,m.z))m.x=x;else{m.bounced||=Math.abs(m.vx)>1.4;m.vx*=-bounce;}
    if(free(m.x,z))m.z=z;else{m.bounced||=Math.abs(m.vz)>1.4;m.vz*=-bounce;}
    const valid=surface?.(m.x,m.z,0,m.y,span);
    const floor=(valid?span.floor:ground(m.x,m.z,0,m.y))+.065;
    m.vy-=m.w.gravity*h;m.y+=m.vy*h;
    if(valid&&m.y>span.ceiling-.05){m.bounced||=Math.abs(m.vy)>1.4;m.y=span.ceiling-.05;m.vy=-Math.abs(m.vy)*bounce;}
    if(m.y<=floor){
      m.bounced||=m.vy< -1.4;
      m.y=floor;m.vy=Math.abs(m.vy)*bounce;
      m.vx*=.68;m.vz*=.68;
      if(m.w.effect==='fire')return true;
      if(m.vy<.45&&Math.hypot(m.vx,m.vz)<.6){m.rest=true;break;}
    }
  }
  return false;
}
export class Ordnance{
  constructor(g){
    this.g=g;this.missiles=[];this.zones=[];this.lastSlash=-Infinity;this.fireNumber=0;
  }
  blocked(a,b){
    for(const z of this.zones)if(z.kind==='smoke'&&occluded(a,b,z))return true;
    return false;
  }
  lure(a){
    for(const z of this.zones)if(z.kind==='decoy'&&gap(a,z)<11)return z;
    return null;
  }
  blade(heavy){
    const g=this.g,p=g.p;
    const direction=aim(p.yaw,p.pitch);
    const targets=g.bots.filter(alive).map(b=>({id:b.i,x:b.x,y:b.y,z:b.z,yaw:b.look,team:'T',alive:true}));
    const hit=traceKnife({origin:{x:p.x,y:p.y+sightHeight(p),z:p.z},direction,heavy,shooter:p,players:targets,
      raycastWorld:(o,d,r)=>{const t=g.bio.intercept(d,r);return t<r?t:null;}});
    const first=g.now-this.lastSlash>850;
    this.lastSlash=g.now;
    g.nextShot=g.now+knifeInterval(heavy)*1000;
    g.emit('blade',{heavy,wall:hit.hitWorld});
    if(hit.hitId!==null){
      const damage=knifeDamage({heavy,first,backstab:hit.backstab})*g.bonus.power;
      // Melee checked the wall but still has to pass a deployed shield.
      g.bio.damage(g.bio.players[hit.hitId],damage,false,p,false,1,'knife');
    }
  }
  utility(type,weapon,origin=this.g.p){
    const {x,y,z}=origin;
    this.g.emit('utility',{type,weapon,playerId:0,shooterId:0,origin:{x,y,z}});
  }
  cancel(){
    const p=this.g.p;
    if(p.grenadeState)this.utility('grenade_cancelled',p.grenadeState.weapon);
    p.grenadeState=null;
  }
  trigger(input){
    const g=this.g,p=g.p,w=g.weapon;
    if(g.releaseAt){
      if(g.now>=g.releaseAt){
        g.releaseAt=0;
        g.bag.equip(p.bind>0?'knife':g.bag.returnGun,true);
      }
      return;
    }
    if(g.now+1e-6<g.nextShot)return;
    const fire=input.fire||input.tap,alt=input.alt||input.altTap;
    if(w.slot===3){
      if(fire||alt)this.blade(!!alt);
      return;
    }
    if(!p.ammo)return;
    if(fire||alt){
      const mode=fire&&alt?'lob':alt?'drop':'full';
      if(!p.grenadeState){
        p.grenadeState={state:'primed',weapon:w.id,mode};
        this.utility('grenade_primed',w.id);
      }
      else if(mode==='lob')p.grenadeState.mode=mode;
      if(input.fire||input.alt)return;
    }
    if(!p.grenadeState)return;
    const {mode}=p.grenadeState;
    p.grenadeState=null;
    this.utility('grenade_thrown',w.id);
    const d=aim(p.yaw,p.pitch+.16*(1-Math.min(1,Math.abs(p.pitch)/1.57)));
    const speed=w.throwSpeed*(mode==='lob'?.64:mode==='drop'?.31:1);
    this.missiles.push({x:p.x,y:p.y+sightHeight(p)-.06,z:p.z,w,age:0,
      vx:d.x*speed+p.vx,vy:d.y*speed+p.vy,vz:d.z*speed+p.vz});
    p.ammo=--g.bag.stock[w.id];g.releaseAt=g.now+470;g.emit('toss',{mode});
  }
  detonate(m){
    const {w}=m,g=this.g;
    const kind=w.effect||({hegrenade:'he',flashbang:'flash',smokegrenade:'smoke'})[w.id];
    const z={x:m.x,y:m.y,z:m.z,kind,w,age:0,life:w.duration||.42,next:FIRE_START_MS,radius:w.radius};
    if(kind==='fire'||kind==='decoy'||kind==='smoke')z.y=g.zone.ground(z.x,z.z,0,z.y)+.08;
    if(kind==='fire'&&this.zones.some(c=>c.kind==='smoke'&&gap(c,z)<c.radius)){
      this.utility('fire_failed',w.id,m);return;
    }
    if(kind==='fire')z.id=++this.fireNumber;
    if(kind!=='decoy')this.utility(({fire:'fire_started',he:'explosion'})[kind]||kind,w.id,m);
    if(kind==='smoke'){
      this.zones=this.zones.filter(c=>{
        if(c.kind!=='fire'||gap(c,z)>w.radius)return true;
        this.utility('fire_extinguished',c.w.id,c);return false;
      });
      z.radius=smokeRadius(w.radius,0,z.life);
    }
    if(kind==='he'||kind==='flash'){
      z.life=.42;
      for(const b of g.bots){
        if(!alive(b)||!clearPath(g.zone,m,b))continue;
        const d=Math.hypot(b.x-m.x,b.y+.88-m.y,b.z-m.z);
        if(kind==='he'){
          const hit=Math.round(blastDamage(w.id,w,d)*3.5);
          if(hit)g.bio.damage(b,hit,false,g.p,true,1,w.id);
        }else if(d<15){
          const facing=(Math.sin(b.look)*(b.x-m.x)+Math.cos(b.look)*(b.z-m.z))/(d||1);
          b.blind=Math.max(b.blind||0,(1-d/15)*(facing>0?3.2:1.35));
          b.attack=0;b.aimAt=null;b.think=0;
        }
      }
    }
    if(!g.done){this.zones.push(z);g.emit('detonate',kind);}
  }
  update(dt){
    const g=this.g;
    for(let i=this.missiles.length-1;i>=0;i--){
      const m=this.missiles[i];
      m.age+=dt;
      if(flight(m,dt,g.zone)||m.age>=m.w.fuse){
        this.missiles.splice(i,1);this.detonate(m);
      }else if(m.bounced&&m.age>=(m.bounceAt||0)){
        this.utility('grenade_bounce',m.w.id,m);m.bounceAt=m.age+.098;
      }
    }
    for(let i=this.zones.length-1;i>=0;i--){
      const z=this.zones[i];z.life-=dt;z.age+=dt;
      if(z.life<=0){
        this.zones.splice(i,1);
        if(z.kind==='decoy')this.utility('explosion',z.w.id,z);
        continue;
      }
      if(z.kind==='decoy'&&z.age>=(z.rattleAt||0)){
        g.emit('remoteShot',z);
        z.pops=(z.pops||0)+1;z.rattleAt=z.age+(z.pops%3?.135:1.23);
      }
      if(z.kind==='smoke')z.radius=smokeRadius(z.w.radius,z.age,z.life);
      if(z.kind==='fire'&&z.age*1000>=z.next){
        const damage=firePulse(z.next,z.w.damage)*3;
        z.next+=FIRE_PERIOD_MS;
        for(const b of g.bots)if(alive(b)&&gap(b,z)<z.radius&&clearPath(g.zone,z,b))
          g.bio.damage(b,damage,false,g.p,true,1,z.w.id);
      }
    }
  }
}
