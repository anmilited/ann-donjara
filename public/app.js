import {scene} from './porcelain.js'
import {play,cue} from './music.js'
import {E} from "./engine.js?v=12";import {tiles} from "./tiles.js?v=04";
const $=id=>document.getElementById(id);

const uid = "player"
const names = ["あずき","ミルク","きなこ","モカ","ちゃい","ラテ","こむぎ"]
let state, view, priv, timer, selected = -1, roundId = 0
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const sprite=new Image();sprite.onload=()=>document.documentElement.classList.add("cat-sheet-ready");sprite.src="./nyanjara-tiles.webp?v=04";
function tile(i,click){const e=el(click?"button":"span",null,"tile");const art=el("span",null,"cat-art");art.style.backgroundPosition=(i%4)*100/3+"% "+Math.floor(i/4)*100/3+"%";const img=el("img");img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(tiles[i].svg);img.alt=E.animals[i];art.append(img);e.append(art,el("small",E.animals[i]));if(click)e.onclick=click;return e}
let audio=null,muted=false;
function unlock(){if(muted)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audio ||= new C();play(audio);if(audio.state!=="running")audio.resume().catch(()=>{});}catch{}}
document.addEventListener("pointerdown",unlock,{passive:true});document.addEventListener("keydown",unlock);
let epoch=0
function cancelSounds(){epoch++}
function sound(type,own=false,delay=0){
 if(muted)return
 const e=epoch
 setTimeout(()=>{
  if(e!==epoch||muted)return
  cue(type,own,0)
 },delay*1000)
}
function soundLabel(){$("sound").textContent=muted?"音 OFF":"音 ON";$("sound").setAttribute("aria-pressed",String(!muted))}

$("sound").onclick=()=>{
 muted=!muted
 soundLabel()
 if(muted){cancelSounds();audio?.suspend().catch(()=>{})}
 else {unlock();sound("turn",true)}
}
soundLabel()
function settings(){return {size:+$("size").value,rounds:+$("rounds").value,points:Math.min(10000,Math.max(10,+$("points").value||100)),seconds:+$("seconds").value,cpu:true,pon:$("ponSetting").value==="on"}}

