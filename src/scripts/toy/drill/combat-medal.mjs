import {describeReport} from './combat-report.mjs';
import './combat-medal.css';

// Original vector insignia. Keep the inline drawing self-contained so a
// confirmed kill never waits for an image, font or network round trip.
const skull='<path fill-rule="evenodd" d="M-15-7l4-7 11-3 11 3 4 7v12l-5 3-2 7H5v-5H3v6h-6v-6h-2v5h-3l-2-7-5-3Zm3 3 1 6 5 1 4-4Zm24 0L2-1l4 4 5-1ZM0 3l-3 5h6Z"/>';
const glyphs={
  kill:skull,first:skull+'<path d="M-10-18l-4-7 9 4 5-6 5 6 9-4-4 7Z"/>',
  head:skull+'<path fill="none" stroke="currentColor" stroke-width="2.6" d="M0-26v15M0 20v6M-26 0h8m36 0h8"/><circle cy="-9" r="4" fill="#141a25"/><circle cy="-9" r="2"/>',
  mother:'<path d="M-19-12l12 7 7-13 7 13 12-7-6 18h-26ZM-12 9h24l-4 5H-8Z"/>',
  tag:'<path d="M-20 14l9-25 8-7-9 25Zm11 4L0-11l9-8-9 29Zm12 0 8-24 9-7-8 24Z"/>',
  finish:'<path d="m4-16 14-4-4 14L-2 9l-6-6ZM-15 0l16 15-4 3-5-5-8 7-4-4 7-8-5-5Z"/>'
};
const wing='<path d="M-22 29-79 17-108-9-51-3-70-20-26-13Z" fill="#0a131e" stroke="currentColor"/>'+
  '<path d="M-25 8-81 4-102-6-41 0ZM-22 21-72 14-82 7-30 12Z" fill="url(#dr-wing)"/>'+
  '<path d="M-23 4-51-7-65-17-22-10Z" fill="currentColor"/><path d="M-91-2-58 0-32 8M-69 11-27 17" fill="none" stroke="#fff" opacity=".72"/>'+
  '<path d="M-112-5-128-13-100-9Z" fill="currentColor"/>';
const art='<svg class="medal-art" aria-hidden="true" viewBox="-128 -41 256 84">'+
  '<defs><linearGradient id="dr-wing" x2="0" y2="1"><stop stop-color="#fffeed"/><stop offset=".41" stop-color="currentColor"/><stop offset=".49" stop-color="#313847"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs>'+
  '<g class="medal-wings">'+wing+'<g transform="scale(-1 1)">'+wing+'</g></g>'+
  '<path fill="#07131f" stroke="url(#dr-wing)" stroke-width="3" d="M0-37 36-23 31 13 0 40-31 13-36-23Z"/>'+
  '<path fill="currentColor" opacity=".33" d="M0-33 32-20 27 12 0 35-27 12-32-20Z"/>'+
  '<path fill="#0e1825" d="M0-30 28-18 24 11 0 31-24 11-28-18Z"/>'+
  '<path stroke="currentColor" fill="none" d="M-24-15v-2l16-7m16 0 16 7v2M-19 11 0 27 19 11"/>'+
  '<g class="medal-glyph" fill="currentColor"></g><path fill="#fff" d="M-35-23-6-35-26-24-32-17Z"/></svg>';

export function combatMedal(parent){
  const el=document.createElement('div');
  el.className='park-frag';el.hidden=true;
  el.setAttribute('role','status');el.setAttribute('aria-atomic','true');
  el.innerHTML=art+'<b></b><small></small>';
  const mark=el.querySelector('.medal-glyph'),title=el.querySelector('b'),detail=el.querySelector('small');
  parent.append(el);
  let at=0;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  return {
    award(data,name,time){
      const {badge,flags,main,status}=describeReport(data);
      el.dataset.medal=badge;
      el.classList.toggle('combo',data.chain>1);
      title.textContent=(flags?flags+'  ·  ':'')+main;
      detail.textContent=name+(status?'   /   '+status:'');
      mark.innerHTML=glyphs[badge];
      at=time;el.hidden=false;
    },
    step(time){
      if(el.hidden)return;
      const age=time-at;
      if(age<0||age>=1810){el.hidden=true;return;}
      const fade=Math.max(0,(age-1370)/440),inset=Math.max(0,1-age/170);
      el.style.opacity=String((1-fade)*(1-inset**3*.74));
      if(!reduce.matches){
        const hit=Math.sin((1-inset)*Math.PI);
        el.style.transform='translate(-50%,'+(-50+10*inset-9*fade)+'%) scale('+(1+hit*.089-inset*.23)+')';
        el.style.setProperty('--spread',String(1-Math.max(0,1-age/220)**2*.48));
      }else el.style.transform='';
    },
    clear(){el.hidden=true;title.textContent=detail.textContent='';}
  };
}
