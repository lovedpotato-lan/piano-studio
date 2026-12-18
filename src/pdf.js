import {Unzlib} from 'fflate'
// Read the vector drawing operations in single-stream, Flate-compressed piano PDFs.
// Other layouts are handled by the Mac converter. Never run PDF scripts or actions.
function concat(parts,size){
 let out=new Uint8Array(size),pos=0
 for(let part of parts){out.set(part,pos);pos+=part.length}
 return out
}
function inflate(bytes){
 let chunks=[],size=0
 let stream=new Unzlib(chunk=>{
 size+=chunk.length
 if(size>3500000)throw Error('谱页过大')
 chunks.push(chunk)
 })
 for(let j=0;j<bytes.length;j+=4096)stream.push(bytes.subarray(j,j+4096),j+4096>=bytes.length)
 return new TextDecoder('latin1').decode(concat(chunks,size))
}
export function streams(data){
 let raw=new TextDecoder('latin1').decode(data)
 if(!raw.startsWith('%PDF-')||raw.includes('/Encrypt'))throw Error('无法读取此 PDF，请检查是否加密')
 let pages=[...raw.matchAll(/\/Contents\s+(\d+)\s+0\s+R/g)]
 if(!pages.length||pages.length>48)throw Error('无法读取页码')
 let entries=new Map()
 for(let m of raw.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*<<\s*\/Filter\s*\/FlateDecode\s*\/Length\s+(\d+)\s*>>\s*stream\r?\n/g)){
 let start=m.index+m[0].length
 entries.set(m[1],data.subarray(start,start+Number(m[2])))
 }
 let length=0
 return pages.map(m=>{
 let bytes=entries.get(m[1]);if(!bytes)throw Error('未检测到矢量谱面')
 const text=inflate(bytes)
 if((length+=text.length)>24000000)throw Error('文件过大')
 return text
 })
}
export function trace(src,ctx){
 const stack=[],shapes=[]
 let transform=[1,1,0,0],line=1,pts=[],ops='',num=[],ink=0
 const pair=(a,b)=>[transform[2]+transform[0]*a,transform[3]+transform[1]*b]
 function done(op){
 if(pts.length&&op!=='n'){
 let xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
 let l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys)
 shapes.push({x:(l+r)/2,y:(t+b)/2,w:r-l,h:t-b,l,r,b,t,op,ops,ink})
 if(ctx){
 ctx.fillStyle=ctx.strokeStyle=ink>.1?'#8b8b8b':'#14151c'
 if(op==='S'){ctx.lineWidth=Math.abs(line*transform[0]);ctx.stroke()}
 else ctx.fill(op==='f*'?'evenodd':'nonzero')
 }
 }
 pts=[];ops='';ctx?.beginPath()
 }
 for(let token of src.split(/\s+/)){
 if(Number.isFinite(+token)){num.push(+token);continue}
 switch(token){
 case 'q': stack.push([transform,line,ink]);break
 case 'Q': if(stack.length)[transform,line,ink]=stack.pop();break
 case 'cm':transform=[num[0],num[3],num[4],num[5]];break
 case 'sc':case 'SC':ink=num[0];break
 case 'w':line=num[0];break
 case 'm':case 'l':case 'c':{
 let v=[]
 for(let k=0;k<num.length;k+=2){let p=pair(num[k],num[k+1]);v.push(...p);pts.push(p)}
 ops+=token
 if(ctx)ctx[token==='m'?'moveTo':token==='l'?'lineTo':'bezierCurveTo'](...v)
 break}
 case 'h':ctx?.closePath();break
 case 'f':case 'f*':case 'S':case 'n':done(token);break
 }
 num=[]
 }
 return shapes
}
const abs=Math.abs
const near=(x,y,e=.25)=>abs(x-y)<e
const byX=(a,b)=>a.x-b.x
function pitch(y,base,h){
 let deg=(h?18:30)+Math.round((y-base)/2.48)
 return 12*(1+Math.floor(deg/7))+[0,2,4,5,7,9,10][deg%7]
}
function staff(shapes,top,left,right,h){
 const base=top-19.84-h*52.08
 let symbols=shapes.filter(o=>o.x>left+1&&o.x<right-1&&o.y>base-15&&o.y<base+40)
 let notes=symbols.filter(o=>o.op==='f'&&near(o.w,6.45)&&near(o.h,5.26)&&o.y>base-12&&o.y<base+40).sort(byX)
 let groups=[]
 for(let o of notes){
 if(!groups.length||o.x-groups.at(-1)[0].x>6.2)groups.push([])
 groups.at(-1).push(o)
 }
 const notesOut=[]
 for(let g of groups){
 let avg=g.reduce((s,n)=>s+n.x,0)/g.length
 let stem=symbols.find(o=>o.op==='S'&&o.w===0&&o.h>=10&&g.some(n=>near(abs(n.x-o.x),2.95,.22)&&n.y>=o.b-1&&n.y<=o.t+1))
 let beam=stem&&symbols.some(o=>o.op==='f*'&&o.ops.length===5&&o.w>7&&o.l<stem.x+.5&&o.r>stem.x-.5&&[stem.t,stem.b].some(y=>y>=o.b-.5&&y<=o.t+.5))
 let flag=stem&&symbols.some(o=>o.op==='f'&&o.ops.length===17&&near(o.w,5.7,.35)&&near(o.x,stem.x+2.6,.3)&&near(o.y,stem.y,3))
 let dotted=symbols.some(o=>o.op==='f'&&near(o.w,1.98,.07)&&g.some(n=>near(o.x,n.x+5.2,.3)&&near(o.y,n.y,2.7)))
 let short=symbols.some(o=>o.op==='f'&&near(o.w,1.7,.06)&&near(o.x,avg)&&g.some(n=>near(o.y,n.y,10)))
 let roll=symbols.some(o=>o.op==='f'&&o.ops.length===25&&near(o.w,3.3)&&g.some(n=>near(n.x-o.x,7.4,.65))&&g.some(n=>near(o.y,n.y,8)))
 let grace=symbols.filter(o=>o.op==='f'&&o.ops.length===9&&near(o.w,4.5)&&o.x<avg&&o.x>avg-12).sort(byX).map(n=>pitch(n.y,base,h))
 let d=(g[0].ops.length===22?2:(beam||flag)?0.5:1)*(dotted?1.5:1)
 let octave=!h&&shapes.some(m=>m.op==='f'&&m.ops.length===72&&near(m.w,14.6)&&near(m.y,top+18,6)&&avg>m.l-1&&avg<m.r+1+Math.max(0,...shapes.filter(s=>s.op==='S'&&s.h===0&&near(s.l,m.r+2.6,2)&&near(s.y,m.y)).map(s=>s.w)))
 notesOut.push({x:avg,d,items:g.map(n=>({p:pitch(n.y,base,h)+(octave?12:0),h,d,...(n.ink>.1?{tie:true}:{}),...(short?{short:true}:{}),...(roll?{roll:true}:{}),...(octave?{oct:true}:{}),...(grace.length?{grace}:{})}))})
 }
 let remaining=3-notesOut.reduce((s,r)=>s+r.d,0)
 let rest=symbols.find(o=>o.op==='f'&&(near(o.w,4.7)&&near(o.h,14.74)||near(o.w,6.4)&&near(o.h,2.7)||o.ops.length===15&&near(o.w,5.5)&&near(o.h,9.1)))
 let t=0,out=[]
 for(let row of notesOut){
 if(remaining>0&&(!rest||row.x>rest.x)){t+=remaining;remaining=0}
 row.items.forEach(n=>out.push({...n,t}));t+=row.d
 }
 return out
}
export function readPage(shapes,page,state){
 let lines=shapes.filter(o=>o.w>420&&o.h===0&&o.op==='S').sort((a,b)=>b.y-a.y)
 if(!lines.length||lines.length%10)throw Error('未找到双谱表')
 for(let k=0;k<lines.length;k+=10){
 let top=lines[k].y
 let row=shapes.filter(o=>o.y>top-110&&o.y<top+40)
 let edges=row.filter(o=>o.op==='S'&&near(o.t,top,1)&&near(o.h,52.3,.4)).map(o=>o.x).sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>6)
 for(let j=1;j<edges.length;j++){
 let left=edges[j-1],right=edges[j],items=row.filter(o=>o.x>left&&o.x<right)
 let tempo=items.find(o=>o.op==='f'&&near(o.w,25.3)&&near(o.h,7.2)&&near(o.y,top+14,8))
 if(tempo)state.bpm=tempo.ops.length===65?108:118
 let n=[...staff(row,top,left,right,0),...staff(row,top,left,right,1)].sort((a,b)=>a.t-b.t||a.h-b.h||a.p-b.p)
 let pedal=items.some(o=>o.op==='f'&&o.ops.length===63&&near(o.w,15.3)&&o.y<top-70)
 state.bars.push({n,beats:3,unit:4,key:-1,bpm:state.bpm,page,pedal})
 }
 }
}
export async function pdfScore(file,progress){
 const pages=streams(new Uint8Array(await file.arrayBuffer()))
 const state={title:file.name.replace(/\.pdf$/i,'').replace(/\d+-\d+-\d+$/,''),pages:[],bars:[],bpm:0}
 let canvas=document.createElement('canvas')
 canvas.width=1190;canvas.height=1684
 let ctx=canvas.getContext('2d')
 for(let [i,src] of pages.entries()){
 progress('正在本机识谱　'+(i+1)+' / '+pages.length+' 页')
 await new Promise(resolve=>setTimeout(resolve,10))
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,1190,1684)
 ctx.setTransform(2,0,0,-2,0,1684);ctx.beginPath()
 const shapes=trace(src,ctx)
 // This fast path supports the two-staff, one-flat, 3/4 vector engraving family.
 if(!i&&![30,37].every(len=>shapes.some(o=>o.op==='f'&&o.ops.length===len&&near(o.w,len===30?7:8.54))))throw Error('不支持此拍号')
 if(!shapes.some(o=>o.ops.length===20&&near(o.w,4)&&near(o.h,12.47)))throw Error('不支持此调号')
 readPage(shapes,i+1,state)
 if(!state.bpm)throw Error('未识别速度')
 state.pages.push(canvas.toDataURL('image/png'))
 }
 canvas.width=canvas.height=1
 return {title:state.title,bars:state.bars,pages:state.pages}
}
