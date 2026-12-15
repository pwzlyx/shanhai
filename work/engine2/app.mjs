import {WebGLRenderer} from 'three'
import {makeStage,shots,atGate} from './stage.mjs'
import {defaults,makeScaler,fitPixels} from './core/index.mjs'
import {cameraAt,runRecord} from './route.mjs'

const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const live=$('#live'),legacy=$('#legacy'),box=$('#stage'),dialog=$('dialog'),range=$('#cut')
const notes={
 gate:['从庭院走到山门','看门洞的亮度、石阶的反光和灯笼旁的暖光。播放巡游会沿台阶往返，拖动可转头，滚轮调整视野。'],
 court:['檐下看向远山','留意暗部的梁柱层次与远处的亮天空。关闭自动曝光，比较木纹与檐角的明暗。'],
 stone:['湿石与积水','看水中倒影是否随镜头移动。关闭局部反射，比较台阶和前庭水面的变化。'],
 valley:['洄水滩的逆光','保留 V10 的开场镜头，看树荫、瀑布和人物肩头。全景锁定机位。'],
 bank:['林下与背光岩面','拖动转向，滚轮调距离。对比日照图与遮蔽图，分辨树影和岩缝里的间接光。'],
 path:['移动与蒙皮','WASD 移动，Shift 加速，C 慢走，拖动转向。空格暂停后按 3 对照。运动矢量图中，颜色代表移动方向，橙色表示缺少可靠历史。']
}
const hashView=()=>Object.hasOwnProperty.call(shots,location.hash.slice(1))?location.hash.slice(1):'gate'
const keys=new Set(),opts={...defaults},scaler=makeScaler({min:.72})
let stage,renderer,view=hashView(),mode='B',debug='',playing=false,failed=false,phase=0
let scheduled=false,needA=true,initial=true,turn=false,last=0,acc=0,drag=null,drawn=false
let benchmark=null,cache={},priorDisplay=-1,polls=0
const enabled=()=>!!stage&&!failed,split=()=>mode==='split'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function reveal(){
 const x=Number(range.value)
 $('#old').style.clipPath='inset(0 '+(100-x)+'% 0 0)'
 $('#edge').style.left=x+'%'
}
function sync(){
 const open=playing&&view==='path'
 for(const button of all('[data-live]'))button.disabled=!enabled()
 for(const el of all('[data-view],[data-version],[data-opt],[data-debug],#adaptive,#ev,#pause,#reset,#home,#solo,#sheet,#expand'))
  el.disabled=!!benchmark||(el.hasAttribute('data-live')&&!enabled())
 for(const [attr,value] of [['view',view],['version',mode],['debug',debug]])
  for(const el of all('[data-'+attr+']'))el.setAttribute('aria-pressed',String(el.dataset[attr]===value))
 for(const el of all('[data-opt]'))el.checked=opts[el.dataset.opt]
 $('#ev').value=String(10*opts.ev);$('#num').textContent=opts.ev+' EV'
 $('#solo').setAttribute('aria-pressed',String(open))
 $('#solo').textContent=open?'暂停行走':'进入自由行走'
 $('#bench').textContent=benchmark?'停止测试':'固定路线测试'
 $('#pause').textContent=playing?'暂停':view==='path'?'继续行走':atGate(view)?'播放巡游':'播放环境'
 $('#old').hidden=$('#edge').hidden=$('#rhs').hidden=$('#splitRange').hidden=!split()
 const base=atGate(view)?'Three.js 基础':'V10 基础'
 $('#lhs').textContent=mode==='B'?({sun:'日照图',ao:'遮蔽图',velocity:'运动矢量'}[debug]||'山海渲染'):base
 $('#title').textContent=notes[view][0]
 $('#note').textContent=failed?'当前显示固定机位实拍，可切换机位、管线或拖动分界线。':notes[view][1]
 box.classList.toggle('drag',split()||enabled()&&view!=='valley')
 $('#hint').textContent=failed?'当前浏览器未能运行实时渲染，已切换至离线图集。':
  benchmark?'测试锁定 1280 × 720，按相同帧序通过门洞前的台阶。切换窗口会中止测试。':
  debug==='sun'?'亮区可见太阳，暗区被静态场景遮挡。':debug==='ao'?'暗区表示近场遮蔽较强。':
  debug==='velocity'?'用 WASD 跑动。灰色背景不参与角色运动图。':
  mode==='A'?base+'画面。更改渲染分项会切到山海渲染。':
  split()?'左侧基础，右侧山海。拖动分界线对照同一位置。':'按 3 分屏对照。固定路线测试可分别在基础和山海模式下运行。'
 if(!enabled()||!drawn){
  $('#still').src=gallery[view+(mode==='A'?'-A':'-B')];$('#oldStill').src=gallery[view+'-A']
  live.hidden=legacy.hidden=true;$('#still').hidden=$('#oldStill').hidden=false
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
 view=name;playing=false;initial=true;turn=false;acc=0;phase=0;keys.clear();scaler.reset()
 if(debug==='velocity')debug=''
 if(enabled())stage.select(name)
 sync();request(true)
}
function version(next){
 mode=next;debug=''
 if(split()){playing=false;keys.clear();scaler.reset()}
 sync();request(true)
}
function play(on){
 if(!enabled())return
 if(on&&split())mode='B'
 playing=on;last=0
 if(!on){keys.clear();scaler.reset();stage.engine.meter.present(0,false)}
 if(on&&atGate(view)&&view!=='gate'){choose('gate');playing=true}
 stage.engine.reset();sync();request(true)
}
function walk(){
 if(view!=='path')choose('path')
 play(true);box.focus({preventScroll:true})
}
function fail(err){
 console.warn('Render II',err);playing=false;failed=true;debug='';benchmark=null
 Object.assign(opts,defaults);sync()
}
function tick(dt){
 if(view!=='path')return
 const d=stage.game.simulation
 d.keys.x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
 d.keys.y=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))
 d.keys.yaw=stage.game.view.yaw;d.keys.walk=keys.has('KeyC')
 d.keys.sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')
 acc+=dt
 while(acc>=1/120){d.tick(1/120);acc-=1/120}
}
const ms=x=>x==null?'—':x.toFixed(1)
function stats(s){
 $('#gpu').textContent='GPU　'+(s.gpuMs==null?(s.supported?'等待读数':'计时不可用'):ms(s.gpuMs)+' ms')
 $('#cpu').textContent='CPU 提交　'+ms(s.cpuMs)+' ms'
 $('#pace').textContent='帧间隔 P95　'+(s.p95Ms==null?'—':ms(s.p95Ms)+' ms')
 $('#calls').textContent=s.calls+' 次绘制　'+(s.triangles/1e4).toFixed(1)+' 万面'
 const tbody=$('#details')
 tbody.replaceChildren()
 for(const row of s.passes){
  const tr=document.createElement('tr')
  for(const cell of [row.label,row.calls,row.triangles,ms(row.cpuMs),ms(row.gpuMs)]){
   const td=document.createElement('td');td.textContent=String(cell);tr.append(td)
  }
  tbody.append(tr)
 }
 $('#device').textContent='含反射和阴影的重复绘制。CPU 仅统计渲染提交。'+(s.gpuMs!=null?'GPU 为第 '+s.gpuFrame+' 帧的异步计时。':'无 GPU 读数时保留空值。')+
  (playing&&!benchmark&&$('#adaptive').checked?'动态分辨率依据　'+({interval:'实际帧间隔',gpu:'GPU 计时',none:'采样中'})[scaler.source]:'')
}
function finishBench(abort=false){
 if(!benchmark)return
 if(!abort)cache[mode]=benchmark.result()
 benchmark=null;playing=false
 $('#result').textContent=(abort?'测试已中止。\n':'')+Object.values(cache).join('\n')
 choose('gate')
}
$('#bench').onclick=()=>{
 if(benchmark){finishBench(true);return}
 choose('gate')
 if(split())mode='B'
 debug='';playing=true;last=0
 benchmark=runRecord(mode==='A'?'基础':'山海',1280,720)
 $('#result').hidden=false;$('#result').textContent='预热中 · 1280 × 720'
 sync();request()
}
function render(now){
 scheduled=false
 if(!enabled()||document.hidden)return
 try{
  const engine=stage.engine,meter=engine.meter
  const scale=playing&&!benchmark&&$('#adaptive').checked?scaler.scale:1
  const width=box.clientWidth
  const dim=benchmark?{width:1280,height:720}:fitPixels(width,width*9/16,{dpr:window.devicePixelRatio||1,maxPixels:playing?1280*720:1600*900,scale})
  const unit=Math.max(14,Math.floor(dim.width/16))
  stage.size(unit*16,unit*9,true)
  const dt=benchmark?1/30:playing?(last?clamp((now-last)/1000,.001,.06):1/60):0
  last=now
  if(playing){
   tick(dt)
   if(atGate(view)){
    phase=benchmark?benchmark.phase:(phase+dt/15)%1
    cameraAt(stage.camera,phase)
   }
  }
  let real=initial&&view==='path'?.65:turn?Math.max(.08,dt):dt
  renderer.info.reset();meter.present(now,playing)
  if(split()&&needA){
   engine.set({version:'A',debug:''});stage.frame(0,real);real=0
   legacy.width=live.width;legacy.height=live.height
   legacy.getContext('2d',{alpha:false}).drawImage(live,0,0)
   needA=false
  }
  engine.set({...(benchmark?defaults:opts),version:mode==='A'?'A':'B',debug})
  stage.frame(dt,real)
  initial=turn=false;drawn=true
  live.hidden=legacy.hidden=false;$('#still').hidden=$('#oldStill').hidden=true
  const {hdr,samples}=engine.stats
  const refine=mode!=='A'&&opts.taa&&!debug
  const s=meter.snapshot()
  if(playing&&!benchmark&&$('#adaptive').checked)scaler.update(s,true)
  if(!playing||now-priorDisplay>240){
   priorDisplay=now;stats(s)
   const state=mode==='A'?(atGate(view)?'Three.js':'V10'):hdr?'HDR':'RGBA8'
   $('#status').textContent='实时  ·  '+live.width+' × '+live.height+'  ·  '+state+(refine&&!playing?'  ·  '+samples+'/8 帧':'')
  }
  if(benchmark){
   $('#result').textContent='固定路线　'+benchmark.progress+'　1280 × 720　全默认参数'
   if(benchmark.add(now,s)){finishBench();return}
  }
  if(playing||refine&&samples<8){request();return}
  if(s.pending){
   const stamp=++polls
   let left=12
   const drain=()=>{
    if(stamp!==polls||playing||scheduled||stage.engine!==engine)return
    meter.poll();const newer=meter.snapshot();stats(newer)
    if(newer.pending&&--left)requestAnimationFrame(drain)
   }
   requestAnimationFrame(drain)
  }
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
 const key=b.dataset.debug
 if(key==='velocity'){
  if(view!=='path')choose('path')
  mode='B';debug=key;play(true);box.focus({preventScroll:true});return
 }
 debug=key;mode='B';sync();request()
}
$('#ev').oninput=e=>{
 opts.ev=Number(e.target.value)/10
 $('#num').textContent=opts.ev+' EV'
 if(mode==='A'||debug)version('B')
 else request()
}
$('#adaptive').onchange=()=>{scaler.reset();request()}
$('#reset').onclick=()=>{Object.assign(opts,defaults);$('#adaptive').checked=true;scaler.reset();version('B')}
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
 if(benchmark||e.button!==0)return
 const r=box.getBoundingClientRect(),edge=r.left+r.width*Number(range.value)/100
 const divider=split()&&(Math.abs(e.clientX-edge)<38||view==='valley'||!enabled())
 if(!divider&&(!enabled()||view==='valley'))return
 if(!divider&&atGate(view)&&playing)play(false)
 box.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,divider}
 if(divider)slide(e)
}
box.onpointermove=e=>{
 if(!drag||benchmark)return
 if(drag.divider){slide(e);return}
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 drag.x=e.clientX;drag.y=e.clientY
 const i=stage.game?.inspect
 if(atGate(view)){
  const a=stage.camera.rotation.reorder('YXZ')
  a.y-=dx*.0026;a.x=clamp(a.x-dy*.0026,-1.45,1.45)
 }else if(i){i.x-=dx*.005;i.y=clamp(i.y+dy*.003,-.45,.8)}
 else stage.game.view.look(dx*2,dy*2,false)
 turn=true;stage.engine.reset();request(true)
}
box.onlostpointercapture=box.onpointerup=box.onpointercancel=()=>{drag=null}
box.addEventListener('wheel',e=>{
 if(!enabled()||view==='valley'||benchmark)return
 e.preventDefault()
 const n=Math.sign(e.deltaY),i=stage.game?.inspect
 if(atGate(view)){
  if(playing)play(false)
  stage.camera.fov=clamp(stage.camera.fov+n*2,15,74);stage.camera.updateProjectionMatrix()
 }else if(i)i.range=clamp(i.range*Math.exp(n*.09),.48,2.7)
 else stage.game.view.zoomBy(n*.18)
 turn=true;stage.engine.reset();request(true)
},{passive:false})
window.addEventListener('keydown',e=>{
 if(dialog.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return
 if(benchmark){if(e.code==='Escape')finishBench(true);return}
 if(e.code==='Space'&&e.target?.tagName==='INPUT')return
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
window.addEventListener('hashchange',()=>{if(benchmark)finishBench(true);choose(hashView())})
document.addEventListener('visibilitychange',()=>{
 keys.clear();last=0
 if(document.hidden){
  if(benchmark)finishBench(true)
  if(enabled())stage.engine.meter.present(0,false)
  scaler.reset()
 }
 request(true)
})
live.addEventListener('webglcontextlost',()=>fail('WebGL context lost'))
sync()
requestAnimationFrame(()=>setTimeout(()=>{
 try{
  const context=live.getContext('webgl2',{antialias:true,alpha:false})
  if(!context)throw Error('WebGL 2 unavailable')
  renderer=new WebGLRenderer({canvas:live,context,antialias:true})
  renderer.info.autoReset=false
  stage=makeStage(renderer);choose(view)
 }catch(err){fail(err)}
},0))
