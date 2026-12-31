// Team scores survive respawns, infections and loadout changes. The ending
// faction earns the point even when the player changed sides mid-round.
export const matchLimit=12,winningScore=7;
export const roundBreak=4;
export function startMatch(){
  return {round:1,human:0,infected:0,last:'',result:'',kills:0,conversions:0,damage:0,xp:0};
}
export function closeRound(match,reason,game){
  if(!match||match.result||match.last||!['held','cleared','spread'].includes(reason))return false;
  match.last=reason==='spread'?'infected':'human';
  match[match.last]++;
  match.kills+=game.stats.kills;
  match.conversions+=game.bio.mutations;
  match.damage+=game.bio.impact;
  if(match[match.last]>=winningScore)match.result=match.last;
  else if(match.round===matchLimit)match.result='draw';
  return true;
}
export function nextRound(match){
  if(!match?.last||match.result)return false;
  match.last='';match.round++;return true;
}
export function scoreLine(m){
  return '人类 '+m.human+'  ∶  '+m.infected+' 变异体';
}
export function roundTitle(m){
  return m.result==='draw'?'全场平局':((m.result||m.last)==='human'?'人类':'变异体')+(m.result?'赢得比赛':'赢得本局');
}
