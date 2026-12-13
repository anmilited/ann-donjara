// Screen-space pinhole camera. Depth is measured from the far rail toward the player.
// Project the vertices of each ivory/pink block and paint the visible faces back to front.
const canvas = document.querySelector('#porcelain')
const ctx = canvas.getContext('2d')
const atlas = new Image()
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const portrait = matchMedia('(max-aspect-ratio: 1/1)')
const mix = (a,b,t) => a + t*(b-a)
let seats = [], w, h, tall, frame, seq, lastThrow, start

function shape(points,r,fill,stroke){
  ctx.beginPath()
  let prev=points.at(-1)
  for(const [i,p] of points.entries()){
    const next=points[(i+1)%points.length]
    if(!i) ctx.moveTo((prev[0]+p[0])/2,(prev[1]+p[1])/2)
    ctx.arcTo(...p,...next,r)
    prev=p
  }
  ctx.closePath()
  ctx.fillStyle=fill
  ctx.fill()
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
}
function glaze(x,y,dx,dy,...colors){
  const g=ctx.createLinearGradient(x,y,x+dx,y+dy)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  return g
}
function paw(x,y,size,skew){
  ctx.save()
  ctx.transform(size,0,skew*size,size,x,y)
  ctx.fillStyle='#ffe2d9'
  for(const [a,b,r] of [[-.24,-.07,.077],[-.09,-.2,.08],[.09,-.2,.08],[.24,-.07,.077],[-.08,.13,.114],[.08,.13,.114],[0,.055,.12]]){
    ctx.beginPath();ctx.ellipse(a,b,r,r*1.15,0,0,7);ctx.fill()
  }
  ctx.restore()
}
function standing(x,y,width,height){
  const dy=width*.32
  const lean=(x-w/2)*.016
  const front=[[x-width/2+lean,y-height],[x+width/2+lean,y-height],[x+width/2,y],[x-width/2,y]]
  const far=front.map(([a,b])=>[a,b-dy])
  const r=width*.115
  ctx.save()
  ctx.shadowColor='#153134a6';ctx.shadowBlur=width*.22;ctx.shadowOffsetY=width*.14;ctx.shadowOffsetX=width*.08
  shape([far[0],far[1],front[2],front[3]],r,'#9d4860')
  ctx.restore()
  shape([far[0],far[1],front[1],front[0]],r*.75,glaze(x,y-height-dy,0,dy,'#ffc7ce','#fffdf0','#fff5ea'),'#bd776c')
  shape(front,r,glaze(x,y-height,0,height,'#ffe6db','#ff90aa','#ef6587','#da4767'),'#943d55')
  ctx.save()
  ctx.clip()
  ctx.fillStyle='#fff5e880';ctx.fillRect(x-width,y-height+1,width*2,height*.08)
  ctx.fillStyle='#a5224640';ctx.fillRect(x-width,y-height*.1,width*2,height*.12)
  paw(x+lean/2,y-height*.46,width*.94,-lean/height)
  ctx.restore()
}
function sideBlock(x,y,size,step,run,sign){
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(sign,1)
  const height=tall?size*1.2:size*1.54
  const r=size*.13
  const a=[-size/2,0],b=[size/2,0],c=[size/2-run,-step],d=[-size/2-run,-step]
  const up=([u,v])=>[u+size*.06,v-height]
  ctx.save()
  ctx.shadowColor='#203327a6';ctx.shadowBlur=size*.34;ctx.shadowOffsetY=size*.14
  shape([up(d),up(c),up(b),b,a,d],r,'#9a6757')
  ctx.restore()
  shape([a,d,up(d),up(a)],r,glaze(0,-step-height,0,height+step,'#fff1ee','#ff97ba','#fc6998','#c23b69'),'#b44961')
  ctx.save()
  ctx.translate(-size*.47-run*.5,-step*.5-height*.49)
  ctx.transform(run,step,0,height*.64,0,0)
  paw(0,0,.95,0)
  ctx.restore()
  shape([a,b,up(b),up(a)],r,glaze(-size/2,0,size,0,'#ff8eb0','#fff2db','#f4cfbf'),'#b97869')

  shape([up(a),up(b),up(c),up(d)],r,glaze(0,-height-step,0,step,'#ffded7','#fffdf4','#ffeae0'),'#bb806b')
  ctx.restore()
}
function racks(){
  for(const {pos,count} of seats){
    if(!count)continue
    if(pos==='top'){
      const width=Math.min(w*(tall?.048:.032),h*(tall?.04:.057))
      for(let i=0;i<count;i++){
        const x=w/2+(i-(count-1)/2)*width
        standing(x,h*(tall?.285:.347),width*.997,width*1.04)
      }
    }else if(pos==='left'||pos==='right'){
      const sign=pos==='left'?-1:1
      for(let i=0;i<count;i++){
        const t=(i+(11-count)*.5)/10
        const z=t/(1.32-.32*t)
        const y=(tall?mix(.404,.61,z):mix(.37,.68,z))*h
        const x=(.5+sign*(tall?mix(.331,.447,z):mix(.247,.381,z)))*w
        const width=Math.min(w*(tall?.045:.025),h*.052)*(.92+z*.3)
        const next=(t+.1)/(1.32-.32*(t+.1))
        const step=(next-z)*(tall?.206:.31)*h
        const run=(next-z)*(tall?.116:.134)*w
        sideBlock(x,y,width,step,run,sign)
      }
    }else{
      // A spectator sees the near seat's concealed hand too.
      const width=Math.min(w*.06,h*.076)
      for(let i=0;i<count;i++)standing(w/2+(i-(count-1)/2)*width,h*.87,width,width)
    }
  }
}
function lying(x,y,size,id,meld,fresh,lift){
  const depth=size*(tall?.93:.78)
  const thick=size*.28
  const shear=(x/w-.5)*depth*(tall?.46:1)
  const offset=(x/w-.5)*thick*.7
  const left=x-size/2, right=x+size/2
  const top=y-depth/2, bottom=y+depth/2
  const face=[[left-shear/2,top],[right-shear/2,top],[right+shear/2,bottom],[left+shear/2,bottom]]
  const base=face.map(([a,b])=>[a-offset,b+thick+lift])
  ctx.save()
  ctx.shadowColor='#173734a1';ctx.shadowBlur=(size*.16+lift*.27);ctx.shadowOffsetY=size*.09;ctx.shadowOffsetX=size*.065
  shape(base,size*.15,'#24493688')
  ctx.restore()
  const shell=face.map(([a,b])=>[a,b-lift])
  const foot=shell.map(([a,b])=>[a-offset,b+thick])
  const outline=[shell[0],shell[1],foot[1],foot[2],foot[3],foot[0]]
  const color=meld?'#f49835':'#c97681'
  shape(outline,size*.14,glaze(left,top-lift,0,depth+thick,'#fffbe7','#eed5b8','#ffe7cc','#c59982',color),'#975954')
  shape(shell,size*.14,glaze(left,top-lift,0,depth,'#fff','#fffaf0','#fcead5'),meld?'#ffb229':'#cd9179')
  ctx.save()
  ctx.clip()
  ctx.translate(x,y-lift)
  ctx.transform(size*.93,0,shear*.94,depth*.94,0,0)
  const sw=atlas.naturalWidth/4,sh=atlas.naturalHeight/4
  if(sw)ctx.drawImage(atlas,(id%4+.05)*sw,(Math.floor(id/4)+.05)*sh,.9*sw,.9*sh,-.5,-.5,1,1)
  ctx.restore()
  if(fresh||meld){
    ctx.save();ctx.lineWidth=Math.max(1,size*.055)
    shape(shell,size*.14,'transparent',fresh?'#ff4870':'#ffab28');ctx.restore()
  }
}
// Coordinates are relative to the two paintings. Reserve a corridor for the center dial.
const wideAreas={
 top:[.5,.408,.34,.11], bottom:[.5,.68,.36,.088],
 left:[.286,.531,.147,.268],right:[.714,.531,.147,.268]
}
const tallAreas={
 top:[.5,.333,.41,.079],bottom:[.5,.594,.46,.079],
 left:[.241,.455,.167,.16],right:[.759,.455,.167,.16]
}
function groupArea(index){
  // Anchor each pile below its score plate on larger tables.
  const card=document.getElementById('players').children[index]
  const {left,bottom,width}=card.getBoundingClientRect()
  const end=index<4?(tall?.49:.51):(tall?.635:.665)
  const height=Math.max(.04,end-bottom/h)
  return [(left+width/2)/w,bottom/h+height*.5,width/w*.95,height*.85]
}
function pile(seat,t){
  const {pos,discards,melds}=seat
  const [cx,cy,rw,rh]=seats.length>4?groupArea(pos):(tall?tallAreas:wideAreas)[pos]
  const side=pos==='left'||pos==='right'
  const a=rw*w,b=rh*h
  const items=discards.length+melds.length*3
  if(!items)return
  let best=0,cols=1,rows=1
  const ratio=tall?1.06:.93
  const limit=Math.min(w*(tall?.074:.044),h*(tall?.043:.079))
  for(let c=1;c<=Math.max(items,3);c++){
    if(melds.length&&c<3)continue
    const r=Math.ceil(discards.length/c)+Math.ceil(melds.length/Math.floor(c/3)||0)
    const s=Math.min(a/c,b/(r*ratio+.14),limit)
    if(s>best){best=s;cols=c;rows=r}
    if(s===limit&&(!side||c>=3))break
  }
  const pitch=best*ratio
  function drawLine(ids,row,meld,index){
    const py=cy*h+(row-(rows-1)/2)*pitch
    const z=(py/h-cy)
    const perspective=1+z*.61
    for(const [i,id] of ids.entries()){
      const fresh=!meld&&index+i===discards.length-1&&lastThrow===pos
      const x=cx*w+(i-(ids.length-1)/2)*best*perspective+(cx-.5)*w*z*.55
      const blend=fresh?(1-t)**2:0
      const dx=pos==='left'?-.1:pos==='right'?.1:0
      const dy=pos==='top'?-.1:pos==='bottom'?.12:0
      lying(x+blend*dx*w,py+blend*dy*h,best*.964*perspective,id,meld,fresh,
            fresh?Math.sin(t*Math.PI)*best*1.25:0)
    }
  }
  let row=0
  for(let i=0;i<discards.length;i+=cols)drawLine(discards.slice(i,i+cols),row++,false,i)
  const groups=Math.max(1,Math.floor(cols/3))
  for(let i=0;i<melds.length;i+=groups)drawLine(melds.slice(i,i+groups).flat(),row++,true,0)
}
function paint(now){
  if(!w||!h||!seats.length)return
  ctx.clearRect(0,0,w,h)
  ctx.lineWidth=Math.max(.65,w/1800)
  if(seats.length<=4)racks()
  const t=Math.min(1,Math.max(0,(now-start)/320))
  for(const seat of seats)pile(seat,t)
  if(t<1)frame=requestAnimationFrame(paint)
}
function resize(){
  cancelAnimationFrame(frame)
  w=canvas.clientWidth;h=canvas.clientHeight;tall=portrait.matches
  const scale=Math.min(2,devicePixelRatio,2400/Math.max(w,h))
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  ctx.setTransform(scale,0,0,scale,0,0)
  paint(performance.now())
}
new ResizeObserver(resize).observe(canvas)
atlas.onload=resize
atlas.src='nyanjara-tiles.webp?v=04'
export function scene(view,order,uid,key){
  const positions=[,,['top','bottom'],['left','right','bottom'],['left','top','right','bottom']][order.length]??order.map((_,i)=>i)
  const thrower=view.events?.find(e=>e.type==='discard')?.id
  const cards=document.querySelector('#players')
  seats=order.map(({id},i)=>{
    const pos=positions[i]
    cards.children[i].dataset.pos=pos
    const melds=Object.values(view.melds?.[id]||{}).map(m=>Object.values(m.tiles))
    const discards=Object.values(view.rivers?.[id]||{})
    const current=view.phase==='turn'&&view.players[view.turn].id===id
    return {pos,discards,melds,count:id===uid?0:10-3*melds.length+Number(current)}
  })
  if(seq!==key){
    seq=key
    lastThrow=positions[order.findIndex(x=>x.id===thrower)]
    start=lastThrow!==undefined&&!reduced.matches?performance.now():-500
  }
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(paint)
}
