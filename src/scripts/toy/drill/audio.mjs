import {reloadProfile} from '../../../shared/reload-profiles.js';
import {UTILITY_AUDIO} from '../../../client/utility-audio.js';
import {alerts} from './alerts.mjs';

// No second set of weapon sounds. GameAudio owns the sample cache, panning,
// distance filters, variation, reload sequencing and voice/PCM limits.
export function soundscape(game,mixer,prepare,signal,volume=.6){
  const cues=alerts(mixer);
  let ambience,active=false,closed=false,pending,failed=false,lastReload=false;
  let walked=0,x=game.p.x,z=game.p.z,ambient=0;
  const {p:initial}=game;
  const warm=id=>{
    if(!id||closed||!mixer.sampleManifest)return;
    const name=mixer.weaponId(id);
    const banks=new Set([name,name+'Draw',name+'Shell',...Object.values(UTILITY_AUDIO[id]||{})]);
    if(id==='awp')banks.add('awpBack').add('awpForward');
    for(const empty of [true,false])for(const {bank} of reloadProfile(id,empty)?.sounds||[])banks.add(bank);
    for(const bank of banks)if(!mixer.banks.has(bank)&&mixer.sampleManifest.banks[bank])
      mixer.loadBank(bank).catch(()=>{});
  };
  function prime(){
    if(closed||mixer.unavailable||signal.aborted)return;
    if(pending)return pending;
    try{mixer.setupContext();mixer.setVolume(volume);}catch{mixer.note();return;}
    failed=false;
    pending=(async()=>{
      await prepare({drillEffects:true,signal});
      if(closed||signal.aborted)return;
      await mixer.prepareSamples();
      if(closed||!mixer.ready||signal.aborted)return;
      warm(game.p.weapon);
      warmKit(game.bag?.items);
      for(const bank of ['bodyHit','headHit','armorHit','headArmor','fireLoop','fireExtinguish'])
        mixer.loadBank(bank).catch(()=>{});
    })().catch(error=>{
      pending=null;
      if(closed||signal.aborted)return;
      failed=true;console.warn('本地音效包加载失败',error.message);
    });
    return pending;
  }
  function warmKit(kit){
    if(!kit)return;
    warm(kit.primary);warm(kit.secondary);
    for(const id of new Set(kit.grenades))warm(id);
  }
  function pause(){
    active=false;ambient=walked=0;
    ambience?.stop();ambience=null;
    mixer.stopAll();cues.stop();
  }
  function on(enabled){
    pause();
    if(!enabled||closed||mixer.unavailable)return;
    const p=game.p;
    active=true;x=p.x;z=p.z;
    // Must resume synchronously inside the start / continue gesture on mobile.
    void mixer.resume();
    const ready=prime();
    if(!ready)return;
    const epoch=mixer.playEpoch;
    ready.then(()=>{
      if(!active||epoch!==mixer.playEpoch||!mixer.ready||p!==game.p||p.infected||p.fighter)return;
      warm(p.weapon);warmKit(game.bag?.items);
      if(p.reloadRemaining>0)reload(p);
      else if(!game.elapsed&&p!==initial)mixer.draw(p.weapon);
    });
  }
  function reload(p){
    mixer.cancelDraw();
    const duration=p.reloadDuration||game.weapon.reloadTime;
    mixer.weaponReload(p.weapon,{duration,empty:p.reloadEmpty,elapsed:Math.max(0,duration-p.reloadRemaining)});
    lastReload=true;
  }
  function remote(b,p){
    const dx=b.x-p.x,dz=b.z-p.z;
    const d=Math.hypot(dx,b.y-p.y,dz);
    if(d>68)return;
    const pan=(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/Math.max(d,.6);
    const blocked=d>2&&game.zone?.barrier(p.x,p.y+1.3,p.z,dx,b.y-p.y,dz,1)<.997;
    mixer.shot('ak47',blocked?d*1.55+11:d,pan,{remote:true});
  }
  function event(type,data){
    if(type==='reset'){pause();lastReload=false;return;}
    if(type==='equip')warm(data);
    if(!active||!mixer.ready||mixer.unavailable)return;
    const p=game.p;
    switch(type){
      case 'shot':
        mixer.cancelDraw();mixer.shot(data.w.id);break;
      case 'remoteShot':remote(data,p);break;
      case 'heroCut':
        if(data.actor===p){mixer.knife(data.dash?'heavySwing':'swing');cues.event(type,data);}
        break;
      case 'heroShot':case 'heroBeam':case 'deathRay':case 'heroBlast':{
        const pos=data.actor||data,distance=Math.hypot(pos.x-p.x,pos.y-p.y,pos.z-p.z);
        if(distance<25)cues.event(type,{gain:1/(1+distance*.28)});
        break;
      }
      case 'rayWarning':
        if(data.actor===p||data.target===p)cues.event(type,data);
        break;
      case 'reload':reload(p);break;
      case 'loaded':lastReload=false;break;
      case 'equip':
        mixer.cancelReload();lastReload=false;
        mixer.cancelChannel('utility-pin');mixer.draw(data);break;
      case 'blade':
        mixer.cancelDraw();mixer.knife(data.heavy?'heavySwing':'swing');
        if(data.wall)mixer.knife('wall');
        break;
      case 'impact':
        if(!p.infected)mixer.hit({headshot:data.head,weapon:p.weapon,heavy:data.heavy});
        break;
      case 'parkEvent':
        if(data.attacker===p&&data.victim!==p)cues.event(type,data);
        break;
      case 'kill':if(!game.bio?.park)mixer.kill({headshot:data.head});break;
      case 'utility':mixer.utilityEvent(data,p,0);break;
      case 'hero':case 'transformed':case 'recover':case 'spectate':
        mixer.cancelReload();mixer.cancelDraw();mixer.cancelChannel('utility-pin');
        lastReload=false;cues.event(type,data);break;
      default:if(mixer.ctx.state==='running')cues.event(type,data);
    }
  }
  function update(dt){
    if(!active||!mixer.ready||mixer.unavailable)return;
    const p=game.p;
    if(lastReload&&!game.reloadEnd){lastReload=false;mixer.cancelReload();}
    const stride=Math.hypot(p.x-x,p.z-z);
    x=p.x;z=p.z;
    if(p.alive&&p.grounded&&!p.respawning&&!p.crouch&&stride>dt*2.85&&stride<1.7){
      walked+=stride;
      if(walked>=1.98){mixer.step();walked%=1.98;}
    }else if(stride<.001||stride>=1.7)walked=0;
    if(game.ordnance&&(ambient-=dt)<=0){
      ambient=.12;
      ambience??=game.zone?.ambience?.(mixer);
      ambience?.move(p);
      const fires=game.ordnance.zones.filter(a=>a.kind==='fire');
      if(fires.length||mixer.fireVoices?.size)mixer.utilityAmbient({fires},p);
    }
  }
  function close(){
    if(closed)return;
    closed=true;pause();mixer.ctx?.close().catch(()=>{});
  }
  return {prime,warm,warmKit,on,pause,event,update,close,
    unlock(){if(active&&!closed&&mixer.ctx?.state==='suspended')void mixer.resume();},
    get volume(){return volume;},
    setVolume(value){volume=Math.max(0,Math.min(1,value));mixer.setVolume(volume);},
    stats:()=>({ready:!!mixer.ready,enabled:active,failed,unavailable:mixer.unavailable,
      state:mixer.ctx?.state,samples:mixer.sampleCount||0,bytes:mixer.decodedBytes||0,
      voices:mixer.voices.size,readyWeapon:mixer.banks.has(mixer.weaponId(game.p.weapon)),
      last:mixer.lastWeapon,utility:mixer.lastUtility?.bank})};
}
