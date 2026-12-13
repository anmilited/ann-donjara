// Only same-origin playtest traffic. Never load Firebase or the shared portal.
const token=sessionStorage.diorama002 ||= Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('')
const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
export const uid=Array.from(new Uint8Array(digest).slice(0,12),x=>x.toString(16).padStart(2,'0')).join('')
export const storage={
 getItem:k=>localStorage.getItem('diorama002:'+k),
 setItem:(k,v)=>localStorage.setItem('diorama002:'+k,v),
 removeItem:k=>localStorage.removeItem('diorama002:'+k),
 get length(){return localStorage.length},
 key:i=>localStorage.key(i)?.match(/^diorama002:(.*)$/)?.[1]||''
}
const listeners=new Set()
const read=(data,path)=>path?path.split('/').reduce((obj,k)=>obj?.[k],data):data
const snap=v=>({val:()=>structuredClone(v),exists:()=>v!=null})
let queue=Promise.resolve(),polling=false
function request(key,op='read',value=null){
 const [,code,...parts]=key.split('/'),path=parts.join('/')
 const job=queue.then(async()=>{
  const response=await fetch('/cafe',{method:'POST',headers:{'X-Cafe':token,'Content-Type':'application/json'},body:JSON.stringify([code,path,op,value])})
  if(!response.ok)throw Error(response.status===404?'部屋が見つかりません。試遊サーバーを確認してね':'試遊サーバーに接続できません')
  const data=await response.json()
  for(const l of listeners){
   if(l.code!==code)continue
   const v=read(data,l.path), hash=JSON.stringify(v)
   if(l.hash!==hash){l.hash=hash;l.fn(snap(v))}
  }
  return snap(read(data,path))
 })
 queue=job.catch(()=>{})
 return job
}
export const get=k=>request(k),set=(k,v)=>request(k,k.split('/').length===2?'create':'set',v),
 update=(k,v)=>request(k,k.split('/').length===2?'publish':'update',v)
export function onValue(key,fn,error){
 const [,code,...parts]=key.split('/')
 const l={code,path:parts.join('/'),fn,error,hash:null}
 listeners.add(l)
 return ()=>listeners.delete(l)
}
setInterval(async()=>{
 const l=listeners.values().next().value
 if(!l||polling)return
 polling=true
 try{await request('rooms/'+l.code)}catch(e){l.error(e)}finally{polling=false}
},300)

// Optional local test identity. Ranking and watch frames stay on this origin.
const profile=new URLSearchParams(location.search).has('member')?{uid,nickname:'みりこ'}:null
export const getPortalSession=()=>({auth:{currentUser:profile},api:{onAuthStateChanged(){}}})
export const getPortalPlayer=()=>profile
export function submitResult({metric,value,resultId,playerUid}){
 const key='rank:'+playerUid+':'+resultId+':'+metric
 if(storage.getItem(key))return {status:'duplicate'}
 storage.setItem(key,String(value))
 return {status:'saved'}
}
export function startBroadcast({state}){
 const key='live:'+uid
 const update=frame=>storage.setItem(key,JSON.stringify({time:Date.now(),frame}))
 update(state)
 let latest=state
 const timer=setInterval(()=>update(latest),5000)
 return {update(frame){latest=frame;update(frame)},async stop(){clearInterval(timer);storage.removeItem(key)}}
}
export function parseWatchLink(){return {id:new URLSearchParams(location.search).get('watch')}}
export function watchBroadcast({id,onFrame,onStatus}){
 const check=()=>{
  const live=JSON.parse(storage.getItem('live:'+id))
  if(!live||Date.now()-live.time>15000)return onStatus('unavailable')
  onStatus('live');onFrame(live.frame)
 }
 check()
 const timer=setInterval(check,800)
 return {stop(){clearInterval(timer)}}
}

// Simulate the profile-slot contract without leaving the test namespace.
export function openCloudSave(){
 const key=slot=>'profile:'+uid+':'+slot
 const hydrate=slot=>JSON.parse(storage.getItem(key(slot)))||{token:null,status:'synced',pending:false}
 const staged=new Map()
 return {
  uid,hydrate,acceptRemote:hydrate,close(){staged.clear()},
  stage(slot,{expectedToken,payload}){
   if(hydrate(slot).token!==expectedToken)throw Error('RESULT_CONFLICT')
   const change={token:crypto.randomUUID(),record:{payload},status:'synced',pending:false}
   staged.set(slot,{change,expectedToken})
   return change
  },
  flush(slot){
   const item=staged.get(slot)
   if(!item)return hydrate(slot)
   if(hydrate(slot).token!==item.expectedToken)throw Error('RESULT_CONFLICT')
   storage.setItem(key(slot),JSON.stringify(item.change))
   staged.delete(slot)
   return item.change
  }
 }
}
