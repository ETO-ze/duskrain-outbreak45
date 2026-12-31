import {defenseLines} from './defense-lines.mjs';
import {teamPosts} from './recorded-posts.mjs';
import {tuck} from './siege-motion.mjs';

const gap=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const cache=new WeakMap(),recorded=new WeakMap();
function compile(zone,lines,store){
  if(!zone.nodes||!zone.motion||!lines[zone.id])return [];
  if(store.has(zone))return store.get(zone);
  const list=[];
  for(const {name,yaw,pitch,approach,path,alternates=[]} of lines[zone.id]){
    const append=(points,angle,tilt)=>{
      const steps=points.map(([x,z,h,jump])=>({x,z,y:zone.ground(x,z,zone.motion.radius,h),jump:!!jump}));
      // A changed level may invalidate a support. Never aim at empty air
      // or a floor on the other side of a roof.
      if(steps.some((p,i)=>Math.abs(p.y-points[i][2])>.12||!zone.allows(p.x,p.z,p.y)))return;
      // Trim the idle sweep beside a wall without changing the centre of
      // the recorded view. Combat still follows a visible opponent.
      let sweep=.37;
      if(approach){
        const at=steps.at(-1);
        const clear=v=>zone.barrier(at.x,at.y+1.48,at.z,-Math.sin(v),-.07,-Math.cos(v),5)>=4;
        while(sweep>0&&(!clear(angle-sweep)||!clear(angle+sweep)))sweep=Math.max(0,sweep-.04);
      }
      list.push({name,yaw:angle,pitch:tilt,approach,steps,sweep});
    };
    append(path,yaw,pitch);
    for(const [x,z,y,angle,tilt] of alternates){
      append([...path.slice(0,-1),[x,z,y,path.at(-1)[3]]],angle,tilt);
    }
  }
  store.set(zone,list);return list;
}
export const postsFor=zone=>compile(zone,defenseLines,cache);
export const recordedFor=zone=>compile(zone,teamPosts,recorded);
export function sendToPost(a,post,now=0){
  a.post={...post,index:0,tries:0,since:now,held:false};
  a.plan=a.trail=null;
}
// Navigation edges count grid cells. A vent transfer can be one edge but
// costs multiple seconds in the air. Do not send a runner on a free detour.
function approach(zone,b,to){
  let cost=zone.travel(b,to,0);
  if(!zone.vents||cost>50)return cost;
  let y=b.y;
  for(const node of zone.breadcrumb(b,to,110)){
    if(node.y>y+zone.motion.step){
      const pad=zone.vents.find(v=>v.landings.some(a=>a.id===node.id));
      if(pad){
        const {gravity}=zone.motion;
        const time=(pad.vy+Math.sqrt(Math.max(0,pad.vy**2-2*gravity*(node.y-y))))/gravity;
        cost+=4.45*time;
      }
    }else if(node.y<y-1)cost+=4.45*Math.sqrt(2*(y-node.y)/zone.motion.gravity);
    y=node.y;
  }
  return cost;
}
// Keep the rotation stable within a match without consuming combat RNG.
// Different recordings of the same perch are alternative fields of fire.
const rotations=new WeakMap();
function assignRecorded(bio,k,vantages){
  const {zone,g}=bio,posts=recordedFor(zone);
  if(!posts.length)return;
  const match=g.match||g;
  if(!rotations.has(match))rotations.set(match,k);
  const turn=rotations.get(match)+(match.round||1)-1;
  const lanes=new Map();
  for(const p of posts){
    if(!lanes.has(p.approach))lanes.set(p.approach,[]);
    lanes.get(p.approach).push(p);
  }
  // Leave riflemen to cover the approaches. Use two different central
  // overlooks and rotate the long trips to the north vent and west stairs.
  const order=bio.wind?['window',turn%2?'stairs':'vent','central','central']:
    ['north','gifts','bridge','roof',turn%2?'eaves':'awning'];
  const free=g.bots.filter(a=>!a.post);
  for(const lane of order){
    if(free.length<2)break;
    const list=lanes.get(lane);
    if(!list?.length)continue;
    const [post]=list.splice(turn%list.length,1);
    const entry=post.steps[0],cost=free.map(b=>approach(zone,b,entry));
    const best=Math.min(...cost);
    if(best>110)continue;
    const [chosen]=free.splice(cost.indexOf(best),1);
    sendToPost(chosen,post);
    vantages.push({at:post.steps.at(-1),cover:0});
  }
}
export function assignPosts(bio){
  const posts=postsFor(bio.zone),bots=bio.g.bots;
  if(!bots.length||!posts.length)return;
  // Keep several defenders at the normal bridge, vent and flanking lanes.
  // Draw from the already shuffled starts instead of changing combat RNG.
  const count=Math.min(posts.length,bio.wind?3:5,bots.length);
  const k=Math.abs(Math.round(bots[0].x*37+(bots[1]?.z||0)*23));
  const vantages=[];
  for(let n=0;n<count;n++){
    const post=posts[(k+n)%posts.length],entry=post.steps[0];
    let best=39,chosen;
    for(const b of bots)if(!b.post){
      const d=approach(bio.zone,b,entry);
      if(d<best){best=d;chosen=b;}
    }
    if(chosen){
      sendToPost(chosen,post);
      vantages.push({at:post.steps.at(-1),cover:0});
    }
  }
  assignRecorded(bio,k,vantages);
  // Pair the remaining riflemen with exposed lookouts. Leave room to move
  // and keep the wind shafts covered by their original sentries.
  const angles=[...bio.zone.holds].map(([x,z,y])=>({x,z,y}));
  if(bio.wind){
    const free=bots.filter(b=>!b.post);
    // Cover the exposed upper exits before filling lower windows. Several
    // sentries start at ground level already, so the top deck needs a pair.
    for(const point of angles.sort((a,b)=>b.y-a.y)){
      if(!free.length)break;
      const costs=free.map(b=>approach(bio.zone,b,point));
      const [defender]=free.splice(costs.indexOf(Math.min(...costs)),1);
      defender.hold=point;
    }
    return;
  }
  for(const b of bots){
    if(b.post)continue;
    let best=12,slot,watch;
    for(const c of vantages)for(const point of angles){
      const separation=gap(c.at,point);
      if(separation<3.7||separation>14||!bio.zone.sight(point,c.at))continue;
      const cost=Math.abs(separation-8)+4*c.cover+gap(b,point)*.135;
      if(cost<best){best=cost;slot=point;watch=c;}
    }
    if(slot){
      b.hold=slot;watch.cover++;
      angles.splice(angles.indexOf(slot),1);
    }
  }
}
function release(a){
  a.post=a.hunt=a.plan=a.trail=null;
}
export function launch(a,zone,goal,hunt){
  const {motion:m}=zone;
  a.vy=hunt?(a.apex?10.36:9.2)*(a.haste||1):m.jump;
  a.grounded=false;a.plan=a.trail=null;a.evade=0;
  const crouch=goal.y-a.y>a.vy*a.vy/(2*m.gravity)-.12;
  if(crouch){
    a.eyeLevel??=1.48;
    tuck(a,true,zone);
  }
  a.leap={goal,hunt,guided:!!(a.post?.approach||a.hunt)};
  a.jumpWait=hunt?(a.apex?2.65:3.5):.65;
}
// A recorded line is an ordered series of supported positions. Walking
// uses the normal graph. A jump starts only within reach of its take-off.
export function defend(a,zone,now){
  if(a.leap&&a.grounded){
    if(a.leap.guided){a.vx*=.15;a.vz*=.15;}
    a.leap=null;
  }
  if(a.crouch&&a.grounded&&zone.motion){
    tuck(a,false,zone);
    // Bot eyes do not run the first-person stance interpolator. Restore
    // their shooting origin only if the standing hull actually fits.
    if(!a.crouch)a.eyeLevel=1.48;
  }
  const p=a.post;
  if(!p)return null;
  if(a.infected||a.fighter?.mode==='blade'){release(a);return null;}
  return followLine(a,zone,p,now);
}
function followLine(a,zone,p,now){
  const goal=p.steps[p.index],d=gap(a,goal);
  const onFloor=a.grounded&&Math.abs(a.y-goal.y)<.23;
  if(p.held){
    if(onFloor&&d<1.1)return goal;
    p.held=false;p.since=now;
  }
  if(!a.grounded)return goal;
  const last=p.index===p.steps.length-1;
  const radius=p.approach ? .14 : last ? .52 : .27;
  if(onFloor&&d<radius){
    if(last){
      p.held=true;p.since=now;return goal;
    }
    const next=p.steps[p.index+1];
    if(next.jump){
      if(a.jumpWait||a.bind)return goal;
      launch(a,zone,next,false);
    }
    p.index++;p.since=now;return next;
  }
  // On a knock-off, head back to a supported take-off instead of running
  // at the wall below the perch. A staircase can itself climb several metres.
  const fell=p.approach&&p.index>0&&a.y<Math.min(goal.y,p.steps[p.index-1].y)-.6;
  const timeout=p.approach&&!p.index?30:12;
  if(fell||(goal.jump&&!onFloor)||now-p.since>timeout){
    a.plan=a.trail=null;
    if(++p.tries>2){release(a);return null;}
    p.index=0;p.since=now;
  }
  return p.steps[p.index];
}
// The walk graph has no nodes on the isolated bridge, roofs or gift stacks.
// For an occupied perch, enter by the same route as the survivor. The player
// can also use these perches. No steering through a floor or across a gap.
function occupied(zone,t){
  if(!t||t.infected)return;
  if(t.post?.approach&&t.post.steps.length>1&&t.post.index>0)return t.post;
  if(t.i||!t.grounded)return;
  let best=2.4,match;
  for(const p of recordedFor(zone)){
    if(p.steps.length<2)continue;
    const at=p.steps.at(-1),d=gap(at,t);
    if(d<best&&Math.abs(at.y-t.y)<.55&&zone.straight(at,t)){match=p;best=d;}
  }
  return match;
}
export function pursuePost(a,zone,enemy,now){
  const line=occupied(zone,enemy);
  if(!line){
    if(a.hunt){a.hunt=a.plan=a.trail=null;}
    return null;
  }
  if(gap(a,enemy)<2.3&&Math.abs(a.y-enemy.y)<.8&&zone.straight(a,enemy)){
    a.hunt=null;
    return enemy;
  }
  if(a.hunt?.target!==enemy||a.hunt.steps!==line.steps){
    if(!a.grounded)return null;
    // An infection on the same upper deck need not return downstairs.
    const {steps}=line;
    let index=0;
    for(let i=steps.length-1;i>0;i--){
      const p=steps[i];
      if(gap(a,p)<18&&Math.abs(a.y-p.y)<.55&&zone.straight(a,p)){index=i;break;}
    }
    a.hunt={steps,index,approach:line.approach,target:enemy,tries:0,since:now};
    a.plan=a.trail=null;
  }
  return followLine(a,zone,a.hunt,now);
}
// The same jump is available to a pursuing carrier. Do not sail over a
// defender already in melee range or jump at a target through a solid roof.
export function pursueLedge(a,zone,enemy,d){
  // The optional rooms validate jumps to off-graph platforms separately.
  // Leave room to line up the takeoff instead of jumping into the floor.
  if(zone.squad&&(a.runUp?.target===enemy||a.vaultTarget===enemy))return;
  if(!zone.motion||!a.grounded||a.jumpWait||a.attack||a.heavyWind||a.ray||d>3.75)return;
  const rise=enemy.y-a.y;
  if(rise<.75||rise>2.56||d<1.15&&rise<1.7||!enemy.grounded)return;
  if(!zone.sight({...a,y:a.y+Math.min(1.52,rise)},enemy))return;
  launch(a,zone,enemy,true);
}
// The beam's red tell commits to a bearing shortly before the discharge.
// Pick one supported side-step. A narrow beam or ledge may have no exit.
export function evadeRay(b,zone){
  const ray=b.rayThreat;
  if(!ray)return null;
  if(!ray.ray||ray.rayTarget!==b||b.infected){
    b.rayThreat=b.dodge=null;return null;
  }
  if(!b.grounded||b.blind||b.bind||b.fighter?.dash||ray.ray>.3-.024*(b.i%4))return null;
  if(b.dodge!==null)return b.dodge;
  b.dodge=false;
  const d=gap(b,ray);
  if(d<1||!zone.sight(b,ray))return null;
  const side=b.i%2?1:-1;
  for(const k of [side,-side]){
    const to={x:b.x+k*(b.z-ray.z)*1.27/d,z:b.z-k*(b.x-ray.x)*1.27/d,y:b.y};
    if(zone.straight?.(b,to)){
      b.plan=b.trail=null;
      return b.dodge=to;
    }
  }
  return null;
}
export function jumpVelocity(a,zone,dt){
  const {goal}=a.leap,{gravity,airAccel,run}=zone.motion;
  const eta=(a.vy+Math.sqrt(Math.max(0,a.vy*a.vy+2*gravity*(a.y-goal.y))))/gravity;
  const dx=goal.x-a.x,dz=goal.z-a.z;
  const brake=a.leap.guided ? .028 : .095;
  const scale=1/Math.max(brake,eta,Math.hypot(dx,dz)/run);
  const x=dx*scale-a.vx,z=dz*scale-a.vz;
  const gain=Math.min(1,dt*airAccel*run/(Math.hypot(x,z)||1));
  a.vx+=x*gain;a.vz+=z*gain;
}
