import {createGameProfiles} from './cloud-profile-preview.mjs';
import {uid,storage as localStorage,get,set,update,onValue} from './cafe.js'
import {play,cue} from './music.js'
const serverTimestamp=Date.now
import {makePublicFrame,canPublish,createBroadcastLink} from "./spectate-link.js?v=16";
import {createRankingLink} from "./portal-link.js?v=15";
import {E} from "./engine.js?v=12";import {tiles} from "./tiles.js?v=04";
const $=id=>document.getElementById(id);
let room,meta,members={},view,priv,state,selected=-1,unsubs=[],busy=false,timer,host=false,commands={},pendingClaim=null;
const portalLink=createRankingLink({loadSDK:()=>import("./cafe.js"),storage:localStorage,onProfile:(p,mode)=>{const input=$("name");if(p){input.value=p.nickname;input.readOnly=true;$("portalState").textContent="試遊ID： "+p.nickname}else{if(input.readOnly)input.value=localStorage.getItem("donjara-name")||"";input.readOnly=false;$("portalState").textContent=mode==="error"?"ポータル接続未確認（ゲストで遊べます）":"ゲスト · 本番への記録なし"}liveProfileChanged(p,mode);if(cloud&&(p||mode==='guest')){cloud.bind(p?.uid||null);if(!p){muted=localStorage.getItem('donjara-muted')==='1';soundLabel()}}},onStatus:s=>{const e=$("portalResult");if(e)e.textContent=s}});

let liveConsent=false,liveConsentReady=false,liveConsentOwner=null,liveScope=0,liveStatus="off",liveHeartbeat=0,liveConnected=false;
const liveBindingKey=id=>"nyanjara.live.owner."+id;
let liveBindings=new Map();
function bindLiveOwner(id,owner){liveBindings.set(id,owner||null);try{localStorage.setItem(liveBindingKey(id),JSON.stringify(owner||null))}catch{}}
function getLiveOwner(id){if(liveBindings.has(id))return liveBindings.get(id);try{return JSON.parse(localStorage.getItem(liveBindingKey(id))||"null")}catch{return null}}
async function loadLivePublisher(){
 const sdk=await import("./cafe.js");
 return {startBroadcast:args=>new Promise((resolve,reject)=>{
  // The room has one host; lock also excludes duplicate host tabs on this origin.
  if(!navigator.locks){reject(Error("LIVE_LOCK_UNAVAILABLE"));return}
  const lockName="nyanjara-live-"+room;
  navigator.locks.request(lockName,{ifAvailable:true},async lock=>{
   if(!lock){reject(Error("LIVE_ALREADY_OPEN"));return}
   try{
    const b=await sdk.startBroadcast(args);if(!b){resolve(null);return}
    let release;const hold=new Promise(r=>release=r);let stopping;
    resolve({...b,stop:()=>stopping||(stopping=(async()=>{try{await b.stop()}finally{release()}})())});await hold;
   }catch(e){reject(e)}
  }).catch(reject)
 })};
}
const liveLink=createBroadcastLink({loadSDK:loadLivePublisher,onStatus:s=>{liveStatus=s;paintLive()}});
function paintLive(){
 const b=$("liveToggle"),status=$("liveState");if(!b||!status)return;
 const eligible=!!room&&!!portalLink.profile&&!!members[uid]&&!members[uid].spectator&&(!view||view.players.some(p=>p.id===uid&&!p.cpu));
 b.disabled=!eligible||!liveConsentReady;b.textContent=liveConsent?"公開 ON":"公開 OFF";b.setAttribute("aria-pressed",String(liveConsent));
 const msg=!eligible?"公開には登録済みプレイヤーとしての参加が必要です。":!liveConsentReady?"公開設定の通信を確認中":!liveConsent?"観戦公開はOFFです":!view?"公開許可済み・対局開始待ち":!host?"公開許可済み・ホストと全員の同意待ち":liveStatus==="live"?"このブラウザ内で公開中":liveStatus==="starting"?"公開準備中":liveStatus==="error"?"公開接続未確認・再試行中":view.phase==="end"&&view.round===view.settings.rounds?"対局終了・公開停止":!getLiveOwner(view.matchId)?"次の対局開始時から公開可能":"全員の公開同意待ち";
 status.textContent=msg;b.title=msg;
}
function syncLive(){
 try{
  const p=portalLink.profile,owner=view?.matchId?getLiveOwner(view.matchId):null;
  if(!liveConnected||!canPublish({host,view,commands,uid,consent:liveConsent,playerUid:p?.uid,matchOwner:owner})){void liveLink.stop();paintLive();return}
  const frame=makePublicFrame(view),humans=frame.players.filter(x=>!x.cpu).length;
  void liveLink.sync({key:view.matchId+"-"+owner,playerUid:owner,mode:humans===1?"CPU戦":frame.players.some(x=>x.cpu)?"オンライン＋CPU":"オンライン対戦",detail:"第"+frame.round+"/"+frame.rounds+"局・"+frame.players.length+"人",frame});paintLive()
 }catch{void liveLink.stop();paintLive()}
}
function revokeLive(){
 liveConsent=false;liveConsentOwner=null;void liveLink.stop();paintLive();
 if(room){const target=path("commands/"+uid);update(target,{liveConsent:false,liveAt:0}).catch(()=>{})}
}
function liveProfileChanged(p,mode){
 if(!room)return;
 if(liveConsent&&(mode==="error"||p?.uid!==liveConsentOwner))revokeLive();
 if(host&&view?.matchId&&mode!=="error"){const owner=getLiveOwner(view.matchId);if(owner&&owner!==p?.uid)bindLiveOwner(view.matchId,null)}
 syncLive()
}
function setupLiveConsent(){
 liveConsent=false;liveConnected=true;liveConsentReady=true;paintLive()
 update(path("commands/"+uid),{type:"spectate",seq:-1,index:-1,liveConsent:false,liveAt:0}).catch(error)
}
async function toggleLive(){
 if(liveConsent){revokeLive();return}
 const p=portalLink.profile;if(!room||!p||!liveConsentReady||!members[uid]||members[uid].spectator||view&&!view.players.some(x=>x.id===uid&&!x.cpu))return;
 const scope=liveScope,target=path("commands/"+uid);liveConsent=true;liveConsentOwner=p.uid;liveHeartbeat=Date.now();paintLive();
 try{await update(target,{liveConsent:true,liveAt:serverTimestamp()});if(scope===liveScope)syncLive()}catch{if(scope===liveScope)revokeLive()}
}
function liveTick(){
 if(liveConsent&&liveConsentReady&&Date.now()-liveHeartbeat>=15000){
  liveHeartbeat=Date.now();const scope=liveScope;update(path("commands/"+uid),{liveConsent:true,liveAt:serverTimestamp()}).catch(()=>{if(scope===liveScope)revokeLive()})
 }
 if(host)syncLive();
}
$("liveToggle").onclick=()=>void toggleLive();
window.addEventListener("pagehide",()=>{if(room)revokeLive()});

