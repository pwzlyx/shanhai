import {WebGLRenderer} from 'three'
import {makeStage,shots} from './stage.mjs'
import {defaults} from './index.mjs'

const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s))
const live=$('#live'),legacy=$('#legacy'),box=$('#stage'),dialog=$('dialog'),range=$('#cut')
const notes={
 valley:['谷口的逆光','看左侧树冠投下的阴影，顺着浅滩看向瀑布。全景锁定机位，方便比较光束和远景层次。'],
 bank:['背光岩壁与树根','看树根下、坡脚和岩缝里的间接光。拖动画面转动镜头，滚轮改变距离。'],
 water:['水面与湿土的交界','沿水线看太阳倒影和石块的接触阴影。拖动旋转，滚轮推近或拉远。'],
 path:['穿过林下的明暗交界','WASD 行走，按住 Shift 加速，C 慢走。拖动转向，滚轮调距离。按空格停在任意位置，再按 3 比较。'],
 figure:['同一人物的正面受光','看袖口、下颌和腰带附近的明暗关系。拖动旋转，滚轮调整距离。']
}
const hashView=()=>Object.hasOwnProperty.call(shots,location.hash.slice(1))?location.hash.slice(1):'valley'
const keys=new Set(),opts={...defaults}
let stage,renderer,view=hashView(),mode='B',debug='',playing=false,failed=false
let scheduled=false,needA=true,initial=true,turn=false,last=0,acc=0,drag=null,drawn=false
const enabled=()=>!!stage&&!failed
const split=()=>mode==='split'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function reveal(){
 const x=Number(range.value)
 $('#old').style.clipPath='inset(0 '+(100-x)+'% 0 0)'
 $('#edge').style.left=x+'%'
}
function sync(){
 const liveReady=enabled(),open=playing&&view==='path'
 for(const button of all('[data-live]'))button.disabled=!liveReady
 for(const [attr,value] of [['view',view],['version',mode],['debug',debug]])
  for(const el of all('[data-'+attr+']'))el.setAttribute('aria-pressed',String(el.dataset[attr]===value))
 for(const el of all('[data-opt]'))el.checked=opts[el.dataset.opt]
 $('#solo').setAttribute('aria-pressed',String(open))
 $('#solo').textContent=open?'暂停行走':'进入自由行走'
 $('#pause').textContent=playing?'暂停':view==='path'?'继续行走':'播放环境'
 $('#old').hidden=$('#edge').hidden=$('#rhs').hidden=$('#splitRange').hidden=!split()
 $('#lhs').textContent=mode==='B'?(debug==='sun'?'日照图':debug==='ao'?'遮蔽图':'新管线'):'原管线'
 $('#title').textContent=notes[view][0]
 $('#note').textContent=failed?'当前显示固定机位实拍，可切换机位、管线或拖动分界线。':notes[view][1]
 box.classList.toggle('drag',split()||liveReady&&view!=='valley')
 $('#hint').textContent=failed?'当前浏览器未能运行 WebGL 2，已切换至离线图集。':
  debug==='sun'?'亮区可见太阳，暗区被静态场景遮挡。':debug==='ao'?'暗区表示近场遮蔽较强。':
  mode==='A'?'原管线沿用 V10。更改任一分项即切到新管线。':
  split()?'左侧原版，右侧新版。拖动分界线检查同一位置。播放时返回新管线。':'静止时最多积累 8 帧。切换机位会清空上一帧的历史。'
 if(!liveReady||!drawn){
  $('#still').src=gallery[view+(mode==='A'?'-A':'-B')]
  $('#oldStill').src=gallery[view+'-A']
  live.hidden=legacy.hidden=true
  $('#still').hidden=$('#oldStill').hidden=false
  if(failed)$('#status').textContent='离屏实拍  ·  1280 × 720'
 }
 reveal()
}
function request(base=false){
 if(base)needA=true
 if(scheduled||!enabled()||document.hidden)return
 scheduled=true;requestAnimationFrame(render)
}
function choose(name){
 view=name;playing=false;initial=true;turn=false;acc=0;keys.clear()
 if(enabled())stage.select(name)
 sync();request(true)
}
function version(next){
 mode=next;debug=''
 if(split()){playing=false;keys.clear()}
 sync();request(true)
}
function play(on){
 if(!enabled())return
 if(on&&split())mode='B'
 playing=on;last=0
 if(!on)keys.clear()
 stage.backend.reset();sync();request(true)
}
function walk(){
 if(view!=='path')choose('path')
 play(true);box.focus({preventScroll:true})
}
function fail(err){
 console.warn('Render I',err)
 playing=false;failed=true;mode=mode==='A'?'A':mode;debug=''
 Object.assign(opts,defaults);sync()
}
function tick(dt){
 if(view!=='path')return
 const d=stage.simulation
 d.keys.x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
 d.keys.y=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))
 d.keys.yaw=stage.view.yaw;d.keys.walk=keys.has('KeyC')
 d.keys.sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')
 acc+=dt
 while(acc>=1/120){d.tick(1/120);acc-=1/120}
}
function render(now){
 scheduled=false
 if(!enabled()||document.hidden)return
 try{
  const dpr=Math.min(window.devicePixelRatio||1,1.5)
  const units=Math.max(16,Math.floor(Math.min(box.clientWidth,(playing?960:1536)/dpr)/16))
  stage.size(units*16,units*9,true)
  const dt=playing?(last?clamp((now-last)/1000,.001,.06):1/60):0
  last=now
  if(playing)tick(dt)
  let real=initial&&view==='path'?.65:turn?Math.max(.08,dt):dt
  const {backend}=stage
  renderer.info.reset()
  if(split()&&needA){
   // Copy synchronously before presenting B. A is frozen throughout the
   // eight-sample refinement, otherwise every switch would invalidate TAA.
   backend.set({version:'A',debug:''})
   stage.frame(0,real);real=0
   legacy.width=live.width;legacy.height=live.height
   legacy.getContext('2d',{alpha:false}).drawImage(live,0,0)
   needA=false
  }
  backend.set({...opts,version:mode==='A'?'A':'B',debug})
  stage.frame(dt,real)
  initial=turn=false;drawn=true
  live.hidden=legacy.hidden=false;$('#still').hidden=$('#oldStill').hidden=true
  const {hdr,samples}=backend.stats
  const refine=mode!=='A'&&opts.taa&&!debug
  const state=mode==='A'?'V10':hdr?'HDR':'低动态范围'
  const msg='实时  ·  '+live.width+' × '+live.height+'  ·  '+state+(refine&&!playing?'  ·  '+samples+'/8 帧':'')
  if($('#status').textContent!==msg)$('#status').textContent=msg
  if(playing||refine&&samples<8)request()
 }catch(err){fail(err)}
}
for(const b of all('[data-view]'))b.onclick=()=>choose(b.dataset.view)
for(const b of all('[data-version]'))b.onclick=()=>version(b.dataset.version)
for(const el of all('[data-opt]'))el.onchange=()=>{
 opts[el.dataset.opt]=el.checked
 if(mode==='A'||debug)version('B')
 else request()
}
for(const b of all('[data-debug]'))b.onclick=()=>{
 debug=b.dataset.debug;mode='B';sync();request()
}
$('#reset').onclick=()=>{Object.assign(opts,defaults);version('B')}
$('#home').onclick=()=>{range.value=50;choose(view)}
$('#solo').onclick=()=>playing&&view==='path'?play(false):walk()
$('#pause').onclick=()=>play(!playing)
$('#sheet').onclick=()=>{if(playing)play(false);$('dialog img').src=gallery.pair;dialog.showModal()}
$('#close').onclick=()=>dialog.close()
$('#expand').onclick=()=>{
 const wide=$('main').classList.toggle('wide')
 $('aside').hidden=wide;$('#expand').textContent=wide?'显示分项':'放大画面';request(true)
}
range.oninput=reveal
function slide(e){
 const r=box.getBoundingClientRect()
 range.value=clamp(100*(e.clientX-r.left)/r.width,0,100);reveal()
}
box.onpointerdown=e=>{
 if(e.button!==0)return
 const r=box.getBoundingClientRect(),edge=r.left+r.width*Number(range.value)/100
 const divider=split()&&(Math.abs(e.clientX-edge)<38||view==='valley'||!enabled())
 if(!divider&&(!enabled()||view==='valley'))return
 box.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,divider}
 if(divider)slide(e)
}
box.onpointermove=e=>{
 if(!drag)return
 if(drag.divider){slide(e);return}
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 drag.x=e.clientX;drag.y=e.clientY
 const i=stage.inspect
 if(i){i.x-=dx*.005;i.y=clamp(i.y+dy*.003,-.45,.8)}
 else stage.view.look(dx*2,dy*2,false)
 turn=true;stage.backend.reset();request(true)
}
box.onlostpointercapture=box.onpointerup=box.onpointercancel=()=>{drag=null}
box.addEventListener('wheel',e=>{
 if(!enabled()||view==='valley')return
 e.preventDefault()
 const n=Math.sign(e.deltaY),i=stage.inspect
 if(i)i.range=clamp(i.range*Math.exp(n*.09),.48,2.7)
 else stage.view.zoomBy(n*.18)
 turn=true;stage.backend.reset();request(true)
},{passive:false})
window.addEventListener('keydown',e=>{
 if(dialog.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return
 if(e.code==='Space'&&e.target?.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return
 const v={Digit1:'A',Digit2:'B',Digit3:'split'}[e.code]
 if(v){version(v);return}
 if(!enabled())return
 if(e.code==='Space'){e.preventDefault();play(!playing);return}
 if(['KeyW','KeyA','KeyS','KeyD'].includes(e.code)&&(view!=='path'||!playing))walk()
 keys.add(e.code)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>keys.clear())
window.addEventListener('resize',()=>request(true))
window.addEventListener('hashchange',()=>choose(hashView()))
document.addEventListener('visibilitychange',()=>{keys.clear();last=0;request(true)})
live.addEventListener('webglcontextlost',()=>fail('WebGL context lost'))
sync()
requestAnimationFrame(()=>setTimeout(()=>{
 try{
  const context=live.getContext('webgl2',{antialias:true,alpha:false})
  if(!context)throw Error('WebGL 2 unavailable')
  // Match the offline capture seed for dust and mist, then restore the host RNG.
  let seed=192938
  const random=Math.random
  try{
   Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
   renderer=new WebGLRenderer({canvas:live,context,antialias:true})
   renderer.info.autoReset=false
   stage=makeStage(renderer)
  }finally{Math.random=random}
  choose(view)
 }catch(err){fail(err)}
},0))
