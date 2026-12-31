import {hiddenFrom} from './mutations.mjs';
import {structures,WIDTH,DEPTH} from './port-zone.mjs';

export function instruments(root,g,hud=null){
  const canvas=root.querySelector('.scope-display');
  const ctx=canvas.getContext('2d');
  let last=-Infinity,count=-1,latest=null;
  let radar,guide,lastGuide=-Infinity,phase,area;
  function stationMap(c,p){
    const zone=g.zone;
    if(!radar){
      radar=[0,1].map(level=>{
        const image=document.createElement('canvas');
        image.width=zone.nx;image.height=zone.nz;
        const r=image.getContext('2d');
        r.fillStyle=hud?(level?'#618196':'#455e70'):level?'#7596ac':'#668291';
        for(const n of zone.nodes){
          if(Number(n.y>(zone.upperFloor??8.52))!==level)continue;
          r.fillRect(Math.floor(n.x*zone.scale+zone.nx/2),Math.floor(n.z*zone.scale+zone.nz/2),1,1);
        }
        return image;
      });
    }
    c.fillStyle=hud?'#07131aef':'#07141df0';c.fillRect(-36,-36,72,72);
    if(hud){c.rotate(p.yaw);hud.direction('');}
    c.translate(-p.x,-p.z);
    const deck=Number(p.y>(zone.upperFloor??8.52));
    for(const i of [1-deck,deck]){
      c.globalAlpha=i===deck?1:.29;
      c.drawImage(radar[i],-zone.nx/(2*zone.scale),-zone.nz/(2*zone.scale),zone.nx/zone.scale,zone.nz/zone.scale);
    }
    if(hud){
      c.globalAlpha=1;
      c.strokeStyle='#b0d2ed23';c.lineWidth=.16;
      c.beginPath();
      for(let j=-70;j<=70;j+=6){c.moveTo(-70,j);c.lineTo(70,j);c.moveTo(j,-70);c.lineTo(j,70);}
      c.stroke();
      if(zone.vents)for(const v of zone.vents){
        c.strokeStyle=v.s<0?'#76eaff':'#ffb166';c.lineWidth=.34;
        c.beginPath();c.arc(v.x,v.z,v.r,0,2*Math.PI);c.stroke();
        c.beginPath();c.moveTo(v.x-v.s*.51,v.z-.95);
        c.lineTo(v.x+v.s*.62,v.z);c.lineTo(v.x-v.s*.51,v.z+.95);c.stroke();
      }
      c.fillStyle='#b8eafe25';c.beginPath();c.moveTo(p.x,p.z);
      c.arc(p.x,p.z,17,-p.yaw-Math.PI*.72,-p.yaw-Math.PI*.28);c.closePath();c.fill();
    }
    if(g.bio.prep||p.respawning||g.done||g.elapsed<lastGuide){
      guide=null;lastGuide=-Infinity;return;
    }
    if(!guide||guide.from!==p||g.elapsed-lastGuide>.41){
      lastGuide=g.elapsed;
      const targets=p.infected?g.bots.filter(b=>!b.infected&&b.hp>0&&!b.respawning):g.drops;
      let goal,best=Infinity;
      for(const b of targets){
        const cost=zone.travel(p,b,g.elapsed)-(guide?.goal===b?3:0);
        if(cost<best){best=cost;goal=b;}
      }
      guide={from:p,goal,path:goal?zone.breadcrumb(p,goal):[],chase:p.infected};
    }
    const {goal,path,chase}=guide;
    if(!goal||!path.length||chase!==p.infected||
        (chase?goal.infected:!g.drops.includes(goal)))return;
    const dist=Math.hypot(goal.x-p.x,goal.z-p.z);
    if(chase&&dist<12&&zone.sight(p,goal)&&!g.ordnance.blocked(p,goal))return;
    // The breadcrumb is a suggested turn, not an exact through-wall mark.
    const tint=chase?'#ffb75d':'#9ffd90';
    const end=path[Math.min(path.length-1,10)];
    c.save();c.lineWidth=.88;c.lineCap='round';c.strokeStyle=tint;
    c.setLineDash([1.22,1.06]);c.beginPath();c.moveTo(p.x,p.z);
    for(const node of path)c.lineTo(node.x,node.z);
    c.stroke();c.restore();
    const angle=Math.atan2(end.x-p.x,p.z-end.z)+p.yaw;
    const step=goal.y-p.y,layer=step>2.25?'上层':step< -2.25?'下层':'同层';
    if(hud){hud.direction((chase?'追踪':'补给')+' · '+layer,angle,tint);return;}
    c.save();c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#08141bf1';c.fillRect(0,272,184,48);
    c.fillStyle=tint;c.font='bold 27px "Microsoft YaHei",sans-serif';
    c.fillText((chase?'追踪':'补给')+' · '+layer,49,306);
    c.translate(24,296);c.rotate(angle);c.beginPath();c.moveTo(0,-17);
    c.lineTo(13,13);c.lineTo(0,6);c.lineTo(-13,13);c.fill();c.restore();
  }
  function map(){
    const c=ctx;
    c.clearRect(0,0,360,320);c.save();c.translate(180,160);
    if(hud){c.beginPath();c.arc(0,0,159,0,Math.PI*2);c.clip();c.scale(7.1,7.1);}
    else c.scale(6,6);
    if(g.zone.id)stationMap(c,g.p);
    else{
    c.fillStyle='#0a1b26df';c.fillRect(-WIDTH,-DEPTH,WIDTH*2,DEPTH*2);
    for(const b of structures){
      c.fillStyle=b.axis?'#87988f':b.label?'#486479':'#344957';
      c.fillRect(b.x1,b.z1,b.x2-b.x1,b.z2-b.z1);
      c.strokeStyle='#a6bdc680';c.lineWidth=.19;c.strokeRect(b.x1,b.z1,b.x2-b.x1,b.z2-b.z1);
      if(b.label){
        c.textAlign='center';c.font='bold 3.7px Arial';c.fillStyle='#efd8a4';
        c.fillText(b.label,(b.x1+b.x2)/2,(b.z1+b.z2)/2+1.1);
      }
    }
    }
    const p=g.p;
    for(const a of g.bots){
      if(a.hp<=0||a.respawning)continue;
      const ally=!!p.infected===!!a.infected;
      if(!ally&&!g.bio.prep&&(hiddenFrom(a,p)||Math.hypot(a.x-p.x,a.z-p.z)>14||!g.zone.sight(p,a)||g.ordnance.blocked(p,a)))continue;
      if(g.zone.id&&Math.abs(p.y-a.y)>2.25){
        const h=a.y>p.y?-1:1;
        c.beginPath();c.moveTo(a.x-1,a.z);c.lineTo(a.x,a.z+h*1.35);c.lineTo(a.x+1,a.z);
        c.lineWidth=.47;c.strokeStyle=ally?'#a2ddff':'#ff8054';c.stroke();
        continue;
      }
      c.fillStyle=ally?'#8bd7ff':'#f97550';c.beginPath();
      if(hud&&!ally){
        c.moveTo(a.x,a.z-1.25);c.lineTo(a.x+1.16,a.z);c.lineTo(a.x,a.z+1.25);c.lineTo(a.x-1.16,a.z);c.closePath();
      }else c.arc(a.x,a.z,hud?.94:.79,0,Math.PI*2);
      if(hud){c.strokeStyle='#05141c';c.lineWidth=.49;c.stroke();}
      c.fill();
    }
    if(!p.infected)for(const d of g.drops){
      c.fillStyle='#a3ff69';c.fillRect(d.x-1,d.z-.33,2,.66);c.fillRect(d.x-.33,d.z-1,.66,2);
    }
    c.translate(p.x,p.z);c.rotate(-p.yaw);
    c.fillStyle='#ffda66';c.beginPath();c.moveTo(0,-2.14);c.lineTo(1.29,1.36);c.lineTo(0,.74);c.lineTo(-1.29,1.36);c.closePath();c.fill();
    if(hud){
      c.setTransform(1,0,0,1,180,160);
      c.strokeStyle='#a4deff46';c.lineWidth=1.4;
      c.beginPath();c.arc(0,0,78,0,Math.PI*2);c.stroke();
      c.strokeStyle='#edf8ffb0';c.lineWidth=2.3;
      c.beginPath();c.arc(0,0,157,0,Math.PI*2);c.stroke();
      for(let n=0;n<32;n++){
        c.beginPath();c.moveTo(0,-155);c.lineTo(0,n%4?-150:-143);c.stroke();c.rotate(Math.PI/16);
      }
    }
    c.restore();
  }
  function impacts(){
    const c=ctx;
    c.fillStyle='#091822e8';c.fillRect(0,0,360,320);
    c.fillStyle='#e5f4fb';c.font='bold 22px "Microsoft YaHei",sans-serif';c.fillText('落点对照',18,32);
    c.font='bold 19px "Microsoft YaHei",sans-serif';
    c.fillStyle='#7bddff';c.fillText('● 标准',184,31);
    c.fillStyle='#ffb949';c.fillText('● 加强',266,31);
    c.save();c.beginPath();c.rect(10,45,340,266);c.clip();
    const marks=g.marks.slice(-80);
    const mx=marks.map(m=>m.x),my=marks.map(m=>m.y);
    const left=Math.min(-.75,...mx),right=Math.max(.75,...mx);
    const bottom=Math.min(1.44,...my),top=Math.max(2.1,...my);
    const scale=Math.min(307/(right-left),215/(top-bottom));
    const cx=180-(left+right)*scale/2,cy=179+(top+bottom)*scale/2;
    c.strokeStyle='#84b0c133';c.lineWidth=1;
    for(let i=-16;i<=16;i++){
      const x=cx+i*.5*scale,y=cy-(1.62+i*.5)*scale;
      c.beginPath();c.moveTo(x,41);c.lineTo(x,312);c.moveTo(10,y);c.lineTo(350,y);c.stroke();
    }
    c.textAlign='center';c.font='bold 17px Arial';
    for(const classic of [false,true]){
      let prev;
      for(const m of marks.filter(v=>v.classic===classic)){
        const x=cx+m.x*scale,y=cy-m.y*scale;
        c.fillStyle=classic?'#ffb949':'#7bddff';c.strokeStyle=classic?'#ffb949a3':'#7bddffa3';c.lineWidth=2;
        if(prev&&m.series===prev.series){
          c.beginPath();c.moveTo(prev.x,prev.y);c.lineTo(x,y);c.stroke();
        }
        c.beginPath();c.arc(x,y,4.7,0,Math.PI*2);c.fill();
        if(m.n===1||m.n%5===0||m===marks.at(-1))c.fillText(String(m.n),x+10,y-8);
        prev={x,y,series:m.series};
      }
    }
    c.restore();
  }
  return ()=>{
    if(g.zone!==area){
      area=g.zone;radar=guide=phase=null;last=lastGuide=-Infinity;
    }
    canvas.hidden=!g.siege&&!g.wall;
    if(g.siege&&(phase!==g.bio.phase||g.now<last||g.now-last>65)){phase=g.bio.phase;last=g.now;map();}
    if(g.wall&&(g.marks.length!==count||latest!==g.marks.at(-1))){
      count=g.marks.length;latest=g.marks.at(-1);impacts();
    }
  };
}
