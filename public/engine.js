export const E = (function engine(){
 const animals=["グレー","茶トラ白","黒猫","白猫","三毛猫","ハチワレ","クリーム","ブルー","サバトラ","キジトラ","シャム","サビ猫","茶トラ","長毛猫","サバ白","金の肉球"];
 const WILD=15,HAND=11,BASE=10,RIICHI_BONUS=10;
 const roles=[{"name":"にゃんこ大家族","points":100,"description":"同じ猫で11枚","mono":true},{"name":"あったかにゃんこ","points":30,"description":"茶トラ白・クリーム・キジトラ・茶トラだけ","group":[1,6,9,12]},{"name":"モノクロにゃんこ","points":30,"description":"黒猫・白猫・ハチワレ・長毛猫だけ","group":[2,3,5,13]},{"name":"ブルーにゃんこ","points":30,"description":"グレー・ブルー・サバトラ・サバ白だけ","group":[0,7,8,14]},{"name":"模様にゃんこ","points":30,"description":"三毛猫・シャム・サビ猫だけ","group":[4,10,11]},{"name":"なかよしにゃんこ","points":10,"description":"同じ猫2枚の頭＋同じ猫3枚組×3"}];
 function role(hand,melds=[]){
  if(melds.length>3||hand.length+melds.length*3!==HAND)return null;
  if(melds.some(m=>m.tiles.length!==3||m.tiles[0]===WILD||!m.tiles.every(x=>x===m.tiles[0])))return null;
  const c=Array(WILD).fill(0);let w=0;for(const x of hand){if(!Number.isInteger(x)||x<0||x>WILD)return null;if(x===WILD)w++;else c[x]++}
  const all=[...hand,...melds.flatMap(m=>m.tiles)];if(all.some(x=>!Number.isInteger(x)||x<0||x>WILD))return null;
  function fits(ids){
   if(c.some((n,i)=>n&&!ids.includes(i))||melds.some(m=>!ids.includes(m.tiles[0])))return false;
   // Allocate one pair from concealed tiles; the rest must be triples.
   for(const head of ids){
    const pairWild=Math.max(0,2-c[head]);if(pairWild>w)continue;
    let need=pairWild;
    for(const i of ids){const n=c[i]-(i===head?Math.min(2,c[i]):0);need+=(3-n%3)%3}
    if(need<=w&&(w-need)%3===0)return true;
   }return false;
  }
  const ids=Array.from({length:WILD},(_,i)=>i);
  if(!fits(ids))return null;
  const natural=[...new Set(all.filter(x=>x!==WILD))];
  if(natural.length===1&&fits(natural))return roles[0];
  return roles.find(r=>r.group&&fits(r.group))||roles[roles.length-1];
 }
 function waits(hand,melds=[]){return animals.map((_,i)=>i).filter(i=>role([...hand,i],melds));}
 function deck(n,random=Math.random){const copies=n<=4?9:n<=6?10:11,w=2;const a=Array.from({length:WILD},(_,i)=>Array(copies).fill(i)).flat().concat(Array(w).fill(WILD));for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 function start(players,settings,old=null,now=Date.now(),random=Math.random){
  const pile=deck(players.length,random),round=old?old.round+1:1,turn=(round-1)%players.length;
  const s={players,settings,round,seq:(old?.seq||0)+1,turn,phase:"turn",pile,hands:{},rivers:{},melds:{},ready:{},scores:{},claim:null,result:null,deadline:0,log:"対局開始",events:[],afterPon:false};
  for(const p of players){s.hands[p.id]=pile.splice(0,BASE).sort((a,b)=>a-b);s.rivers[p.id]=[];s.melds[p.id]=[];s.scores[p.id]=old?.scores?.[p.id]??settings.points}
  draw(s,now);return s;
 }
 function event(s,type,id){s.events.push({type,id:id||""})}
 function draw(s,now){
  s.afterPon=false;s.claim=null;
  if(!s.pile.length){s.phase="end";s.deadline=0;s.result={name:"流局",points:0};s.log="山牌がなくなりました";event(s,"draw");return}
  const p=s.players[s.turn];s.hands[p.id].push(s.pile.pop());s.phase="turn";s.deadline=s.settings.seconds?now+s.settings.seconds*1000:0;s.log=p.name+" のターン";event(s,"turn",p.id);
 }
 function finish(s,id,from,hand){
  const base=role(hand,s.melds[id]);if(!base)return false;const bonus=!from&&!s.melds[id].length?10:0;const riichiBonus=s.settings.riichiBonus!==false&&s.ready[id]?RIICHI_BONUS:0;const r={...base,points:base.points+bonus+riichiBonus};
  if(from){s.scores[from]-=r.points;s.scores[id]+=r.points}
  else {const others=s.players.filter(p=>p.id!==id);let total=0;others.forEach((p,i)=>{const pay=Math.floor(r.points/others.length)+(i<r.points%others.length?1:0);s.scores[p.id]-=pay;total+=pay});s.scores[id]+=total}
  s.phase="end";s.deadline=0;s.result={winner:id,from:from||"",name:r.name,points:r.points,basePoints:base.points,bonus,riichiBonus,hand:[...hand,...s.melds[id].flatMap(m=>m.tiles)]};s.claim=null;s.log=s.players.find(p=>p.id===id).name+" が"+(from?"ロン！":"ツモ！");event(s,from?"ron":"tsumo",id);return true;
 }
 function advance(s,now){s.turn=(s.turn+1)%s.players.length;draw(s,now)}
 function canPon(s,id,tile){return s.settings.pon!==false&&tile!==WILD&&!s.ready[id]&&s.melds[id].length<3&&s.hands[id].filter(x=>x===tile).length>=2}
 function pon(s,id,c,now){
  const hand=s.hands[id];for(let i=0;i<2;i++)hand.splice(hand.indexOf(c.tile),1);
  s.rivers[c.from].pop();s.melds[id].push({tiles:[c.tile,c.tile,c.tile],from:c.from});s.turn=s.players.findIndex(p=>p.id===id);s.claim=null;s.phase="turn";s.afterPon=true;s.deadline=s.settings.seconds?now+s.settings.seconds*1000:0;s.log=s.players[s.turn].name+" がポン！ 牌を1枚捨ててね";event(s,"pon",id);event(s,"turn",id);
 }
 function resolve(s,now){
  const c=s.claim;if(!c)return false;
  if(c.eligible.some(id=>!c.answers[id])&&now<s.deadline)return false;
  const winner=c.eligible.find(id=>c.answers[id]==="ron");
  const caller=s.settings.pon!==false?c.eligible.find(id=>c.answers[id]==="pon"&&canPon(s,id,c.tile)):null;
  if(winner)finish(s,winner,c.from,[...s.hands[winner],c.tile]);else if(caller)pon(s,caller,c,now);else advance(s,now);return true;
 }
 function move(s,id,cmd,now=Date.now()){
  if(!cmd||cmd.seq!==s.seq)return false;
  if(s.phase==="claim"){
   const c=s.claim;
   if(now>=s.deadline||!c.eligible.includes(id)||c.answers[id]||!(cmd.type==="pass"||cmd.type==="ron"&&c.ron.includes(id)||cmd.type==="pon"&&c.pon.includes(id)&&canPon(s,id,c.tile)))return false;
   c.answers[id]=cmd.type;
   if(c.eligible.every(x=>c.answers[x])){s.events=[];resolve(s,now);s.seq++}
   return true;
  }
  if(s.phase!=="turn"||s.players[s.turn].id!==id)return false;
  const h=s.hands[id],m=s.melds[id];
  if(cmd.type==="tsumo"){if(s.afterPon||!role(h,m))return false;s.events=[];finish(s,id,null,h);s.seq++;return true}
  if(!["discard","riichi"].includes(cmd.type)||!Number.isInteger(cmd.index)||cmd.index<0||cmd.index>=h.length)return false;
  if(s.ready[id]&&(cmd.index!==h.length-1||cmd.type==="riichi"))return false;
  const after=h.filter((_,i)=>i!==cmd.index);
  if(cmd.type==="riichi"){if(m.length||!waits(after,m).length)return false;s.ready[id]=true}
  s.events=[];if(cmd.type==="riichi")event(s,"riichi",id);
  const tile=h[cmd.index];s.hands[id]=after.sort((a,b)=>a-b);s.rivers[id].push(tile);s.afterPon=false;event(s,"discard",id);
  const eligible=[],ron=[],ponIds=[];
  for(let i=1;i<s.players.length;i++){const p=s.players[(s.turn+i)%s.players.length],r=!!role([...s.hands[p.id],tile],s.melds[p.id]),q=canPon(s,p.id,tile);if(r)ron.push(p.id);if(q)ponIds.push(p.id);if(r||q)eligible.push(p.id)}
  if(eligible.length){s.phase="claim";s.claim={from:id,tile,eligible,ron,pon:ponIds,answers:{}};for(const p of s.players)if(p.cpu&&eligible.includes(p.id))s.claim.answers[p.id]=ron.includes(p.id)?"ron":cpuPon(s,p.id,tile)?"pon":"pass";s.deadline=now+12000;s.log=s.settings.pon===false?"ロン確認中":"ロン・ポン確認中";resolve(s,now)}else advance(s,now);
  s.seq++;return true;
 }
 function cpuPon(s,id,tile){if(!canPon(s,id,tile))return false;const h=s.hands[id],count=h.filter(x=>x===tile).length;if(count!==2)return false;const other=h.filter(x=>x!==tile&&x!==WILD);return other.some(x=>other.filter(y=>y===x).length%3===2)||h.includes(WILD)}
 function tick(s,now=Date.now()){
  if(s.phase==="claim"&&now>=s.deadline){s.events=[];resolve(s,now);s.seq++;return true}
  if(s.phase!=="turn")return false;const p=s.players[s.turn],h=s.hands[p.id];
  if(!p.cpu&&!(s.deadline&&now>=s.deadline))return false;
  if(!s.afterPon&&role(h,s.melds[p.id]))return move(s,p.id,{seq:s.seq,type:"tsumo"},now);
  let index=h.length-1;if(!s.ready[p.id]&&p.cpu){const counts=Array(animals.length).fill(0);h.forEach(x=>counts[x]++);let best=Infinity;h.forEach((x,i)=>{const v=x===WILD?99:counts[x]%3===1?0:counts[x]%3===2?2:4;if(v<best){best=v;index=i}})}
  const riichi=p.cpu&&s.settings.riichiBonus!==false&&!s.ready[p.id]&&!s.melds[p.id].length&&waits(h.filter((_,i)=>i!==index)).length>0;
  return move(s,p.id,{seq:s.seq,type:riichi?"riichi":"discard",index},now);
 }
 function publicView(s){return {players:s.players,settings:s.settings,round:s.round,seq:s.seq,turn:s.turn,phase:s.phase,rivers:s.rivers,melds:s.melds,ready:s.ready,scores:s.scores,remaining:s.pile.length,deadline:s.deadline,claim:s.claim?{from:s.claim.from,tile:s.claim.tile}:null,result:s.result,log:s.log,events:s.events,afterPon:s.afterPon}}
 function privateView(s,id){const c=s.phase==="claim"?s.claim:null,open=c&&!c.answers[id];return {seq:s.seq,hand:s.hands[id],canRon:!!(open&&c.ron.includes(id)),canPon:!!(s.settings.pon!==false&&open&&c.pon.includes(id))}}
 return {animals,roles,role,waits,deck,start,move,tick,publicView,privateView,WILD,HAND,BASE,RIICHI_BONUS};
})();
