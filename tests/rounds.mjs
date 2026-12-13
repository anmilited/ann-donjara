import assert from 'node:assert/strict'
import {E} from '../public/engine.js'
import {makePublicFrame,validFrame} from '../spectate-link.js'

for(let n=2;n<=8;n++){
  for(const pon of [false,true]){
    const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'猫'+i,cpu:true}))
    const s=E.start(players,{rounds:1,points:100,pon})
    assert.equal(s.pile.length+n*10+1,n<=4?137:n<=6?152:167)
    for(let i=0;i<500&&s.phase!=='end';i++){
      assert.ok(E.tick(s,Date.now()+20000))
      const frame=makePublicFrame(E.publicView(s))
      assert.ok(validFrame(frame))
      assert.ok(frame.players.every(p=>!('hand' in p||'id' in p)))
      if(!pon)assert.ok(frame.players.every(p=>!p.melds.length))
    }
    assert.equal(s.phase,'end')
    assert.equal(Object.values(s.scores).reduce((a,b)=>a+b),100*n)
    console.log(n,pon,s.result.name)
  }
}
