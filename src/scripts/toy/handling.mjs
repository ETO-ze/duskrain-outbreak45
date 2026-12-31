// Toy-only local room. Both the offline simulation and renderer use this
// model. A curve stores medians of the game camera's base angle, not hits.
import {observed,recoveryData} from './feel-data.mjs';
import {posture} from './stance.mjs';

export const FEEL_REVISION=3;
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,x)=>a+(b-a)*x;
const smooth=x=>x*x*(3-2*x);
const rad=Math.PI/180;
const zero=Object.freeze({pitch:0,yaw:0,heat:0});
const mode=(w,p,zoom,burst)=>Number(!!((w.burstSize&&(burst??p?.burstMode))||
  (w.zoomFovs.length>1&&(zoom??p?.zoomLevel)>0)||w.id==='m4a1'||w.id==='usp'));
function period(w,m){
  return 1000*(m&&w.burstShotInterval||w.fireInterval);
}
function timeToTenth(d,n,p){
  const late=clamp((n-d[4])/(d[5]-d[4]));
  return 1000*mix(mix(d[0],d[2],late),mix(d[1],d[3],late),posture(p));
}

// A stable, weapon-specific extension beyond the measured prefix. The
// phase is authored for this game. No assumption about the engine RNG.
function extension(d,n,m,automatic){
  const phase=d[11]*.113;
  const strength=(d[9][m]+d[10][m]*.35*Math.sin(n*.63+phase))/30;
  const up=(automatic?4.85:1.75)*(1-Math.exp(-.046*n**2));
  const lean=Math.sin(rad*d[7][m]);
  const width=clamp(d[8][m]/70)*clamp((n-2)/6);
  const sway=width*(1.32*Math.sin(n*.51+phase)+.65*Math.sin(n*1.33+phase));
  return [strength*(up+.14*Math.sin(n*.78)),strength*(lean*up+sway)];
}

function target(w,n,m){
  const d=recoveryData[w.id],c=observed[w.id];
  // The corpus uses the default firing mode. Scoped and burst variants
  // use their own profile unless it is the weapon's normal silenced mode.
  const length=c&&(!m||w.id==='m4a1'||w.id==='usp')?c.length/2:0;
  if(n<=length)return [c[n*2-2],c[n*2-1]];
  const point=extension(d,n,m,w.automatic);
  if(length&&n<length+5){
    const a=smooth((n-length)/5);
    return [mix(c[length*2-2],point[0],a),mix(c[length*2-1],point[1],a)];
  }
  return point;
}

function retain(w,chain,age,p){
  const gap=Math.max(0,age-period(w,chain.mode)-22);
  if(!gap)return 1;
  const x=gap/timeToTenth(recoveryData[w.id],chain.count,p);
  return x>=1.25?0:Math.pow(10,-1.9*x*x);
}

export function chainKick(w,chain,now,p){
  if(!chain||chain.id!==w.id||!(chain.count>0)||!recoveryData[w.id])return zero;
  const age=Math.max(0,now-chain.at),m=chain.mode||0;
  const keep=retain(w,chain,age,p);
  if(!keep)return zero;
  const [pitch,yaw]=target(w,chain.count,m);
  const t=smooth(clamp(age/Math.min(108,period(w,m)*.86)));
  // 2x is the web game's angular tuning. Decouple the bullet vector from
  // the visible camera fraction so that the latter never feeds back as aim.
  const heat=(chain.penalty||0)*Math.pow(10,-age/timeToTenth(recoveryData[w.id],chain.count,p));
  return {pitch:keep*mix(chain.fromPitch||0,pitch*2*rad,t),yaw:keep*mix(chain.fromYaw||0,yaw*2*rad,t),heat};
}

export function advanceChain(w,previous,now,revision=FEEL_REVISION,p,zoom,burst){
  const d=recoveryData[w.id];
  if(!d)return null;
  const prev=previous?.id===w.id&&now>=previous.at?previous:null;
  const before=chainKick(w,prev,now,p);
  const keep=prev?retain(w,prev,now-prev.at,p):0;
  const count=keep===1?Math.min(255,prev.count+1):1+Math.round(Math.min(12,prev?.count||0)*keep);
  const m=mode(w,p,zoom,burst);
  return {id:w.id,at:now,count,revision,mode:m,fromPitch:before.pitch,fromYaw:before.yaw,
    penalty:Math.min(.24,before.heat+d[6][m])};
}

export function classicAccuracy(base,kick){
  const inaccuracy=base.inaccuracy+(kick?.heat||0);
  return {...base,inaccuracy,total:base.spread+inaccuracy};
}
export function visualKick(kick){
  return {pitch:kick.pitch*.56,yaw:kick.yaw*.56,heat:kick.heat};
}

// Rebase against the local simulation and replay only shots without an ack.
// Do not add the same kick to the view again on every rendered frame.
export function predictChain(w,player,serverTime,arrival,pending,now,rtt=0,revision=FEEL_REVISION){
  if(!player?.alive||!recoveryData[w.id])return zero;
  let state=null;
  if(player.chain>0&&Number.isFinite(player.lastShotTime)){
    const delay=Number.isFinite(rtt)?Math.max(0,Math.min(90,rtt*.5)):0;
    state={...player.punch,id:w.id,count:player.chain,at:arrival-Math.max(0,serverTime-player.lastShotTime)-delay,revision};
  }
  for(const shot of pending){
    if(shot.weapon===w.id)state=advanceChain(w,state,Math.max(shot.at,state?.at??0),revision,player);
  }
  return visualKick(chainKick(w,state,now,player));
}
