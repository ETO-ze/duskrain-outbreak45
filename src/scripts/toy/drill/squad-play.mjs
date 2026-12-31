import {launch,sendToPost} from './defense.mjs';
import {supportingAngle} from './squad-watch.mjs';
import {vault,crossDeck,approach} from './squad-vault.mjs';
export {relay as report,watch,onTarget,canTopUp,resetOrders} from './squad-watch.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y);
const active=a=>a&&a.hp>0&&!a.respawning;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Awakening happens in place. A separated patrol offers warning time while a
// carrier inside a tightly packed squad would convert it before anyone can turn.
export function outbreakPair(bio,order,role){
  const player=bio.g.p;
  const isolation=new Map();
  for(const a of order){
    let near=18,second=18;
    for(const b of bio.players){
      if(a===b)continue;
      const d=distance(a,b);
      if(d<near){second=near;near=d;}else second=Math.min(second,d);
    }
    isolation.set(a,{near,second,roll:bio.random()});
  }
  // Confined corridors need a longer warning than the open quarries, where
  // several riflemen can fire at a newly revealed carrier immediately.
  const reach={map11:3.35,map17:13,map26:6.6,map31:11,map35:12,map38:8.2}[bio.zone.id]??4.3;
  const select=first=>{
    let best=-Infinity,pick;
    for(const a of order){
      if(a===first||a===player)continue;
      const spread=first?Math.min(11,distance(first,a))*.31:0;
      const keepClear=role==='human'&&distance(a,player)<6?10:0;
      const {near,second,roll}=isolation.get(a);
      const warning=near<2.7?6:0;
      // One outside carrier and one nearer the defenders. Neither can
      // materialize beside the player when they selected the human role.
      const score=(first?-Math.abs(near-(bio.evolution?reach*.93:reach)):Math.min(8,near)+.15*Math.min(9,second))+
        roll*4.5+spread-keepClear-warning;
      if(score>best){best=score;pick=a;}
    }
    return pick;
  };
  const first=role==='mother'||role==='random'&&bio.random()<2/bio.players.length?player:select(null);
  return [first,select(first)];
}

// Human aim decisions consider friends already engaging a target, changed
// magazines and an imminent grab. The caller has already checked visibility.
export function targetBias(bio,bot,target,d,previous,visible){
  if(bot.infected){
    if(!visible)return 0;
    if(d<2.5)return -6;
    let team=0;
    for(const mate of bio.g.bots){
      if(mate!==bot&&mate.infected&&active(mate)&&mate.aimAt===target&&distance(mate,target)<12)team++;
    }
    const closing=(target.x-bot.x)*target.vx+(target.z-bot.z)*target.vz;
    return (team===1?-4:0)+(target.cool>.8?-2.7:0)+(target.hp<target.max*.36?-1.8:0)+(closing<0?-1:0);
  }
  const rescue=target.aimAt&&active(target.aimAt)&&!target.aimAt.infected&&distance(target,target.aimAt)<5;
  if(d<3.6)return -10;
  const finish=target.hp<470?-3:0;
  // Two rifles cover one lane. A third may move to an unguarded approach
  // instead of pouring more rounds into a distant, already-covered threat.
  let covering=0;
  if(d>6&&!rescue&&!finish)for(const mate of bio.g.bots){
    if(mate!==bot&&!mate.infected&&active(mate)&&mate.aimAt===target&&mate.cool<.43)covering++;
  }
  const spare=Math.min(4,Math.max(0,covering-1)*1.84);
  return spare+finish-(rescue?4:0)-(target.heavyWind||target.charge?2.4:0)-(target===previous?1.5:0);
}

// A defender needs time to swing their rifle past a doorway. Short tracking
// memory prevents repeated penalties when a target ducks behind one post.
export function acquire(g,bot){
  const t=bot.aimAt;
  if(!t||bot.infected)return;
  if(bot.tracked===t&&(bot.focusTime>g.elapsed-.52||bot.lastSeen?.until>g.elapsed))return;
  const delta=Math.atan2(bot.x-t.x,bot.z-t.z)-bot.look;
  bot.tracked=t;bot.focusTime=g.elapsed;
  bot.readyAt=bot.alert===t&&bot.alertUntil>g.elapsed?g.elapsed+.04:g.elapsed+.045+.074*Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))+.011*(bot.i%4);
}

