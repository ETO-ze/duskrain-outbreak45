// Count confirmed eliminations only. An infection starts a different life,
// even if the player later uses serum and switches back in the same round.
export function clearRun(a){
  a.run=null;
}
export function combatReport(bio,attacker,victim,kind,weapon){
  const {g}=bio,now=g.now,tag=kind==='tag';
  const previous=attacker.run;
  const same=previous&&previous.tag===tag;
  const count=same?previous.count+1:1;
  const chain=same&&now-previous.at<4500?previous.chain+1:1;
  const first=!tag&&!bio.firstKill;
  if(!tag)bio.firstKill=true;
  const finish=!tag&&!!attacker.fighter;
  const temporary=!tag&&bio.heroMode&&!attacker.hero;
  attacker.run={at:now,tag,count,chain};
  clearRun(victim);
  const source=weapon||attacker.fighter?.mode||(tag?'claw':attacker===g.p?g.p.weapon:'ak47');
  const report={attacker,victim,kind,source,count,chain,first,finish,temporary};
  g.emit('parkEvent',report);
  return report;
}
export function describeReport({kind,first,finish,chain,victim,temporary,source}){
  const tag=kind==='tag',head=kind==='head';
  const main=finish?'英雄终结':tag?'感染成功':head?'爆头击杀':victim.mother?'击杀母体':'击杀';
  const badge=tag?'tag':finish?'finish':head?'head':first?'first':victim.mother?'mother':'kill';
  const action=tag?source==='ray'?'死亡射线':source==='heavy'?'重击感染':'感染':finish?'终结':head?'爆头':'击杀';
  const flags=[];
  if(first)flags.push('首杀');
  if(chain>1)flags.push(chain+(tag?' 连染':' 连杀'));
  if(finish&&victim.mother)flags.push('母体');
  return {main,badge,action,flags:flags.join('  ·  '),status:temporary?'可复活':finish?'本局淘汰':''};
}