const error=e=>{$("error").textContent=e?.message||String(e)};
const safe=fn=>async()=>{try{$("error").textContent="";await fn()}catch(e){error(e)}};
const path=(p="")=>"rooms/"+room+(p?"/"+p:"");
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const sprite=new Image();sprite.onload=()=>document.documentElement.classList.add("cat-sheet-ready");sprite.src="./nyanjara-tiles.webp?v=04";
function tile(i,click){const e=el(click?"button":"span",null,"tile");const art=el("span",null,"cat-art");art.style.backgroundPosition=(i%4)*100/3+"% "+Math.floor(i/4)*100/3+"%";const img=el("img");img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(tiles[i].svg);img.alt=E.animals[i];art.append(img);e.append(art,el("small",E.animals[i]));if(click)e.onclick=click;return e}
let audio=null,muted=localStorage.getItem("donjara-muted")==="1";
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
const cloud=createGameProfiles({game:"jara",storage:localStorage,load:()=>import("./cafe.js"),anchor:$("portalState").parentElement,apply:(slot,v,owner)=>{if(owner&&slot==="settings"&&!room){muted=v.muted;soundLabel();if(muted){cancelSounds();if(audio)audio.suspend().catch(()=>{})}}}});
$("sound").onclick=()=>{muted=!muted;if(cloud&&portalLink.profile){if(!cloud.set("settings",portalLink.profile.uid,{muted}))$("portalState").textContent="音設定の保存に失敗"}else localStorage.setItem("donjara-muted",muted?"1":"0");soundLabel();if(muted){cancelSounds();if(audio)audio.suspend().catch(()=>{})}else{unlock();if(audio)audio.resume().then(()=>sound("turn",true)).catch(()=>{})}};
soundLabel();
function name(){const n=$("name").value.trim();if(!n)throw Error("ニックネームを入力してね");if(!portalLink.profile)localStorage.setItem("donjara-name",n);return n}
function watch(p,fn){unsubs.push(onValue(path(p),s=>fn(s.val()),error))}
function settings(){return {size:+$("size").value,rounds:+$("rounds").value,points:Math.min(10000,Math.max(10,+$("points").value||100)),seconds:+$("seconds").value,cpu:$("cpu").checked,pon:$("ponSetting").value==="on"}}
function render(){if(!meta)return;const ponEnabled=meta.settings.pon!==false;$("pon").hidden=!ponEnabled;$("roomRules").textContent=ponEnabled?"ポンあり":"ポンなし";const playing=!!view;document.body.classList.toggle("playing",playing);$("lobby").hidden=playing;$("game").hidden=!playing;$("start").hidden=!host;$("start").disabled=Object.values(members).filter(m=>!m.spectator).length<2&&!meta.settings.cpu;
$("members").replaceChildren(...Object.values(members).map(m=>el("div",m.name+(m.spectator?"（観戦）":""),"player")));
if(!playing)return;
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
 if(x.id!==uid){
  const rack=el("div",null,"rack")
  const count=10-3*meldList.length+(current?1:0)
  for(let j=0;j<count;j++)rack.append(el("i"))
  r.append(rack)
 }
 r.append(content);r.dataset.discards=String(discard.length);r.dataset.melds=String(meldList.length);return r
}));
$("handHint").textContent=!my?"観戦中":view.phase==="turn"&&p[view.turn].id===uid?"あなたの番！":"順番を待ってね";$("hand").replaceChildren(...hand.map((x,i)=>{const t=tile(x,()=>{selected=i;sound("pick");render()});t.setAttribute("aria-pressed",String(i===selected));t.setAttribute("aria-label",E.animals[x]+(i===selected?" 選択中":""));if(i===selected)t.classList.add("selected");if(view.phase==="turn"&&view.players[view.turn].id===uid&&!view.afterPon&&i===hand.length-1)t.classList.add("drawn");return t}));
$("ownMelds").replaceChildren(...melds.map(m=>{const row=el("div",null,"meld");row.append(el("span","ポン","meld-tag"));m.tiles.forEach(i=>row.append(tile(i)));return row}));
const turn=my&&view.phase==="turn"&&p[view.turn].id===uid&&hand.length+melds.length*3===E.HAND,valid=turn&&selected>=0&&selected<hand.length&&(!view.ready?.[uid]||selected===hand.length-1);
$("discard").disabled=!valid;$("riichi").disabled=!valid||!!view.ready?.[uid]||!!melds.length||!E.waits(hand.filter((_,i)=>i!==selected),melds).length;$("tsumo").disabled=!turn||view.afterPon||!E.role(hand,melds);
const claim=priv?.seq===view.seq&&view.phase==="claim",available=claim&&pendingClaim!==view.seq;
$("ron").disabled=!(available&&priv.canRon);$("pon").disabled=!(ponEnabled&&available&&priv.canPon);$("pass").disabled=!(available&&(priv.canRon||priv.canPon));
$("ron").classList.toggle("offer",!$("ron").disabled);$("pon").classList.toggle("offer",!$("pon").disabled);$("tsumo").classList.toggle("offer",!$("tsumo").disabled);
$("claimNotice").hidden=!(claim&&(priv.canRon||priv.canPon));$("claimNotice").textContent=claim?(pendingClaim===view.seq?"回答済み・ほかの人を待っています":E.animals[view.claim?.tile]+"： "+[priv.canRon?"ロン":null,priv.canPon?"ポン":null].filter(Boolean).join(" / ")+" できます！"):"";$("next").hidden=!host||view.phase!=="end";$("next").textContent=view.round>=view.settings.rounds?"新しい対戦":"次の対局";
$("result").replaceChildren();if(view.result){$("result").append(el("div",view.result.winner?(view.result.from?"ロン！":"ツモ！"):"流局","result-title"));$("result").append(el("p",(p.find(x=>x.id===view.result.winner)?.name||"")+" "+view.result.name+" "+view.result.points+"点"+(view.result.riichiBonus?"（リーチ +"+view.result.riichiBonus+"点）":"")+(view.result.bonus?"（完全自力 +"+view.result.bonus+"点）":"")));Object.values(view.result.hand||{}).forEach(i=>$("result").append(tile(i)));if(view.round===view.settings.rounds){const rank=el("p",portalLink.status,"portal-result");rank.id="portalResult";$("result").append(rank)}}
 const waits=hand.length+melds.length*3===10?E.waits(hand,melds):valid?E.waits(hand.filter((_,i)=>i!==selected),melds):[]
 const hint=$("waits")
 hint.replaceChildren()
 if(waits.length&&view.phase!=="end"&&!available){
  hint.append(valid?"捨てた後の待ち":"待ち牌",...waits.map(i=>tile(i)))
 }
 $("handHint").textContent=valid?E.animals[hand[selected]]+" を選択中":$("handHint").textContent
 const key=room+"-"+view.seq
 if($("table").dataset.step!==key){
  $("table").dataset.step=key
  const event=view.events?.find(x=>["ron","pon","tsumo","riichi"].includes(x.type))
  if(event){
   const pop=el("div",({ron:"ロン！",pon:"ポン！",tsumo:"ツモ！",riichi:"リーチ！"})[event.type],"burst")
   $("game").append(pop);setTimeout(()=>pop.remove(),1050)
  }
 }
 scheduleRiverFit();
}
let riverFitFrame=0;
function scheduleRiverFit(){if(riverFitFrame)return;riverFitFrame=requestAnimationFrame(()=>{riverFitFrame=0;fitRivers()})}
function fitRivers(){
 if(!document.body.classList.contains("playing"))return;
 const rivers=[...$("rivers").children];if(!rivers.length)return;
 // Fit all river piles to their allotted visible cells. Use a single tile size for the whole table.
 let size=40;
 for(const r of rivers){
  const c=r.querySelector(".river-content");if(!c||!c.clientWidth||!c.clientHeight)continue;
  const n=+r.dataset.discards,m=+r.dataset.melds,w=c.clientWidth,h=c.clientHeight;
  let best=16;
  for(let k=40;k>=16;k--){
   const cols=Math.max(1,Math.floor((w+2)/(k+2)));
   const discardHeight=n?Math.ceil(n/cols)*(k+2)-2:0;
   const meldCols=Math.max(1,Math.floor((w+3)/(3*k+29)));
   const meldHeight=m?Math.ceil(m/meldCols)*(k+7)+2:0;
   if(discardHeight+meldHeight<=h){best=k;break}
  }
  size=Math.min(size,best)
 }
 $("rivers").style.setProperty("--river-tile",size+"px")
}
if(typeof ResizeObserver!=="undefined"){const observer=new ResizeObserver(scheduleRiverFit);observer.observe($("rivers"));observer.observe($("controls"))}
window.addEventListener("resize",scheduleRiverFit,{passive:true});
function renderInfo(){if(!view)return
 const title="第"+view.round+" / "+view.settings.rounds+"局　残り "+view.remaining+"枚"
 const message=view.log+(view.deadline?" ｜ "+Math.max(0,Math.ceil((view.deadline-Date.now())/1000))+"秒":"")
 const info=$("info")
 if(info.textContent!==title+"　"+message)info.replaceChildren(el("b",title),el("span","　"+message))}
