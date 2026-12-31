// Local fireteam decisions for the extra rooms. The shared contact is a
// snapshot taken by someone who can see the threat, never a live waypoint.
const living=a=>!!a&&a.hp>0&&!a.respawning;
const rifleman=a=>living(a)&&!a.infected&&!a.blind&&!a.fighter;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const bearing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const signed=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const seeing=(a,now)=>a.contact?.until>now&&living(a.contact.by)&&!a.contact.by.infected;

export function resetOrders(b){
  b.lastSeen=b.broadcastTarget=null;b.broadcastAt=0;
  b.alert=b.tracked=b.contact=b.order=b.progressMark=b.probe=b.exitDeck=null;
  b.alertUntil=b.focusTime=b.readyAt=b.nextProbe=b.regroupAt=b.coverAt=0;
  b.vaultTarget=b.bridge=b.runUp=null;b.nextVault=b.lookForEdge=0;
  b.evade=b.stuckSec=0;
}

export function relay(bio,b,enemy){
  if(!living(enemy)||enemy.veil||!rifleman(b))return;
  const now=bio.g.elapsed;
  if(b.broadcastAt>now&&b.broadcastTarget===enemy)return;
  b.broadcastAt=now+.19;b.broadcastTarget=enemy;
  const contact={x:enemy.x,y:enemy.y,z:enemy.z,by:b,until:now+1.14};
  let help=null,nearest=11;
  for(const f of bio.g.bots){
    if(f===b||!rifleman(f))continue;
    const r=gap(f,b);
    if(r>10)continue;
    // While engaged, keep the contact in our own lane. A report from the
    // other end of a long room must not constantly reset a nearer warning.
    if(f.aimAt&&f.aimAt!==enemy)continue;
    if(f.alert!==enemy&&seeing(f,now)&&gap(f,f.contact)+1.75<gap(f,contact))continue;
    f.alert=enemy;f.alertUntil=contact.until;f.contact=contact;
    if(f.aimAt||f.bind||!f.post?.held||f.cool>.48||r>=nearest||!f.grounded)continue;
    if(Math.abs(f.y-contact.y)>2.6||gap(f,contact)>18)continue;
    nearest=r;help=f;
  }
  if(help){
    contact.wing=help.i;
    // Respond to a fresh warning without waiting for a patrol order to expire.
    if(!(help.coverAt>now))help.order=null;
  }
}

// A defender can turn while the magazine is out. Lost sight means looking
// at the last reported corner. No shots can be issued from that report.
export function watch(b,visible,now,dt,idle){
  let wanted=idle;
  if(visible&&!b.blind){
    wanted=bearing(b,visible);
    const c=b.lastSeen??(b.lastSeen={});
    c.x=visible.x;c.y=visible.y;c.z=visible.z;c.until=now+.56;
  }else if(!b.blind&&b.lastSeen?.until>now){
    wanted=bearing(b,b.lastSeen);
  }else if(!b.blind&&seeing(b,now)){
    wanted=bearing(b,b.contact);
  }
  const speed=visible?13.7+(b.i%4)*.56:7.45;
  const arc=signed(wanted-b.look),step=dt*speed;
  b.look=signed(b.look+Math.max(-step,Math.min(step,arc)));
}

export function onTarget(b,t,range){
  // Close-range tracking allows for a body-width target and one step of turn.
  return Math.abs(signed(bearing(b,t)-b.look))<.074+Math.atan2(.37,Math.max(.5,range));
}

export function canTopUp(bio,b){
  if(b.magazine<4||bio.prep)return true;
  for(const f of bio.g.bots){
    if(f===b||!rifleman(f)||f.cool<=.6||gap(f,b)>7.66)continue;
    if(bio.zone.sight(b,f))return false;
  }
  return true;
}

export function supportingAngle(bio,b,now){
  if(!b.post?.held||!seeing(b,now)||b.cool>.48||b.coverAt>now||b.contact.wing!==b.i)return;
  const z=bio.zone,c=b.contact;
  b.coverAt=now+.82;
  const range=gap(b,c);
  if(range<5.2||range>18||z.sight(b,c))return;
  // Peek from the same walkable deck, keeping the route back to cover.
  const az=Math.atan2(c.z-b.z,c.x-b.x);
  let score=-Infinity,choice;
  for(const side of [1,-1])for(const offset of [1.49,1.02,1.937]){
    const a=az+side*offset;
    for(const length of [1.38,2.86]){
      const candidate={x:b.x+length*Math.cos(a),y:b.y,z:b.z+length*Math.sin(a)};
      const p=z.nearest(candidate);
      if(Math.abs(p.y-b.y)>.49||gap(candidate,p)>.59||gap(c,p)<5.04||
         !z.straight(b,p)||!z.sight(p,c))continue;
      let separation=4.8;
      for(const mate of bio.g.bots){
        if(mate===b||!rifleman(mate))continue;
        separation=Math.min(separation,gap(p,mate),mate.order?.to?gap(p,mate.order.to):Infinity);
      }
      if(separation<1.3)continue;
      const value=separation-length*.54+.1*gap(p,c);
      if(value>score){score=value;choice=p;}
      break;
    }
  }
  return choice;
}
