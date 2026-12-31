import '../../../client/menu-polish.css';
import '../fullscreen.css';
import {mountFullscreen} from '../fullscreen.mjs';
import {preferences} from '../../../client/persistence.js';

// This is the actual private.html pause sheet, kept while the drill loads.
// Leave its placement, compact mobile layout and primary actions to the
// shared match styles. The training modes only replace room-specific tools.
export function drillPause(menu,{game,input,video,sound,fields,on,action}){
  const find=id=>menu.querySelector('#'+id);
  const resume=find('resume-button'),volume=find('volume'),sens=find('sensitivity'),quality=find('quality');
  const tools=menu.querySelector('.utility-row');
  const settings=find('game-settings'),kit=find('game-loadout'),options=find('game-skins');
  kit.textContent=game.siege?'背包与成长':'选择武器';
  options.id='drill-options';
  options.textContent=game.siege?'对局配置':'训练项目';
  tools.replaceChildren(settings,kit,options);
  find('host-bot-controls')?.remove();
  menu.setAttribute('role','dialog');
  menu.setAttribute('aria-modal','true');
  menu.setAttribute('aria-label','对局菜单');
  const unmount=mountFullscreen(find('toy-fullscreen'));
  on(resume,'click',()=>action('resume'));
  on(find('leave-button'),'click',()=>action('leave'));
  on(settings,'click',()=>action('settings'));
  on(kit,'click',()=>action(game.siege?'bag':'arsenal'));
  on(options,'click',()=>action('configure'));
  function refresh(){
    sens.value=input.sensitivity;
    find('sens-value').textContent=input.sensitivity.toFixed(2);
    volume.value=fields.sound.checked?sound.volume:0;
    find('vol-value').textContent=Math.round(Number(volume.value)*100)+'%';
    quality.value=video.quality;
  }
  on(sens,'change',()=>{input.setSensitivity(Number(sens.value));refresh();});
  on(volume,'input',()=>{
    const value=Number(volume.value);
    fields.sound.checked=true;
    sound.setVolume(value);
    preferences.setItem('dust2.volume',String(value));
    refresh();
  });
  on(quality,'change',()=>{video.setQuality(quality.value);refresh();});
  on(document,'change',e=>{if(e.target.id==='cs-sensitivity')refresh();});
  return {
    open(){refresh();menu.hidden=false;resume.focus({preventScroll:true});},
    hide(){menu.hidden=true;},
    get visible(){return !menu.hidden;},
    dispose:unmount
  };
}
