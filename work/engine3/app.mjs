import './effects.mjs'
import {WebGLRenderer} from 'three'
import {makeStage,shots,atGate} from './stage.mjs'
import {defaults,makeScaler,fitPixels} from './core/index.mjs'
import {cameraAt} from '../engine2/route.mjs'
import {runRecord,count} from './perf/record.mjs'
import {makeRiver} from './river/route.mjs'
import {resetEffects,restoreHostRandom} from './effects.mjs'
restoreHostRandom()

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
let benchmark=null,priorDisplay=-1,polls=0,river=null,tour=null,active=null
let queue=[],reports=[],sequence=0,started=0
const timings=new Map()
const locked=()=>!!(benchmark||tour)
const enabled=()=>!!stage&&!failed,split=()=>mode==='split'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function reveal(){
 const x=Number(range.value)
 $('#old').style.clipPath='inset(0 '+(100-x)+'% 0 0)'
 $('#edge').style.left=x+'%'
}
function sync(){
 const open=playing&&view==='path'&&!locked()
 for(const button of all('[data-live]'))button.disabled=!enabled()
 for(const el of all('[data-view],[data-version],[data-opt],[data-debug],#adaptive,#ev,#pause,#reset,#home,#solo,#sheet,#expand'))
  el.disabled=locked()||(el.hasAttribute('data-live')&&!enabled())
 for(const [attr,value] of [['view',view],['version',mode],['debug',debug]])
  for(const el of all('[data-'+attr+']'))el.setAttribute('aria-pressed',String(el.dataset[attr]===value))
 for(const el of all('[data-opt]'))el.checked=opts[el.dataset.opt]
 $('#ev').value=String(10*opts.ev);$('#num').textContent=opts.ev+' EV'
 $('#solo').setAttribute('aria-pressed',String(open))
 $('#solo').textContent=open?'暂停行走':'进入自由行走'
 $('#bench').textContent=benchmark?'停止对测':'双路线对测'
 $('#bench').disabled=!!tour||!enabled()
 $('#tour').textContent=tour?'停止跟拍':'六秒跟拍'
 $('#tour').disabled=!!benchmark||!enabled()
 $('#download').disabled=!!benchmark||!reports.length
 $('#dismiss').disabled=!!benchmark
 $('#pause').textContent=playing?'暂停':view==='path'?'继续行走':atGate(view)?'播放巡游':'播放环境'
 $('#old').hidden=$('#edge').hidden=$('#rhs').hidden=$('#splitRange').hidden=!split()
 const base='渲染 02'
 $('#lhs').textContent=mode==='B'?({sun:'日照图',ao:'遮蔽图',velocity:'运动矢量'}[debug]||'渲染 03'):base
 $('#title').textContent=notes[view][0]
 $('#note').textContent=failed?'当前显示固定机位实拍，可切换机位、管线或拖动分界线。':notes[view][1]
 box.classList.toggle('drag',split()||enabled()&&view!=='valley')
 $('#hint').textContent=failed?'当前浏览器未能运行实时渲染，已切换至离线图集。':
  benchmark?'双场景各测两版，锁定 1280 × 720。切换窗口会中止测试。':
  tour?'沿浅湾转向，踏入溪流，跑向瀑布。按空格停在当前位置。':
  debug==='sun'?'亮区可见太阳，暗区被静态场景遮挡。':debug==='ao'?'暗区表示近场遮蔽较强。':
  debug==='velocity'?'用 WASD 跑动。灰色背景不参与角色运动图。':
  mode==='A'?base+'画面。更改渲染分项会切到渲染 03。':
  split()?'左侧 02，右侧 03。拖动分界线对照同一位置。':'按 3 分屏。双路线对测会依次回放两代渲染器的山门和洄水滩路线。'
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
 if(enabled()){
  const key=atGate(name)?'山门':'洄水滩',start=performance.now()
  stage.select(name)
  if(!timings.has(key))timings.set(key,{scene:key,createMs:performance.now()-start,firstDrawMs:null})
 }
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
 console.warn('Render II',err);playing=false;failed=true;debug='';benchmark=tour=null;queue=[];$('#report').hidden=true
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
  for(const cell of [row.label,row.calls,row.triangles,ms(row.cpuMs),s.overlap?'—':ms(row.gpuMs)]){
   const td=document.createElement('td');td.textContent=String(cell);tr.append(td)
  }
  tbody.append(tr)
 }
 $('#device').textContent='含反射和阴影的重复绘制。CPU 仅统计渲染提交。'+(s.gpuMs!=null?'GPU 整帧取第 '+s.gpuFrame+' 帧。'+(s.overlap?'分项可能重叠，已隐藏。':s.stageFrame?'分项取第 '+s.stageFrame+' 帧。':''):'无 GPU 读数时保留空值。')+
  (playing&&!locked()&&$('#adaptive').checked?'动态分辨率依据　'+({interval:'实际帧间隔',gpu:'GPU 计时',none:'采样中'})[scaler.source]:'')
}
// Each measured take uses its own warmup. An extra warmup does not
// integrate game time, camera motion, water, or exposure adaptation.
function resetRiver(){
 river=makeRiver(stage.game)
 resetEffects()
 river.reset()
 river.step(0)
}
function showReport(message=''){
 $('#report').hidden=false
 $('#result').textContent=[message,...reports.map(r=>r.text),
  ...[...timings.values()].map(t=>t.scene+'首次挂载 '+t.createMs.toFixed(0)+' ms　首次提交 '+(t.firstDrawMs?.toFixed(0)??'—')+' ms')].filter(Boolean).join('\n\n')
}
function nextTake(){
 active=queue.shift()
 mode=active.version;debug='';choose(active.view)
 stage.size(1280,720,true)
 if(view==='path')resetRiver()
 benchmark=runRecord('渲染 '+(mode==='A'?'02':'03'),1280,720,active.label)
 sequence=-12
 playing=true;last=0;sync();request()
}
function finishBench(abort=false){
 if(!benchmark)return
 if(!abort)reports.push({text:benchmark.result(),data:benchmark.data()})
 if(!abort&&queue.length){nextTake();return}
 queue=[];benchmark=null;playing=false;mode='B';last=0
 choose(view)
 showReport(abort?'已停止。仅保留跑完的路线。':'对测完成　·　每条路线预热 12 帧，统计 180 个间隔。以下均为实测值。')
}
$('#bench').onclick=()=>{
 if(benchmark){finishBench(true);return}
 reports=[]
 queue=[{view:'gate',version:'A',label:'山门往返'},{view:'gate',version:'B',label:'山门往返'},
  {view:'path',version:'B',label:'洄水滩跟拍'},{view:'path',version:'A',label:'洄水滩跟拍'}]
 $('#report').hidden=false;$('#result').textContent='准备场景'
 nextTake()
}
$('#dismiss').onclick=()=>{$('#report').hidden=true}
$('#download').onclick=()=>{
 const out=JSON.stringify({format:'shanhai/03',startup:[...timings.values()],runs:reports.map(r=>r.data)},null,2)
 const url=URL.createObjectURL(new Blob([out],{type:'application/json'}))
 const a=document.createElement('a')
 a.href=url;a.download='Shanhai-Render-III-measurements.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function stopTour(){
 tour=null;last=0;keys.clear()
 if(stage.game)Object.assign(stage.game.simulation.keys,{x:0,y:0,sprint:false})
 play(false)
}
function startTour(){
 if(tour){stopTour();return}
 if(split())mode='B'
 choose('path');debug=''
 stage.size(1280,720,true);resetRiver()
 tour={index:0};playing=true;last=0;sync();request()
}
$('#tour').onclick=startTour
function render(now){
 scheduled=false
 if(!enabled()||document.hidden)return
 try{
  if(tour&&tour.index&&now-started+1<tour.index*1000/30){request();return}
  const engine=stage.engine,meter=engine.meter
  const start=performance.now(),load=timings.get(atGate(view)?'山门':'洄水滩')
  const scale=playing&&!locked()&&$('#adaptive').checked?scaler.scale:1
  const width=box.clientWidth
  const dim=locked()?{width:1280,height:720}:fitPixels(width,width*9/16,{dpr:window.devicePixelRatio||1,maxPixels:playing?1280*720:1600*900,scale})
  const unit=Math.max(14,Math.floor(dim.width/16))
  stage.size(unit*16,unit*9,true)
  const dt=locked()?((benchmark?sequence:tour.index)>0?1/30:0):playing?(last?clamp((now-last)/1000,.001,.06):1/60):0
  last=now
  if(playing){
   if(locked()&&view==='path'){
    const i=benchmark?sequence:tour.index
    if(i>0)river.step(i)
   }else if(!locked())tick(dt)
   if(atGate(view)){
    phase=benchmark?benchmark.phase:(phase+dt/15)%1
    cameraAt(stage.camera,phase)
   }
  }
  let real=initial&&view==='path'?.65:turn?Math.max(.08,dt):dt
  renderer.info.reset();meter.present(now,playing)
  if(split()&&needA){
   engine.set({...defaults,version:'A',debug:''})
   stage.frame(0,real);real=0
   if(engine.stats.samples<8){initial=turn=false;request();return}
   legacy.width=live.width;legacy.height=live.height
   legacy.getContext('2d',{alpha:false}).drawImage(live,0,0)
   needA=false
  }
  engine.set({...((benchmark||mode==='A')?defaults:opts),version:mode==='A'?'A':'B',debug})
  stage.frame(dt,real)
  if(load.firstDrawMs===null)load.firstDrawMs=performance.now()-start
  initial=turn=false;drawn=true
  live.hidden=legacy.hidden=false;$('#still').hidden=$('#oldStill').hidden=true
  const {hdr,samples}=engine.stats
  const refine=(mode==='A'||opts.taa)&&!debug
  const s=meter.snapshot()
  if(playing&&!locked()&&$('#adaptive').checked)scaler.update(s,true)
  if(!playing||now-priorDisplay>240){
   priorDisplay=now;stats(s)
   const state=hdr?'HDR':'RGBA8'
   $('#status').textContent=(benchmark?('对测 '+(4-queue.length)+'/4 · '+benchmark.progress):tour?('跟拍 · '+(tour.index/30).toFixed(1)+' s'):'实时')+' · '+live.width+' × '+live.height+'  ·  '+state+(refine&&!playing?'  ·  '+samples+'/8 帧':'')
  }
  if(benchmark){
   $('#result').textContent='对测 '+(4-queue.length)+' / 4　'+active.label+'　渲染 '+(mode==='A'?'02':'03')+'　'+benchmark.progress+'　1280 × 720'
   sequence++
   if(benchmark.add(now,s)){finishBench();return}
  }
  if(tour){
   if(!tour.index)started=now
   if(tour.index++>=count){stopTour();return}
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
 if(locked()||e.button!==0)return
 const r=box.getBoundingClientRect(),edge=r.left+r.width*Number(range.value)/100
 const divider=split()&&(Math.abs(e.clientX-edge)<38||view==='valley'||!enabled())
 if(!divider&&(!enabled()||view==='valley'))return
 if(!divider&&atGate(view)&&playing)play(false)
 box.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,divider}
 if(divider)slide(e)
}
box.onpointermove=e=>{
 if(!drag||locked())return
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
 if(!enabled()||view==='valley'||locked())return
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
 if(tour){
  if(e.code==='Space'||e.code==='Escape'){e.preventDefault();stopTour()}
  return
 }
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
window.addEventListener('hashchange',()=>{if(benchmark)finishBench(true);if(tour)stopTour();if(location.hash==='#run'&&enabled())startTour();else choose(hashView())})
document.addEventListener('visibilitychange',()=>{
 keys.clear();last=0
 if(document.hidden){
  if(benchmark)finishBench(true)
  if(tour)stopTour()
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
  stage=makeStage(renderer);if(location.hash==='#run')startTour();else choose(view)
 }catch(err){fail(err)}
},0))
