import {WebGLRenderer} from 'three'
import {makeStage,lenses} from './stage.mjs'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const frame=$('#frame'),old=$('#old'),canvas=$('#live'),saved=$('#saved')
const copy=saved.getContext('2d',{alpha:false})
const peer=new URLSearchParams(location.search).get('peer')
const own=/^\/media\/([a-f0-9]{20})\//.exec(location.pathname)
if(own){
 if(/^[a-f0-9]{20}$/.test(peer))$('#article').href='/media/'+peer+'/Shanhai-Research-II.html?peer='+own[1]+'#quality'
 else $('#article').hidden=true
}
const notes={
 face:['头颈','先看唇线，再看角根','沿原画的鼻梁看到唇角。新版收短独角，把常露的犬齿收回嘴里，改了须垫、颊毛和耳缘。','逆光下，肩颈上的长毛仍有刺状边缘。'],
 front:['正脸','两眼之间留了多少骨量','看两侧眼眶的角度、鼻头宽度和颊部外扩。切到灰模，检查眼睑的形状是否仍像猫科。','正面原画在三视图左下。两版共用头颈的骨架。'],
 eye:['眼鼻','眼睑怎样包住眼球','转动补光，观察角膜亮点和鼻翼的高光。原版的瞳孔有固定亮点，新版改用视线和灯光估算反射。','眼缘仍偏硬，近看能分辨面片。'],
 full:['全身','肩峰与前肢是否连贯','看前掌到肩峰，再顺背线看到尾根。新版增加了赤褐、米白分区和细碎的实心斑。','设计稿正在迈步，样件停在站姿。对比体块和比例时要考虑姿势差异。'],
 side:['侧身与五尾','看五条尾巴怎样分开','原版的尾根朝上，新版把尾根调低。每条尾巴的毛束随原有截面弯曲，末端保留深色环和浅色长毛。','拖转观察尾巴遮挡。当前只验证站立和轻摆，未测试高速动作。'],
 paw:['前掌','从腕部看到趾尖','跟着赤褐到浅色的变化看过渡。灰模能单独检查四趾和爪尖是否仍像一整块。','地面有近似接触阴影。着地质量还需在完整步态里检验。']
}
let view=Object.hasOwn(notes,location.hash.slice(1))?location.hash.slice(1):'face'
let mode='B',clay=false,art='',drag,playing=false,stage,engine,queued=false,last=0,timer,fast=false,lost=false
const cfg={yaw:0,pitch:0,zoom:1,lightAngle:0,time:1.3}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const press=(node,value)=>node.setAttribute('aria-pressed',String(!!value))
function showArt(name){
 art=name
 for(const el of all('[data-art]'))press(el,el.dataset.art===name)
 $('#art').className=art==='detail'?(view==='paw'?'paw':'face'):'form'
 $('#art img').src=gallery[name]
}
function place(){
 const val=$('#cut').value
 $('#divider').style.left=val+'%'
 old.style.clipPath='inset(0 '+(100-val)+'% 0 0)'
}
function status(){
 $('#status').textContent=stage?'实时 3D　·　'+canvas.width+' × '+canvas.height:lost?'离屏实拍　·　当前设备未启用实时 3D':'正准备实时模型　·　先看离屏实拍'
 $('#prompt').textContent=!stage?'可切换版本、分界线与灰模':mode==='split'?'拖动分界线 · 在其他位置拖动旋转':'拖动旋转 · 滚轮缩放 · 双击复位'
}
function ui(){
 const split=mode==='split'
 for(const k of ['old','right','divider','splitRange'])$('#'+k).hidden=!split
 $('#right').textContent='B　新版'+(clay?' ｜ 灰模':'')
 $('#left').textContent=(mode==='B'?'B　新版':'A　原版')+(clay?' ｜ 灰模':'')
 press($('#clay'),clay);press($('#play'),playing)
 $('#play').textContent=playing?'暂停动作':'呼吸与摆尾'
 all('[data-mode]').forEach(e=>press(e,e.dataset.mode===mode))
 all('[data-view]').forEach(e=>press(e,e.dataset.view===view))
 const info=notes[view]
 ;['panel','point','read','limit'].forEach((id,i)=>$('#'+id).textContent=info[i])
 for(const el of all('[data-live]'))el.disabled=!stage
 $('#saved').hidden=$('#live').hidden=!stage
 $('#still').hidden=$('#stillA').hidden=!!stage
 if(!stage){
  const key=(clay?'clay/':'')+view+'-'
  $('#still').src=gallery[key+(mode==='A'?'A':'B')]
  $('#stillA').src=gallery[key+'A']
 }
 place();status();invalidate()
}
function fallback(e){
 console.warn('Static inspection mode',e)
 stage=null;playing=false;lost=true;ui()
}
function paint(now){
 queued=false
 if(!stage||document.hidden)return
 const quick=fast||playing,w=frame.clientWidth
 const width=Math.max(320,16*Math.round(Math.min(w*Math.max(1.35,devicePixelRatio||1),quick?928:1888)/16))
 const height=width/16*9
 if(playing)cfg.time+=Math.min(.066,Math.max(0,(now-last)*.001))
 last=now
 const shot=version=>stage.draw({...cfg,width,height,clay,view,version,fast:quick})
 try{
  if(mode==='split'){
   shot('A')
   if(saved.width!==width){saved.width=width;saved.height=height}
   copy.drawImage(canvas,0,0)
  }
  shot(mode==='A'?'A':'B')
  status()
 }catch(e){fallback(e);return}
 if(playing)invalidate()
}
function invalidate(){
 if(!stage||queued)return
 queued=true;requestAnimationFrame(paint)
}
function move(){
 fast=true;invalidate()
 clearTimeout(timer);timer=setTimeout(()=>{fast=false;invalidate()},165)
}
function home(){
 Object.assign(cfg,{yaw:0,pitch:0,zoom:1,lightAngle:0,time:1.3})
 playing=fast=false;$('#lighting').value=0;$('#cut').value=50;ui()
}
function choose(name){
 if(!Object.hasOwn(lenses,name))return
 view=name
 showArt(['full','side','front'].includes(view)?'form':'detail')
 home()
}
function play(){
 if(!stage)return
 last=performance.now();playing=!playing;ui()
}
for(const el of all('[data-view]'))el.onclick=()=>{if(location.hash==='#'+el.dataset.view)home();else location.hash=el.dataset.view}
for(const el of all('[data-mode]'))el.onclick=()=>{mode=el.dataset.mode;ui()}
for(const el of all('[data-art]'))el.onclick=()=>showArt(el.dataset.art)
$('#art').onclick=()=>{$('dialog img').src=gallery[art];$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
$('#cut').oninput=place
$('#ref').onclick=()=>{const hidden=$('aside').hidden=!$('aside').hidden;$('main').classList.toggle('alone',hidden);press($('#ref'),!hidden);invalidate()}
$('#clay').onclick=()=>{clay=!clay;ui()}
$('#reset').onclick=home;$('#play').onclick=play
$('#lighting').oninput=e=>{cfg.lightAngle=Number(e.target.value)*Math.PI/180;move()}
frame.ondblclick=home
frame.onpointerdown=e=>{
 const x=e.clientX-frame.getBoundingClientRect().left
 const cutting=mode==='split'&&(!stage||Math.abs(x-frame.clientWidth*$('#cut').value/100)<29)
 if(!stage&&!cutting)return
 e.preventDefault();frame.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cutting}
}
frame.onpointermove=e=>{
 if(!drag)return
 if(drag.cutting){
  $('#cut').value=clamp(100*(e.clientX-frame.getBoundingClientRect().left)/frame.clientWidth,0,100)
  place();return
 }
 cfg.yaw-=(e.clientX-drag.x)*.007;cfg.pitch=clamp(cfg.pitch+(e.clientY-drag.y)*.006,-.52,1.28)
 drag.x=e.clientX;drag.y=e.clientY;move()
}
frame.onpointerup=frame.onlostpointercapture=frame.onpointercancel=()=>{drag=null}
frame.addEventListener('wheel',e=>{if(!stage)return;e.preventDefault();cfg.zoom=clamp(cfg.zoom*Math.exp(clamp(-e.deltaY*.0018,-.4,.4)),.51,2.56);move()},{passive:false})
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||$('dialog').open)return
 const k=e.key.toLowerCase(),which={a:'A',b:'B',d:'split'}[k]
 if(which){mode=which;ui()}
 else if(k==='0')home()
 else if(k==='g')$('#clay').click()
 else if(k.startsWith('arrow')&&e.target.tagName!=='INPUT'&&stage){
  e.preventDefault();cfg.yaw+=k==='arrowright'?.12:k==='arrowleft'?-.12:0
  cfg.pitch=clamp(cfg.pitch+(k==='arrowup'?.09:k==='arrowdown'?-.09:0),-.52,1.28);move()
 }
})
window.addEventListener('hashchange',()=>choose(location.hash.slice(1)||'face'))
document.addEventListener('visibilitychange',()=>{if(!document.hidden)invalidate()})
window.addEventListener('resize',invalidate)
canvas.addEventListener('webglcontextlost',()=>fallback('WebGL context lost'))
choose(view)
requestAnimationFrame(()=>setTimeout(()=>{
 try{
  if(!canvas.getContext('webgl2',{antialias:true,alpha:false}))throw Error('WebGL 2 unavailable')
  engine=new WebGLRenderer({canvas,alpha:false,antialias:true})
  engine.debug.onShaderError=(gl,program,vs,fs)=>{throw Error(gl.getProgramInfoLog(program)+' '+gl.getShaderInfoLog(vs)+' '+gl.getShaderInfoLog(fs))}
  stage=makeStage(engine);ui()
 }catch(e){fallback(e)}
},45))
