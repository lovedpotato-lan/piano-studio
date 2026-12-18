import * as T from 'three'
import {black,clip,name} from './music'
const colors=['#ff9b53','#58b6ff']
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
const V=(...p)=>new T.Vector3(...p)
function skin(scene,mat,rings){
 const slices=24,geo=new T.BufferGeometry(),verts=new T.BufferAttribute(new Float32Array(slices*rings*3),3),idx=[]
 for(let j=1;j<rings;j++)for(let i=0;i<slices;i++){
 let a=(j-1)*slices+i,b=(j-1)*slices+(i+1)%slices
 idx.push(a,b,b+slices,a,b+slices,a+slices)
 }
 geo.setAttribute('position',verts);geo.setIndex(idx)
 let mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh)
 return function(points){
 points.forEach(([x,y,z,w,d,angle=0],j)=>{
 for(let i=0;i<slices;i++){
 let a=i*2*Math.PI/slices,dx=w*Math.cos(a)
 verts.setXYZ(j*slices+i,x+dx*Math.cos(angle),y+dx*Math.sin(angle),z+d*Math.sin(a))
 }
 })
 verts.needsUpdate=true;geo.computeVertexNormals()
 }
}
function model(scene,h){
 let mat=new T.MeshStandardMaterial({color:0xe5a68a,roughness:.72,side:T.DoubleSide})
 let palm=skin(scene,mat,10),fingers=[],nails=[]
 for(let i=0;i<5;i++){
 const m=mat.clone()
 fingers.push({m,draw:skin(scene,m,13)})
 let nail=new T.Mesh(new T.SphereGeometry(1,18,10),new T.MeshStandardMaterial({color:0xf6c5b6,roughness:.38}))
 nail.scale.set(i?.195:.24,i?.26:.3,.052)
 scene.add(nail);nails.push(nail)
 }
 return (x,y,targets,dir)=>{
 palm([[0,-5,.53,1.13,.52],[0,-2,.52,1.1,.48],[0,-1,.52,1.13,.51],[-.04,-.45,.58,1.32,.6],[-.09,.25,.72,1.58,.7],[-.06,1,.85,1.68,.68],[0,1.6,.92,1.58,.69],[0,1.99,.91,1.52,.58],[-.18,2.19,.91,1.23,.33],[-.28,2.32,.81,.68,.04]].map(([a,b,z,w,d])=>[x+a*dir,y+b,z,w,d]))
 fingers.forEach(({draw,m},j)=>{
 const [tx,ty,down]=targets[j],sx=x+dir*[-.98,-1.09,-.34,.43,1.12][j],sy=y+[.43,1.48,1.55,1.48,1.25][j]
 let dx=tx-sx,dy=ty-sy,angle=-Math.atan2(dx,dy)
 let width=[.44,.372,.378,.353,.325][j]
 let lift=down?0:.33,depth=down?.31:.46
 const reach=Math.hypot(dx,dy),bone=[2.42,2.95,3.22,3.03,2.53][j]
 const arc=Math.sqrt(Math.max(.05,bone*bone-reach*reach))*.37
 let curve=t=>[sx+dx*t+(j===0?-.15:.04)*dir*Math.sin(Math.PI*t),sy+dy*t,.87*(1-t)+depth*t+(arc+lift)*Math.sin(t*Math.PI)]
 let shape=[.78,1,1,.92,.99,1.01,.91,.85,.89,.83,.78,.61,.04]
 draw(shape.map((r,i)=>{let t=i===11?.946:i/12;return [...curve(t),width*r,width*r*.92,angle]}))
 const nail=nails[j],p=curve(.865)
 nail.position.set(...p);nail.position.z+=width*.73
 nail.rotation.order='ZXY';nail.rotation.z=angle;nail.rotation.x=-Math.atan2(arc*2.7+.46+lift*2,reach)
 m.color.set(down?colors[h]:0xe5a68a);nail.material.color.set(down?colors[h]:0xf6c5b6)
 })
 }
}
export function keyboard(root){
 const deck=root.querySelector('#keys'),canvas=root.querySelector('canvas'),digits=root.querySelector('#digits')
 let renderer,scene=new T.Scene(),models=[],camera=new T.OrthographicCamera(0,1,1,0,.01,60)
 try{
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 camera.position.z=30;scene.add(new T.HemisphereLight(0xfff8f1,0xffdfdc,1.55))
 let lamp=new T.DirectionalLight(0xfff5ec,2.05);lamp.position.set(-3,6,6);scene.add(lamp)
 models=[model(scene,0),model(scene,1)]
 }catch{canvas.hidden=true}
 let fallback=!renderer?document.createElement('canvas'):null
 if(fallback)root.insertBefore(fallback,digits)
 let map={},count=0,height=0,groups=[],lastKey='',lastDraw='',memo=[]
 function size(){
 let w=root.clientWidth,H=root.clientHeight
 height=H*count/w
 camera.right=count;camera.top=height;camera.updateProjectionMatrix()
 renderer?.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer?.setSize(w,H,false)
 if(fallback){fallback.width=w*2;fallback.height=H*2}
 lastDraw='';memo=[]
 }
 function setup(all){
 let min=Math.min(40,...all.map(n=>n.p)),max=Math.max(88,...all.map(n=>n.p))
 let lo=Math.max(21,min-2),hi=Math.min(108,max+2)
 while(black(lo))lo--;while(black(hi))hi++
 map={};count=0;deck.replaceChildren();lastKey=''
 for(let p=lo;p<=hi;p++){let b=black(p);map[p]={p,b,x:count+(b?0:.5)};if(!b)count++}
 for(let k of Object.values(map)){
 let el=k.el=document.createElement('div');el.className=k.b?'black':'white'
 el.style.left=(k.x-(k.b?.315:.5))*100/count+'%';el.style.width=(k.b?.63:1)*100/count+'%'
 el.innerHTML='<span>'+(k.p%12===0?name(k.p):name(k.p).slice(0,-1))+'</span>'
 el.dataset.p=k.p;deck.append(el)
 }
 groups=[0,1].map(h=>{
 let rows=[]
 all.filter(n=>n.h===h).forEach(n=>{if(rows.at(-1)?.[0].at!==n.at)rows.push([]);rows.at(-1).push(n)})
 return rows
 })
 size()
 }
 function draw(time,active,mode,settings,instant){
 let next=groups.map(rows=>rows.find(g=>g[0].at>time+.0001))
 let stamp=[mode,...active.map(n=>n.i+'-'+n.t+'-'+n.p),...next.map(g=>g?.[0].at),settings.hints,settings.fingers,settings.opacity].join('/')
 let significant=lastKey!==stamp
 if(significant){
 lastKey=stamp;digits.replaceChildren()
 for(let k of Object.values(map))k.el.classList.remove('lit','hint')
 next.forEach((group,h)=>{if(settings.hints&&mode!==1-h)group?.forEach(n=>{map[n.p].el.classList.add('hint');map[n.p].el.style.setProperty('--light',colors[h])})})
 for(let n of active){
 let k=map[n.p]
 k.el.classList.add('lit');k.el.style.setProperty('--light',colors[n.h])
 if(settings.fingers){
 let el=document.createElement('b');el.textContent=n.finger;el.style.background=colors[n.h];el.style.left=k.x*100/count+'%';el.style.top=(k.b?37:58)+'%';digits.append(el)
 }
 }
 }
 let ctx=fallback?.getContext('2d')
 if(ctx){ctx.setTransform(fallback.width/count,0,0,-fallback.height/height,0,fallback.height);ctx.clearRect(0,0,count,height)}
 let signature='',poses=[]
 for(let h=0;h<=1;h++){
 let a=active.filter(n=>n.h===h),look=next[h],dir=h?-1:1
 let group=a.length?a:look||groups[h].at(-1)
 let off=[-2.07,-1.06,-.11,.84,1.75]
 let x=!group||mode===1-h?-20:avg(group.map(n=>map[n.p].x-dir*off[n.finger-1]))
 const depths=[2,3.9,4.2,3.8,3.15]
 const contact=(k,j)=>height*(k.b?.601:.392)+[-.3,.12,.22,.06,-.19][j]
 let y=group?avg(group.map(n=>contact(map[n.p],n.finger-1)-depths[n.finger-1])):0
 y=Math.min(height*.31,Math.max(-1.1,y))
 let prev=memo[h]
 if(!instant&&prev&&x>-10&&prev.x>-10){
 x=x+clip((prev.x-x)*.64,-.76,.76);y=prev.y+(y-prev.y)*.35
 }
 let targets=off.map((o,j)=>{
 let hit=a.find(n=>n.finger===j+1),future=look?.find(n=>n.finger===j+1)
 let tx=x+o*dir,ty=y+depths[j]
 if(future&&!hit&&future.at-time<.36){
 let f=clip((.36-future.at+time)/.35,0,1)
 tx+=(map[future.p].x-tx)*f;ty+=(contact(map[future.p],j)-ty)*f
 }
 if(hit){tx=map[hit.p].x;ty=contact(map[hit.p],j)}
 return [tx,ty,!!hit]
 })
 memo[h]={x,y};signature+=[x,y,...targets.flat()].map(v=>Math.round(v*80)).join(',')
 if(ctx){
 ctx.fillStyle=ctx.strokeStyle='#e6af98';ctx.lineCap='round';ctx.lineWidth=2.85;ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y+1);ctx.stroke()
 targets.forEach(([tx,ty,down],j)=>{ctx.lineWidth=.65;ctx.strokeStyle=down?colors[h]:'#e6af98';ctx.beginPath();ctx.moveTo(x+off[j]*.61*dir,y+1);ctx.lineTo(tx,ty);ctx.stroke()})
 }else poses.push([x,y,targets,dir])
 }
 ;(fallback||canvas).style.opacity=settings.opacity
 if(lastDraw!==signature||significant){poses.forEach((args,i)=>models[i](...args));renderer?.render(scene,camera)}
 lastDraw=signature
 }
 return {setup,draw,size}
}
