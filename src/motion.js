// Positions are measured in white keys. All movement is a function of score
// time, so seeking, slow practice and uneven frame intervals give the same pose.
import {clip} from './music'
export const spread=[-2.39,-1.13,-.10,.93,1.98],depths=[2.94,4.61,4.93,4.56,3.89]
const mix=(a,b,f)=>a+(b-a)*f
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const curve=(t,a,b)=>ease((t-a)/Math.max(.000001,b-a))
function after(a,t){
 let lo=0,hi=a.length
 while(lo<hi){let j=(lo+hi)>>1;if(a[j].at<=t+.000001)lo=j+1;else hi=j}
 return lo
}
export function planHand(notes,map,h,height,count){
 const dir=h?-1:1,rows=[],tracks=spread.map(()=>[])
 for(const n of notes){
  if(n.h!==h)continue
  const j=n.finger-1,k=map[n.p]
  const y=k.b?height*.578+[-.16,.03,.12,.02,-.05][j]:height*.409+[-.65,.03,.22,.01,-.31][j]
  const hit={n,j,x:k.x,y,at:n.at,up:n.release,black:k.b}
  tracks[j].push(hit)
  // All the notes in a rolled chord share one palm position.
  const at=n.base
  let row=rows.at(-1)
  if(!row||Math.abs(row.at-at)>.0001){row={at,hits:[]};rows.push(row)}
  row.hits.push(hit)
 }
 if(!rows.length)return null
 const planted=new Map()
 for(const row of rows){
  for(const o of row.hits)planted.set(o.j,o)
  const hit=[...planted.values()].filter(a=>a.up>row.at),xs=hit.map(o=>o.x)
  row.min=Math.max(...xs)-3.80;row.max=Math.min(...xs)+3.80
  row.raise=Math.max(...hit.map(o=>o.y-[3.56,5.01,5.19,5.00,4.47][o.j]))
  row.x=hit.reduce((a,o)=>a+o.x-dir*spread[o.j],0)/hit.length
  row.y=clip(hit.reduce((a,o)=>a+o.y-depths[o.j],0)/hit.length,-1.4,1.7)
  row.y=mix(height*.41-4.4,row.y,.63)
 }
 // Share wrist travel between successive notes; keep the whole chord in reach.
 for(let i=0;i<rows.length;i++){
  const r=rows[i]
  let x=0,y=0,w=0
  for(let k=Math.max(0,i-3);k<=Math.min(rows.length-1,i+3);k++){
   let s=rows[k],weight=k===i?1:Math.exp(-Math.abs(s.at-r.at)*1.6-Math.abs(s.x-r.x)*.22)*.92
   w+=weight;x+=weight*s.x;y+=weight*s.y
  }
  r.px=clip(clip(x/w,1.45,count-1.45),r.min,r.max)
  r.py=Math.max(r.raise,y/w)
  const prev=rows[i-1]
  if(!prev)continue
  const gap=r.at-prev.at,d=Math.hypot(prev.px-r.px,prev.py-r.py)
  r.from=r.at-Math.min(gap,.39+.054*Math.min(7,d))
  r.arc=Math.min(.34,d*.071)
  // Large leaps need clearance. Lift the old finger while the pedal rings.
  for(const hit of prev.hits){
   const reach=Math.abs(r.px-hit.x)
   if(reach>3.85&&hit.up<r.at+.01){
    const margin=3.9-Math.abs(prev.px-hit.x)
    const free=clip(margin/Math.max(.01,Math.abs(r.px-prev.px)),0,1)
    hit.up=Math.min(hit.up,mix(r.from,r.at,clip(.10+.55*free,hit.n.source.until>hit.n.source.end+.001?.40:.11,.64)))
   }
  }
 }
 for(const track of tracks)for(let i=0;i<track.length;i++){
  const a=track[i],b=track[i+1]
  if(b){
   const flight=clip(.084+.043*Math.abs(b.x-a.x)+.028*Math.abs(b.y-a.y),.09,.36)
   a.up=Math.min(a.up,b.at-Math.min(flight,(b.at-a.at)*.56))
  }
  a.up=Math.max(a.at+.012,a.up)
  const prev=track[i-1],available=prev?a.at-prev.up:.6
  a.attack=Math.min(.11,available*.53)
  a.lift=Math.min(.14,b?(b.at-a.up)*.47:.14)
  a.arrive=Math.min(.37,Math.max(.01,available-a.attack*.41))
  a.leave=Math.min(.28,b?b.at-a.up:.28)
  // The same release instant controls the key, tip and finger number.
  a.n.up=a.up
 }
 function sample(t){
  const i=after(rows,t),a=rows[Math.max(i-1,0)],b=rows[i]
  const f=i&&b?curve(t,b.from,b.at):0
  let x=b?mix(a.px,b.px,f):a.px
  const arc=i&&b?4*f*(1-f)*b.arc:0
  let y=(b?mix(a.py,b.py,f):a.py)+arc*.33
  const targets=tracks.map((track,j)=>{
   const i=after(track,t),p=track[i-1],q=track[i]
   let u=p?1-curve(t,p.up,p.up+p.leave):0
   let v=q?curve(t,q.at-q.arrive-q.attack*.41,q.at-q.attack*.41):0
   // Blend the two anchored fingertips directly during repeated notes.
   if(p&&q&&q.at-p.up<.39&&t>=p.up){u=1-v}
   if(t<p?.up)v=0
   const amount=Math.min(1,u+v),norm=Math.max(1,u+v)
   const tx=(1-amount)*(x+spread[j]*dir)+((p?.x||0)*u+(q?.x||0)*v)/norm
   const press=Math.max(p?1-curve(t,p.up,p.up+p.lift):0,q?curve(t,q.at-q.attack,q.at):0)
   const raise=q?Math.sin(Math.PI*curve(t,Math.max(p?.up??-Infinity,q.at-q.attack-.115),q.at-q.attack*.4)):0
   let ty=(1-amount)*(y+depths[j])+((p?.y||0)*u+(q?.y||0)*v)/norm
   ty+=(1-press)*(.31*amount+.16*raise)
   const black=((p?.black?u:0)+(q?.black?v:0))/norm
   const active=p&&t<p.up?p.n:null
   return [tx,ty,press,raise+arc,black,amount,active]
  })
  // A resting thumb must travel in towards a black key with the wrist,
  // not grow longer to compensate for its greater depth.
  let left=x,right=x,raise=y
  for(const [j,v] of targets.entries()){
   const lock=v[5]*v[5]
   left=Math.max(left,x+Math.max(0,v[0]-x-3.95)*lock)
   right=Math.min(right,x+Math.min(0,v[0]-x+3.95)*lock)
   const reach=[3.72,5.17,5.37,5.1,4.63][j]
   raise=Math.max(raise,y+Math.max(0,v[1]-y-reach)*lock)
  }
  for(const p of targets){
   p[0]+=(left+right-2*x)*(1-p[5])
   p[1]+=(raise-y)*(1-p[5])
  }
  x=left+right-x;y=raise
  // Idle fingers yield to planted fingers. Use smooth weights even at note-on.
  for(let pass=0;pass<3;pass++)for(let j=0;j<4;j++){
   const a=targets[j],b=targets[j+1],gap=(b[0]-a[0])*dir
   let overlap=Math.max(0,.76-gap)
   const va=1-a[5],vb=1-b[5]
   if(overlap>0){
    const k=overlap*dir/Math.max(.65,va+vb)
    a[0]-=k*va;b[0]+=k*vb
   }
  }
  for(const p of targets){
   p[0]=mix(x+clip(p[0]-x,-4.09,4.09),p[0],p[5])
   p[1]=clip(p[1],y+1.28,y+5.94)
  }
  const next=rows[i]
  const keys=[]
  for(const tr of tracks){
   const k=after(tr,t)
   if(tr[k]?.at-t<.045)keys.push(tr[k])
   for(let j=k-1;j>=0&&tr[j].up>t-.095;j--)keys.push(tr[j])
  }
  return {x,y,targets,dir,arc,next,keys}
 }
 return {sample,rows,tracks}
}
