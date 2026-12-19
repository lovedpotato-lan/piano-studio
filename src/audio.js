// Salamander Grand Piano V3, Alexander Holm, CC BY 3.0. See licenses.txt.
const clips=window.c5Samples||{}
const decoded=new Map(),pending=new Map()
let grand=true,failed=false
export function instrument(enabled){
 grand=enabled
 failed=false
 if(!grand)decoded.clear()
}
export function fallback(){return failed}
function anchor(p){return 3*Math.round(p/3)}
const key=(p,level)=>anchor(p)+(level>=.8?11000:6000)
function touch(k,buf){
 decoded.delete(k)
 decoded.set(k,buf)
 // Bound the PCM cache on tablets. Voices keep their buffer until note-off.
 if(decoded.size>20)decoded.delete(decoded.keys().next().value)
}
async function decode(k){
 if(decoded.has(k))return
 if(pending.has(k))return pending.get(k)
 const job=(async()=>{
  try{
   const data=Uint8Array.from(atob(clips[k]),c=>c.charCodeAt(0))
   const buf=await ac.decodeAudioData(data.buffer)
   if(grand)touch(k,buf)
  }catch{failed=true}
  finally{pending.delete(k)}
 })()
 pending.set(k,job)
 return job
}
function nearest(p,level){
 const exact=key(p,level)
 if(decoded.has(exact))return exact
 let best,distance=Infinity
 for(const k of decoded.keys()){
  const d=Math.abs(k%1000-p)+((k>10000)!==(exact>10000)?3:0)
  if(d<distance&&d<=5){best=k;distance=d}
 }
 return best
}
let horizon=0
export function prepare(notes,t,mode,force=false){
 if(!grand||!ac||!force&&t<horizon)return
 horizon=t+.6
 const keys=new Set()
 for(const n of notes){
  if(n.at>t+3.5||keys.size>=16)break
  if(n.end<=t||mode===1-n.h)continue
  keys.add(key(n.p,n.level??(n.h?.67:.91)))
  for(const p of n.grace||[])keys.add(key(p,.6))
 }
 for(const k of keys)if(decoded.has(k))touch(k,decoded.get(k))
 return Promise.all([...keys].map(decode))
}
export async function audition(p){
 await unlock()
 if(grand)await decode(key(p,1))
 sound(p,clock(),1.1,1)
}
let ac,bus,bank=new Map()
export const clock=()=>ac?.currentTime||0
// Match the frame about to be displayed with the sound reaching the output.
// Estimate one display frame ahead, allowing for the residual hammer onset.
export function heardClock(){
 if(!ac)return 0
 const now=clock(),stamp=ac.getOutputTimestamp?.()
 const target=performance.now()+12-(grand?11:2)
 if(stamp?.performanceTime>0&&Math.abs(target-stamp.performanceTime)<500){
  const estimate=stamp.contextTime+(target-stamp.performanceTime)/1000
  if(estimate<=now+.025&&estimate>=now-.7)return estimate
 }
 return now-Math.min(.5,ac.outputLatency||ac.baseLatency||0)
}
export function reset(){
 if(!ac)return
 horizon=0
 bus?.disconnect();bus=ac.createGain();bus.gain.value=.56;bus.connect(ac.destination)
}
export async function unlock(){
 if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();reset()}
 await ac.resume()
}
function sample(p){
 if(bank.has(p))return bank.get(p)
 let rate=24000,f=440*2**((p-69)/12),life=5.5,buf=ac.createBuffer(1,rate*life,rate),arr=buf.getChannelData(0)
 for(let [i,amp] of [.32,.142,.077,.046,.019,.021,.015,.009,.007,.006].entries()){
 let q=i+1,hz=f*q*Math.sqrt(1+.00014*q*q)
 if(hz>10500)break
 let decay=Math.exp(-(1.05+.001*f+.41*i)/rate)
 for(let delta of [1,1.0017]){
 let a=2*Math.PI*hz*delta/rate,c=2*Math.cos(a),x=Math.sin(a),y=0,g=amp*.5
 for(let j=0;j<arr.length&&g>.000015;j++){
 arr[j]+=x*g;let z=x*c-y;y=x;x=z;g*=decay
 }
 }
 }
 for(let i=0;i<1800;i++)arr[i]=(arr[i]+(Math.random()-.5)*.04*Math.exp(-i/220))*Math.min(1,i/60)
 bank.set(p,buf);return buf
}
export function sound(p,when,dur,level=1){
 if(!ac)return
 let s=ac.createBufferSource(),g=ac.createGain()
 s.connect(g);g.connect(bus)
 if(grand){
  const k=nearest(p,level)
  if(k){
   const buf=decoded.get(k)
   touch(k,buf)
   s.buffer=buf
   const ratio=2**((p-k%1000)/12),start=Math.max(clock(),when)
   s.playbackRate.value=ratio
   // Remove the MP3 encoder lead-in, retaining the hammer transient.
   const offset=.026,tail=(buf.duration-offset)/ratio
   const release=p>=90?.45:p<52?.095:.07
   const gain=level*(k>10000?1.05:1.18)*Math.min(1.42,1+Math.max(0,p-74)*.014)
   const off=start+Math.min(Math.max(.05,dur),tail-.35)
   g.gain.setValueAtTime(gain,start)
   g.gain.setTargetAtTime(0,off,release)
   g.gain.setTargetAtTime(0,start+tail-.25,.038)
   s.start(start,offset)
   s.stop(Math.min(start+tail,off+release*8))
   return
  }
  failed=true
 }
 s.buffer=sample(p)
 let at=Math.max(clock(),when)
 g.gain.setValueAtTime(level,at);g.gain.setTargetAtTime(0,at+Math.max(.04,dur),.047)
 s.start(at);s.stop(at+dur+.35)
}
export function click(when,high,vol){
 let o=ac.createOscillator(),g=ac.createGain();o.frequency.value=high?1540:990
 o.connect(g);g.connect(bus);g.gain.setValueAtTime(.38*vol,when);g.gain.exponentialRampToValueAtTime(.0001,when+.065);o.start(when);o.stop(when+.07)
}
