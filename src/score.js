import * as V from 'vexflow/bravura'
import {name,span,black} from './music'
const signatures='Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split(' ')
const lengths=[[6,'w'],[4,'w'],[3,'h'],[2,'h'],[1.5,'q'],[1,'q'],[.75,'8'],[.5,'8'],[.375,'16'],[.25,'16'],[.125,'32'],[.0625,'64']]
const nearest=d=>lengths.reduce((a,b)=>Math.abs(b[0]-d)<Math.abs(a[0]-d)?b:a)
function staveNotes(b,h,mode){
 let a=b.n.filter(n=>n.h===h).sort((a,b)=>a.t-b.t||a.p-b.p)
 let out=[],time=0,clef=h?'bass':'treble'
 function add(t,d,ns){
 let [len,v]=nearest(d),dots=[6,3,1.5,.75,.375].includes(len)
 let keys=ns.map(n=>{
 let p=n.p-(n.oct?12:0),str=name(p)
 if(black(p)&&b.key>0)str=name(p-1).slice(0,-1)+'#'+str.slice(-1)
 return str.slice(0,-1).toLowerCase()+'/'+str.slice(-1)
 })
 let note=new V.StaveNote({clef,keys:keys.length?keys:[h?'d/3':'b/4'],duration:v+(keys.length?'':'r'),auto_stem:true})
 if(dots)V.Dot.buildAndAttach([note],{all:true})
 if(ns[0]?.short)note.addModifier(new V.Articulation('a.').setPosition(V.Modifier.Position.ABOVE),0)
 if(ns[0]?.roll)note.addModifier(new V.Stroke(V.Stroke.Type.ROLL_UP),0)
 if(ns[0]?.grace?.length){
 let notes=ns[0].grace.map(p=>new V.GraceNote({keys:[name(p)[0].toLowerCase()+'/'+name(p).slice(-1)],duration:'16'}))
 note.addModifier(new V.GraceNoteGroup(notes,true).beamNotes())
 }
 if(mode===1-h)note.setStyle({fillStyle:'#9298a4',strokeStyle:'#9298a4'})
 out.push({note,t,ns,h,len})
 }
 function gap(end){while(end-time>.025){let d=lengths.find(([k])=>k<=end-time+.001)?.[0]||.0625;add(time,d,[]);time+=d}}
 while(a.length){
 let n=a.shift(),ns=[n]
 while(a[0]?.t===n.t)ns.push(a.shift())
 gap(n.t);add(n.t,n.d,ns);time=n.t+n.d
 }
 gap(span(b));return out
}
export function engrave(box,bars,start,count,mode,settings,seek){
 box.replaceChildren()
 let width=1150,H=270,el=document.createElement('div');box.append(el)
 let r=new V.Renderer(el,V.Renderer.Backends.SVG);r.resize(width,H)
 let ctx=r.getContext(),ink=settings.paper?'#192433':'#f2f6ff'
 ctx.setFillStyle(ink).setStrokeStyle(ink)
 let marks=[],x=16,last=[null,null],frames=[]
 for(let i=start;i<start+count;i++){
 let b=bars[i],first=i===start,w=(width-38-85)/count+(first?85:0)
 let staves=[],voices=[],beams=[],entries=[]
 for(let h=0;h<2;h++){
 let st=new V.Stave(x,h?125:30,w,{space_above_staff_ln:4})
 if(first){st.addClef(h?'bass':'treble');st.addKeySignature(signatures[b.key+7]);st.addTimeSignature(b.beats+'/'+b.unit)}
 if(i===bars.length-1)st.setEndBarType(V.Barline.type.END)
 st.setStyle({strokeStyle:settings.paper?'#647183':'#9caec5',lineWidth:1.1})
 st.setContext(ctx).draw();staves.push(st)
 let notes=staveNotes(b,h,mode)
 let voice=new V.Voice({num_beats:b.beats,beat_value:b.unit}).setMode(V.Voice.Mode.SOFT).addTickables(notes.map(n=>n.note))
 V.Accidental.applyAccidentals([voice],signatures[b.key+7])
 beams.push(...V.Beam.generateBeams(voice.getTickables(),{groups:[new V.Fraction(b.unit===8?3:1,b.unit)]}))
 entries.push(...notes);voices.push(voice)
 }
 if(first)new V.StaveConnector(...staves).setType(V.StaveConnector.type.BRACE).setContext(ctx).draw()
 new V.StaveConnector(...staves).setType(V.StaveConnector.type.SINGLE_RIGHT).setContext(ctx).draw()
 let offset=Math.max(...staves.map(s=>s.getNoteStartX()))
 staves.forEach(s=>s.setNoteStartX(offset))
 let format=new V.Formatter()
 voices.forEach(v=>format.joinVoices([v]))
 format.format(voices,x+w-offset-26)
 voices.forEach((v,h)=>v.draw(ctx,staves[h]))
 beams.forEach(v=>v.setContext(ctx).draw())
 let slots=[]
 for(let {note,ns,t,h} of entries){
 let cx=note.getAbsoluteX()+6
 slots.push({t,cx})
 if(!ns.length)continue
 let top=Math.min(...note.getYs()),bottom=Math.max(...note.getYs())
 if(ns.some(n=>n.tie)&&last[h]){
 try{new V.StaveTie({first_note:last[h],last_note:note,first_indices:[0],last_indices:[0]}).setContext(ctx).draw()}catch{}
 }
 last[h]=note
 let fm=ns.map(n=>n.finger).join('·')
 if(settings.fingers&&mode!==1-h){
 ctx.save();ctx.setFont('Arial',11,'bold');ctx.setFillStyle(h?(settings.paper?'#1764a2':'#78c7ff'):(settings.paper?'#ac490d':'#ffad72'))
 ctx.fillText(fm,cx-ctx.measureText(fm).width/2,h?Math.max(240,bottom+19):Math.min(44,top-14));ctx.restore()
 }
 if(ns[0].oct){ctx.setFont('Georgia',11,'italic');ctx.fillText('8va',cx+15,27)}
 marks.push({ns,el:note.getSVGElement(),h})
 }
 frames.push({i,x,w,slots:slots.sort((a,b)=>a.t-b.t)})
 x+=w
 }
 let svg=el.querySelector('svg');svg.setAttribute('viewBox','0 0 '+width+' '+H);svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('preserveAspectRatio','xMidYMid meet')
 function rect(c){let g=document.createElementNS(svg.namespaceURI,'rect');g.setAttribute('class',c);g.setAttribute('y',8);g.setAttribute('rx',5);g.setAttribute('height',H-16);svg.prepend(g);return g}
 let band=rect('band'),line=rect('cursor');line.setAttribute('width','4')
 for(let f of frames){
 let label=document.createElementNS(svg.namespaceURI,'text');label.setAttribute('x',f.x+6);label.setAttribute('y',8);label.setAttribute('class','barNo');label.textContent=f.i+1;svg.append(label)
 let hit=rect('hit');hit.setAttribute('x',f.x);hit.setAttribute('width',f.w);svg.append(hit)
 hit.onclick=e=>{
 let a=svg.createSVGPoint();a.x=e.clientX;a.y=e.clientY
 let px=a.matrixTransform(svg.getScreenCTM().inverse()).x
 let nearest=f.slots.reduce((a,b)=>Math.abs(b.cx-px)<Math.abs(a.cx-px)?b:a)
 seek(f.i,nearest.t)
 }
 }
 return (i,t,active)=>{
 let f=frames.find(f=>f.i===i);if(!f)return
 band.setAttribute('x',f.x);band.setAttribute('width',f.w)
 let slot=f.slots.filter(s=>s.t<=t+.001).at(-1)||f.slots[0]
 line.setAttribute('x',slot.cx-12)
 for(let m of marks)m.el?.classList.toggle(m.h?'leftlit':'rightlit',m.ns.some(n=>active.includes(n)))
 }
}
