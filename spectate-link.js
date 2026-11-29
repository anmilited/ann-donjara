// Public rendering model only. Never copy the game state or identifiers.
const list=x=>Array.isArray(x)?x:Object.values(x||{});
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const tile=x=>integer(x,0,15);
export function validFrame(f){
 if(!f||typeof f!=="object"||Array.isArray(f)||f.version!==1||!Array.isArray(f.players)||!integer(f.players.length,2,8)||!integer(f.round,1,8)||!integer(f.rounds,f.round,8)||!integer(f.turn,0,f.players.length-1)||!integer(f.remaining,0,167)||!["turn","claim","end"].includes(f.phase))return false;
 const exact=(o,keys)=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 if(!exact(f,["version","players","round","rounds","turn","remaining","phase"]))return false;
 let count=0;
 for(const p of f.players){
  if(!p||typeof p!=="object"||!exact(p,["name","score","ready","cpu","discards","melds"])||typeof p.name!=="string"||!p.name.trim()||p.name.length>20||!integer(p.score,-1000000000,1000000000)||typeof p.ready!=="boolean"||typeof p.cpu!=="boolean"||!Array.isArray(p.discards)||p.discards.length>167||!p.discards.every(tile)||!Array.isArray(p.melds)||p.melds.length>3||!p.melds.every(m=>Array.isArray(m)&&m.length===3&&m.every(x=>tile(x)&&x!==15&&x===m[0])))return false;
  count+=p.discards.length+p.melds.length*3;
 }
 return count+f.remaining<=167&&JSON.stringify(f).length<=16000;
}
export function makePublicFrame(v){
 const f={version:1,players:list(v.players).map(p=>({name:p.name,score:v.scores?.[p.id],ready:!!v.ready?.[p.id],cpu:!!p.cpu,discards:list(v.rivers?.[p.id]),melds:list(v.melds?.[p.id]).map(m=>list(m.tiles))})),round:v.round,rounds:v.settings?.rounds,turn:v.turn,remaining:v.remaining,phase:v.phase};
 if(!validFrame(f))throw Error("INVALID_JARA_FRAME");return f;
}
export function canPublish({host,view,commands,uid,consent,playerUid,matchOwner,now=Date.now()}){
 if(!host||!view?.matchId||!consent||!playerUid||matchOwner!==playerUid||view.phase==="end"&&view.round===view.settings?.rounds)return false;
 const humans=list(view.players).filter(p=>!p.cpu);
 return humans.some(p=>p.id===uid)&&humans.every(p=>{const c=commands?.[p.id];return c?.liveConsent===true&&Number.isFinite(c.liveAt)&&c.liveAt>=now-60000&&c.liveAt<=now+60000});
}
// One asynchronous publisher; stale starts are stopped before another can start.
export function createBroadcastLink({loadSDK,onStatus=()=>{},now=()=>Date.now()}){
 let desired=null,epoch=0,handle=null,running=false,dirty=false,last="",retryAt=0;
 const notify=s=>onStatus(s);
 async function pump(){
  if(running)return;running=true;
  try{
   while(dirty){dirty=false;const d=desired,e=epoch;
    if(handle&&(!d||handle.epoch!==e)){const h=handle;handle=null;last="";try{await h.broadcast.stop()}catch{}}
    if(e!==epoch){dirty=true;continue}
    if(!d){notify("off");continue}
    if(now()<retryAt)continue;
    try{
     if(!handle){
      notify("starting");const sdk=await loadSDK();
      if(e!==epoch){dirty=true;continue}
      const b=await sdk.startBroadcast({game:"jara",mode:d.mode,detail:d.detail,playerUid:d.playerUid,state:d.frame});
      if(e!==epoch){if(b)await b.stop();dirty=true;continue}
      if(!b)throw Error("LOGIN_REQUIRED");
      handle={epoch:e,broadcast:b};last=JSON.stringify([d.frame,d.detail]);notify("live");
     }
     const latest=desired;if(epoch!==e){dirty=true;continue}
     const serial=JSON.stringify([latest.frame,latest.detail]);
     if(serial!==last){handle.broadcast.update(latest.frame,latest.detail);last=serial}
    }catch{if(handle){const h=handle;handle=null;try{await h.broadcast.stop()}catch{}}retryAt=now()+5000;notify("error")}
   }
  }finally{running=false;if(dirty)void pump()}
 }
 function sync(d){
  if((d?.key||null)!==(desired?.key||null)){epoch++;retryAt=0}
  desired=d;dirty=true;return pump()
 }
 return {sync,stop:()=>sync(null)};
}
