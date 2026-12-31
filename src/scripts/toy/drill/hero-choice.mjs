import blade from './portraits/hero.webp';
import artillery from './portraits/howitzer.webp';
import bladeAlt from './portraits/herowoman.webp';
import artilleryAlt from './portraits/howitzerwoman.webp';
import './hero-choice.css';

// A choice reads the actual loadout and input bindings. Opening the sheet
// grants no health or invulnerability. Only the simulation commits a role.
export function heroChoice(root,g){
  const dialog=document.createElement('section');
  dialog.className='hero-choice';dialog.hidden=true;dialog.tabIndex=-1;
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-labelledby','hero-title');
  dialog.innerHTML=`
    <div class="hero-select">
      <div class="hero-count"><i></i>终极时刻　<time></time><i></i></div>
      <h2 id="hero-title">选择人类英雄</h2>
      <div class="hero-pair">
        <button type="button" data-hero="blade" data-action="primary">
          <div class="hero-film"><img alt="" draggable="false"><kbd data-hotkey="primary"></kbd></div>
          <div class="hero-caption"><strong>近战英雄</strong><b>英雄斩</b></div>
          <small>挥刃横扫，向前突刺斩击沿途敌人</small>
          <span><em>选择近战</em> <svg viewBox="0 0 16 16"><path d="M3 8h10m-5-5 5 5-5 5"/></svg></span>
        </button>
        <button type="button" data-hero="cannon" data-action="secondary">
          <div class="hero-film"><img alt="" draggable="false"><kbd data-hotkey="secondary"></kbd></div>
          <div class="hero-caption"><strong>远程英雄</strong><b>英雄炮</b></div>
          <small>榴弹覆盖区域，蓄力发射贯穿炮</small>
          <span><em>选择远程</em> <svg viewBox="0 0 16 16"><path d="M3 8h10m-5-5 5 5-5 5"/></svg></span>
        </button>
      </div>
      <footer><span>本回合只能选择一次</span><button type="button" data-action="cancelHero"><kbd data-hotkey="interact"></kbd>暂不变身</button></footer>
    </div>`;
  const time=dialog.querySelector('time'),buttons=[...dialog.querySelectorAll('button')];
  root.append(dialog);
  dialog.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    event.preventDefault();
    const i=buttons.indexOf(document.activeElement);
    buttons[(i+(event.shiftKey?i<0?0:-1:1)+buttons.length)%buttons.length].focus({preventScroll:true});
  });
  function prepare(female){
    const pair=female?[bladeAlt,artilleryAlt]:[blade,artillery];
    for(let i=0;i<2;i++)buttons[i].querySelector('img').src=pair[i];
  }
  function update(visible){
    if(visible){
      const left='00:'+String(Math.ceil(g.bio.clock)).padStart(2,'0');
      if(time.textContent!==left)time.textContent=left;
    }
    if(visible===!dialog.hidden)return;
    root.classList.toggle('picking-hero',visible);
    dialog.hidden=!visible;
    root.querySelector('.hud').inert=visible;
    if(visible)dialog.focus({preventScroll:true});
  }
  return {prepare,update,get visible(){return !dialog.hidden;}};
}
