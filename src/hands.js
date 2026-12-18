import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {black,clip,name} from './music'
const colors=['#ffa670','#60beff']
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
// Model lengths are expressed in white-key widths. Each finger has a fixed
// metacarpal attachment and a raised proximal joint, with the pad on its key.
const rootX=[-1.13,-1.16,-.38,.43,1.16],rootY=[.66,2.3,2.49,2.35,2.02]
const radii=[.423,.361,.373,.353,.31],lengths=[2.67,3.06,3.25,3.04,2.65]
function joints(j,tx,ty,down){
 const sx=rootX[j],sy=rootY[j],dx=tx-sx,dy=ty-sy
 const span=Math.hypot(dx,dy),reach=lengths[j]
 const lift=Math.sqrt(Math.max(.09,reach*reach-span*span))*.36
 const start=j===0?.78:1.1,tip=down?.33:.73
 const bend=[-.16,-.086,.012,.078,.137][j]
 return [[sx,sy,start],[sx+dx*.47+bend,sy+dy*.56,start+lift*.82],[sx+dx*.81+bend*.52,sy+dy*.91,tip+(start-tip)*.70+lift*.85],[tx,ty,tip]]
}
// Polygonise a smooth union of tapered phalanges, metacarpals and wrist.
// A single surface eliminates the seams between palm and moving fingers.
function model(scene,h){
 const N=72,R=5.1,step=2*R/N,midY=1.54,midZ=.85
 const tips=Array.from({length:5},()=>new T.Vector3()),knuckles=tips.map(()=>new T.Vector3())
 const material=new T.ShaderMaterial({
 uniforms:{knuckles:{value:knuckles},tips:{value:tips},accent:{value:h?new T.Vector3(.25,.7,1):new T.Vector3(1,.59,.32)}},
 vertexShader:`varying vec3 normalV,point;
 void main(){normalV=normalize(normalMatrix*normal);point=position*5.1+vec3(0.,1.54,.85);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 normalV,point;
 uniform vec3 tips[5],knuckles[5],accent;
 void main(){
 vec3 n=normalize(normalV);
 float f=pow(1.-abs(n.z),1.5);
 float edge=smoothstep(.22,.73,f);
 float light=.5+.5*dot(n,normalize(vec3(-.58,.8,.3)));
 vec3 col=mix(vec3(.025,.040,.104),vec3(.26,.415,.60),pow(light,3.0));
 col+=vec3(.045,.063,.085)*smoothstep(.7,1.9,point.z);
 float spec=pow(max(dot(n,normalize(vec3(-.75,.11,.65))),0.),10.);
 col+=vec3(.36,.43,.47)*spec;
 for(int j=0;j<5;j++){
 vec2 v=point.xy-knuckles[j].xy;
 float pad=length(v);
 float band=abs(v.y+.19*v.x);
 col+=vec3(.16,.17,.18)*(1.-smoothstep(.06,.36,pad))*(.35+.65*light);
 col-=vec3(.074,.068,.062)*(1.-smoothstep(.02,.08,band))*(1.-smoothstep(.06,.32,pad));
 }
 float palm=1.-smoothstep(.0,1.35,abs(point.y-1.64));
 float tendon=pow(max(0.,cos(7.7*point.x/(.85+.06*point.y)+3.0)),4.);
 col+=vec3(.067,.079,.09)*palm*tendon;
 col=mix(col,vec3(.61,.83,1.),f);
 col=mix(col,vec3(.91,.975,1.),edge);
 float glow=0.;
 for(int i=0;i<5;i++){float d=distance(tips[i].xy,point.xy);glow=max(glow,1.-smoothstep(.18,.99,d));}
 col=mix(col,accent,glow*.72);
 gl_FragColor=vec4(col,.80+.19*f+.08*glow);
 }`
 })
 const mesh=new MarchingCubes(N,material,false,false,24000)
 mesh.isolation=0;mesh.frustumCulled=false;scene.add(mesh)
 const field=mesh.field
 // Limit evaluation to a narrow bounding box around each bone.
 function bone(a,b,r,s,k=.13,flat=1){
 let [x,y,z]=a,[u,v,w]=b,dx=u-x,dy=v-y,dz=(w-z)*flat,inv=1/(dx*dx+dy*dy+dz*dz||1)
 let margin=Math.max(r,s)+.39
 const lower=(a,b,mid)=>Math.max(0,Math.floor((Math.min(a,b)-mid-margin)/step+N/2))
 const upper=(a,b,mid)=>Math.min(N-1,Math.ceil((Math.max(a,b)-mid+margin)/step+N/2))
 let xl=lower(x,u,0),xr=upper(x,u,0),yl=lower(y,v,midY),yr=upper(y,v,midY),zl=lower(z,w,midZ),zr=upper(z,w,midZ)
 for(let iz=zl;iz<=zr;iz++){
 let l=(iz*step-R+midZ-z)*flat
 for(let iy=yl;iy<=yr;iy++){
 let m=iy*step-R+midY-y,idx=(iz*N+iy)*N+xl,base=m*dy+l*dz
 for(let ix=xl;ix<=xr;ix++,idx++){
 let n=ix*step-R-x,t=Math.min(1,Math.max(0,(n*dx+base)*inv))
 let vx=n-dx*t,vy=m-dy*t,vz=l-dz*t
 let d=r+(s-r)*t-Math.sqrt(vx*vx+vy*vy+vz*vz)
 let old=field[idx],blend=Math.max(0,k-Math.abs(old-d))
 field[idx]=Math.max(old,d)+.25*blend*blend/k
 }
 }
 }
 }
 let last=''
 return (x,y,targets,dir)=>{
 mesh.visible=x>-10
 if(!mesh.visible)return
 mesh.position.set(x,y+midY,midZ);mesh.scale.set(dir*R,R,R)
 const local=targets.map(([tx,ty,down])=>[clip((tx-x)*dir,-4.25,4.25),clip(ty-y,1.18,5.96),down])
 const stamp=local.flat().map(a=>Math.round(a*46)).join('/')
 if(stamp===last)return
 last=stamp;field.fill(-1);mesh.normal_cache.fill(0)
 bone([.24,-5,.64],[.07,-.55,.72],1.32,1.09,.22,1.5)
 bone([.07,-.45,.72],[.05,1.25,.82],1.13,1.51,.24,2.02)
 bone([-.62,.13,.6],[-1.33,1.24,.77],.64,.54,.25,1.28)
 bone([-.98,1.68,.97],[.98,1.58,.9],.72,.68,.23,1.2)
 for(let j=1;j<5;j++){
 let xj=rootX[j],yj=rootY[j]
 bone([xj*.59,.44,.96],[xj,yj,1.08],.56,.445,.235,1.14)
 }
 local.forEach(([tx,ty,down],j)=>{
 let pts=joints(j,tx,ty,down),r=radii[j]
 tips[j].set(down?tx:30,ty,0);knuckles[j].set(...pts[1])
 bone(pts[0],pts[1],r*1.08,r*1.04,.12)
 bone(pts[1],pts[2],r*.94,r*.87,.077)
 bone(pts[2],pts[3],r*.87,r*.82,.048)
 })
 mesh.update()
 }
}
export function keyboard(root){
 const deck=root.querySelector('#keys'),canvas=root.querySelector('canvas'),digits=root.querySelector('#digits')
 let renderer,scene=new T.Scene(),models=[],camera=new T.OrthographicCamera(0,1,1,0,.01,60)
 try{
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 camera.position.z=30

 models=[model(scene,0),model(scene,1)]
 }catch{canvas.hidden=true}
 let fallback=!renderer?document.createElement('canvas'):null
 if(fallback)root.insertBefore(fallback,digits)
 let map={},count=0,height=0,groups=[],lastKey='',lastDraw='',memo=[]
 function size(){
 let w=root.clientWidth,H=root.clientHeight
 height=clip(H*count/w,7.9,10.15)
 camera.right=count;camera.top=height;camera.updateProjectionMatrix()
 renderer?.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer?.setSize(w,H,false)
 if(fallback){fallback.width=w*2;fallback.height=H*2}
 lastDraw='';memo=[]
 }
 function setup(all){
 let min=Math.min(41,...all.map(n=>n.p)),max=Math.max(84,...all.map(n=>n.p))
 let lo=Math.max(21,min-2),hi=Math.min(108,max+1)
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
 let el=document.createElement('b');el.dataset.key=n.p;el.textContent=n.finger;el.style.setProperty('--glow',colors[n.h]);el.style.left=k.x*100/count+'%';el.style.top=(k.b?37:58)+'%';digits.append(el)
 }
 }
 }
 let ctx=fallback?.getContext('2d')
 if(ctx){ctx.setTransform(fallback.width/count,0,0,-fallback.height/height,0,fallback.height);ctx.clearRect(0,0,count,height)}
 let signature='',poses=[]
 for(let h=0;h<=1;h++){
 let a=active.filter(n=>n.h===h),look=next[h],dir=h?-1:1
 let group=a.length?a:look||groups[h].at(-1)
 let off=[-2.63,-1.17,-.12,.91,1.98]
 let x=!group||mode===1-h?-20:avg(group.map(n=>map[n.p].x-dir*off[n.finger-1]))
 const depths=[2.94,4.61,4.99,4.59,3.80]
 const contact=(key,j)=>height*(key.b?0.639:0.422)+(key.b?[-.11,.04,.18,.02,-.08]:[-.64,.19,.38,.12,-.25])[j]
 let y=group?avg(group.map(n=>contact(map[n.p],n.finger-1)-depths[n.finger-1])):0
 y=clip(y,-1.42,2.72)
 if(group&&group.length===1&&!map[group[0].p].b)y=.62*y+.38*(height*.422-4.35)
 // Keep the palm inside the keyboard even when a thumb reaches an outside note.
 if(group&&mode!==1-h)x=clip(x,1.5,count-1.5)
 // Prepare a position change with the palm before a leap. Planted tips
 // remain fixed until release, even when the wrist is already travelling.
 if(a.length&&look&&look[0].at-time<.22){
 const nx=avg(look.map(n=>map[n.p].x-dir*off[n.finger-1]))
 const progress=clip(1-(look[0].at-time)/.22,0,1)
 x+=clip(nx-x,-.64,.64)*progress*progress
 }
 let prev=memo[h]
 if(group&&mode!==1-h){
 let width=group.length>1?Math.abs(map[group[0].p].x-map[group.at(-1).p].x):0
 if(width>=5.7){x+=dir*.14;off=[-3.2,-1.44,-.16,1.12,2.3]}
 }
 if(!instant&&prev&&x>-10&&prev.x>-10){
 x=x+clip((prev.x-x)*.74,-.48,.48);y=y+clip((prev.y-y)*.65,-.34,.34)
 }
 if(a.length){
 const low=Math.max(...a.map(n=>map[n.p].x))-4.2,high=Math.min(...a.map(n=>map[n.p].x))+4.2
 if(low<=high)x=clip(x,low,high)
 }
 let targets=off.map((o,j)=>{
 let hit=a.find(n=>n.finger===j+1),future=look?.find(n=>n.finger===j+1)
 let tx=x+o*dir,ty=y+depths[j]
 if(future&&!hit&&future.at-time<.24){
 let f=clip((.24-future.at+time)/.23,0,1)
 tx+=clip(map[future.p].x-tx,-.77,.77)*f
 ty+=clip(contact(map[future.p],j)-ty,-.58,.58)*f
 }
 if(hit){tx=map[hit.p].x;ty=map[hit.p].b?Math.max(height*.58,Math.min(y+depths[j]+.8,contact(map[hit.p],j))):clip(contact(map[hit.p],j),height*.28,height*.478)}
 if(!hit)ty=Math.min(ty,5.83+y)
 return [tx,ty,!!hit]
 })
 // Give idle digits space around held keys. Constrain both sides of each gap.
 for(let i=0;i<5;i++){
 if(targets[i][2])continue
 let lo=-4,hi=4
 for(let j=0;j<5;j++){
 if(!targets[j][2]&&j>=i)continue
 const rel=(targets[j][0]-x)*dir
 if(i<j)hi=Math.min(hi,rel-.77*(j-i))
 if(i>j)lo=Math.max(lo,rel+.77*(i-j))
 }
 targets[i][0]=x+dir*clip((targets[i][0]-x)*dir,Math.max(rootX[i]-1.55,lo),Math.min(rootX[i]+1.55,hi))
 }
 for(let n of a){
 const e=digits.querySelector('[data-key="'+n.p+'"]')
 if(e)e.style.top=(100-targets[n.finger-1][1]*100/height)+'%'
 }
 memo[h]={x,y};signature+=[x,y,...targets.flat()].map(v=>Math.round(v*80)).join(',')
 if(ctx){
 ctx.fillStyle=ctx.strokeStyle='#53729a';ctx.lineCap='round';ctx.lineWidth=2.85;ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y+1.58);ctx.stroke()
 targets.forEach(([tx,ty,down],j)=>{ctx.lineWidth=.65;ctx.strokeStyle='#53729a';ctx.beginPath();ctx.moveTo(x+off[j]*.45*dir,y+.93);ctx.quadraticCurveTo(x+rootX[j]*dir,y+rootY[j],tx,ty);ctx.stroke()})
 }else poses.push([x,y,targets,dir])
 }
 ;(fallback||canvas).style.opacity=settings.opacity
 if(lastDraw!==signature||significant){poses.forEach((args,i)=>models[i](...args));renderer?.render(scene,camera)}
 lastDraw=signature
 }
 return {setup,draw,size}
}
