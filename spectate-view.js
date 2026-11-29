import {validFrame} from "./spectate-link.js?v=16";
import {tiles} from "./tiles.js?v=04";
const portalUrl="https://anmilited.github.io/nyan-portal/";
const main=document.querySelector("main"),make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
document.body.classList.add("watching");
document.getElementById("sound").hidden=true;document.getElementById("status").textContent="観戦専用";
const screen=make("section",null,"spectate-screen"),bar=make("div",null,"spectate-bar"),title=make("strong","にゃんこ観戦席"),back=make("a","観戦広場へ戻る","spectate-back");back.href=portalUrl;
bar.append(title,back);const status=make("p","観戦を準備中…","spectate-status");status.setAttribute("role","status");
const table=make("div",null,"spectate-table"),info=make("div",null,"spectate-info"),rivers=make("div",null,"spectate-rivers");table.append(info,rivers);table.hidden=true;
const hint=make("p","公開された捨て牌・ポン・点数をリアルタイム表示。手牌は非公開です。","spectate-hint");screen.append(bar,status,table,hint);main.replaceChildren(screen);
let viewer=null,epoch=0,accept=false,hasFrame=false,disposed=false;
const sprite=new Image();sprite.onload=()=>document.documentElement.classList.add("cat-sheet-ready");sprite.src="./nyanjara-tiles.webp?v=04";
function cat(i){const e=make("span",null,"tile"),art=make("span",null,"cat-art"),img=make("img");art.style.backgroundPosition=(i%4)*100/3+"% "+Math.floor(i/4)*100/3+"%";img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(tiles[i].svg);img.alt=tiles[i].name;art.append(img);e.append(art);e.title=tiles[i].name;return e}
function render(f){
 if(!accept||disposed)return;
 if(!validFrame(f)){status.textContent="盤面データが正しくありません";return}
 hasFrame=true;table.hidden=false;status.textContent="● LIVE　リアルタイム観戦中";
 info.textContent="第"+f.round+"/"+f.rounds+"局　｜　残り "+f.remaining+"枚　｜　"+(f.phase==="end"?"局終了":f.phase==="claim"?"鳴き・ロン確認中":f.players[f.turn].name+" の番");
 rivers.dataset.seats=String(f.players.length);
 rivers.replaceChildren(...f.players.map((p,i)=>{
  const card=make("div",null,"spectate-seat"+(f.phase==="turn"&&i===f.turn?" active-seat":"")),head=make("div",null,"spectate-seat-head"),name=make("strong",p.name+(p.cpu?" (CPU)":"")),score=make("span",p.score+"点"),tags=make("span",p.ready?"リーチ":"","spectate-reach");
  head.append(name,score,tags);const row=make("div",null,"spectate-tiles");p.discards.forEach(x=>row.append(cat(x)));card.append(head,row);
  if(p.melds.length){const melds=make("div",null,"spectate-melds");for(const m of p.melds){const group=make("div",null,"meld");group.append(make("span","ポン","meld-tag"),...m.map(cat));melds.append(group)}card.append(melds)}
  return card
 }));
}
function show(s){
 if(disposed)return;
 if(s==="live"){accept=true;status.textContent=hasFrame?"● LIVE　リアルタイム観戦中":"盤面を読み込み中…";return}
 if(s!=="reconnecting"&&s!=="invalid_frame")accept=false;
 const labels={login_required:"ポータルへの登録・ログインが必要です。",ended:"公開が終了しました。",reconnecting:"接続が途切れました。再接続中…",unavailable:"観戦できません。公開状態または接続を確認してください。",invalid_frame:"盤面データが正しくありません。"};
 status.textContent=labels[s]||"観戦を準備中…";
 if(s!=="reconnecting"){table.hidden=true;hasFrame=false;rivers.replaceChildren()}
 if(s==="login_required"){const a=make("a"," ポータルでログイン", "spectate-back");a.href=portalUrl;status.append(a)}
}
async function start(){
 const e=++epoch;
 try{
  const live=await import("https://anmilited.github.io/nyan-portal/spectate-sdk.js");
  if(disposed||e!==epoch)return;
  const link=live.parseWatchLink();
  if(!link){show("unavailable");return}
  const v=await live.watchBroadcast({game:"jara",...link,onFrame:f=>{if(e===epoch)render(f)},onStatus:s=>{if(e===epoch)show(s)}});
  if(disposed||e!==epoch){await v?.stop();return}viewer=v;
 }catch{if(!disposed&&e===epoch)show("unavailable")}
}
function stop(){disposed=true;epoch++;accept=false;const v=viewer;viewer=null;try{Promise.resolve(v?.stop()).catch(()=>{})}catch{}}
back.addEventListener("click",stop);window.addEventListener("pagehide",stop);
window.addEventListener("pageshow",e=>{if(e.persisted){disposed=false;hasFrame=false;table.hidden=true;status.textContent="観戦を準備中…";void start()}});
void start();
