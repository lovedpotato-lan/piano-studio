// A piano-like struck-string bank with detuned strings, inharmonic partials and key release.
let ac,bus,bank=new Map()
export const clock=()=>ac?.currentTime||0
export function reset(){
 if(!ac)return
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
 s.buffer=sample(p);s.connect(g);g.connect(bus)
 let at=Math.max(clock(),when)
 g.gain.setValueAtTime(level,at);g.gain.setTargetAtTime(0,at+Math.max(.04,dur),.047)
 s.start(at);s.stop(at+dur+.35)
}
export function click(when,high,vol){
 let o=ac.createOscillator(),g=ac.createGain();o.frequency.value=high?1540:990
 o.connect(g);g.connect(bus);g.gain.setValueAtTime(.38*vol,when);g.gain.exponentialRampToValueAtTime(.0001,when+.065);o.start(when);o.stop(when+.07)
}