export function precision(b,t,now){
  const range=Math.max(1,flat(t,b));
  const lateral=Math.abs((t.z-b.z)*t.vx-(t.x-b.x)*t.vz)/range;
  const movement=Math.min(1,Math.hypot(b.vx,b.vz)/4.2);
  const tracking=b.alert===t&&b.alertUntil>now?0:Math.max(0,1-(now-(b.readyAt||0))/.64);
  return Math.max(.48,1-.17*movement-.15*tracking-.05*Number(!t.grounded)-
    Math.min(.19,lateral*.028)-.13*Number(!b.grounded));
}

// Let the nearest endangered squadmate spend a pulse. Other defenders
// can still repel a second attacker in their own lane, or break a bind.
export function canPulse(bio,b,t,d){
  if(b.bind||b.hero||d<1.45)return true;
  if(t.shell||t.respawning||t.hp<=0)return false;
  if(t.repelledUntil>bio.g.elapsed&&d>1.75)return false;
  for(const f of bio.g.bots){
    if(f===b||f.infected||!active(f)||f.aimAt!==t||f.skill||f.blind||f.i%3===0)continue;
    if(flat(t,f)<Math.min(3.15,d-.35)&&bio.zone.sight(f,t))return false;
  }
  return true;
}

export function heavyInReach(b,t,d){
  // A planted heavy swing takes time. Don't spend the cooldown when a
  // retreating survivor will have left the cone before the hit resolves.
  const x=t.x-b.x,z=t.z-b.z,dx=x+t.vx*.33,dz=z+t.vz*.33;
  const after=Math.hypot(dx,dz);
  return after<2.37&&dx*x+dz*z>after*d*.76;
}

function withdraw(bio,b,threat,range){
  const z=bio.zone,from=Math.atan2(b.z-threat.z,b.x-threat.x);
  const allies=bio.players.filter(a=>active(a)&&a!==b&&!a.infected&&distance(a,b)<15);
  const threats=bio.players.filter(a=>active(a)&&a.infected&&distance(a,b)<10&&
    (a===threat||!a.veil&&z.sight(b,a)));
  let best=-Infinity,to;
  const right=b.i%2?1:-1;
  // Reject a bad fall or a path across a railing before scoring the escape.
  for(const turn of [0,.64,-.64,1.21,-1.21,1.57,-1.57]){
    const angle=from+turn*right;
    for(const r of [3.65,1.75]){
      const x=b.x+r*Math.cos(angle),q=b.z+r*Math.sin(angle);
      const p=z.nearest({x,z:q,y:b.y});
      if(Math.hypot(p.x-x,p.z-q)>.63||!z.straight(b,p))continue;
      const safe=threats.reduce((m,a)=>Math.min(m,distance(a,p)),range+5);
      if(safe<range-.35)continue;
      const cover=allies.reduce((sum,a)=>{
        const gap=distance(a,p);
        return sum+(gap<1.2?-3:gap<7&&a.cool<.5?.68:gap<9?.21:0);
      },0);
      const line=z.sight(p,threat);
      const aim=(b.cool>.55?!line:line)?.9:0;
      const score=safe+Math.min(3,cover)+aim-.25*Math.abs(turn);
      if(score>best){best=score;to=p;}
      break;
    }
  }
  return to;
}

function regroup(bio,b){
  if(bio.humans<2||!b.post?.held||b.regroupAt>bio.g.elapsed)return;
  let best=Infinity,help;
  for(const teammate of bio.players){
    if(teammate===b||!active(teammate)||teammate.infected)continue;
    const d=distance(b,teammate);
    if(d<7&&bio.zone.sight(b,teammate))return;
    if(d>32||!teammate.aimAt&&bio.humans>5)continue;
    if(d<best){best=d;help=teammate;}
  }
  if(!help)return;
  let next,cost=Infinity;
  for(const [x,z,y] of bio.posts){
    const p={x,z,y},d=distance(help,p);
    if(d<1.55||d>7||!bio.zone.sight(help,p))continue;
    if(bio.players.some(a=>a!==b&&active(a)&&!a.infected&&
       (distance(a,p)<1.2||a.hold&&distance(a.hold,p)<.8)))continue;
    const gap=bio.zone.travel(b,p,bio.g.elapsed);
    if(gap<cost&&gap<35){cost=gap;next=p;}
  }
  if(next){
    // Commit to the new route, or the normal post logic would pull this
    // soldier back as soon as their previous post falls out of reach.
    b.regroupAt=bio.g.elapsed+7;
    b.hold=next;
    sendToPost(b,{name:bio.zone.label(next),steps:[next],approach:'patrol',
      yaw:Math.atan2(next.x-help.x,next.z-help.z),pitch:.03},bio.g.elapsed);
  }
  return next;
}

