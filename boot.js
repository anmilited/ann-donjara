// Watch links must never initialize the game, room, or ranking machinery.
const params=new URL(location.href).searchParams;
if(params.has("watch")||params.has("host")){
 try{await import("./spectate-view.js?v=16")}catch{
  const main=document.querySelector("main"),p=document.createElement("p"),a=document.createElement("a");
  p.textContent="観戦画面を読み込めませんでした。";a.href="https://anmilited.github.io/nyan-portal/";a.textContent="観戦広場へ戻る";main.replaceChildren(p,a);
 }
}else await import("./app.js?v=cloud-beta1");
