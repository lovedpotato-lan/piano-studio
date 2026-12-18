// Only the Mac companion sets data-lan. The public site never probes the LAN.
export const role=document.documentElement.dataset.lan
const $=id=>document.getElementById(id)
const post=(path,headers={})=>fetch(path,{method:'POST',headers:{'X-Qinban':'1',...headers}})
export function connect({panel,close,receive,toast}){
 const mac=role==='mac',btn=document.createElement('button')
 btn.id='connect';btn.textContent=mac?'连接 iPad':'从 Mac 刷新'
 $('edit').before(btn)
 let sending=Promise.resolve(),last=0,waiting=false
 function publish(data){
  if(!mac)return
  let i=++last
  btn.textContent='正在同步…'
  sending=sending.then(async()=>{
   if(i!==last)return
   const result=await fetch('/current',{method:'PUT',headers:{'X-Qinban':'1'},body:data,signal:AbortSignal.timeout(15000)})
   if(!result.ok)throw Error()
   if(i===last)btn.textContent='连接 iPad'
  }).catch(()=>{if(i===last){btn.textContent='同步失败';toast('请检查同步服务，再刷新 Mac 页面')}})
 }
 async function show(){
  panel('连接 iPad','<div id="pairView">正在生成一次性配对码…</div>')
  try{
   const s=await (await post('/pairing')).json(),el=$('pairView')
   if(!el)return
   el.innerHTML='<div class="pairGrid"><div id="pairQr"></div><div><b>用 iPad 相机扫码</b><p>或在 Safari 输入下方网址，再填入配对码。</p><div id="pairUrl"></div><div id="pairCode"></div><small id="expire"></small></div></div><p>两台设备请连接同一个可信 Wi-Fi。Mac 换曲后，在 iPad 点「从 Mac 刷新」或刷新网页。配对码只能使用一次。</p><div class="row"><button id="renew">查看有效配对码</button><button id="revoke">取消所有配对</button></div>'
   $('pairUrl').textContent=s.url;$('pairCode').textContent=s.pin
   if(s.qr){const img=new Image();img.src=s.qr;img.alt='iPad 配对二维码';$('pairQr').append(img)}
   else{$('pairQr').remove();el.querySelector('b').textContent='在 iPad 上打开琴伴'}
   const label=$('expire'),end=Date.now()+1000*s.seconds
   function countdown(){
    if(!label.isConnected||!$('panel').open)return
    let n=Math.max(0,Math.ceil((end-Date.now())/1000))
    if(n){label.textContent='剩余 '+Math.floor(n/60)+' 分 '+n%60+' 秒';setTimeout(countdown,1000)}
    else{label.textContent='已过期，请重新获取';$('pairCode').textContent='------';$('pairQr')?.replaceChildren()}
   }
   countdown()
   $('renew').onclick=show
   $('revoke').onclick=async()=>{if(confirm('今后所有 iPad 需重新配对，已保存的曲目将保留。')){
    try{if(!(await post('/revoke')).ok)throw Error();close();toast('所有设备已断开')}catch{toast('操作失败，请检查连接')}
   }}
  }catch{if($('pairView'))$('pairView').textContent='请重新启动 Mac 上的同步琴伴。'}
 }
 function promptCode(message=''){
  panel('与 Mac 配对','<form id="pairForm"><p>在 Mac 的同步琴伴顶部点「连接 iPad」，输入显示的六位数字。</p><div class="row"><input aria-label="配对码" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" id="pin" placeholder="配对码"><button type="submit" class="primary">打开当前曲目</button></div><p role="status" id="pairMessage"></p></form>')
  $('pairMessage').textContent=message
  $('pairForm').onsubmit=e=>{e.preventDefault();sync($('pin').value)}
 }
 async function sync(code){
  if(waiting)return
  waiting=true;btn.disabled=true
  try{
   if(!mac&&code){
    let r=await post('/pair',{'X-Code':code})
    if(!r.ok){promptCode(r.status===410?'配对码已使用或已过期。请在 Mac 上重新获取。':'配对码不匹配，请重试。');return}
    localStorage.lanReader=(await r.json()).key
   }
   if(!mac&&!localStorage.lanReader){promptCode();return}
   const response=await fetch('/current',{cache:'no-store',headers:mac?{}:{Authorization:'Bearer '+localStorage.lanReader},signal:AbortSignal.timeout(15000)})
   if(response.status===401){promptCode('请重新配对。');return}
   if(!response.ok)throw Error()
   const data=await response.json()
   if($('panel').open)close()
   await receive(data,'mac-'+response.headers.get('X-Revision'))
   if(!mac)toast('已从 Mac 打开 · '+data.bars.length+' 小节')
  }catch{toast('无法连接 Mac，请检查 Wi-Fi 和同步窗口')}
  finally{btn.disabled=false;waiting=false}
 }
 btn.onclick=mac?show:()=>sync()
 return {publish,start:async()=>{
  let code=location.hash.match(/^#pair=(\d{6})$/)?.[1]
  if(code)history.replaceState(null,'',location.pathname)
  await sync(code)
 }}
}