function render(){
 const ponEnabled=view.settings.pon
 $("pon").hidden=!ponEnabled
const p=view.players||[],my=p.find(x=>x.id===uid),hand=priv?.seq===view.seq?Object.values(priv.hand||{}):[],melds=Object.values(view.melds?.[uid]||{}).map(m=>({...m,tiles:Object.values(m.tiles||{})}));
const seatOrder=my?[...p.slice(p.indexOf(my)+1),...p.slice(0,p.indexOf(my)+1)]:p;
$("table").dataset.seats=String(p.length);$("players").replaceChildren(...seatOrder.map(x=>{const i=p.indexOf(x);
 const current=i===view.turn&&view.phase==="turn",card=el("div",null,"player"+(current?" active":"")+(x.id===uid?" me":""));
 const avatar=el("span",null,"player-avatar");avatar.setAttribute("aria-hidden","true");avatar.style.backgroundPosition=(i%4)*100/3+"% "+Math.floor(i/4)*100/3+"%";
 const body=el("div",null,"player-body"),name=el("div",x.name,"player-name"),score=el("div",view.scores[x.id]+" 点","player-score"),tags=el("div",null,"player-tags");
 card.title=x.name+"： "+view.scores[x.id]+"点"+(x.id===uid?"（自分）":"")+(view.ready?.[x.id]?"・リーチ":"")+(current?"・手番":"");if(view.ready?.[x.id])tags.append(el("span","リーチ","tag reach"));if(current)tags.append(el("span","手番","tag turn"));
 body.append(name,score,tags);card.append(avatar,body);return card
}));
renderInfo();
$("rivers").replaceChildren(...seatOrder.map(x=>{
 const current=p[view.turn]?.id===x.id&&view.phase==="turn",r=el("div",null,"river"+(current?" river-active":"")+(x.id===uid?" river-me":"")),head=el("div",null,"river-head"),name=el("span",x.name+(x.id===uid?"（自分）":""),"river-name"),discard=Object.values(view.rivers?.[x.id]||{}),meldList=Object.values(view.melds?.[x.id]||{}),content=el("div",null,"river-content"),t=el("div",null,"tiles");
 name.title=x.name;head.append(name,el("span",discard.length+"枚","river-count"));r.append(head);
 discard.forEach((i,j)=>{const a=tile(i);if(j===discard.length-1)a.classList.add("last-discard");t.append(a)});
 content.append(t);if(meldList.length){const meldArea=el("div",null,"river-melds");for(const m of meldList){const row=el("div",null,"meld");row.append(el("span","ポン","meld-tag"));Object.values(m.tiles||{}).forEach(i=>row.append(tile(i)));meldArea.append(row)}content.append(meldArea)}
 r.append(content);r.dataset.discards=String(discard.length);r.dataset.melds=String(meldList.length);return r
}));
$("handHint").textContent=view.phase==="end"?"対局終了":!my?"観戦中":view.phase==="turn"&&p[view.turn].id===uid?"あなたの番！":"順番を待ってね";$("hand").replaceChildren(...hand.map((x,i)=>{const t=tile(x,()=>{selected=i;sound("pick");render()});t.title=E.animals[x];t.setAttribute("aria-pressed",String(i===selected));t.setAttribute("aria-label",E.animals[x]+(i===selected?" 選択中":""));if(i===selected)t.classList.add("selected");if(view.phase==="turn"&&view.players[view.turn].id===uid&&!view.afterPon&&i===hand.length-1)t.classList.add("drawn");return t}));
$("ownMelds").replaceChildren(...melds.map(m=>{const row=el("div",null,"meld");row.append(el("span","ポン","meld-tag"));m.tiles.forEach(i=>row.append(tile(i)));return row}));
const turn=my&&view.phase==="turn"&&p[view.turn].id===uid&&hand.length+melds.length*3===E.HAND,valid=turn&&selected>=0&&selected<hand.length&&(!view.ready?.[uid]||selected===hand.length-1);
$("discard").disabled=!valid;$("riichi").disabled=!valid||!!view.ready?.[uid]||!!melds.length||!E.waits(hand.filter((_,i)=>i!==selected),melds).length;$("tsumo").disabled=!turn||view.afterPon||!E.role(hand,melds);
const claim=priv?.seq===view.seq&&view.phase==="claim",available=claim;
$("ron").disabled=!(available&&priv.canRon);$("pon").disabled=!(ponEnabled&&available&&priv.canPon);$("pass").disabled=!(available&&(priv.canRon||priv.canPon));
$("ron").classList.toggle("offer",!$("ron").disabled);$("pon").classList.toggle("offer",!$("pon").disabled);$("tsumo").classList.toggle("offer",!$("tsumo").disabled);
$("claimNotice").hidden=!(claim&&(priv.canRon||priv.canPon));$("claimNotice").textContent=claim?(E.animals[view.claim?.tile]+"： "+[priv.canRon?"ロン":null,priv.canPon?"ポン":null].filter(Boolean).join(" / ")+" できます！"):"";$("next").hidden=view.phase!=="end";$("next").textContent=view.round>=view.settings.rounds?"新しい対戦":"次の対局";
$("result").replaceChildren();if(view.result){$("result").append(el("div",view.result.winner?(view.result.from?"ロン！":"ツモ！"):"流局","result-title"));$("result").append(el("p",(p.find(x=>x.id===view.result.winner)?.name||"")+" "+view.result.name+" "+view.result.points+"点"+(view.result.riichiBonus?"（リーチ +"+view.result.riichiBonus+"点）":"")+(view.result.bonus?"（完全自力 +"+view.result.bonus+"点）":"")));Object.values(view.result.hand||{}).forEach(i=>$("result").append(tile(i)));
 if(view.round===view.settings.rounds){
  const leaders=p.filter(x=>view.scores[x.id]===Math.max(...Object.values(view.scores)))
  $("result").append(el("p","総合優勝　"+leaders.map(x=>x.name).join("・")+"　"+view.scores[leaders[0].id]+"点"))
 }
}
 const waits=hand.length+melds.length*3===10?E.waits(hand,melds):valid?E.waits(hand.filter((_,i)=>i!==selected),melds):[]
 const hint=$("waits")
 hint.replaceChildren()
 if(waits.length&&view.phase!=="end"&&!claim){
  hint.append(valid?"捨てた後の待ち":"待ち牌",...waits.map(i=>tile(i)))
 }
 $("handHint").textContent=valid?E.animals[hand[selected]]+" を選択中":$("handHint").textContent
 const key=roundId+"-"+view.seq
 $("table").classList.toggle("crowd",p.length>4)
 $("table").classList.toggle("finished",!!view.result)
 scene(view,seatOrder,uid,key)
 if($("table").dataset.step!==key){
  $("table").dataset.step=key
  const event=view.events?.find(x=>["ron","pon","tsumo","riichi"].includes(x.type))
  if(event){
   const seat=$("players").children[seatOrder.findIndex(x=>x.id===event.id)]?.dataset.pos
   if(seat&&seat!=="bottom"&&seatOrder.length<=4)reaction(seat,event.type==="pon"?"！":"★")
   const pop=el("div",({ron:"ロン！",pon:"ポン！",tsumo:"ツモ！",riichi:"リーチ！"})[event.type],"burst")
   $("game").append(pop);setTimeout(()=>pop.remove(),1050)
  }
 }

}
function renderInfo(){if(!view)return
 const title="第 "+view.round+" 局 / "+view.settings.rounds+" 局"
 const message=view.log+(view.deadline?" ｜ "+Math.max(0,Math.ceil((view.deadline-Date.now())/1000))+"秒":"")
 const info=$("info")
 const count="残り "+view.remaining+" 枚"
 if(info.textContent!==title+count)info.replaceChildren(el("b",title),el("span",count))
 if($("log").textContent!==message)$("log").textContent=message}