function hydrate(s){if(!s)return null;s.pile=Object.values(s.pile||{});s.players=Object.values(s.players||{});s.hands=s.hands||{};s.rivers=s.rivers||{};s.ready=s.ready||{};s.melds=s.melds||{};s.events=Object.values(s.events||{});for(const p of s.players){s.hands[p.id]=Object.values(s.hands[p.id]||{});s.rivers[p.id]=Object.values(s.rivers[p.id]||{});s.melds[p.id]=Object.values(s.melds[p.id]||{}).map(m=>({...m,tiles:Object.values(m.tiles||{})}))}if(s.claim){s.claim.eligible=Object.values(s.claim.eligible||{});s.claim.answers=s.claim.answers||{};s.claim.ron=Object.values(s.claim.ron||{});s.claim.pon=Object.values(s.claim.pon||{})}return s}
async function publish(){const data={secret:state,public:{...E.publicView(state),...(state.matchId?{matchId:state.matchId,matchStartSeq:state.matchStartSeq}:{})}};for(const p of state.players)if(!p.cpu)data["private/"+p.id]=E.privateView(state,p.id);await update(path(),data)}
async function process(){if(!host||!state||busy)return;busy=true;try{let changed=false;for(const [id,c] of Object.entries(commands||{})){if(c.seq===state.seq&&E.move(state,id,c)){changed=true;break}}if(!changed){const p=state.players[state.turn];if(state.phase!=="turn"||!p.cpu||Date.now()-(state.lastMove||0)>900)changed=E.tick(state)}if(changed){state.lastMove=Date.now();await publish()}}catch(e){error(e);state=hydrate((await get(path("secret"))).val())}finally{busy=false}}
async function enter(code,n,create=false){room=code;const root=path();if(create){await set(root,{meta:{host:uid,version:8,settings:settings(),createdAt:serverTimestamp()},members:{[uid]:{name:n,spectator:false}}})}else{const m=(await get(path("meta"))).val();if(!m)throw Error("部屋が見つかりません");if(m.version!==8)throw Error("旧バージョンの部屋です。全員再読み込みして新しい部屋を作ってね");const old=(await get(path("members/"+uid))).val();if(!old){const current=(await get(path("members"))).val()||{},started=(await get(path("public"))).exists();await set(path("members/"+uid),{name:n,spectator:started||Object.values(current).filter(x=>!x.spectator).length>=m.settings.size})}}
meta=(await get(path("meta"))).val();host=meta.host===uid;view=null;priv=null;state=null;selected=-1;pendingClaim=null;commands={};$("entry").hidden=true;$("room").hidden=false;$("roomCode").textContent="部屋 "+room;const u=new URL(location.href);u.searchParams.set("room",room);history.replaceState(null,"",u);watch("members",v=>{members=v||{};render();paintLive();syncLive()});watch("public",v=>{if(view?.seq!==v?.seq){selected=-1;pendingClaim=null;if(v){
 const events=Object.values(v.events||{}),fresh=(!view||view.phase==="end")&&v.phase==="turn"&&events.length===1&&events[0].type==="turn"&&v.remaining===E.deck(Object.values(v.players||{}).length).length-E.BASE*Object.values(v.players||{}).length-1;
 if(fresh)sound("shuffle");
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches)requestAnimationFrame(()=>{
 const e=events.find(x=>x.type==="discard")
 if(e){
  const idx=v.players.findIndex(x=>x.id===e.id),me=v.players.findIndex(x=>x.id===uid)
  const pos=(idx-me-1+v.players.length)%v.players.length
  $("rivers").children[pos]?.querySelector(".last-discard")?.animate([{transform:"translateY(-28px) rotate(-12deg)",opacity:0},{transform:"translateY(0)"}],300)
 }
 $("hand").querySelector(".drawn")?.animate([{transform:"translateY(-20px)",opacity:.3},{transform:"translateY(0)"}],300)
 })
 let offset=fresh?.65:0;
 for(const e of events){sound(e.type,e.id===uid,offset);offset+=["pon","riichi","ron","tsumo"].includes(e.type)?.55:.17}
 if(v.phase==="end"&&v.result?.winner)sound("score",false,offset+.15)
 }}view=v;if(view){view.players=Object.values(view.players||{});view.ready=view.ready||{};portalLink.observe(room,view,uid);}render();syncLive()});watch("private/"+uid,v=>{if(v&&(v.canPon||v.canRon)&&v.seq!==priv?.seq)sound("offer");priv=v;render()});if(host){state=hydrate((await get(path("secret"))).val());watch("commands",v=>{commands=v||{};syncLive()})}setupLiveConsent();timer=setInterval(()=>{renderInfo();process();liveTick()},500);render()}
