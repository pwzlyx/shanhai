import '../engine3/effects.mjs'
import {WebGLRenderer} from 'three'
import {makeStage,shots,atGate} from './stage.mjs'
import {defaults as baseline,makeScaler,fitPixels} from './layers.mjs'
import {cameraAt} from '../engine2/route.mjs'
import {runRecord,count} from '../engine4/meter/index.mjs'
import {makeRiver} from '../engine3/river/route.mjs'
import {resetEffects,restoreHostRandom} from '../engine3/effects.mjs'
restoreHostRandom()
const defaults={...baseline,detail:true}

const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const live=$('#live'),legacy=$('#legacy'),box=$('#stage'),dialog=$('dialog'),range=$('#cut')
const notes={
 gate:['从庭院走到山门','看门洞的亮度、石阶的反光和灯笼旁的暖光。播放巡游会沿台阶往返，拖动可转头，滚轮调整视野。'],
 grove:['溪畔的石缝与根系','拖动环看，滚轮拉近。分别关掉层岩与草木，观察石缝、叶片和浅水下的投影。'],
 portrait:['发际、眼眶与衣领','拖动环看或拉远镜头。看眼角、鼻翼和眉毛，观察切换细节时轮廓能否保持连贯。'],
 valley:['洄水滩的逆光','保留 V10 的开场镜头，看树荫、瀑布和人物肩头。全景锁定机位。'],
 bank:['林下与背光岩面','拖动转向，滚轮调距离。观察岩层走向、蕨叶和岸线。按 3 并拖动分界线对照。'],
 path:['移动与蒙皮','WASD 移动，Shift 加速，C 慢走，拖动转向。空格暂停后按 3 对照。运动矢量图中，颜色代表移动方向，橙色表示缺少可靠历史。']
}
const hashView=()=>Object.hasOwnProperty.call(shots,location.hash.slice(1))?location.hash.slice(1):'path'
const keys=new Set(),opts={...defaults},scaler=makeScaler({min:.72})
let stage,renderer,view=hashView(),mode='B',debug='',playing=false,failed=false,phase=0
let scheduled=false,needA=true,initial=true,turn=false,last=0,acc=0,drag=null,drawn=false
let benchmark=null,priorDisplay=-1,polls=0,river=null,tour=null,active=null
let queue=[],reports=[],sequence=0,started=0,lastSample=-1
const previousOrder=new Set()
const timings=new Map()
let sweep=false,angle=0,clock=0,hd=false,experiment=''
const locked=()=>!!(benchmark||tour)
const pixels=()=>hd?{width:1920,height:1080}:{width:1280,height:720}
const angleUI=()=>{$('#az').value=Math.round(angle);$('#bearing').textContent=Math.round(angle)+'°'}
function endSweep(){sweep=false;clock=0}
function sunAt(value){
 endSweep();angle=value;opts.liveLight=true
 stage.engine.reset();sync();request(true)
}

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
 for(const el of all('[data-opt]')){
  const key=el.dataset.opt,local=['terrain','botany','skin','hair','detail'].includes(key)
  const selected=benchmark?defaults:opts
  const unavailable=local&&atGate(view)||key==='detail'&&(!selected.skin||mode==='A')
  el.disabled=locked()||!enabled()||unavailable
  el.checked=unavailable?false:mode==='A'?defaults[key]&&!local&&key!=='economy':
   benchmark&&experiment===key?active.version==='B':selected[key]
 }
 $('#scope').textContent=atGate(view)?'山门只对照视图剔除。':'关闭面部分级可恢复 05 的完整脸部。'
 const ev=mode==='A'||benchmark?defaults.ev:opts.ev
 $('#ev').value=String(10*ev);$('#num').textContent=ev+' EV'
 $('#solo').setAttribute('aria-pressed',String(open))
 $('#solo').textContent=open?'暂停行走':'进入自由行走'
 $('#bench').textContent=benchmark?'停止对测':'双路线对测'
 $('#bench').disabled=!!tour||!enabled()
 for(const b of all('#hd,#cycle,#az,#dawn'))b.disabled=locked()||!enabled()
 $('#cost').disabled=$('#faceBench').disabled=locked()||!enabled()
 $('#zoomRow').hidden=view!=='portrait'||!enabled()
 $('#portraitZoom').disabled=locked()||!enabled()
 if(view==='portrait'&&enabled())$('#portraitZoom').value=stage.game.inspect.range
 $('#cycle').setAttribute('aria-pressed',String(sweep))
 $('#cycle').textContent=sweep?'停住日照':'日照推移'
 $('#hd').setAttribute('aria-pressed',String(hd))
 $('#quality').textContent=hd?'对测锁定 1080p':'对测锁定 720p'
 angleUI()
 $('#tour').textContent=tour?'停止跟拍':'六秒跟拍'
 $('#tour').disabled=!!benchmark||!enabled()
 $('#download').disabled=!!benchmark||(!reports.length)
 $('#dismiss').disabled=!!benchmark
 $('#pause').textContent=playing?'暂停':view==='path'?'继续行走':atGate(view)?'播放巡游':'播放环境'
 $('#old').hidden=$('#edge').hidden=$('#rhs').hidden=$('#splitRange').hidden=!split()
 const base='渲染 04',latest=failed?'渲染 05':'渲染 05.1'
 $('#rhs').textContent=$('[data-version="B"]').textContent=latest
 $('#lhs').textContent=mode==='B'?({sun:'日照图',ao:'遮蔽图',velocity:'运动矢量'}[debug]||latest):base
 $('#title').textContent=notes[view][0]
 $('#note').textContent=failed?'当前显示固定机位实拍，可切换机位、管线或拖动分界线。':notes[view][1]
 box.classList.toggle('drag',split()||enabled()&&view!=='valley')
 $('#hint').textContent=failed?'当前显示 04 和 05 的离线实拍图集。面部分级需要 WebGL 2。':
  benchmark?experiment==='detail'?'固定跟拍，按相反顺序复测面部分级。':'双场景各测两版，固定画幅。页面隐藏会中止测试。':
  tour?'沿浅湾转向，踏入溪流，跑向瀑布。按空格停在当前位置。':
  debug==='sun'?'亮区可见太阳，暗区被静态场景遮挡。':debug==='ao'?'暗区表示近场遮蔽较强。':
  debug==='velocity'?'用 WASD 跑动。灰色背景不参与角色运动图。':
  mode==='A'?base+'画面。更改渲染分项会切到渲染 05.1。':
  split()?'左侧 04，右侧 05.1。拖动分界线对照同一位置。':'拖动太阳方位，观察岩面亮暗与树影。按 3 分屏对照。'
 if(benchmark)$('#lhs').textContent=takeName()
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
 endSweep();view=name;playing=false;initial=true;turn=false;acc=0;phase=0;keys.clear();scaler.reset()
 if(debug==='velocity')debug=''
 if(enabled()){
  const key=atGate(name)?'山门':'洄水滩',start=performance.now()
  stage.select(name)
  stage.engine.resetLOD()
  if(!timings.has(key))timings.set(key,{scene:key,createMs:performance.now()-start,firstDrawMs:null})
 }
 sync();request(true)
}
function version(next){
 endSweep();mode=next;debug=''
 if(split()){playing=false;keys.clear();scaler.reset()}
 if(enabled())stage.engine.meter.reset()
 sync();request(true)
}
function play(on){
 if(!enabled())return
 endSweep()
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
 $('#tier').hidden=true;console.warn('Render V.1',err);endSweep();playing=false;failed=true;debug='';benchmark=tour=null;queue=[];$('#report').hidden=true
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
 const st=stage.engine.stats,m=st.mirror
 const parts=[]
 if(st.terrain?.enabled)parts.push('主视图层岩 '+st.terrain.main.triangles.toLocaleString()+' 面')
 if(st.botany?.enabled)parts.push('草木选用 '+st.botany.selectedTriangles.toLocaleString()+' 面')
 const face=st.detail
 $('#tier').hidden=!st.skin?.enabled||!['path','valley','portrait'].includes(view)||split()
 if(!$('#tier').hidden){
  const value=(face.enabled?(face.level?'近景':'远景'):'固定')+' · '+face.triangles.toLocaleString()+' 面'
  $('#tier').textContent='面部 '+value
  parts.push('面部与眼球选用 '+value)
 }
 if(view==='portrait')$('#distance').textContent=(stage.game.inspect.range*.84).toFixed(2)+' m'
 if(st.hair?.enabled&&['path','valley','portrait'].includes(view))parts.push('发束选用 '+st.hair.triangles.toLocaleString()+' 面')
 if(m.enabled&&m.active)parts.push('倒影绘制区 '+(m.coverage*100).toFixed(1)+'%')
 if(m.enabled&&m.mainRemovedTriangles+m.removedTriangles>0)parts.push('主视图与倒影的静态山体少提交 '+(m.mainRemovedTriangles+m.removedTriangles).toLocaleString()+' 面')
 $('#liveData').textContent=parts.join('　·　')||'04 基线　·　保留动态光照、几何分级与物理材质'
 const tbody=$('#details')
 tbody.replaceChildren()
 for(const row of s.passes){
  const tr=document.createElement('tr')
  for(const cell of [row.label,row.calls,row.triangles,ms(row.cpuMs),s.overlap?'—':ms(row.label==='时域重建'?s.isolated.history?.ms:row.label==='全屏成像'?s.isolated.film?.ms:row.gpuMs)]){
   const td=document.createElement('td');td.textContent=String(cell);tr.append(td)
  }
  tbody.append(tr)
 }
 $('#device').textContent='整帧含倒影和阴影的重复绘制，选用的模型可能在画外。CPU 仅统计渲染提交。'+(s.gpuMs!=null?'GPU 整帧取第 '+s.gpuFrame+' 帧。'+(s.overlap?'分项可能重叠，已隐藏。':s.stageFrame?'时域和成像各自独立取样，不能相加。':''):'无 GPU 读数时保留空值。')+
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
const takeName=()=>experiment?'05.1 '+(experiment==='detail'?'面部分级':'剔除')+(active.version==='A'?'关':'开'):'渲染 '+(mode==='A'?'04':'05.1')
let work
function nextTake(){
 active=queue.shift()
 mode=experiment?'B':active.version;debug='';choose(active.view)
 stage.size(pixels().width,pixels().height,true)
 stage.engine.resetLOD()
 if(view==='path')resetRiver()
 benchmark=runRecord(takeName(),pixels().width,pixels().height,active.label)
 work={frames:0,triangles:0,far:0,calls:0}
 sequence=-12;lastSample=-1
 playing=true;last=0;sync();request()
}
function finishBench(abort=false){
 if(!benchmark)return
 if(!abort){
  const workload=experiment==='detail'?'\n有效 '+work.frames+' 帧　远景 '+work.far+' 帧　平均提交 '+Math.round(work.triangles/work.frames)+' 面　绘制 '+(work.calls/work.frames).toFixed(1)+' 次':''
  reports.push({text:benchmark.result()+workload,data:{...benchmark.data(),work,...Object.fromEntries(
  ['geometry','materials','mirror','botany','skin','hair','terrain','detail'].map(key=>[key,structuredClone(stage.stats[key])]))}})
 }
 if(!abort&&queue.length){nextTake();return}
 queue=[];benchmark=null;playing=false;mode='B';last=0
 choose(view)
 showReport(abort?'已停止。仅保留跑完的路线。':'对测完成　·　每条路线预热 12 帧，统计 180 个间隔。以下均为实测值。')
}
function measure(single){
 if(benchmark){finishBench(true);return}
 endSweep();angle=0;experiment=single;reports=[]
 queue=[{view:'gate',version:'A',label:'山门往返'},{view:'gate',version:'B',label:'山门往返'},
  {view:'path',version:'B',label:'洄水滩跟拍'},{view:'path',version:'A',label:'洄水滩跟拍'}]
 if(single==='detail'){
  // Equalize the order within one run. No fixed-geometry scene is needed.
  queue=['A','B','B','A'].map(version=>({view:'path',version,label:'洄水滩跟拍'}))
 }
 // Repeat a measurement at the same resolution in reverse A/B order.
 const key=[hd,single].join('/')
 if(previousOrder.delete(key)){
  queue=[queue[1],queue[0],queue[3],queue[2]]
 }else previousOrder.add(key)
 $('#report').hidden=false;$('#result').textContent='准备场景'
 nextTake()
}
$('#dismiss').onclick=()=>{$('#report').hidden=true}
$('#download').onclick=()=>{
 const out=JSON.stringify({format:'shanhai/05.1',startup:[...timings.values()],experiment,runs:reports.map(r=>r.data)},null,2)
 const url=URL.createObjectURL(new Blob([out],{type:'application/json'}))
 const a=document.createElement('a')
 a.href=url;a.download='Shanhai-Render-V-Detail-measurements.json';a.click()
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
 angle=0;choose('path');debug=''
 stage.size(1280,720,true);stage.engine.resetLOD();resetRiver()
 tour={index:0};playing=true;last=0;sync();request()
}
$('#tour').onclick=startTour
$('#az').oninput=e=>sunAt(Number(e.target.value))
$('#dawn').onclick=()=>sunAt(0)
$('#cycle').onclick=()=>{
 if(sweep){endSweep();stage.engine.reset();last=0}
 else{
  opts.liveLight=true;mode='B'
  clock=Math.asin(clamp(angle/110,-1,1))/.43;sweep=true;last=0
 }
 sync();request(true)
}
$('#hd').onclick=()=>{hd=!hd;sync()}
$('#bench').onclick=()=>measure('')
$('#cost').onclick=()=>measure('economy')
$('#faceBench').onclick=()=>measure('detail')
$('#portraitZoom').oninput=e=>{
 if(view!=='portrait'||locked()||!enabled())return
 stage.game.inspect.range=Number(e.target.value)
 turn=true;stage.engine.reset();request(true)
}
function render(now){
 scheduled=false
 if(!enabled()||document.hidden)return
 try{
  if(benchmark){
   if(!Number.isFinite(now)||now<=lastSample){request();return}
   lastSample=now
  }
  if(tour&&tour.index&&now-started+1<tour.index*1000/30){request();return}
  const engine=stage.engine,meter=engine.meter
  const start=performance.now(),load=timings.get(atGate(view)?'山门':'洄水滩')
  const scale=playing&&!locked()&&$('#adaptive').checked?scaler.scale:1
  const width=box.clientWidth
  const dim=benchmark?pixels():tour?{width:1280,height:720}:fitPixels(width,width*9/16,{dpr:window.devicePixelRatio||1,maxPixels:playing?1280*720:1600*900,scale})
  const unit=Math.max(14,Math.floor(dim.width/16))
  stage.size(unit*16,unit*9,true)
  // Fractional desktop scaling may truncate a logical pixel in the old view.
  if(locked()&&(live.width!==dim.width||live.height!==dim.height)){
   renderer.setDrawingBufferSize(dim.width,dim.height,1)
   engine.resize(true)
  }
  if(locked()&&(live.width!==dim.width||live.height!==dim.height)){
   if(tour)stopTour()
   if(benchmark)finishBench(true)
   showReport('当前设备无法锁定测试画幅，已停止。')
   return
  }
  const dt=locked()?((benchmark?sequence:tour.index)>0?1/30:0):playing?(last?clamp((now-last)/1000,.001,.06):1/60):0
  if(sweep){
   clock+=last?clamp((now-last)/1000,0,.06):0
   angle=110*Math.sin(clock*.43)
   angleUI()
  }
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
  renderer.info.reset();meter.present(now,playing||sweep)
  if(split()&&needA){
   engine.set({...defaults,version:'A',debug:''})
   engine.rotateSun(angle)
   stage.frame(0,real);real=0
   if(engine.stats.samples<8){initial=turn=false;request();return}
   legacy.width=live.width;legacy.height=live.height
   legacy.getContext('2d',{alpha:false}).drawImage(live,0,0)
   meter.reset();needA=false
  }
  engine.set({...((benchmark||mode==='A')?defaults:opts),version:mode==='A'?'A':'B',debug,
   ...(benchmark&&experiment?{[experiment]:active.version==='B'}:{})})
  engine.rotateSun(engine.config.liveLight?angle:0)
  stage.frame(sweep&&!playing?1/60:dt,real)
  if(load.firstDrawMs===null){load.firstDrawMs=performance.now()-start;load.stages={...engine.stats.buildMs}}
  initial=turn=false;drawn=true
  live.hidden=legacy.hidden=false;$('#still').hidden=$('#oldStill').hidden=true
  const {hdr,samples}=engine.stats
  const refine=(mode==='A'||opts.taa)&&!debug
  const s=meter.snapshot()
  if(playing&&!locked()&&$('#adaptive').checked)scaler.update(s,true)
  if((!playing&&!sweep)||now-priorDisplay>240){
   priorDisplay=now;stats(s)
   const state=hdr?'HDR':'RGBA8'
   $('#status').textContent=(benchmark?('对测 '+(4-queue.length)+'/4 · '+benchmark.progress):tour?('跟拍 · '+(tour.index/30).toFixed(1)+' s'):'实时')+' · '+live.width+' × '+live.height+'  ·  '+state+(refine&&!playing?'  ·  '+samples+'/8 帧':'')
  }
  if(benchmark){
   $('#result').textContent='对测 '+(4-queue.length)+' / 4　'+active.label+'　'+takeName()+'　'+benchmark.progress+'　'+dim.width+' × '+dim.height
   if(sequence>0){
    work.frames++
    work.triangles+=s.triangles;work.calls+=s.calls
    if(stage.stats.detail?.level===0)work.far++
   }
   sequence++
   if(benchmark.add(now,s)){finishBench();return}
  }
  if(tour){
   if(!tour.index)started=now
   if(tour.index++>=count){stopTour();return}
  }
  if(playing||sweep||refine&&samples<8){request();return}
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
 stage.engine.meter.reset()
 opts[el.dataset.opt]=el.checked
 if(el.dataset.opt==='skin')sync()
 if(mode==='A'||debug)version('B')
 else request()
}
for(const b of all('[data-debug]'))b.onclick=()=>{
 stage?.engine?.meter.reset()
 const key=b.dataset.debug
 if(key==='velocity'){
  if(view!=='path')choose('path')
  mode='B';debug=key;play(true);box.focus({preventScroll:true});return
 }
 debug=key;mode='B';sync();request()
}
$('#ev').oninput=e=>{
 stage.engine.meter.reset()
 opts.ev=Number(e.target.value)/10
 $('#num').textContent=opts.ev+' EV'
 if(mode==='A'||debug)version('B')
 else request()
}
$('#adaptive').onchange=()=>{scaler.reset();request()}
$('#reset').onclick=()=>{angle=0;Object.assign(opts,defaults);$('#adaptive').checked=true;scaler.reset();version('B')}
$('#home').onclick=()=>{range.value=50;angle=0;choose(view)}
$('#solo').onclick=()=>playing&&view==='path'?play(false):walk()
$('#pause').onclick=()=>play(!playing)
$('#sheet').onclick=()=>{if(playing||sweep)play(false);$('dialog img').src=gallery.pair;dialog.showModal()}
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
 }else if(i){
  i.range=clamp(i.range*Math.exp(n*.09),.48,view==='portrait'?6.4:2.7)
  if(view==='portrait')$('#portraitZoom').value=i.range
 }
 else stage.game.view.zoomBy(n*.18)
 turn=true;stage.engine.reset();request(true)
},{passive:false})
window.addEventListener('keydown',e=>{
 if(dialog.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return
 if(sweep&&e.code==='Space'){e.preventDefault();play(false);return}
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
window.addEventListener('hashchange',()=>{if(benchmark)finishBench(true);if(tour)stopTour();if(location.hash==='#run'&&enabled())startTour();else {choose(hashView());if(location.hash==='#sun'&&enabled())$('#cycle').onclick()}})
document.addEventListener('visibilitychange',()=>{
 keys.clear();last=0
 if(document.hidden){
  endSweep()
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
  const context=live.getContext('webgl2',{antialias:false,alpha:false})
  if(!context)throw Error('WebGL 2 unavailable')
  renderer=new WebGLRenderer({canvas:live,context,antialias:false})
  renderer.info.autoReset=false
  stage=makeStage(renderer);if(location.hash==='#run')startTour();else {choose(view);if(location.hash==='#sun')$('#cycle').onclick()}
 }catch(err){fail(err)}
},0))