function separateLane(bio,b,enemy,now){
  if(!enemy||!b.grounded||b.guard||b.hunt||b.leap||b.attack||b.landing)return;
  const d=flat(b,enemy);
  if(d<4||d>15||Math.abs(b.y-enemy.y)>1.8||!bio.zone.sight(b,enemy))return;
  // A pursuer behind a teammate cuts towards a predicted intercept instead
  // of following in a queue. No lead across walls or down a separate floor.
  const ally=bio.g.bots.find(a=>a!==b&&a.infected&&active(a)&&a.aimAt===enemy&&
    distance(b,a)<5&&flat(a,enemy)<d);
  if(!ally)return;
  const side=((enemy.x-b.x)*(ally.z-b.z)-(enemy.z-b.z)*(ally.x-b.x)>0?1:-1);
  const lead=Math.min(.52,d/19);
  const wanted={x:enemy.x+(enemy.vx||0)*lead+side*(enemy.z-b.z)*2.3/d,
    z:enemy.z+(enemy.vz||0)*lead-side*(enemy.x-b.x)*2.3/d,y:enemy.y};
  const p=bio.zone.nearest(wanted);
  if(distance(p,wanted)<1&&bio.zone.straight(b,p)&&bio.zone.sight(p,enemy))return p;
}

// A reactive command is short lived. Recheck periodically, not every tick.
export function formation(bio,b,enemy,range,dest){
  if(bio.prep||b.blind||b.bind||b.charge||b.ray||b.fighter||b.jet||b.attack||b.leap||b.hunt)return dest;
  const now=bio.g.elapsed;
  // Keep the chosen approach during a short drop. Otherwise a stair edge
  // can alternate the landing point and target on successive frames.
  const ramp=approach(bio.zone,b,enemy,now);
  if(ramp)return ramp;
  if(!b.grounded)return dest;
  if(!b.order||b.order.until<=now||b.order.enemy!==enemy||b.order.infected!==b.infected){
    let to;
    if(b.infected)to=separateLane(bio,b,enemy,now);
    else if(enemy&&range<10&&bio.zone.sight(b,enemy)){
      const closeQuarters=bio.zone.id==='map17'||bio.zone.id==='map31'||bio.zone.id==='map35';
      const lead=b.cool>.55?8:4.5+b.i%3*.48+(closeQuarters?1.22:0);
      if(range<lead)to=withdraw(bio,b,enemy,range);
      // Avoid walking back into a captured post while the lane is hot.
      if(!to&&dest&&range<lead+1.9&&flat(dest,enemy)<range-1){
        to={x:b.x,z:b.z,y:b.y};
      }
    }
    else if(!enemy)to=supportingAngle(bio,b,now)||regroup(bio,b);
    b.order={to,enemy,infected:b.infected,until:now+(enemy ? .32 : .77)+.016*(b.i%5)};
  }
  return b.order.to||dest;
}

// A blast or a low-gravity jump can land someone on a narrow window sill
// between two graph layers. Find a physical step off it. The closest node in
// 3D may be on the solid roof above, even when the courtyard is one step back.
export function rejoin(zone,b,nearest,now){
  const deck=crossDeck(zone,b,now);
  if(deck)return deck;
  if(b.exitDeck&&b.exitDeck.until>now&&(!b.grounded||b.y>b.exitDeck.p.y+.47))
    return b.exitDeck.p;
  b.exitDeck=null;
  // Stay on a one-way drop until landing. Halfway down a stairwell the
  // closest node can still be on the stair behind us. Steering back to it
  // catches a narrow railing and retries the same approach indefinitely.
  const drop=b.plan?.point;
  if(!b.leap&&!b.jet&&!b.landing&&!b.grounded&&b.vy<=0&&drop&&
     b.y-drop.y>.48&&flat(b,drop)<.63){
    b.exitDeck={p:drop,until:now+Math.min(1.8,.27+Math.sqrt(2*(b.y-drop.y)/zone.motion.gravity))};
    return drop;
  }
  if(!b.grounded||b.leap||b.jet||b.landing||
     Math.abs(nearest.y-b.y)<.92&&flat(b,nearest)<1.17)return;
  if(b.nextProbe>now)return;
  b.nextProbe=now+.55;
  const {radius,stand,step}=zone.motion,span={};
  let best=Infinity,to;
  for(let i=0;i<16;i++){
    const dx=Math.sin(i*Math.PI/8),dz=Math.cos(i*Math.PI/8);
    let y=b.y;
    for(let k=1;k<=20;k++){
      const x=b.x+dx*k*.18,z=b.z+dz*k*.18;
      if(!zone.surface(x,z,radius,y+step,span)||span.ceiling-Math.max(span.floor,y)<stand||
         span.floor<b.y-8.5)break;
      y=span.floor;
      if(k<7)continue;
      const p=zone.nearest({x,y,z});
      if(Math.abs(p.y-y)>.28||Math.hypot(x-p.x,z-p.z)>.41||p.y>b.y+.45)continue;
      const cost=k*.18+.25*(b.y-y)+.15*flat(nearest,p);
      if(cost<best){best=cost;to={x,y,z};}
      break;
    }
  }
  if(to){
    b.exitDeck={p:to,until:now+1.25};
    b.plan=b.trail=null;b.evade=0;
  }
  return to;
}

