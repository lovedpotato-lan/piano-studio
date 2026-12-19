import {unzipSync,strFromU8} from 'fflate'
export const names='C Db D Eb E F Gb G Ab A Bb B'.split(' ')
export const name=p=>names[p%12]+(Math.floor(p/12)-1)
export const black=p=>[1,3,6,8,10].includes(p%12)
export const clip=(x,a,b)=>Math.max(a,Math.min(x,b))
export const span=b=>b.beats*4/b.unit
export const demo=()=>({title:'湖边小步舞曲',bars:[
[[64,67,72],[48,55,60]],[[71,67,62],[47,55,59]],[[65,69,74],[50,57,62]],[[72,69,65],[53,57,60]],
[[64,67,72],[48,55,60]],[[74,71,67],[43,50,55]],[[69,65,62],[41,48,53]],[[[64,67,72]],[[48,55]]]
].map(a=>({key:0,bpm:90,beats:3,unit:4,n:a.flatMap((ns,h)=>ns.flatMap((k,i)=>[k].flat().map(p=>({t:i,d:3/ns.length,p,h}))))}))})
export function xml(data,title){
 if(data[0]===80){
 let files=unzipSync(data,{filter:f=>/\.xml$|\.musicxml$/i.test(f.name)&&!f.name.startsWith('META-INF/')&&f.originalSize<20000000})
 data=Object.values(files).sort((a,b)=>b.length-a.length)[0]
 }
 const doc=new DOMParser().parseFromString(strFromU8(data),'application/xml')
 const val=(n,s,d=0)=>n.querySelector(s)?.textContent||d
 let div=1,bpm=100,key=0,beats=4,unit=4,page=1,oct=0
 const bars=Array.from(doc.querySelectorAll('part')).slice(0,2).reduce((arr,part,k)=>{
 div=1;page=1;oct=0
 ;[...part.querySelectorAll('measure')].forEach((m,i)=>{
 div=+val(m,'divisions',div);key=+val(m,'fifths',key)
 beats=+val(m,'beats',beats);unit=+val(m,'beat-type',unit)
 bpm=+(m.querySelector('sound[tempo]')?.getAttribute('tempo')||val(m,'per-minute',bpm))||100
 if(i&&m.querySelector('print[new-page="yes"]'))page++
 const b=arr[i]??={n:[],key,beats,unit,bpm,page,pedal:!!m.querySelector('pedal')}
 let t=0,last=0,grace=[]
 for(const el of m.children){
 let d=+val(el,'duration')/div
 if(el.tagName==='backup')t=Math.max(0,t-d)
 if(el.tagName==='forward')t+=d
 let shift=el.querySelector('octave-shift')?.getAttribute('type')
 if(shift)oct=shift==='down'?12:shift==='up'?-12:0
 if(el.tagName!=='note')continue
 let p=(+val(el,'octave')+1)*12+[0,2,4,5,7,9,11]['CDEFGAB'.indexOf(val(el,'step','?'))]+Number(val(el,'alter'))
 let h=k||+(val(el,'staff',1)>1)
 if(el.querySelector('grace')){if(p)grace.push(p);continue}
 if(el.querySelector('chord'))t=last
 if(p&&d&&t<span(b)){
 let f=+val(el,'fingering')
 b.n.push({t,d:Math.min(d,span(b)-t),p,h,f:f>=1&&f<=5?f:0,tie:!!el.querySelector('tie[type="stop"],tied[type="stop"]'),roll:!!el.querySelector('arpeggiate'),short:!!el.querySelector('staccato'),grace,oct:oct===12&&p>=84})
 grace=[]
 }
 last=t;t+=d
 }
 })
 return arr
 },[])
 return {title:val(doc,'work-title',title),bars}
}
export function validate(s){
 if(!s?.bars?.some(b=>b.n?.length)||s.bars.length>3000)throw Error('缺少可播放的音符')
 if(s.pages&&!s.pages.every(p=>/^data:image\/(jpeg|png);base64,/.test(p)))throw Error('无法读取原谱')
 for(let b of s.bars){
 if(!(b.beats>=1&&b.beats<=32&&[1,2,4,8,16,32].includes(b.unit)&&b.bpm>=10&&b.bpm<=400&&Number.isInteger(b.key)&&Math.abs(b.key)<=7))throw Error('请检查拍号、调号或速度')
 if(b.n.length>200||!b.n.every(n=>[0,1].includes(n.h)&&Number.isInteger(n.p)&&n.p>=21&&n.p<=108&&Number.isFinite(n.t)&&n.t>=0&&n.d>0&&n.t+n.d<=span(b)+.001&&(!n.f||[1,2,3,4,5].includes(n.f))))throw Error('小节中的音符无效或超出钢琴音域')
 }
 return s
}
// Optimize successive chord shapes, respecting teacher locks and hand orientation.
function fingering(notes,h){
 let groups=[],dir=h?-1:1
 for(let n of notes){
 if(groups.at(-1)?.[0].at!==n.at)groups.push([])
 groups.at(-1).push(n)
 }
 let prev=[]
 for(let chord of groups){
 chord.sort((a,b)=>dir*(a.p-b.p))
 let choices=[]
 function extend(fs){
 let n=chord[fs.length]
 if(!n){choices.push(fs);return}
 for(let f=(fs.at(-1)||0)+1;f<=5;f++)if(!n.f||n.f===f)extend([...fs,f])
 }
 extend([])
 if(!choices.length){let used=chord.map(n=>n.f);choices=[chord.map(n=>n.f||([1,2,3,4,5].find(f=>!used.includes(f)&&used.push(f))||5))]}
 let offsets=[0,0,3,5,7,9]
 prev=choices.map(fs=>{
 let pos=chord.map((n,i)=>n.p-dir*offsets[fs[i]])
 let center=pos.reduce((a,b)=>a+b)/pos.length
 let cost=pos.reduce((s,v)=>s+.35*(v-center)**2,0)
 fs.forEach((f,i)=>{cost+=black(chord[i].p)&&[1,5].includes(f)?1.4:0;cost+=.03*Math.abs(f-3)})
 let best=Infinity,parent
 for(let p of prev){
 let step=(chord[0].p-p.chord[0].p)*dir,df=fs[0]-p.fs[0]
 let c=p.cost+Math.abs(center-p.center)*.53
 if(chord[0].scoreAt-p.chord[0].scoreAt<1.4){
 if(step&&df===0)c+=4
 if(!step&&df)c+=2
 if(step*df<0)c+=fs[0]===1||p.fs[0]===1?1.2:6
 }
 if(c<best){best=c;parent=p}
 }
 return {fs,chord,center,cost:cost+(parent?best:0),parent}
 })
 }
 let state=prev.sort((a,b)=>a.cost-b.cost)[0]
 while(state){state.chord.forEach((n,i)=>n.finger=state.fs[i]);state=state.parent}
}
export function timeline(song,tempo){
 let time=0,scoreTime=0,all=[],ticks=[]
 song.bars.forEach((b,i)=>{
 b.start=time;b.sec=60/(tempo||Math.min(200,b.bpm))
 for(let j=0;j<b.beats;j++)ticks.push({at:time+j*b.sec*4/b.unit,first:!j})
 for(let n of b.n){
 n.i=i;n.scoreAt=scoreTime+n.t*60/b.bpm;n.at=time+n.t*b.sec;n.end=n.at+n.d*b.sec;n.until=n.end
 all.push(n)
 }
 scoreTime+=span(b)*60/b.bpm;time+=span(b)*b.sec;b.end=time
 })
 all.sort((a,b)=>a.at-b.at||a.p-b.p)
 for(let h of [0,1])fingering(all.filter(n=>n.h===h),h)
 let prior=new Map(),sustained=new Set()
 for(let n of all){
 let k=n.p+1000*n.h,p=prior.get(k)
 if(n.tie&&p&&Math.abs(p.until-n.at)<.001){sustained.add(n);p.until=n.end;n.finger=n.f||p.finger}
 else prior.set(k,n)
 }
 // Use one attack list for sound, key travel and finger articulation.
 const strikes=[]
 for(const n of all){
  if(sustained.has(n))continue
  const b=song.bars[n.i],base=n.at
  const roll=n.roll?b.n.filter(m=>m.h===n.h&&m.t===n.t&&m.p<n.p).length*.024:0
  let at=base+roll
  for(const pitch of n.grace||[]){
   const finger=clip(n.finger+Math.sign(pitch-n.p)*(n.h?-1:1),1,5)
   strikes.push({at,base,end:at+.05,release:at+.042,up:at+.042,h:n.h,finger,p:pitch,level:.6,source:n})
   at+=.055
  }
  const d=n.until-base
  const release=at+d*(n.short?.45:.93)
  strikes.push({at,base,end:release+(!n.short&&b.pedal?.13:0),release,up:release,h:n.h,finger:n.finger,p:n.p,level:n.h?.67:.91,source:n})
 }
 strikes.sort((a,b)=>a.at-b.at||a.p-b.p)
 return {all,ticks,time,strikes}
}
export function portable(song){
 return JSON.stringify(song,(k,v)=>['at','scoreAt','end','sec','start','until','finger','i'].includes(k)?undefined:v)
}
