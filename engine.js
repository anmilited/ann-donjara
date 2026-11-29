export const E = (function engine(){
 const animals=["ネコ","イヌ","サル","トリ","ウサギ","クマ","パンダ","キツネ","カエル","万能"];
 const roles=[
 {name:"一色どうぶつ",points:100,patterns:Array.from({length:9},(_,i)=>Array(9).fill(i))},
 {name:"どうぶつ大行進",points:50,patterns:[[0,1,2,3,4,5,6,7,8]]},
 {name:"ペット大集合",points:30,patterns:[[0,0,0,1,1,1,4,4,4]]},
 {name:"森の仲間たち",points:30,patterns:[[2,2,2,5,5,5,7,7,7]]},
 {name:"なかよし動物",points:10,triples:true}
 ];
 function role(hand,melds=[]){
  hand=[...hand,...melds.flatMap(m=>m.tiles)];if(hand.length!==9)return null;
  const c=Array(10).fill(0); for(const x of hand){if(!Number.isInteger(x)||x<0||x>9)return null;c[x]++}
  return roles.find(r=>r.triples?c.slice(0,9).reduce((n,x)=>n+(3-x%3)%3,0)<=c[9]:r.patterns.some(p=>{const t=Array(9).fill(0);p.forEach(x=>t[x]++);return t.every((n,i)=>n>=c[i])}))||null;
 }
 function waits(hand,melds=[]){return animals.map((_,i)=>i).filter(i=>role([...hand,i],melds));}
 function deck(n,random=Math.random){const copies=n<=4?9:n<=6?11:13,w=n<=4?1:n<=6?3:5;const a=Array.from({length:9},(_,i)=>Array(copies).fill(i)).flat().concat(Array(w).fill(9));for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 function start(players,settings,old=null,now=Date.now(),random=Math.random){
  const pile=deck(players.length,random),round=old?old.round+1:1,turn=(round-1)%players.length;
  const s={players,settings,round,seq:(old?.seq||0)+1,turn,phase:"turn",pile,hands:{},rivers:{},melds:{},ready:{},scores:{},claim:null,result:null,deadline:0,log:"対局開始",events:[],afterPon:false};
  for(const p of players){s.hands[p.id]=pile.splice(0,8).sort((a,b)=>a-b);s.rivers[p.id]=[];s.melds[p.id]=[];s.scores[p.id]=old?.scores?.[p.id]??settings.points}
  draw(s,now);return s;
 }
 function event(s,type,id){s.events.push({type,id:id||""})}
 function draw(s,now){
  s.afterPon=false;s.claim=null;
  if(!s.pile.length){s.phase="end";s.deadline=0;s.result={name:"流局",points:0};s.log="山牌がなくなりました";event(s,"draw");return}
  const p=s.players[s.turn];s.hands[p.id].push(s.pile.pop());s.phase="turn";s.deadline=s.settings.seconds?now+s.settings.seconds*1000:0;s.log=p.name+" のターン";event(s,"turn",p.id);
 }
 function finish(s,id,from,hand){
  const r=role(hand,s.melds[id]);if(!r)return false;
  if(from){s.scores[from]-=r.points;s.scores[id]+=r.points}
  else {const others=s.players.filter(p=>p.id!==id);let total=0;others.forEach((p,i)=>{const pay=Math.floor(r.points/others.length)+(i<r.points%others.length?1:0);s.scores[p.id]-=pay;total+=pay});s.scores[id]+=total}
  s.phase="end";s.deadline=0;s.result={winner:id,from:from||"",name:r.name,points:r.points,hand:[...hand,...s.melds[id].flatMap(m=>m.tiles)]};s.claim=null;s.log=s.players.find(p=>p.id===id).name+" が"+(from?"ロン！":"ツモ！");event(s,from?"ron":"tsumo",id);return true;
 }
 function advance(s,now){s.turn=(s.turn+1)%s.players.length;draw(s,now)}
 function canPon(s,id,tile){return tile!==9&&!s.ready[id]&&s.hands[id].filter(x=>x===tile).length>=2}
 function pon(s,id,c,now){
  const hand=s.hands[id];for(let i=0;i<2;i++)hand.splice(hand.indexOf(c.tile),1);
  s.rivers[c.from].pop();s.melds[id].push({tiles:[c.tile,c.tile,c.tile],from:c.from});s.turn=s.players.findIndex(p=>p.id===id);s.claim=null;s.phase="turn";s.afterPon=true;s.deadline=s.settings.seconds?now+s.settings.seconds*1000:0;s.log=s.players[s.turn].name+" がポン！ 牌を1枚捨ててね";event(s,"pon",id);event(s,"turn",id);
 }
 function resolve(s,now){
  const c=s.claim;if(!c)return false;
  if(c.eligible.some(id=>!c.answers[id])&&now<s.deadline)return false;
  const winner=c.eligible.find(id=>c.answers[id]==="ron");
  const caller=c.eligible.find(id=>c.answers[id]==="pon");
  if(winner)finish(s,winner,c.from,[...s.hands[winner],c.tile]);else if(caller)pon(s,caller,c,now);else advance(s,now);return true;
 }
 function move(s,id,cmd,now=Date.now()){
  if(!cmd||cmd.seq!==s.seq)return false;
  if(s.phase==="claim"){
   const c=s.claim;
   if(now>=s.deadline||!c.eligible.includes(id)||c.answers[id]||!(cmd.type==="pass"||cmd.type==="ron"&&c.ron.includes(id)||cmd.type==="pon"&&c.pon.includes(id)))return false;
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
  if(eligible.length){s.phase="claim";s.claim={from:id,tile,eligible,ron,pon:ponIds,answers:{}};for(const p of s.players)if(p.cpu&&eligible.includes(p.id))s.claim.answers[p.id]=ron.includes(p.id)?"ron":s.hands[p.id].filter(x=>x===tile).length===2?"pon":"pass";s.deadline=now+12000;s.log="ロン・ポン確認中";resolve(s,now)}else advance(s,now);
  s.seq++;return true;
 }
 function tick(s,now=Date.now()){
  if(s.phase==="claim"&&now>=s.deadline){s.events=[];resolve(s,now);s.seq++;return true}
  if(s.phase!=="turn")return false;const p=s.players[s.turn],h=s.hands[p.id];
  if(!p.cpu&&!(s.deadline&&now>=s.deadline))return false;
  if(!s.afterPon&&role(h,s.melds[p.id]))return move(s,p.id,{seq:s.seq,type:"tsumo"},now);
  let index=h.length-1;if(!s.ready[p.id]&&p.cpu){const counts=Array(10).fill(0);h.forEach(x=>counts[x]++);let best=Infinity;h.forEach((x,i)=>{const v=x===9?99:counts[x]%3===1?0:counts[x]%3===2?2:4;if(v<best){best=v;index=i}})}
  return move(s,p.id,{seq:s.seq,type:"discard",index},now);
 }
 function publicView(s){return {players:s.players,settings:s.settings,round:s.round,seq:s.seq,turn:s.turn,phase:s.phase,rivers:s.rivers,melds:s.melds,ready:s.ready,scores:s.scores,remaining:s.pile.length,deadline:s.deadline,claim:s.claim?{from:s.claim.from,tile:s.claim.tile}:null,result:s.result,log:s.log,events:s.events,afterPon:s.afterPon}}
 function privateView(s,id){const c=s.phase==="claim"?s.claim:null,open=c&&!c.answers[id];return {seq:s.seq,hand:s.hands[id],canRon:!!(open&&c.ron.includes(id)),canPon:!!(open&&c.pon.includes(id))}}
 return {animals,roles,role,waits,deck,start,move,tick,publicView,privateView};
})();