// Alternating between a shallow trench and the rim resets every velocity
// test. Measure net progress across both grounded and airborne contacts.
// A short hop to a later visible waypoint can clear such a seam, even in
// a low passage where the ceiling trims the top of a normal jump.
function breakLoop(b,zone,dest,now){
  const last=b.progressMark;
  if(!dest||b.attack||b.bind||b.blind||b.jet||b.leap||b.ray||b.heavyWind||b.fighter?.dash||
     (!b.infected&&b.post?.held)||distance(b,dest)<2.65){
    b.progressMark=null;
    return false;
  }
  if(!last||dest!==last.goal||Math.abs(b.y-last.y)>1.32||flat(b,last)>1.17){
    b.progressMark={x:b.x,y:b.y,z:b.z,at:now,goal:dest};
    return false;
  }
  if(now-last.at<1.16||b.jumpWait||!b.grounded)return false;
  b.progressMark=null;
  const {stand,radius}=zone.motion;
  if(!zone.allows(b.x,b.z,b.y+.49,radius,stand,0))return false;
  const path=zone.breadcrumb(b,dest,6);
  const eye={x:b.x,y:b.y+.43,z:b.z};
  for(let i=path.length-1;i>=1;i--){
    const p=path[i],range=flat(p,b);
    if(range<.64||range>2.27||p.y-b.y>1.18||p.y<b.y-.66||!zone.sight(eye,p))continue;
    if(zone.vents?.some(v=>v.landings.some(a=>a.id===p.id)))continue;
    b.order=b.probe=b.exitDeck=null;
    launch(b,zone,p,b.infected);
    return true;
  }
  return false;
}

// Detect no progress across a rolling interval rather than only velocity
// against a wall. A wedged foot can report movement while covering no ground.
export function unstick(b,zone,dest,now){
  if(vault(zone,b,dest,now)||breakLoop(b,zone,dest,now))return;
  if(!dest||!b.grounded||b.attack||b.bind||b.blind||b.leap||b.heavyWind||b.jet||b.ray||b.fighter?.dash||
      flat(b,dest)<(b.infected?1.9:.76)&&Math.abs(b.y-dest.y)<1.4){
    b.probe=null;
    return;
  }
  const last=b.probe;
  if(!last){b.probe={x:b.x,z:b.z,at:now};return;}
  if(now-last.at<.53)return;
  const movement=flat(b,last);
  b.probe={x:b.x,z:b.z,at:now};
  if(movement>.39)return;
  const waypoint=b.plan?.point||zone.nearest(b);
  b.plan=b.trail=b.order=null;
  if(!b.jumpWait&&Math.abs(b.y-waypoint.y)<1.6){
    const dx=waypoint.x-b.x,dz=waypoint.z-b.z,length=Math.hypot(dx,dz);
    const tx=length<.17?dest.x-b.x:dx,tz=length<.17?dest.z-b.z:dz;
    const scale=1.47/Math.max(.1,Math.hypot(tx,tz));
    const goal=zone.nearest({x:b.x+tx*scale,z:b.z+tz*scale,y:waypoint.y});
    if(goal.y-b.y<1.58&&goal.y-b.y>-.64&&flat(goal,b)<3&&flat(goal,b)>.28&&
      zone.allows(b.x,b.z,b.y+.97,.45,1.7,0)&&zone.sight({...b,y:b.y+.58},goal)){
      launch(b,zone,goal,b.infected);
      return;
    }
  }
  b.evade=.32;
}