// One local player. Advance the same engine directly, with no remote clock or storage.
function redraw(fresh=false){
 clearTimeout(timer)
 selected=-1
 view=E.publicView(state)
 priv=E.privateView(state,uid)
 if(view.phase==="end")inspect(false)
 render()
 const events=view.events
 if(fresh)sound("shuffle");
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches)requestAnimationFrame(()=>{
 $("hand").querySelector(".drawn")?.animate([{transform:"translateY(-20px)",opacity:.3},{transform:"translateY(0)"}],300)
 })
 let offset=fresh?.65:0;
 for(const e of events){sound(e.type,e.id===uid,offset);offset+=["pon","riichi","ron","tsumo"].includes(e.type)?.55:.17}
 if(view.phase==="end"&&view.result?.winner)sound("score",false,offset+.15)

 if(priv.canPon||priv.canRon)sound("offer")
 schedule()
}

function schedule(){
 if(!state||state.phase==="end")return
 const cpu=state.phase==="turn"&&state.players[state.turn].cpu
 if(!cpu&&!state.deadline)return
 const delay=cpu?950:Math.max(0,Math.min(500,state.deadline-Date.now()))
 timer=setTimeout(()=>{
  if(E.tick(state))redraw()
  else {renderInfo();schedule()}
 },delay)
}

function begin(next=false){
 unlock()
 cancelSounds()
 const options=next?state.settings:settings()
 const players=next?state.players:[
  {id:uid,name:$("name").value.trim()||"みりこ",cpu:false},
  ...names.slice(0,options.size-1).map((name,i)=>({id:"cpu"+i,name,cpu:true}))
 ]
 const old=next&&state.round<options.rounds?state:null
 state=E.start(players,options,old)
 roundId++
 $("setup").open=false
 $("entry").hidden=true
 $("room").hidden=$("game").hidden=false
 document.body.classList.add("playing")
 redraw(true)
}

function leave(){
 clearTimeout(timer)
 cancelSounds()
 inspect(false)
 $("rulesMenu").open=false
 $("game").querySelectorAll(".burst").forEach(e=>e.remove())
 state=view=priv=null
 document.body.classList.remove("playing")
 $("room").hidden=$("game").hidden=true
 $("entry").hidden=false
}
function reaction(pos,glyph){
 const target=$("kittens").querySelector('[data-cat="'+pos+'"]')
 if(!target)return
 const mark=el("span",glyph,"feeling")
 mark.setAttribute("aria-hidden","true")
 target.replaceChildren(mark)
 setTimeout(()=>mark.remove(),1250)
}
for(const button of $("kittens").children){
 button.onclick=()=>{
  const pos=button.dataset.cat
  reaction(pos,"♥")
  sound("pet-"+pos)
 }
}
function inspect(open){
 $("table").classList.toggle("inspect",open)
 $("inspect").textContent=open?"卓に戻る":"捨て牌"
 $("inspect").setAttribute("aria-expanded",String(open))
}
$("inspect").onclick=()=>{ $("rulesMenu").open=false;inspect(!$("table").classList.contains("inspect")) }
document.addEventListener("keydown",e=>{if(e.key==="Escape"){inspect(false);$("rulesMenu").open=false}})
$("rulesMenu").ontoggle=()=>{if($("rulesMenu").open)inspect(false)}
for(let i=2;i<=8;i++)$("size").append(new Option(i+"人",i,i===4,i===4));
for(const r of E.roles)$("roles").append(el("p",r.name+"："+r.points+"点 ／ "+r.description));$("roles").append(el("p","リーチ：宣言後にロンまたはツモで上がると +"+E.RIICHI_BONUS+"点。完全自力と重複します。"));$("roles").append(el("p","完全自力：ポンせずツモで上がると +10点。全役に頭2枚＋3枚組×3が必要です。"));

$("quick").onclick=$("create").onclick=()=>begin()
$("leave").onclick=leave
$("next").onclick=()=>begin(true)
for(const type of ["discard","riichi","tsumo","ron","pon","pass"]){
 $(type).onclick=()=>{
  if(E.move(state,uid,{seq:view.seq,type,index:selected}))redraw()
 }
}
