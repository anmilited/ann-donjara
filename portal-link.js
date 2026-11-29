// Portal ranking integration v0.3. Never stores the four-digit login code.
export function createRankingLink({loadSDK,storage,onProfile=()=>{},onStatus=()=>{}}){
 const prefix="nyanjara.portal.v1.", memory=new Map(),volatile=new Set();
 const key=(kind,id)=>prefix+kind+"."+id;
 function read(k){try{const s=storage.getItem(k);return s===null?(volatile.has(k)?memory.get(k)||null:null):JSON.parse(s)}catch{return memory.get(k)||null}}
 function write(k,v){memory.set(k,v);try{storage.setItem(k,JSON.stringify(v));volatile.delete(k)}catch{volatile.add(k)}}
 function remove(k){memory.delete(k);volatile.delete(k);try{storage.removeItem(k)}catch{}}
 function keys(){const a=new Set(memory.keys());try{for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k)a.add(k)}}catch{}return [...a]}
 let sdk,session,refreshing,profile=null,known=false,active=null,draining=false,status="";
 const announce=(s)=>{status=s;onStatus(s)};
 function invalidate(uid){
  if(!active||active.finished)return;
  const k=key("match",active.id),b=read(k);
  if(b?.uid&&b.uid!==uid)write(k,{...b,cancelled:true});
 }
 async function refresh(){
  if(refreshing)return refreshing;
  refreshing=(async()=>{
   try{
    sdk ||= await loadSDK();
    if(!session){
     session=await sdk.getPortalSession();
     session.api.onAuthStateChanged(session.auth,user=>{
      invalidate(user?.uid||null);
      if(profile&&profile.uid!==user?.uid){profile=null;onProfile(null,"guest")}
     });
    }
    const p=await sdk.getPortalPlayer();
    profile=p&&p.uid===session.auth.currentUser?.uid&&typeof p.nickname==="string"&&p.nickname.trim()?p:null;
    known=true;invalidate(profile?.uid||null);onProfile(profile,profile?"linked":"guest");
    void drain();
   }catch{onProfile(profile,"error")}
   finally{refreshing=null}
   return profile;
  })();
  return refreshing;
 }
 function observe(room,v,gameUid){
  if(!v||!v.matchId||!/^jara-[A-Za-z0-9_-]{8,95}$/.test(v.matchId)||!Number.isSafeInteger(v.matchStartSeq))return;
  const id=v.matchId, k=key("match",id), players=Object.values(v.players||{}),me=players.find(p=>p.id===gameUid&&!p.cpu);
  if(!me)return;
  const finished=v.phase==="end"&&v.round===v.settings?.rounds;
  if(active?.id!==id){active={id,finished:false};announce("")}
  let b=read(k);
  // Bind only at the first published state of the match. Never retroactively enrol a guest.
  if(!b&&v.round===1&&v.phase==="turn"&&v.seq===v.matchStartSeq){
   const bound=profile&&session?.auth.currentUser?.uid===profile.uid?profile.uid:null;
   b={uid:bound,gameUid,cancelled:false};write(k,b);
  }
  if(b?.uid&&known&&session?.auth.currentUser?.uid!==b.uid){invalidate(session?.auth.currentUser?.uid||null);b=read(k)}
  if(!finished)return;
  active.finished=true;
  if(!b?.uid||b.cancelled||b.gameUid!==gameUid){announce("ランキング対象外");return}
  const score=v.scores?.[gameUid],scores=players.map(p=>v.scores?.[p.id]);
  if(!Number.isSafeInteger(score)||scores.some(x=>!Number.isSafeInteger(x)))return;
  const q=key("pending",id),done=key("done",id);
  const completed=read(done);if(completed){announce(completed.skipped?"ランキング対象外":"ランキング反映済み");return}
  if(!read(q))write(q,{id,uid:b.uid,values:{matches:1,high_score:score,...(score===Math.max(...scores)?{wins:1}:{})}});
  announce("ランキング送信中…");void drain();
 }
 function leave(){
  if(active&&!active.finished){const k=key("match",active.id),b=read(k);write(k,{...(b||{}),cancelled:true})}
  active=null;announce("");
 }
 async function drain(){
  if(draining||!sdk||!session||!known)return;
  draining=true;
  try{
   for(const k of keys().filter(k=>k.startsWith(prefix+"pending."))){
    const item=read(k);if(!item)continue;
    const show=s=>{if(active?.id===item.id)announce(s)};
    if(session.auth.currentUser?.uid!==item.uid){remove(k);write(key("done",item.id),{skipped:true});show("アカウント変更のためランキング対象外");continue}
    try{
     let skipped=false;
     for(const [metric,value] of Object.entries(item.values)){
      const r=await sdk.submitResult({game:"jara",metric,value,resultId:item.id,playerUid:item.uid});
      if(r.status==="guest_or_changed"){skipped=true;break}
      if(!["saved","duplicate"].includes(r.status))throw Error("Unexpected ranking status");
     }
     write(key("done",item.id),{skipped});remove(k);show(skipped?"ランキング対象外":"ランキング反映済み");
    }catch{show("ランキング未送信・再接続時に再試行")}
   }
  }finally{draining=false}
 }
 return {refresh,observe,leave,drain,get profile(){return profile},get status(){return status}};
}
