// "Latte Steps" — 16-bar swing, 108 BPM. Rhodes, upright bass, glass and brushes.
const chords=[
 [48,55,59,64,69],[45,55,61,64,69],[50,57,60,65,69],[43,53,59,62,69],
 [40,55,59,62,67],[45,55,60,64,69],[50,53,60,64,69],[43,53,59,63,68],
 [41,57,60,64,67],[46,56,60,62,65],[40,55,59,62,67],[45,55,61,64,70],
 [50,57,60,64,65],[43,53,59,62,69],[48,55,59,64,69],[43,53,57,62,67]]
const tune=[
 [76,79,81,0,79,0,74,76],[0,73,76,0,81,0,0,79],[77,81,84,0,81,0,76,77],[74,0,0,71,74,76,0,0],
 [79,0,78,79,83,0,81,79],[76,0,72,0,69,0,0,72],[74,77,81,0,79,0,76,0],[75,0,0,74,71,0,0,0],
 [81,0,84,86,88,0,84,0],[82,0,80,77,74,0,0,77],[79,83,86,0,83,0,79,76],[73,0,76,0,82,0,81,0],
 [77,0,76,74,72,0,69,72],[71,74,77,0,81,0,79,77],[76,0,79,0,72,0,0,0],[0,0,0,67,71,74,0,0]]
let ctx,out,step=0,next=0,bright=false
function note(n,t,d,v,w='sine',slide=0){
 const o=ctx.createOscillator(),g=ctx.createGain()
 o.type=w
 const hz=440*2**((n-69)/12)
 o.frequency.setValueAtTime(hz,t)
 if(slide)o.frequency.exponentialRampToValueAtTime(hz*2**(slide/12),t+d)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.006)
 g.gain.exponentialRampToValueAtTime(.00001,t+d)
 o.connect(g).connect(out);o.start(t);o.stop(t+d)
}
function clock(){
 if(!ctx||ctx.state!=='running')return
 const beat=60/108
 if(next<ctx.currentTime)next=ctx.currentTime+.02
 while(next<ctx.currentTime+.14){
  const bar=(step>>3)%16,i=step%8,c=chords[bar],m=tune[bar][i]
  if(i===0||i===4)note(c[0]+(i?7:0)-12,next,.92,.105,'triangle')
  if([0,3,6].includes(i))c.slice(1).forEach((n,k)=>note(n,next+k*.012,.84,.024))
  if(m){
   note(m,next,.72,.053,'triangle')
   note(m+12,next,.26,.018)
   if(bright)note(m+19,next,.42,.012)
  }
  if(i%2===0||bright)note(104,next,.055,.009,'square',-13)
  if(i===2||i===6)note(52,next,.09,.036,'triangle',-12)
  next+=beat*(i%2?.4:.6);step++
 }
}
export function play(a){
 if(!a||ctx)return
 ctx=a;out=ctx.createGain();out.gain.value=.72;out.connect(ctx.destination)
 setInterval(clock,45)
}
const motifs={turn:[76,81],offer:[81,88,81],pon:[64,71,76],riichi:[72,76,79,83,86],ron:[79,76,79,84],tsumo:[72,79,84,88],score:[76,79,81,84,88,91,96],draw:[76,74,72],shuffle:[64,67,69,71,72,76,79],pick:[86]}
export function cue(type,own,delay){
 if(!ctx)return
 const t=ctx.currentTime+delay
 if(type==='turn')bright=own
 if(type==='offer'||type==='riichi')bright=true
 if(type.startsWith('pet-')){
  const n={'pet-left':72,'pet-top':76,'pet-right':79}[type]
  note(n,t,.118,.095,'triangle',4)
  note(n+4,t+.104,.26,.086,'triangle',-6)
  return
 }
 if(type==='discard'){
  note(77,t,.055,.14,'triangle',-14);note(60,t+.023,.09,.17,'triangle',-9)
  return
 }
 if(type==='turn'&&!own)return
 motifs[type]?.forEach((n,i)=>note(n,t+i*(type==='shuffle'?.054:.098),type==='pick'?.11:.56,.14,'sine',type==='pon'?3:0))
}