async function begin(next=false){if(!host||busy)return;busy=true;try{let ps=next?state.players:Object.entries(members).filter(([,m])=>!m.spectator).slice(0,meta.settings.size).map(([id,m])=>({id,name:m.name,cpu:false}));if(!next&&meta.settings.cpu)while(ps.length<meta.settings.size)ps.push({id:"cpu"+ps.length,name:["","あずき","ミルク","きなこ","モカ","ちゃい","ラテ","こむぎ"][ps.length],cpu:true});if(ps.length<2)throw Error("2人以上必要です");const old=next&&state.round<meta.settings.rounds?state:null;const seq=state?.seq||0;state=E.start(ps,meta.settings,old);state.seq=Math.max(seq+1,state.seq);state.matchId=old?.matchId||"jara-"+room+"-"+state.seq;state.matchStartSeq=old?.matchStartSeq||state.seq;if(!old){void liveLink.stop();bindLiveOwner(state.matchId,portalLink.profile?.uid||null)}await publish()}finally{busy=false}}
async function send(type){if(!view||type==="pon"&&meta.settings.pon===false)return;const seq=view.seq,isClaim=["pon","ron","pass"].includes(type);if(isClaim){if(pendingClaim===seq)return;pendingClaim=seq;render()}try{await update(path("commands/"+uid),{type,index:selected,seq})}catch(e){if(pendingClaim===seq)pendingClaim=null;render();throw e}}
function leave(){revokeLive();liveScope++;liveConsentReady=false;liveConnected=false;portalLink.leave();void portalLink.refresh();document.body.classList.remove("playing");$("rulesMenu").open=false;cancelSounds();clearInterval(timer);unsubs.forEach(f=>f());unsubs=[];if(!view&&!host)set(path("members/"+uid),null).catch(error);room=null;meta=null;view=null;priv=null;state=null;host=false;$("entry").hidden=false;$("room").hidden=true;const u=new URL(location.href);u.searchParams.delete("room");history.replaceState(null,"",u)}
for(let i=2;i<=8;i++)$("size").append(new Option(i+"人",i,i===4,i===4));$("name").value=localStorage.getItem("donjara-name")||"";$("code").value=new URL(location.href).searchParams.get("room")||"";for(const r of E.roles)$("roles").append(el("p",r.name+"："+r.points+"点 ／ "+r.description));$("roles").append(el("p","リーチ：宣言後にロンまたはツモで上がると +"+E.RIICHI_BONUS+"点。完全自力と重複します。"));$("roles").append(el("p","完全自力：ポンせずツモで上がると +10点。全役に頭2枚＋3枚組×3が必要です。"));
$("create").disabled=$("join").disabled=true;async function refreshBeforeJoin(){await Promise.race([portalLink.refresh(),new Promise(resolve=>setTimeout(resolve,1800))])}
$("create").onclick=safe(async()=>{await refreshBeforeJoin();return enter(crypto.randomUUID().replaceAll("-","").slice(0,16),name(),true)});$("join").onclick=safe(async()=>{await refreshBeforeJoin();const c=$("code").value.trim();if(!/^[a-f0-9]{16}$/.test(c))throw Error("部屋コードを確認してね");return enter(c,name())});$("start").onclick=safe(async()=>{await refreshBeforeJoin();return begin()});$("next").onclick=safe(async()=>{if(view?.round===view?.settings.rounds)await refreshBeforeJoin();return begin(true)});$("leave").onclick=leave;$("share").onclick=safe(async()=>{await navigator.clipboard.writeText(location.href);$("share").textContent="コピー済み！"});for(const t of ["discard","riichi","tsumo","ron","pon","pass"])$(t).onclick=safe(()=>send(t));
$("status").textContent="試遊版";$("create").disabled=$("join").disabled=false
$("quick").onclick=safe(async()=>{
 $("cpu").checked=true
 if(!$("name").value.trim())$("name").value="みりこ"
 await refreshBeforeJoin()
 await enter(crypto.randomUUID().replaceAll("-","").slice(0,16),name(),true)
 await begin()
})
$("watchLink").href="?watch="+uid

if(cloud)window.addEventListener("online",()=>cloud.sync(true));
void portalLink.refresh();window.addEventListener("focus",()=>void portalLink.refresh());window.addEventListener("pageshow",()=>void portalLink.refresh());window.addEventListener("online",()=>void portalLink.refresh());document.addEventListener("visibilitychange",()=>{if(!document.hidden)void portalLink.refresh()});setInterval(()=>void portalLink.drain(),30000);
