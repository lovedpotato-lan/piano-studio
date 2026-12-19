import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {black,clip,name} from './music'
import {spread,depths,planHand} from './motion'
const colors=['#ffa670','#60beff']
// Model lengths are expressed in white-key widths. Each finger has a fixed
// metacarpal attachment and a raised proximal joint, with the pad on its key.
const rootX=[-1.13,-1.16,-.38,.43,1.16],rootY=[.66,2.3,2.49,2.35,2.02]
const radii=[.423,.361,.373,.353,.31],lengths=[2.67,3.06,3.25,3.04,2.65]
function joints(j,tx,ty,down,raise=0,black=0){
 const sx=rootX[j],sy=rootY[j],dx=tx-sx,dy=ty-sy
 const span=Math.hypot(dx,dy),reach=lengths[j]
 const lift=Math.sqrt(Math.max(.09,reach*reach-span*span))*.36
 const start=(j===0?.78:1.1)-down*.09+raise*.04
 const tip=.86-.54*down+.23*raise+.31*black
 const bend=[-.16,-.086,.012,.078,.137][j]
 return [[sx,sy,start],[sx+dx*.47+bend,sy+dy*.56,start+lift*.82+.13*raise-.16*down],[sx+dx*.81+bend*.52,sy+dy*.91,tip+(start-tip)*.53+lift*.76-.12*down],[tx,ty,tip]]
}
// Polygonise a smooth union of tapered phalanges, metacarpals and wrist.
// A single surface eliminates the seams between palm and moving fingers.
function model(scene,h){
 const N=72,R=5.1,step=2*R/N,midY=1.54,midZ=.85
 const tips=Array.from({length:5},()=>new T.Vector3()),knuckles=tips.map(()=>new T.Vector3())
 const neutral=spread.map((tx,j)=>joints(j,tx,depths[j],0).map(a=>new T.Vector3(...a)))
 const rest=neutral.flat(),pose=rest.map(v=>v.clone())
 const material=new T.ShaderMaterial({
 uniforms:{rest:{value:rest},pose:{value:pose},knuckles:{value:knuckles},tips:{value:tips},accent:{value:h?new T.Vector3(.25,.7,1):new T.Vector3(1,.59,.32)}},
 vertexShader:`varying vec3 normalV,point;
 uniform vec3 rest[20],pose[20];
 attribute vec3 binding;
 // Bind once to three phalanges per digit. Interpolate the local frame
 // between joints to keep the fingertip rounded through a key stroke.
 void main(){
  vec3 p=position*5.1+vec3(0.,1.54,.85);
  vec3 n=normal;
  float w=binding.z;
  if(w>0.){
   int k=int(binding.x+.1);
   float t=binding.y;
   vec3 a=rest[k],b=rest[k+1],u=pose[k],v=pose[k+1];
   vec3 r=normalize(b-a),d=normalize(v-u);
   vec3 axis=cross(r,d);
   float scale=1./max(.01,1.+dot(r,d));
   vec3 delta=p-mix(a,b,t);
   point=mix(p,mix(u,v,t)+delta+cross(axis,delta)+cross(axis,cross(axis,delta))*scale,w);
   n+=w*(cross(axis,n)+cross(axis,cross(axis,n))*scale);
  }else point=p;
  normalV=normalize(normalMatrix*n);
  // Slight overhead foreshortening makes the bend visible in the key plane.
  vec3 projected=point;
  projected.y+=.24*(point.z-.60);
  gl_Position=projectionMatrix*modelViewMatrix*vec4((projected-vec3(0.,1.54,.85))/5.1,1.);
 }`,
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
 for(int i=0;i<5;i++){float d=distance(tips[i].xy,point.xy);glow=max(glow,tips[i].z*(1.-smoothstep(.18,.99,d)));}
 col=mix(col,accent,glow*.72);
 gl_FragColor=vec4(col,.80+.19*f+.08*glow);
 }`
 })
 const mesh=new MarchingCubes(N,material,false,false,24000)
 mesh.isolation=0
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
 field.fill(-1)
 bone([.24,-5,.64],[.07,-.55,.72],1.32,1.09,.22,1.5)
 bone([.07,-.45,.72],[.05,1.25,.82],1.13,1.51,.24,2.02)
 bone([-.62,.13,.6],[-1.33,1.24,.77],.64,.54,.25,1.28)
 bone([-.98,1.68,.97],[.98,1.58,.9],.72,.68,.23,1.2)
 for(let j=1;j<5;j++){
 let xj=rootX[j],yj=rootY[j]
 bone([xj*.59,.44,.96],[xj,yj,1.08],.56,.445,.235,1.14)
 }
 neutral.forEach((points,j)=>{
 let pts=points.map(p=>p.toArray()),r=radii[j]
 bone(pts[0],pts[1],r*1.08,r*1.04,.12)
 bone(pts[1],pts[2],r*.94,r*.87,.077)
 bone(pts[2],pts[3],r*.87,r*.82,.048)
 })
 mesh.update()
 const geo=new T.BufferGeometry(),len=mesh.geometry.drawRange.count
 for(const name of ['position','normal'])geo.setAttribute(name,new T.BufferAttribute(mesh.geometry.attributes[name].array.slice(0,len*3),3))
 const weights=new Float32Array(len*3),pos=geo.attributes.position
 const segments=[]
 neutral.forEach((chain,j)=>chain.slice(0,-1).forEach((a,b)=>{
  const diff=chain[b+1].clone().sub(a)
  segments.push({j,b,a,diff,inv:1/diff.lengthSq()})
 }))
 const at=new T.Vector3(),tmp=at.clone(),o=new T.Vector3(0,midY,midZ)
 for(let i=0;i<len;i++){
  at.fromBufferAttribute(pos,i).multiplyScalar(R).add(o)
  let best=1
  for(const {j,b,a,diff,inv} of segments){
   const t=clip(tmp.subVectors(at,a).dot(diff)*inv,0,1)
   const d=tmp.addScaledVector(diff,-t).lengthSq()
   if(d>=best)continue
   best=d
   let weight=T.MathUtils.smoothstep(b+t,0,.90)*(1-T.MathUtils.smoothstep(d,.21,.48))
   if(j===0)weight*=T.MathUtils.smoothstep(-at.x,1.22,1.72)
   weights[i*3]=4*j+b;weights[i*3+1]=t;weights[i*3+2]=weight
  }
 }
 geo.setAttribute('binding',new T.BufferAttribute(weights,3))
 const hand=new T.Mesh(geo,material)
 hand.frustumCulled=false;scene.add(hand)
 mesh.geometry.dispose()
 return data=>{
  hand.visible=!!data
  if(!data)return
  const {x,y,targets,dir}=data
  hand.position.set(x,y+midY,midZ);hand.scale.set(dir*R,R,R)
  targets.forEach(([tx,ty,down,raise,black],j)=>{
   // A small coordinated lift of the adjacent fingers accompanies a strike.
   raise+=.17*(1-down)*((targets[j-1]?.[2]||0)+(targets[j+1]?.[2]||0))
   const pts=joints(j,(tx-x)*dir,ty-y,down,raise,black)
   pts.forEach((p,i)=>pose[4*j+i].set(...p))
   tips[j].set(pts[3][0],pts[3][1],down*down)
   knuckles[j].set(...pts[1])
  })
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
 let map={},count=0,height=0,all=[],plans=[],lastKey='',lastDraw='',pressed=new Set()
 function size(){
 let w=root.clientWidth,H=root.clientHeight
 height=clip(H*count/w,7.9,10.15)
 camera.right=count;camera.top=height;camera.updateProjectionMatrix()
 renderer?.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer?.setSize(w,H,false)
 if(fallback){fallback.width=w*2;fallback.height=H*2}
 lastDraw='';lastKey='';plans=[0,1].map(h=>planHand(all,map,h,height,count))
 }
 function setup(notes){
 all=notes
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
 size()
 }
 function retime(notes){
  all=notes;plans=[0,1].map(h=>planHand(all,map,h,height,count))
  lastKey='';lastDraw=''
 }
 function draw(time,mode,settings){
 const poses=plans.map((p,h)=>mode===1-h?null:p?.sample(time))
 const active=[],next=[],moving=new Set()
 let signature=''
 poses.forEach((pose,h)=>{
  if(!pose)return
  signature+=h+':'+[pose.x,pose.y,...pose.targets.flatMap(t=>t.slice(0,5))].map(n=>Math.round(n*600)).join(',')
  for(const p of pose.targets)if(p[6])active.push(p[6])
  if(settings.hints)next.push(pose.next)
  for(const k of pose.keys){
    const d=Math.min(1,(time-k.at+.041)/.041,1-(time-k.up)/Math.min(k.lift,.095))
    if(d<=0)continue
    const key=map[k.n.p]
    moving.add(key)
    key.press=Math.max(key.press||0,d*d*(3-2*d))
  }
 })
 for(const k of pressed)if(!moving.has(k))k.el.style.transform=''
 for(const k of moving){
  k.el.style.transform='translateY('+(k.press*(k.b?2:4)).toFixed(2)+'px) scaleY('+(1-k.press*.012).toFixed(4)+')'
  k.press=0
 }
 pressed=moving
 let stamp=[mode,...active.map(n=>n.h+'-'+n.at+'-'+n.p),...next.map(g=>g?.at),settings.hints,settings.fingers,settings.opacity].join('/')
 const changed=stamp!==lastKey
 if(changed){
  lastKey=stamp;digits.replaceChildren()
  for(let k of Object.values(map))k.el.classList.remove('lit','hint')
  for(const g of next)for(const {n} of g?.hits||[]){
   map[n.p].el.classList.add('hint');map[n.p].el.style.setProperty('--light',colors[n.h])
  }
  for(const n of active){
   const k=map[n.p],p=poses[n.h].targets[n.finger-1]
   k.el.classList.add('lit');k.el.style.setProperty('--light',colors[n.h])
   if(settings.fingers){
    const el=document.createElement('b');el.dataset.key=n.p;el.textContent=n.finger
    el.style.setProperty('--glow',colors[n.h]);el.style.left=k.x*100/count+'%'
    el.style.top=(100-p[1]*100/height)+'%';digits.append(el)
   }
  }
  ;(fallback||canvas).style.opacity=settings.opacity
 }
 if(!changed&&signature===lastDraw)return
 lastDraw=signature
 if(renderer){
  poses.forEach((pose,i)=>models[i](pose))
  renderer.render(scene,camera)
 }else{
  const ctx=fallback.getContext('2d')
  ctx.setTransform(fallback.width/count,0,0,-fallback.height/height,0,fallback.height)
  ctx.clearRect(0,0,count,height)
  for(const pose of poses){
   if(!pose)continue
   const {x,y,targets,dir}=pose
   ctx.strokeStyle='#53729a';ctx.lineCap='round';ctx.lineWidth=2.85;ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y+1.58);ctx.stroke()
   targets.forEach(([tx,ty,down],j)=>{ctx.lineWidth=.65;ctx.strokeStyle='#53729a';ctx.beginPath();ctx.moveTo(x+spread[j]*.45*dir,y+.93);ctx.quadraticCurveTo(x+rootX[j]*dir,y+rootY[j],tx,ty);ctx.stroke()
    if(down>.05){ctx.fillStyle=colors[dir<0?1:0];ctx.beginPath();ctx.arc(tx,ty,.31*down,0,Math.PI*2);ctx.fill()}
   })
  }
 }
 }
 return {setup,draw,size,retime}
}
