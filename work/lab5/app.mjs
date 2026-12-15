import {WebGLRenderer} from 'three'
import {makeStage,lenses} from './stage.mjs'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const frame=$('#frame'),old=$('#old'),canvas=$('#live'),saved=$('#saved')
const copy=saved.getContext('2d',{alpha:false})
const notes={
 face:['头颈','从眉弓看到鼻翼','看近侧眼睛，上眼睑压住了虹膜。沿鼻梁向下，观察鼻翼两侧的凹陷和胡须从哪里长出来。','对照卷二原画，鬃毛的分束和耳后过渡仍需打磨。'],
 front:['正脸','颧弓与口鼻的宽度','切换灰模，看两侧颧弓、须垫和下颌的轮廓。切回毛皮，观察额头和鼻梁的毛向。','原画正面在三视图左下角。'],
 eye:['眼鼻','眼睑投影与鼻镜反光','转动补光，观察角膜高光与眼睑遮挡。鼻头中央湿润，两侧鼻翼较暗。','虹膜和泪膜采用着色器近似。鼻孔的凹陷在灰模中也能看见。'],
 horn:['独角','近看角质的层理','从角尖向下看，粗大的环脊改变轮廓，细密的纵丝只改变表面反光。','切到灰模可以分清形体和材质分别贡献了哪些细节。'],
 full:['全身','从肩胛到后跗','切到左右对照，沿着背线观察肩峰、腰窝和后腿。第五轮把躯干和腿部接成了一张连续的表皮。','再看跨步机位，检查同一个部位负重时的形状。'],
 side:['侧身与五尾','五条尾巴如何错开','沿脊柱找到五个尾根。沿着尾背一直看到末端，留意深色毛环和浅色尾穗的朝向。','播放呼吸与摆尾。斜看时尾巴仍会互相遮挡。'],
 stride:['跨步','伸展时检查肩胯','两版都从同一组连续步态中取出这一帧。去掉毛皮后，观察腋下、腹股沟和脚跟的衔接。','实时模式下可以拖动步态帧，观察抬脚到落脚时的变化。'],
 lift:['抬掌','离地一侧的肩胛','抬起前掌时，查看胸口到肘部的过渡，再检查另一侧前掌的支撑。','实时模式下可以拖动抬掌进度，检查肘和胸之间是否挤压。'],
 paw:['前掌','脚下的湿泥与浅水','看趾尖和脚背。实时模式可勾选旧地表，单独比较脚边浅水的反光。','两版默认使用相同地表。水位和岸线保持不变。']
}
const frozen=()=>view==='stride'||view==='lift'
let view=Object.hasOwn(notes,location.hash.slice(1))?location.hash.slice(1):'face'
let mode='B',clay=false,art='',drag,playing=false,stage,engine,queued=false,last=0,timer,fast=false,lost=false
const cfg={yaw:0,pitch:0,zoom:1,lightAngle:0,time:1.3,plainShore:false}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const press=(node,value)=>node.setAttribute('aria-pressed',String(!!value))
function showArt(name){
 art=name
 for(const el of all('[data-art]'))press(el,el.dataset.art===name)
 $('#art').className=art==='detail'?(['horn','paw'].includes(view)?view:'face'):'form'
 $('#art img').src=gallery[name]
}
function place(){
 const val=$('#cut').value
 $('#divider').style.left=val+'%'
 old.style.clipPath='inset(0 '+(100-val)+'% 0 0)'
}
function status(){
 $('#status').textContent=stage?'实时 3D　·　'+canvas.width+' × '+canvas.height+(cfg.plainShore?'　·　旧地表':''):lost?'离屏实拍　·　当前设备未启用实时 3D':'正准备实时模型　·　先看离屏实拍'
 $('#prompt').textContent=!stage?'可切换版本、分界线与灰模':mode==='split'?'拖动分界线 · 在其他位置拖动旋转':'拖动旋转 · 滚轮缩放 · 双击复位'
}
function phase(){
 const step=cfg.sample??(view==='stride'?33:72)
 $('#phase').hidden=!stage||!frozen()
 $('#phaseName').textContent=view==='stride'?'步态帧':'抬掌进度'
 $('#sample').max=view==='stride'?78:100
 $('#sample').value=step
 $('#phaseValue').textContent=step+(view==='stride'?' 帧':'%')
}
function ui(){
 phase()
 const split=mode==='split'
 for(const k of ['old','right','divider','splitRange'])$('#'+k).hidden=!split
 $('#right').textContent='B　第五轮'+(clay?' ｜ 灰模':'')
 $('#left').textContent=(mode==='B'?'B　第五轮':'A　第四轮')+(clay?' ｜ 灰模':'')
 press($('#clay'),clay);press($('#play'),playing)
 $('#play').textContent=playing?'暂停动作':'呼吸与摆尾'
 $('#play').hidden=frozen()
 $('#ground').hidden=!['paw','full','stride','lift','side'].includes(view)
 $('#plainShore').checked=cfg.plainShore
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
 stage=null;playing=false;lost=true;cfg.sample=undefined;cfg.plainShore=false;ui()
}
function paint(now){
 queued=false
 if(!stage||document.hidden)return
 const quick=fast||playing,w=frame.clientWidth
 const width=Math.max(320,16*Math.round(Math.min(w*Math.max(1.35,devicePixelRatio||1),quick?928:1664)/16))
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
 Object.assign(cfg,{yaw:0,pitch:0,zoom:1,lightAngle:0,time:1.3,plainShore:false})
 cfg.sample=undefined;playing=fast=false;$('#lighting').value=0;$('#cut').value=50;ui()
}
function choose(name){
 if(!Object.hasOwn(lenses,name))return
 view=name
 showArt(['full','side','front','stride','lift'].includes(view)?'form':'detail')
 home()
}
function play(){
 if(!stage||frozen())return
 last=performance.now();playing=!playing;ui()
}
for(const el of all('[data-view]'))el.onclick=()=>{if(location.hash==='#'+el.dataset.view)home();else location.hash=el.dataset.view}
for(const el of all('[data-mode]'))el.onclick=()=>{mode=el.dataset.mode;ui()}
for(const el of all('[data-art]'))el.onclick=()=>showArt(el.dataset.art)
$('#pair').onclick=()=>{$('dialog b').textContent='第四轮在左，第五轮在右　·　同机位实拍';$('dialog img').alt='头颈、全身与跨步对照';$('dialog img').src=gallery.pair;$('dialog').showModal()}
$('#art').onclick=()=>{$('dialog b').textContent='卷二 · 狰';$('dialog img').alt='狰的完整原画';$('dialog img').src=gallery[art];$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
$('#cut').oninput=place
$('#ref').onclick=()=>{const hidden=$('aside').hidden=!$('aside').hidden;$('main').classList.toggle('alone',hidden);press($('#ref'),!hidden);invalidate()}
$('#clay').onclick=()=>{clay=!clay;ui()}
$('#reset').onclick=home;$('#play').onclick=play
$('#sample').oninput=e=>{cfg.sample=Number(e.target.value);phase();move()}
$('#plainShore').onchange=e=>{cfg.plainShore=e.target.checked;invalidate()}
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
