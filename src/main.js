import {role,connect} from './lan'
import {pdfScore} from './pdf'
import {demo,timeline,portable,validate,xml,clip,name,span} from './music'
import {keyboard} from './hands'
import {engrave} from './score'
import {unlock,clock,heardClock,sound,click,reset,prepare,audition,instrument,fallback} from './audio'
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)]
const icons={play:'M6 4L20 12 6 20Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',prev:'M5 5v14M19 5L8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',metro:'M4 20L9 4h6l5 16zM12 16l7-12M8 16h8',loop:'M4 10V8q0-3 3-3h12l-3-3m3 3-3 3M20 14v2q0 3-3 3H5l3 3m-3-3 3-3',edit:'M4 16L16 4l4 4L8 20H4zM13 7l4 4M13 20h8',prefs:'M3 6h4m4 0h10M3 17h10m4 0h4M7 3h4v6H7zM13 14h4v6h-4z'}
function icon(k){return '<svg width="22" height="22" viewBox="0 0 24 24" fill="'+(['play','pause','next','prev'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'}
for(let k of Object.keys(icons))if($(k))$(k).insertAdjacentHTML('afterbegin',icon(k))
let opt={opacity:.75,names:true,fingers:true,hints:true,paper:false,met:false,volume:.45,countin:false,pedal:true,tempo:null,...JSON.parse(localStorage.options||'{}')}
delete opt.speed
instrument(opt.grand!==false)
let attempt=0,starting=false
let piano=keyboard($('piano')),song,tl,pos=0,index=0,mode=2,loop=null,reps=0,playing=false,origin=0,offset=0,rate=1,prepared=0
let pageKey='',paint,beatKey='',stamp='',timer,frame,db,id,saveTimer,noticeTimer
function toast(s){$('toast').hidden=false;$('toast').textContent=s;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('toast').hidden=true,1800)}
let lan
const newId=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
function barAt(t){return Math.max(0,song.bars.findIndex(b=>t<b.end-.000001))}
function fmt(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function apply(){
 localStorage.options=JSON.stringify(opt)
 document.body.classList.toggle('paper',opt.paper);document.body.classList.toggle('nonames',!opt.names)
 $('metro').classList.toggle('on',opt.met);$('loop').classList.toggle('on',!!loop)
 all('[data-mode]').forEach(el=>{el.classList.toggle('on',+el.dataset.mode===mode);el.setAttribute('aria-pressed',+el.dataset.mode===mode)})
 pageKey='';stamp=''
}
function render(instant=false,lead=0){
 let t=clip(pos,0,tl.time-.00001)
 index=barAt(t);let b=song.bars[index],beat=(t-b.start)/b.sec
 let group=innerWidth<550?1:innerWidth<840?3:4
 let start=Math.floor(index/group)*group
 let count=Math.min(song.bars.length-start,group)
 if(start>0&&count<group){start=Math.max(0,song.bars.length-group);count=song.bars.length-start}
 let key=start+'-'+count
 if(pageKey!==key){
 pageKey=key
 try{paint=engrave($('score'),song.bars,start,count,mode,opt,seekBar)}
 catch(e){console.error(e);$('score').textContent='谱面排版异常，可打开校谱核对音符';paint=null}
 }
 let active=tl.all.filter(n=>mode!==1-n.h&&n.at<=t+.000001&&t<n.end-.000001&&(!n.short||t<n.at+.45*(n.end-n.at)))
 if(active.some(n=>n.roll))active=active.filter(n=>!n.roll||t+.000001>=n.at+b.n.filter(m=>m.h===n.h&&m.t===n.t&&m.p<n.p).length*.024)
 if(lead<0)active=[]
 let beatStep=Math.floor(beat*b.unit/4)
 let s=[index,beatStep,...active.map(n=>n.h+':'+n.p+':'+n.t)].join(',')
 if(stamp!==s||instant){
 stamp=s;paint?.(index,beat,active)
 $('position').textContent='第 '+(index+1)+' / '+song.bars.length+' 小节'+(loop?'　循环 '+(reps+1)+(loop.times?' / '+loop.times:''):'')
 syncTempo(b)
 $('beats').innerHTML=Array.from({length:b.beats},(_,i)=>'<i class="'+(i===beatStep?'now':'')+'"></i>').join('')
 $('ped').textContent=opt.pedal&&b.pedal?'Ped.':''
 }
 $('time').textContent=fmt(t)+' / '+fmt(tl.time)
 $('scrub').value=t;piano.draw(t+lead,mode,opt)
}
function locate(i,t=0){
 let b=song.bars[clip(i,0,song.bars.length-1)]
 return b.start+t*b.sec
}
function seekBar(i,t=0){seek(locate(i,t))}
function seek(t){
 let was=playing;pause()
 pos=clip(t,0,tl.time-.001)
 if(loop&&(pos<locate(loop.a)||pos>=song.bars[loop.b].end)){loop=null;apply()}
 render(true);remember();if(was)play(false)
}
function remember(){if(id){let i=barAt(Math.min(pos,tl.time-.001)),b=song.bars[i];localStorage['pos'+id]=pos;localStorage['beat'+id]=JSON.stringify([i,(pos-b.start)/b.sec])}}
function pause(){
 attempt++;starting=false
 if(playing)pos=clip(offset+Math.max(0,heardClock()-origin)*rate,0,tl.time-.001)
 playing=false;clearInterval(timer);cancelAnimationFrame(frame);reset()
 $('play').innerHTML=icon('play');$('play').setAttribute('aria-label','播放');$('count').textContent='';remember()
}
function limit(){return loop?song.bars[loop.b].end:tl.time}
function schedule(){
 prepare(tl.strikes,offset+Math.max(0,clock()-origin)*rate,mode)
 let hi=Math.min(limit(),offset+(clock()+.15-origin)*rate)
 if(hi<prepared)return
 for(let n of tl.strikes){
 if(n.at>=hi)break
 if(n.at<prepared||mode===1-n.h)continue
 const when=origin+(n.at-offset)/rate
 sound(n.p,when,(Math.min(n.end,limit())-n.at)/rate,n.level)
 }
 if(opt.met)for(let k of tl.ticks)if(k.at>=prepared&&k.at<hi&&k.at<limit())click(origin+(k.at-offset)/rate,k.first,opt.volume)
 prepared=hi
}
function begin(countin){
 playing=true;reset();offset=pos;rate=1;prepared=pos
 let b=song.bars[barAt(pos)],unit=b.sec*4/b.unit/rate
 origin=clock()+(countin?.12:.045)
 if(countin){
 for(let i=0;i<b.beats;i++)click(origin+i*unit,!i,opt.volume)
 origin+=unit*b.beats
 }
 for(let n of tl.strikes)if(n.at<pos-.00001&&n.release>pos+.00001&&mode!==1-n.h)sound(n.p,origin,(n.end-pos)/rate,n.level)
 $('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','暂停')
 schedule();timer=setInterval(schedule,35)
 let last=-Infinity
 function tick(){
 if(!playing)return
 let delta=last=Math.max(last,heardClock()-origin)
 $('count').textContent=delta<0&&countin?Math.min(b.beats,Math.ceil(-delta/unit)):''
 pos=offset+Math.max(0,delta)*rate
 if(pos>=limit()){
 pause()
 if(loop&&(!loop.times||reps+1<loop.times)){
 reps++;pos=locate(loop.a)
 if(loop.step)retime(Math.min(200,(opt.tempo??song.bars[loop.a].bpm)+5))
 begin(false);return
 }
 pos=loop?locate(loop.a):0;reps=0;render(true);remember();return
 }
 render(false,offset<.00001?Math.min(0,delta):0);frame=requestAnimationFrame(tick)
 }
 tick()
}
async function play(countin=true){
 if(opt.tempo===0){toast('0 BPM 已暂停，请调高速度或点原速');return}
 const ticket=++attempt
 starting=true
 $('play').setAttribute('aria-label','正在准备音色')
 $('play').innerHTML=icon('pause')
 try{
  await unlock()
  if(ticket!==attempt)return
  await prepare(tl.strikes,pos,mode,true)
  if(ticket!==attempt)return
  starting=false
  if(fallback())toast('部分录音无法解码，已启用备用音色')
  if(!playing&&opt.tempo!==0)begin(countin&&opt.countin)
 }catch(e){if(ticket===attempt){pause();toast('无法开启声音，请再点一次播放');console.error(e)}}
}
$('play').onclick=()=>playing||starting?pause():play()
$('prev').onclick=()=>seekBar(index-1);$('next').onclick=()=>seekBar(index+1)
$('scrub').oninput=e=>seek(+e.target.value)
function syncTempo(b){
 const value=opt.tempo??Math.min(b.bpm,200)
 if(document.activeElement!==$('bpm'))$('bpm').value=value
 $('speed').value=value
 $('natural').classList.toggle('on',opt.tempo===null)
 $('natural').textContent=opt.tempo===0?'恢复原速':'原速'
 $('play').setAttribute('title',value===0?'0 BPM，已暂停':playing?'暂停':'播放')
}
function retime(value){
 let b=song.bars[barAt(pos)],beat=(pos-b.start)/b.sec
 opt.tempo=value
 tl=timeline(song,opt.tempo)
 piano.retime(tl.strikes)
 pos=b.start+beat*b.sec
 $('scrub').max=tl.time
 localStorage.options=JSON.stringify(opt)
 render(true);remember()
}
function setTempo(value){
 const was=playing
 pause()
 retime(value===null?null:clip(Math.round(value),0,200))
 if(was&&opt.tempo!==0)play(false)
}
$('speed').oninput=e=>setTempo(+e.target.value)
$('bpm').onchange=e=>{
 let field=e.target
 if(field.value!=='')setTempo(+field.value)
 field.value=opt.tempo??Math.min(song.bars[index].bpm,200)
}
$('bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('bpm').onfocus=e=>e.target.select()
$('natural').onclick=()=>setTempo(null)
$('metro').onclick=()=>{opt.met=!opt.met;apply();seek(pos)}
all('[data-mode]').forEach(btn=>btn.onclick=()=>{mode=+btn.dataset.mode;apply();seek(pos)})
window.onresize=()=>{piano.size();pageKey='';if(song)render(true)}
window.onkeydown=e=>{if($('panel').open||e.target.matches('input,select,button'))return
 if(e.code==='Space'){e.preventDefault();$('play').click()}
 if(e.key==='ArrowLeft')$('prev').click();if(e.key==='ArrowRight')$('next').click()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function panel(title,html,wide=false){
 pause();$('panel').classList.toggle('wide',wide);document.querySelector('h2').textContent=title
 $('body').innerHTML=html
 if(!$('panel').open)$('panel').showModal()
}
function close(){$('panel').close();render(true)}
$('close').onclick=close
$('prefs').onclick=()=>{
 panel('练习设置','<div class="row"><label>钢琴音色 <select id="voice"><option value="grand">Yamaha C5 · 三角钢琴实录</option><option value="synth">合成钢琴 · 原版</option></select></label><button id="listen">试听</button></div><small>Salamander Grand Piano V3 · Alexander Holm · CC BY 3.0</small><div class="row">'+Object.entries({countin:'预备一小节',names:'键名',fingers:'指法数字',hints:'下一音提示',paper:'白底乐谱',pedal:'踏板标记'}).map(([k,v])=>'<label><input id="'+k+'" type="checkbox" '+(opt[k]?'checked':'')+'>'+v+'</label>').join('')+'</div><div class="row"><label>双手不透明度<input id="opacity" type="range" min="0" max="1" step=".05" value="'+opt.opacity+'"></label><label>节拍器音量<input id="volume" type="range" min="0" max="1" step=".05" value="'+opt.volume+'"></label></div><p>指法数字从拇指 1 到小指 5。左手蓝色，右手橙色。轻点乐谱可跳到该音。自动指法供参考，请以老师示范为准。</p><p id="offline"></p><p>琴伴 2.2　<a href="update.html">检查更新</a></p><a href="licenses.txt" target="_blank">组件和音源授权</a>')
 $('voice').value=opt.grand===false?'synth':'grand'
 $('voice').onchange=e=>{opt.grand=e.target.value==='grand';instrument(opt.grand);reset();apply()}
 $('listen').onclick=async()=>{try{await audition(60);if(fallback())toast('当前使用备用音色')}catch{toast('无法开启声音，请再点一次')}}
 all('#body input').forEach(el=>el.oninput=()=>{opt[el.id]=el.type==='checkbox'?el.checked:+el.value;apply();render(true)})
 if(role){
 $('offline').textContent=role==='mac'?'同步模式 · 在此窗口选曲，iPad 刷新后跟随。':'同步模式 · 轻点「从 Mac 刷新」获取当前曲目，本机指法修改会另存一份。'
 $('offline').nextElementSibling.remove()
 return
 }
 $('offline').textContent=navigator.serviceWorker?.controller?'已缓存，可离线练习':'首次联网打开后，请等待离线缓存完成。'
}
$('loop').onclick=()=>{
 let a=loop?.a??index,b=loop?.b??Math.min(index+3,song.bars.length-1)
 panel('分段循环','<div class="row">从第 <input id="a" type="number" min="1" value="'+(a+1)+'"> 到第 <input id="b" type="number" min="1" value="'+(b+1)+'"> 小节</div><div class="row">次数 <input id="times" type="number" min="0" value="'+(loop?.times||0)+'"> 0 为无限次</div><div class="row"><label><input type="checkbox" id="step" '+(loop?.step?'checked':'')+'>每轮提速 5 BPM，最高 200 BPM</label></div><div class="row"><button id="clear">取消循环</button><button class="primary" id="set">回到起点</button></div><p id="loopError"></p>')
 $('clear').onclick=()=>{loop=null;apply();close()}
 $('set').onclick=()=>{
 let a=+$('a').value-1,b=+$('b').value-1,times=+$('times').value
 if(![a,b,times].every(Number.isInteger)||a<0||b<a||b>=song.bars.length||times<0){$('loopError').textContent='请检查小节范围和次数';return}
 loop={a,b,times,step:$('step').checked};reps=0;apply();close();seekBar(a)
 }
}
function request(key,value){
 return new Promise((resolve,reject)=>{
 if(!db)return reject(Error('请允许浏览器在本机保存数据'))
 let tx=db.transaction('songs',value?'readwrite':'readonly'),store=tx.objectStore('songs')
 let req=value?store.put(value,key):key?store.get(key):store.getAllKeys()
 tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error)
 })
}
async function save(){
 try{
 if(role==='ipad'&&id.startsWith('mac-')){
  id=newId();song.title+=' · 本机修改'
  $('title').textContent=song.title
 }
 const raw=portable(song)
 await request(id,raw);localStorage.current=id
 lan?.publish(raw)
 }catch{toast('本机储存失败，请导出备份')}
}
function load(s,k){
 validate(s);pause();id=k;song=s;mode=2;loop=null;reps=0
 tl=timeline(song,opt.tempo);pos=clip(+localStorage['pos'+id]||0,0,tl.time-.001)
 $('title').textContent=s.title;$('scrub').max=tl.time
 let saved=JSON.parse(localStorage['beat'+id]||'null')
 if(saved)pos=clip(locate(...saved),0,tl.time-.001)
 localStorage.current=id;piano.setup(tl.strikes);apply();render(true);lan?.publish(portable(song))
}
function download(data,title){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
 a.download=title+'.piano.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function refreshSongs(){
 const list=$('songs')
 try{
 const ids=await request()
 let rows=await Promise.all(ids.map(async k=>[k,JSON.parse(await request(k))]))
 if(!list?.isConnected)return
 list.replaceChildren()
 rows.sort(([a],[b])=>Number(b===id)-Number(a===id))
 for(let [k,s] of rows){
 let el=document.createElement('button');el.className='song'+(k===id?' on':'')
 el.textContent=s.title+'　'+s.bars.length+' 小节'
 el.onclick=()=>{load(s,k);close()}
 list.append(el)
 }
 }catch{if($('status'))$('status').textContent='无法读取曲库，请允许此网站在设备上保存数据。'}
}
$('library').onclick=async()=>{
 panel('我的曲库','<div class="row"><button class="primary" id="import">导入 PDF 或曲目</button><input type="file" accept=".pdf,.json,.mxl,.xml,.musicxml" hidden id="file"><button id="refresh">刷新曲库</button></div><p id="status" role="status"></p><div id="songs"></div><div class="row"><button id="export">导出当前曲目</button><button id="backup">备份曲库</button></div><p>选择或拖入矢量 PDF、练习包、MusicXML 或 MXL。识别在本机完成，导入后自动打开并保存。扫描件和其他版式请在 Mac 上用「PDF 识谱.command」转换。</p><p>换设备时，请先导出曲目。iPad 请从主屏幕打开应用后导入。</p>')
 if(role){
 $('backup').parentElement.nextElementSibling.nextElementSibling.textContent=role==='mac'?'此窗口选曲后，请在已配对的 iPad 刷新。':'点顶部「从 Mac 刷新」读取当前曲目。这里的修改只保存在本机。'
 }
 const fileInput=$('file'),status=$('status')
 $('refresh').onclick=async()=>{await refreshSongs();status.textContent='已刷新本机曲库'}
 $('import').onclick=()=>fileInput.click()
 $('export').onclick=()=>download(portable(song),song.title)
 $('backup').onclick=async()=>{let songs=await Promise.all((await request()).map(async k=>JSON.parse(await request(k))));download(JSON.stringify({songs}),'琴伴备份')}
 let busy=false
 async function ingest(file){
 if(!file||busy)return
 busy=true;fileInput.value=''
 const buttons=all('#panel button')
 buttons.forEach(el=>el.disabled=true)
 status.textContent='正在读取…'
 try{
 if(file.size>90000000)throw Error('文件过大，请拆分后导入')
 let data
 if(/\.pdf$/i.test(file.name)){
 try{data=await pdfScore(file,message=>status.textContent=message);validate(data)}
 catch{throw Error('此 PDF 版式暂不支持直接识别。请在 Mac 用「PDF 识谱.command」转换，再选生成的 .piano.json。')}
 }else{
 data=/\.json$/i.test(file.name)?JSON.parse(await file.text()):xml(new Uint8Array(await file.arrayBuffer()),file.name.replace(/\.[^.]+$/,''))
 }
 if(data.mxl)data={...xml(Uint8Array.from(atob(data.mxl),c=>c.charCodeAt(0)),data.title),pages:data.pages,title:data.title}
 let list=data.songs||[data];list.forEach(validate)
 if(!list.length)throw Error('没有可以导入的曲目')
 if(list.length===1){
 const s=list[0]
 for(const key of await request()){
 const prior=JSON.parse(await request(key))
 if(prior.title===s.title&&portable(prior)===portable(s)){
 load(prior,key);close();toast('已打开曲库中的同一份乐谱');return
 }
 }
 }
 let keys=list.map(()=>newId())
 for(let [j,s] of list.entries())await request(keys[j],portable(s))
 load(list.at(-1),keys.at(-1));close()
 toast('已保存 · '+song.bars.length+' 小节')
 }catch(e){status.textContent='导入失败 · '+e.message}
 finally{busy=false;buttons.forEach(el=>el.disabled=false)}
 }
 fileInput.onchange=e=>ingest(e.target.files[0])
 $('panel').oncancel=e=>{if(busy)e.preventDefault()}
 $('panel').ondrop=e=>{e.preventDefault();ingest(e.dataTransfer.files[0])}
 await refreshSongs()
}
window.ondragover=e=>e.preventDefault()
window.ondrop=e=>{
 e.preventDefault()
 if($('panel').open)return
 $('library').click()
 $('panel').ondrop(e)
}
window.addEventListener('storage',()=>{if($('panel').open&&$('songs'))refreshSongs()})
$('edit').onclick=()=>editor(index)
function editor(i,selected=0){
 let b=song.bars[i],pg=clip(b.page||1,1,song.pages?.length||1)
 panel('校谱与指法','<div class="row"><button id="back">上一节</button><input id="bar" type="number" min="1" value="'+(i+1)+'"> / '+song.bars.length+'<button id="forward">下一节</button></div><div class="'+(song.pages?'editor':'')+'"><div id="source"></div><div><div class="row" id="events"></div><div id="form"></div><p id="msg">自动建议可改为老师指定的指法。保存后，曲库和演示会同步更新。</p></div></div>',!!song.pages)
 function jump(j){j=clip(Math.round(j),0,song.bars.length-1);seekBar(j);editor(j)}
 $('back').onclick=()=>jump(i-1);$('forward').onclick=()=>jump(i+1);$('bar').onchange=e=>jump(+e.target.value-1)
 if(song.pages){
 $('source').innerHTML='<div class="row"><button id="pminus">‹</button><span id="pn"></span><button id="pplus">›</button><small>轻触原谱放大</small></div><div class="original"><img id="orig"></div>'
 function show(p){pg=clip(p,1,song.pages.length);$('orig').src=song.pages[pg-1];$('pn').textContent='原谱 '+pg+' / '+song.pages.length}
 $('pminus').onclick=()=>show(pg-1);$('pplus').onclick=()=>show(pg+1);$('orig').onclick=()=>$('orig').parentElement.classList.toggle('zoom');show(pg)
 }
 b.n.forEach((n,k)=>{
 let e=document.createElement('button');e.className=(k===selected?'on':n.h?'lh':'rh')
 e.textContent=(n.h?'左 ':'右 ')+name(n.p)+' · '+(n.t+1)+'拍 '+(n.f?'★':'')+n.finger
 e.onclick=async()=>{editor(i,k);await audition(n.p)};$('events').append(e)
 })
 let n=b.n[selected]||{t:0,d:.5,p:60,h:0}
 $('form').innerHTML='<div class="row"><select id="hand"><option value="0">右手</option><option value="1">左手</option></select><select aria-label="音高" id="pitch">'+Array.from({length:88},(_,j)=>'<option value="'+(j+21)+'">'+name(j+21)+'</option>').join('')+'</select><select id="finger"><option value="0">自动指法</option>'+[1,2,3,4,5].map(x=>'<option value="'+x+'">指定 '+x+' 指</option>').join('')+'</select></div><div class="row"><label>起拍<input type="number" id="onset" step=".25" min="1" value="'+(1+n.t)+'"></label><label>时值<input type="number" id="duration" step=".25" min=".0625" value="'+n.d+'"></label><label><input id="tie" type="checkbox" '+(n.tie?'checked':'')+'>延音线</label></div><small>时值以四分音符为 1 拍，本小节共 '+span(b)+' 拍</small><div class="row"><button class="primary" id="update">保存修改</button><button id="add">新增音符</button><button id="remove">删除音符</button></div>'
 $('hand').value=n.h;$('pitch').value=n.p;$('finger').value=n.f||0
 for(let action of ['add','update','remove'])$(action).onclick=async()=>{
 let v={...n,h:+$('hand').value,p:+$('pitch').value,f:+$('finger').value,t:+$('onset').value-1,d:+$('duration').value,tie:$('tie').checked,oct:false}
 if(action!=='remove'){
 if(v.t<0||v.d<=0||v.t+v.d>span(b)+.001){$('msg').textContent='请检查起拍和时值，音符不能超出本小节。';return}
 if(b.n.some(o=>(action==='add'||o!==n)&&o.h===v.h&&o.t===v.t&&(o.p===v.p||v.f&&v.f===o.f))){$('msg').textContent='同一只手在同一拍不能重复音高或指定指法。';return}
 if(action==='add')b.n.push(v);else b.n[selected]=v
 }else{if(!confirm('删除所选音符？'))return;b.n.splice(selected,1)}
 b.n.sort((a,b)=>a.t-b.t||a.h-b.h||a.p-b.p)
 tl=timeline(song,opt.tempo);piano.setup(tl.strikes);pageKey='';pos=b.start;render(true);await save();editor(i,Math.max(0,b.n.indexOf(v)));$('msg').textContent='修改已保存。'
 }
}
async function start(){
 let s,k
 try{
 db=await new Promise((ok,no)=>{let r=indexedDB.open('piano-studio',1);r.onupgradeneeded=()=>r.result.createObjectStore('songs');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
 k=localStorage.current||'demo';s=JSON.parse(await request(k)||'null')
 }catch{}
 if(role){
  lan=connect({panel,close,toast,receive:async(data,key)=>{
   validate(data)
   try{await request(key,portable(data))}catch{toast('本机曲库无法保存')}
   load(data,key)
  }})
  if(s)load(s,k)
  else if(role==='ipad')load(demo(),'demo')
  if(role==='ipad'||!s)await lan.start()
  if(!song)load(demo(),'demo')
  if(role==='mac'&&!await request('demo').catch(()=>null))await request('demo',portable(demo())).catch(()=>{})
  return
 }
 if(s)load(s,k);else{load(demo(),'demo');await save()}
 if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const sw=navigator.serviceWorker
 const before=sw.controller
 sw.addEventListener('controllerchange',()=>{
 if(before&&!playing&&!$('panel').open){remember();location.reload()}
 else if(before)toast('新版本已就绪，刷新页面即可使用')
 })
 sw.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})
}
}
start()
