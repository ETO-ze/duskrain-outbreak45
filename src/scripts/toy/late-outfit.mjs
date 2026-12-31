// A match launched before cloud storage answered has isolated preferences
// for its entire lifetime. Only the lobby can offer a checked appearance,
// once, to its current same-origin room. Nothing travels via postMessage.
import {quickPractice,temporaryOutfit} from './quick-practice.mjs';
import {normalizeGloveLoadout,DEFAULT_GLOVE} from '../../shared/gloves.js';
import {factory,permittedLoadout} from './reward-catalog.mjs';

const source=Symbol.for('duskrain.toy.match.appearance');
export function serveLateOutfit(win,store,active,wardrobe){
  function offer(child,run,notify){
    function matches(){
      const {frame,match}=active();
      if(frame!==child||match?.kind!=='match'||match.starter||match.reward)return false;
      const url=new URL(match.src);
      return url.origin===win.location.origin&&temporaryOutfit(url)&&
        url.searchParams.get('run')===run&&child.location.origin===url.origin;
    }
    function read(){
      if(!store.writable||store.conflict||!matches())return null;
      const {skins,gloves}=wardrobe();
      return {skins:permittedLoadout(skins,store.state.owned),gloves:normalizeGloveLoadout(gloves)};
    }
    if(!matches())return null;
    if(!notify||store.writable)return read();
    const stop=store.subscribe(()=>{
      if(!store.writable&&!store.conflict)return;
      stop();
      // A closed or navigated child cannot disrupt the store's own update.
      try{const look=read();if(look)notify(look);}catch{}
    });
    return stop;
  }
  Object.defineProperty(win,source,{configurable:true,value:offer});
  return ()=>{if(win[source]===offer)delete win[source];};
}

function request(win,notify){
  try{
    if(!temporaryOutfit(win.location)||quickPractice(win.location))return null;
    const run=new URL(win.location.href).searchParams.get('run');
    if(!run||win.parent===win||win.parent.location.origin!==win.location.origin)return null;
    return win.parent[source]?.(win,run,notify)??null;
  }catch{return null;}
}
export const confirmedOutfit=win=>request(win);
export function onConfirmedOutfit(win,signal,apply){
  if(signal.aborted)return;
  const accept=look=>{if(!signal.aborted)apply(look);};
  const result=request(win,accept);
  if(typeof result==='function')signal.addEventListener('abort',result,{once:true});
  else if(result)accept(result);
}

// Only replace the temporary defaults. A picked-up weapon has its own
// inventory[weapon].skinId, which must still take precedence over the kit.
export function restoreDefaults(player,look){
  for(const [weapon,id] of Object.entries(look.skins)){
    if(player.skins[weapon]===factory[weapon])player.skins[weapon]=id;
  }
  for(const side of ['CT','T']){
    if(player.gloves[side]===DEFAULT_GLOVE)player.gloves[side]=look.gloves[side];
  }
}
