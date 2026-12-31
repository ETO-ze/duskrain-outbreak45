// Poses for the fitted adult rig. Right-handed, local forward is -Z.
// Advance feet by travelled metres and offset the hips between contacts.
const clamp=x=>Math.min(1,Math.max(0,x));
const tau=2*Math.PI;
const ease=t=>t*t*(3-2*t);
const cycleMetres=tau/2.62;
function plant(rig,d,phase,steps,rest,air,wide){
  const thigh=rig['thigh'+d],shin=rig['shin'+d],foot=rig['foot'+d];
  const g=(phase/tau+(d===1?0:.5))%1;
  // Contact sweeps backward at ground speed. The free ankle returns on
  // a Hermite curve matching the same speed at toe-off and heel strike.
  const support=.31,start=.5-.5*support,end=1-start;
  let z=(g-.5)*cycleMetres,lift=0,toe=0;
  if(g>end||g<start){
    const s=(g+(g<start?1:0)-end)/(1-support);
    const arc=Math.sin(s*Math.PI);
    z=cycleMetres*(support*(.5-ease(s))+(1-support)*s*(1-s)*(1-2*s));
    lift=arc*Math.max(.2,.37-.2*s);
    toe=arc*(1.46*s-1.22);
  }
  // Two-link sagittal IK using the actual fitted femur and tibia in the
  // relaxed bind pose. The ankle stays on the floor even with idle sway.
  const hip=rig.base.position.y+thigh.position.y+thigh.position.x*rig.base.rotation.z;
  const L=shin.position,R=foot.position;
  const a=Math.hypot(L.y,L.z),b=Math.hypot(R.y,R.z);
  const down=hip-.093-lift*steps-air*(d===1?.31:.16);
  z=steps*z-d*rest+air*(d===1?-.15:.21);
  const flex=Math.acos(Math.max(-1,Math.min(1,(down*down+z*z-a*a-b*b)/(2*a*b))));
  const bend=Math.atan2(-z,down)+Math.atan2(b*Math.sin(flex),a+b*Math.cos(flex));
  const upper=bend-Math.atan2(-L.z,-L.y),lower=bend-flex-Math.atan2(-R.z,-R.y);
  thigh.rotation.set(upper,0,d*(wide?.034:0));
  shin.rotation.x=lower-upper;
  foot.rotation.set(-lower+toe*steps-air*.41,-d*.089,-rig.base.rotation.z, 'XYZ');
}
export function perform(rig,id,a,t,phase,moving,preview,specimen=false){
  const {base,body,rib,neck,skull,jaw}=rig;
  const charge=!!a.charge,guard=!!a.barrierTime,air=a.grounded===false?1:0;
  const rush=id==='rush',mist=id==='mist',heavy=id==='guard',roar=id==='howl';
  const breath=Math.sin(t*2.55),sway=Math.sin(t*1.73);
  const leap=a.boost?1:0;
  const steps=moving*(1-air),stride=Math.sin(phase)*steps;
  const settle=1-steps;

  const slash=clamp((a.lash||0)/.32);
  const ready=a.attack>0?ease(clamp((.38-a.attack)/.31)):ease(clamp((slash-.61)/.39));
  const reach=Math.sin((1-slash)*Math.PI);
  const hurt=clamp((a.flash||0)/.12);
  const brace=guard?ease(clamp((.36-a.castFx)*5))*ease(clamp(a.barrierTime*6)):0;
  const bellow=roar?(charge?ease(1-a.charge/.54):Math.pow((a.wave||0)/.58,.7)):0;
  const throwArm=id==='spore'?Math.sin(clamp(1-(a.castFx||0)/.36)*Math.PI):0;
  const rest=(preview?.183:.12)*settle*(1-air);
  const lean=(specimen?-.136:0)+(mist?.14:heavy?.21:rush?.39:.277)+.23*moving+.16*leap+.18*reach-.18*hurt-.32*bellow+.1*brace;
  const twist=.24*stride+.04*sway-.22*settle+ready*.44-reach*.78;
  base.position.y=.935+.005*breath-(.065+.045*Math.cos(phase*2))*steps-.076*air-.041*ready-.057*brace-.054*(rush?1:mist?.46:0);
  base.position.x=.027*stride+.007*sway;
  base.rotation.set(0,-stride*.102,.04*stride);
  body.rotation.set(-lean*.62,twist*.39,.022*sway-.044*stride);
  rib.rotation.set(-lean*.38+.023*breath,twist*.61,.03*stride-.054*ready+.124*reach);
  neck.rotation.x=-.064+lean*.4;
  skull.rotation.set(lean*.57+.033*breath+(charge?.31:0),.08*sway-twist*.67,.048*sway-.11*hurt);
  jaw.rotation.x=-(roar?.14:.045)-.026*breath-(charge&&!roar?.19:0)-.17*reach-.54*bellow;
  skull.rotation.x+=.23*bellow;
  if(specimen)rib.scale.set(1+.12*bellow,1,1+.21*bellow);
  for(const d of [-1,1]){
    const step=stride*d;
    const lift=Math.max(0,Math.cos(phase)*d)*steps;
    const upper=rig['upper'+d],arm=rig['arm'+d],hand=rig['hand'+d];
    const attack=d>0?1:.16;
    upper.rotation.set(lean-.19+d*.18*settle+.035*breath-.68*step+(guard?1.10:charge?.6:0)+air*.44+attack*(reach*1.75-ready*.6),
      d*(.08+step*.08+reach*.22-ready*.43),d*((heavy?-.29:-.391)+.036*sway+ready*.33+.15*moving+.13*air));
    arm.rotation.set(.155+d*.23*settle+.038*breath+.12*lift+.19*moving+(guard?.66:0)+attack*(.25*reach+.45*ready),
      d*(.07+(guard?.41:0)+.075*sway),d*(-.048+ready*.22));
    hand.rotation.set(-.035+.12*sway+.15*step+.068*reach,d*.047,-d*(.052+.078*breath));
    if(specimen){
      // The new mesh is already stooped, with long, outward-reaching arms.
      upper.rotation.z+=d*.344;
      upper.rotation.x+=.22-attack*reach*.66-.44*lift;
      upper.rotation.y-=d*.09;
      arm.rotation.x-=.12+attack*.18*reach;
      hand.rotation.x-=.113;
      if(guard){
        const blend=(v,target)=>v+(target-v)*brace;
        upper.rotation.set(blend(upper.rotation.x,1.01),blend(upper.rotation.y,-d*.27),blend(upper.rotation.z,d*.11));
        arm.rotation.set(blend(arm.rotation.x,.57),blend(arm.rotation.y,d*.52),blend(arm.rotation.z,-d*.32));
        hand.rotation.set(blend(hand.rotation.x,.19),blend(hand.rotation.y,-d*.15),blend(hand.rotation.z,-d*.42));
      }
      if(mist){
        upper.rotation.x+=.17*settle+.14*steps;
        arm.rotation.x+=.28+.081*d;
        hand.rotation.y+=d*.14;
      }
      if(rush){
        arm.rotation.x+=.138*settle;
        upper.rotation.z+=d*(.13*steps+.079*settle);
      }
      if(roar){
        upper.rotation.z+=.95*d*bellow;
        upper.rotation.x-=.57*bellow;
        arm.rotation.x+=.42*bellow;
      }
      if(id==='spore'&&d===1){
        arm.rotation.x+=.25+.41*throwArm;
        upper.rotation.x+=1.11*throwArm;
        upper.rotation.y+=.25*throwArm;
      }
    }
    plant(rig,d,phase,steps,rest,air,heavy);
  }
}
