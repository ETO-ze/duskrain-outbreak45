import {WEAPONS} from '../shared/weapons.js';

// Absolute selection survives duplicate and reordered movement packets.
// Toggle only on a new local press, never on the server tick.
export function knifeKey(slot,selected,owned){
  return slot===3&&owned&&!selected;
}
export function chargeColumn(seconds){
  const remaining=Math.min(WEAPONS.taser.rechargeSeconds,Math.max(0,Number(seconds)||0));
  return 100-Math.ceil(100*remaining/WEAPONS.taser.rechargeSeconds);
}

export function attachChargeMeter(weapon){
  const screens=[];
  weapon.traverse(o=>{if(o.isMesh&&o.material?.name==='taser_segments')screens.push(o);});
  if(!screens.length)return;
  const original=screens[0].material;
  const material=original.clone(),map=original.map.clone();
  // Each instance has its own transform, backed by the shared source image.
  map.needsUpdate=true;
  material.map=material.emissiveMap=map;
  for(const mesh of screens)mesh.material=material;
  let col=-1;
  return {
    set(remaining){
      const next=chargeColumn(remaining);
      if(col===next)return;
      col=next;map.offset.x=col/128;
    },
    dispose(){
      for(const mesh of screens)mesh.material=original;
      material.dispose();map.dispose();
    }
  };
}

// A short original discharge with a falling pitch, a relay click and a
// quieter return. It uses the normal distance, voice limit and mute paths.
export function dischargeSample(context){
  const rate=context.sampleRate;
  const sample=context.createBuffer(1,Math.round(rate*.23),rate);
  const data=sample.getChannelData(0);
  let seed=53190,previous=0;
  for(let i=0;i<data.length;i++){
    const t=i/rate;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const n=seed/2147483648-1,edge=(n-previous)*.5;
    previous=n;
    const phase=2*Math.PI*(126*t+23*(1-Math.exp(-70*t)));
    const thud=Math.sin(phase)*.42*Math.exp(-28*t);
    const arc=Math.tanh(3*Math.sin(2*Math.PI*(708*t+33*t*t)))*.12*Math.exp(-37*t);
    const crackle=edge*(.62*Math.exp(-37*t)+.41*Math.exp(-245*Math.abs(t-.036)));
    const click=.21*n*Math.exp(-124*Math.abs(t-.112));
    data[i]=Math.tanh((crackle+thud+arc+click)*1.28)*Math.min(1,t*5400,Math.max(0,(.23-t)*150));
  }
  return sample;
}
