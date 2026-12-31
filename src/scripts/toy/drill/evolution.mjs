// Optional health-based infection. Progress belongs to this round and to
// one faction, never to the player's persistent equipment or skill points.
export class Evolution{
  constructor(bio){
    this.bio=bio;
    for(const a of bio.players)this.reset(a);
  }
  reset(a){
    a.momentum=0;a.veteran=false;
    if(a.infected){
      if(!this.bio.park)a.hp=a.max=Math.round(a.max*(a.mother?1.98:1.64));
      a.haste=1.07;
    }else a.haste=1;
  }
  gain(a,points){
    if(!a||a.veteran||a.hp<=0||a.respawning||points<=0)return;
    a.momentum=Math.min(100,a.momentum+points);
    if(a.momentum<100)return;
    a.veteran=true;
    // Award the extra capacity once. Switching weapons or taking a
    // supply cannot turn it into a repeatable heal.
    const gain=a.infected?270:a.fighter?300:20;
    a.hp+=gain;a.max+=gain;
    if(a.infected)a.haste=1.12;
    if(a===this.bio.g.p){a.health=a.hp;this.bio.g.emit('promoted',a.infected);}
  }
  // Carriers earn rage by taking damage and landing attacks. A survivor
  // earns morale on actual damage; helping a team kill is worth a little
  // even to the survivors who are reloading.
  damage(a,b,points){
    if(!points)return;
    this.gain(a,points*.043);
    if(b.hp>0)this.gain(b,points*.018);
    else for(const ally of this.bio.players)if(!ally.infected)this.gain(ally,ally===a?11:3);
  }
  contact(a,b,amount){
    const g=this.bio.g;
    const points=Math.min(b.hp,Math.round(amount*(1+a.momentum*.002)));
    b.hp-=points;b.immune=b.fighter?.28:.44;b.flash=.16;
    this.gain(a,b.hp?18:29);
    if(a===g.p){this.bio.impact+=points;g.emit('impact',{head:false,amount:points});}
    if(b===g.p){b.health=b.hp;g.emit('hurt',a);}
    return b.hp===0;
  }
}
