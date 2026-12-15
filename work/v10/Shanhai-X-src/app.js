import {makeFrameMeter} from './frame-meter.js'
import {SoloPractice,posture} from './sessions.js'
import {createPractice} from './practice.js'
import {Presentation} from './pose-clock.js'
import * as T from 'three'
import {Duel,clamp,angle,watch} from './duel.js'
import {makeView} from './view.js'
import {makeSound} from './sound.js'
const $=id=>document.getElementById(id),show=(id,v)=>$(id).hidden=!v,txt=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s}
const {min,max,round,floor,random,sin,cos}=Math,bar=(id,v)=>$(id).style.transform='scaleX('+clamp(v)+')'
function format(sec){return [floor(sec/60),floor(sec%60)].map(a=>String(a).padStart(2,'0')).join(':')}
const canvas=$('world'),renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
const view=makeView(renderer),sfx=makeSound(),fx=view.fx
let d=new Duel(),mode='title',demo=false,muted=false,hard=false,high=true,freeze=0,slow=0,sinceEnd=0,notice=0,last=0,acc=0,avg=0,skip=0,frames=0
const floats=[],keys=new Set(),joy={id:-1,x:0,y:0},v=new T.Vector3()
let locked=false,details=false,lastFoot=0,lastPaw=0,hasPad=false,tracked=null,prevButtons=[],isMouse=false
const sampler=new Presentation(),meter=makeFrameMeter($('frameMeter'))
let rehearsal,solo=false,boneOverlay=false,slowStudy=false
const angles=['自由视角','侧面跟拍','正面跟拍','背后跟拍']
const practice=createPractice({canvas,rules:view.hero.weapon.rules,emit(name,v){
 if(name==='swing')sound(v===2?'heavy':'swing')
 if(name==='charging')sound(v===1?'charge':'stage',.63)
 if(name==='roll')sound('dodge')
 if(name==='brace')sound('brace')
},focus:()=>canvas.focus({preventScroll:true}),exit(){practice.close();rehearsal=null;fresh(true)}})
function rehearse(){
 if(mode!=='title'||inspection||practice.active)return
 releaseInput();show('intro',false);show('study',false);show('practice',false)
 sfx.start();practice.open()
}
$('practice').onclick=rehearse
const viewCount=document.querySelectorAll('#observatory nav button').length
let inspection=null,drag=null
function examine(index){
 if(mode!=='title')return
 drag=null
 inspection=index<0?null:{index:index%viewCount,x:0,y:0,range:1}
 show('observatory',!!inspection);show('intro',!inspection);show('study',!inspection);show('practice',!inspection)
 for(let j=0;j<viewCount;j++)$('view'+j).setAttribute('aria-pressed',String(j===inspection?.index))
 canvas.focus({preventScroll:true})
}
function quality(){
 meter.reset();high=!high;resize();skip=1e8
 if(mode==='fight')toast(high?'高画质':'流畅画质')
}
$('study').onclick=()=>examine(0);$('unfold').onclick=()=>examine(-1);$('quality').onclick=quality
for(let j=0;j<viewCount;j++)$('view'+j).onclick=()=>examine(j)
canvas.addEventListener('pointerdown',e=>{
 if(!inspection||e.button!==0)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY}
 try{canvas.setPointerCapture(e.pointerId)}catch{}
})
canvas.addEventListener('pointermove',e=>{
 if(!inspection||e.pointerId!==drag?.id)return
 inspection.x-=(e.clientX-drag.x)*.007
 inspection.y=clamp(inspection.y+(e.clientY-drag.y)*.005,-.37,.84)
 drag.x=e.clientX;drag.y=e.clientY
})
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(e.pointerId===drag?.id)drag=null})
function resize(){
 txt('quality',high?'高画质':'流畅画质')
 view.resize(innerWidth,innerHeight,high)
 const film=$('film'),n=film.width=Math.round(innerWidth*.69),h=film.height=Math.round(innerHeight*.69),c=film.getContext('2d')
 const p=c.createImageData(n,h)
 for(let i=0;i<p.data.length;i+=4){p.data[i]=p.data[i+1]=p.data[i+2]=random()*255;p.data[i+3]=255}
 c.putImageData(p,0,0)
 if(mode==='pause'||mode==='result')view.draw(0,0,sampler.read(d,acc*120,freeze>0),false,null,boneOverlay,solo)
}
window.addEventListener('resize',resize);resize()
function toast(msg,duration=1.1){
 txt('notice',msg);notice=duration;$('notice').style.opacity='1'
}
function pop(x,y,z,label,sub='',big=false,color=''){
 const el=document.createElement('div')
 el.className='floater'+(big?' big':'')
 el.innerHTML=(sub?'<small>'+sub+'</small>':'')+label
 if(color)el.style.color=color;$('float').appendChild(el)
 floats.push({x,y,z,el,t:0})
}
function sound(name,level){sfx.play(name,level)}
function kick(duration,strong,weak){
 const actuator=tracked?.vibrationActuator
 if(actuator?.playEffect)try{actuator.playEffect('dual-rumble',{duration,strongMagnitude:strong,weakMagnitude:weak,startDelay:0})?.catch?.(()=>{})}catch{}
}
function onEvent(e,o){
 const {p,b}=d
 switch(e){
  case 'charging':sound(o===1?'charge':'stage',o===3?1.13:.68);if(o===3)kick(54,.24,.16);break
  case 'swing':sound(o===2?'heavy':'swing');break
  case 'strike':{
   sound(o.heavy?'crit':'hit');view.impact(o.full?.139:o.heavy?.089:.046)
   freeze=o.full?(o.chain===2?.086:.069):o.heavy?.049:.029
   kick(o.full?177:92,o.full?.75:.37,.36)
   fx.strike(o)
   pop(o.x+.19,o.y+.49,o.z,o.dmg,o.head?'角侧':o.part==='leg'?'腿':'',o.heavy)
   break}
  case 'miss':{
   sound('miss');const x=p.x+sin(p.a)*2.49,z=p.z+cos(p.a)*2.49
   if(p.combo!==1){fx.splash({x,z},1.04);view.impact(.04)}
   break}
  case 'wound':view.impact(.23);sound('hurt');kick(150,.57,.32);break
  case 'jump':sound('step',.42);break
  case 'land':sound(fx.wet(p.x,p.z)?'waterstep':'step',.95);fx.footstep(p,1.38);view.impact(.018);break
  case 'roll':sound('dodge');fx.splash(p,.72);break
  case 'perfect':sound('perfect');slow=.114;toast('踏影反击',.77);break
  case 'sheathe':sound('sheathe');break
  case 'guardbreak':sound('guardbreak');toast('力竭',.7);break
  case 'block':case 'parry':case 'brace':{
   sound(e);const contact=e!=='brace'
   if(contact){
    view.impact(.104);freeze=e==='parry'?.062:.032;kick(125,.46,.36)
    fx.spray(p.x+sin(p.a)*.73,1.29,p.z+cos(p.a)*.73,27,0xffc14a,5.52,10,.42,.02,true)
   }
   if(e==='parry')toast('架势未散',.68)
   break}
  case 'tired':toast('体力不足',.65);break
  case 'empty':toast('回春露已用尽',.8);break
  case 'healthy':toast('气血已满',.7);break
  case 'drink':sound('heal');pop(p.x,1.73,p.z,'+'+o,'',false,'#d1e6a5');break
  case 'warn':sound('telegraph',.78);break
  case 'action':sound(o==='leap'?'roar':o==='dash'?'splash':'swing');break
  case 'slam':{
   sound('slam',o==='claw'?.62:1);view.impact(.135*clamp(1.5-d.dist/10))
   const r=o==='burst'?4.7:o==='leap'?2.5:1.5
   for(let i=0;i<9;i++){
    let x=b.x+cos(i*.7)*r,z=b.z+sin(i*.7)*r
    fx.splash({x,z},.94)
   }
   break}
  case 'horn':sound('horn');toast('狰角已断',1.88);fx.spray(o.x,o.y,o.z,28,0xc19156,5,14,.78,.065);break
  case 'break':sound('stun');if(notice<1.5)toast('倒地',.8);fx.splash(b,1.77);break
  case 'rage':sound('roar');sfx.music('rage');view.impact(.103);break
  case 'end':sinceEnd=0;sfx.music('quiet');slow=.5;notice=0;break
 }
}
function hud(dt){
 const {p,b}=d
 txt('clock',format(d.clock));txt('hpnum',p.hp+' / 100')
 bar('hp',p.hp/100);bar('sp',p.sp/100);bar('bhp',b.hp);bar('bpoise',b.stagger/100)
 txt('stock',String(p.flasks));txt('bossname',b.rage?'狰 · 怒':'狰')
 txt('bstate',b.broken?'断角':'')
 show('boss',!solo&&details)
 txt('posture',posture(p))
 txt('focus',solo?(boneOverlay?'关闭骨架':'骨架'):locked?'锁定':'自由')
 const side=angle(Math.atan2(b.x-p.x,p.z-b.z)-view.yaw)
 v.set(b.x,b.y+1.93,b.z).project(view.camera)
 const off=v.z>1||Math.abs(v.x)>.9||Math.abs(v.y)>.88
 show('offscreen',!solo&&off&&!d.result)
 if(off){
   $('offscreen').style.left=(50+42*sin(side))+'%'
   $('offscreen').style.top=(50-32*cos(side))+'%'
   $('offscreen').style.transform='translate(-50%,-50%) rotate('+side+'rad)'
 }
 $('hints').style.opacity=solo?.85:d.clock>9?.27:.95
 if(view.hero.footfall!==lastFoot){lastFoot=view.hero.footfall;sound(fx.dampStep?'waterstep':'step',p.sprinting?.8:.56)}
 if(!solo&&view.beast.feet?.some(o=>o.landed)&&d.clock-lastPaw>.11){
  lastPaw=d.clock;sound('splash',clamp(1-d.dist/22)*.54)
 }
 $('hit').style.opacity=String(max(p.flash,p.hp<30?.12+.08*sin(d.clock*5):0))
 show('charging',p.state==='charge'&&p.charge>.16)
 if(p.state==='charge'){
  txt('chargeText',p.charge>=1?(p.chain===2?'断岳':'满势'):p.stage>=2?'二重':'一重')
  bar('power',p.charge);$('power').style.background=p.charge>=1?'#ffe08c':'#d6cab5'
 }
 notice-=dt;if(notice<=0)$('notice').style.opacity='0'
 for(let i=floats.length-1;i>=0;i--){
  let q=floats[i];q.t+=dt
  if(q.t>1){q.el.remove();floats.splice(i,1);continue}
  v.set(q.x,q.y,q.z).project(view.camera)
  q.el.style.opacity=String(v.z>1?0:clamp((1-q.t)*3.6))
  q.el.style.transform='translate('+round((v.x+1)*innerWidth/2)+'px,'+round((1-v.y)*innerHeight/2-q.t*innerHeight*.115)+'px) translate(-50%,-50%) scale('+(1+.23*Math.exp(-q.t*11))+')'
 }
}
function record(t){
 try {
  const key='shan-hai-zheng-v2-'+hard
  const old=Number(localStorage.getItem(key))||0
  if(t&&(!old||t<old)){localStorage.setItem(key,t);return true}
  if(!t)txt('best',old?'最佳狩猎　'+format(old)+' · '+String(floor(old%1*100)).padStart(2,'0'):'')
 }catch{}
 return false
}
function releaseInput(){
 keys.clear();d.clearInput()
 joy.x=joy.y=0;joy.id=-1;$('knob').style.transform=''
}
function fresh(title=false,auto=false,training=false){
 document.body.classList.remove('panorama','frameStudy')
 solo=!!training&&!title&&!auto;boneOverlay=slowStudy=false
 inspection=drag=null;show('observatory',false);show('study',title);show('practice',title);sampler.reset()
 releaseInput();demo=auto;mode=title?'title':'fight'
 d=solo?new SoloPractice(onEvent,view.hero.weapon.rules):new Duel(onEvent,hard,view.hero.weapon.rules)
 view.reset();lastFoot=lastPaw=0;locked=!solo&&!!(auto||window.matchMedia?.('(pointer: coarse)').matches);acc=freeze=slow=sinceEnd=0
 $('hints').classList.toggle('training',solo)
 syncCameraPanel()
 txt('focusKey',solo?'B':'Tab');show('soloBanner',solo);show('flask',!solo)
 show('medicine',!solo);show('boss',false);show('offscreen',false);show('charging',false)
 txt('retry',solo?'重新练习':'重新挑战');txt('fallback','')
 $('float').replaceChildren();floats.length=0
 show('intro',title);show('fight',!title);show('pause',!title);show('clock',!title)
 show('take',demo);show('hints',!demo);show('mobile',!demo)
 show('modal',false);show('tools',true)
 if(title){releaseCamera();record()}
 else toast(solo?'自由练习':demo?'观战演示':hard?'险境　·　章莪山':'章莪山　·　狩猎狰',1.86)
 sfx.music(title?'intro':'fight')
 if(!title){sfx.start();sound('ui');if(!demo)captureCamera()}
 canvas.focus({preventScroll:true})
}
function dialog(type){
 document.body.classList.remove('panorama','frameStudy')
 releaseInput();mode=type;releaseCamera();const guide=type==='guide',pause=type==='pause',win=d.result==='win'
 show('modal',true);show('pause',false);show('guide',guide||pause);show('report',!guide&&!pause)
 show('cameraPanel',pause&&!demo);syncCameraPanel()
 show('retry',pause&&!demo);show('home',!guide)
 txt('caption',guide?'狩猎手札':pause?'暂歇':win?'狩猎功成':'铩羽而归')
 txt('primary',guide?'返回山门':pause?(solo?'继续练习':'继续狩猎'):demo?'亲自挑战':'再战一场')
 txt('eyebrow',(solo?'自由练习':demo?'观战演示':hard?'险境':'初猎')+'　 / 　章莪之山')
 if(!guide&&!pause){
  const {stats:s}=d,newBest=win&&!demo&&record(d.clock)
  sound(win?'win':'lose')
  $('report').innerHTML='<div class="stats">'+[[format(d.clock),'用时'],[s.peak,'最高伤害'],[s.parries,'精准格挡'],[s.breaks,'破势']].map(q=>'<span><b>'+q[0]+'</b>'+q[1]+'</span>').join('')+'</div><p>'+(demo?'演示结束。试试自己手里的断岳。':newBest?'山门留名，刷新本地最快狩猎纪录。':win?'狰伏于山，五尾渐息。':'观察前爪与肩背的动作。蓄力中按 K 可用肩撞抵住来袭。')+'</p>'
 }else if(pause)sfx.music('pause')
}
function toggleStill(){
 if(mode!=='pause'||demo)return
 document.body.classList.toggle('frameStudy')
}
$('frameMenu').onclick=$('frameSelect').onclick=toggleStill
function resume(){
 document.body.classList.remove('frameStudy')
 if(mode==='pause'){mode='fight';show('modal',false);show('pause',true);sfx.music(d.b.rage?'rage':'fight');canvas.focus();if(!demo)captureCamera();last=0}
 else if(mode==='guide'){mode='title';show('modal',false);canvas.focus()}
 else if(mode==='result')fresh()
}
function pause(){if(mode==='fight'&&!d.result)dialog('pause');else if(mode==='pause'||mode==='guide')resume()}
function toggleAudio(){muted=!muted;sfx.mute(muted);if(!muted)sfx.start();$('sound').classList.toggle('off',muted);$('sound').title=muted?'开启声音 (M)':'静音 (M)'}
function toggleScreen(){
 try{
 if(document.fullscreenElement||document.webkitFullscreenElement)(document.exitFullscreen||document.webkitExitFullscreen).call(document)?.catch?.(()=>{})
 else (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement)?.catch?.(()=>{})
 }catch{}
}
$('start').onclick=()=>fresh()
$('training').onclick=()=>fresh(false,false,true)
$('demo').onclick=()=>fresh(false,true)
$('take').onclick=()=>fresh()
$('help').onclick=()=>{sfx.start();sound('ui');dialog('guide')}
$('difficulty').onclick=()=>{hard=!hard;txt('difficulty',hard?'‹　险境　›':'‹　初猎　›');record();sfx.start();sound('ui')}
$('pause').onclick=pause;$('primary').onclick=resume
$('retry').onclick=()=>fresh(false,false,solo);$('home').onclick=()=>fresh(true)
$('sound').onclick=toggleAudio;$('screen').onclick=toggleScreen
function captureCamera(){
 if(!canvas.requestPointerLock||window.matchMedia?.('(pointer: coarse)').matches||document.pointerLockElement===canvas||hasPad)return
 try{canvas.requestPointerLock()?.catch?.(()=>{})}catch{}
}
function releaseCamera(){
 if(document.pointerLockElement===canvas)document.exitPointerLock?.()
}
document.addEventListener('pointerlockchange',()=>{
 const active=document.pointerLockElement===canvas
 if(isMouse&&!active&&mode==='fight'&&!d.result&&!demo)pause()
 isMouse=active
})
function focus(){
 if(mode!=='fight'||demo||d.result)return
 if(solo)return
 locked=!locked
 toast(locked?'锁定狰':'自由视角',.57)
}
function syncCameraPanel(){
 const fitted=view.hero.outfit==='training',garment=fitted?'练功服':'战甲'
 txt('garment',garment)
 $('outfit').title='换上'+(fitted?'战甲':'练功服')+' (G)'
 $('outfit').setAttribute('aria-label',$('outfit').title)
 txt('outfitSelect','衣着 · '+garment)
 const index=solo?view.lens.studyIndex:0
 show('soloSelect',solo)
 txt('soloBanner',(index?angles[index]:'自由练习')+(slowStudy?'　0.4×':''))
 txt('studySelect','跟拍 · '+['关','侧面','正面','背后'][index])
 txt('studySpeed',slowStudy?'慢放 0.4×':'常速 1×')
 txt('studyHint',index?angles[index]:'跟拍')
 txt('speedHint',slowStudy?'恢复常速':'慢放')
 txt('shotName',index?'自由镜头':view.lens.preset+'镜头')
 txt('shotSelect','镜头 · '+view.lens.preset)
 txt('cameraShake','震动 · '+(view.lens.feedback?'开':'关'))
 $('cameraShake').setAttribute('aria-pressed',String(view.lens.feedback))
}
function changeClay(){
 if(mode==='guide'||mode==='result')return
 view.setClay(!view.clay)
 $('clay').setAttribute('aria-pressed',String(view.clay))
 txt('clayLabel',view.clay?'灰模中':'灰模')
 txt('claySelect',view.clay?'恢复材质':'看灰模')
 if(mode==='pause')view.draw(0,0,sampler.read(d,acc*120,freeze>0),false,null,boneOverlay,solo)
 else if(mode==='fight')toast(view.clay?'灰模 · 隐去长毛与花纹':'恢复材质',.75)
}
$('clay').onclick=$('claySelect').onclick=changeClay
function changeOutfit(){
 if(mode==='guide'||mode==='result')return
 view.hero.setOutfit(view.hero.outfit==='training'?'armor':'training')
 syncCameraPanel()
 if(mode==='pause')view.draw(0,0,sampler.read(d,acc*120,freeze>0),false,null,boneOverlay,solo)
 else if(mode==='fight')toast('衣着 · '+$('garment').textContent,.72)
}
function study(k){
 if(!solo||(mode!=='fight'&&mode!=='pause'))return
 if(k==='KeyO')view.lens.study((view.lens.studyIndex+1)%angles.length)
 else slowStudy=!slowStudy
 syncCameraPanel()
}
$('outfit').onclick=$('outfitSelect').onclick=changeOutfit
$('studySelect').onclick=()=>study('KeyO')
$('studySpeed').onclick=()=>study('Digit1')
function adjustCamera(k){
 if(demo||d.result||(mode!=='fight'&&mode!=='pause'))return
 let note
 const following=solo&&view.lens.studyIndex>0
 if(following&&(k==='KeyV'||k==='KeyZ'))view.lens.study(0)
 if(k==='KeyV')note='镜头 · '+(following?view.lens.preset:view.lens.cycle())
 if(k==='KeyN'){
  view.lens.setFeedback(!view.lens.feedback)
  note=view.lens.feedback?'镜头震动已打开':'镜头震动已关闭'
 }
 if(k==='KeyZ'){
  view.lens.recenter(d.p,locked)
  note=locked?'恢复锁定距离与俯角':'镜头回正'
 }
 syncCameraPanel()
 if(mode==='fight')toast(note,.78)
}
$('shotSelect').onclick=()=>adjustCamera('KeyV')
$('centerShot').onclick=()=>adjustCamera('KeyZ')
$('cameraShake').onclick=()=>adjustCamera('KeyN')
function act(k){
 if(mode!=='fight'||demo||d.result)return
 d.press(k)
}
const moves=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
window.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey)return
 const k=e.code
 if(k==='Digit0'||k==='Numpad0'){e.preventDefault();if(!e.repeat)changeClay();return}
 if(k==='KeyG'){e.preventDefault();if(!e.repeat)changeOutfit();return}
 if(solo&&(k==='KeyO'||k==='Digit1')){e.preventDefault();if(!e.repeat)study(k);return}
 if(k==='KeyU'&&mode==='pause'){e.preventDefault();if(!e.repeat)toggleStill();return}
 if(k==='KeyU'&&mode==='fight'&&!demo&&!d.result){e.preventDefault();if(!e.repeat)document.body.classList.toggle('panorama');return}
 if(k==='KeyI'){e.preventDefault();if(!e.repeat)meter.toggle();return}
 if(practice.active){
  if(e.repeat||practice.key(k)){e.preventDefault();return}
  if(!['KeyF','KeyM','KeyQ'].includes(k))return
 }
 if(mode==='title'&&!inspection&&k==='KeyT'){if(!e.repeat)fresh(false,false,true);e.preventDefault();return}
 if(mode==='title'&&k==='KeyY'){if(!e.repeat)rehearse();e.preventDefault();return}
 if(mode==='title'&&k==='KeyC'){if(!e.repeat)examine(inspection?-1:0);e.preventDefault();return}
 if(inspection&&['Escape','ArrowLeft','ArrowRight'].includes(k)){
  e.preventDefault();if(!e.repeat)examine(k==='Escape'?-1:(inspection.index+(k==='ArrowRight'?1:viewCount-1))%viewCount);return
 }
 if(k==='Tab'&&mode!=='fight')return
 if([...moves,'KeyX','KeyC','KeyB','KeyV','KeyZ','KeyN','Tab','KeyR','KeyK','KeyL','KeyH','ShiftLeft','ShiftRight','KeyJ','KeyE','KeyF','KeyP','KeyM','KeyQ','Space','Escape','Enter'].includes(k)){
  if((k==='Space'||k==='Enter')&&e.target?.tagName==='BUTTON'&&mode!=='fight')return
  e.preventDefault()
 }else return
 if(e.repeat)return
 keys.add(k)
 if(k==='KeyP'||k==='Escape'){if(k==='Escape'&&isMouse&&mode==='fight')return;pause()}
 else if(k==='KeyX')act('jump')
 else if(k==='KeyB'&&solo&&mode==='fight')boneOverlay=!boneOverlay
 else if(k==='KeyV'||k==='KeyZ'||k==='KeyN')adjustCamera(k)
 else if(k==='Tab')focus()
 else if(k==='KeyH'){details=!details;if(mode==='fight')toast(details?'显示异兽体力':'隐藏异兽体力',.61)}
 else if(k==='KeyK')act('guard')
 else if(k==='KeyL')act('sweep')
 else if(k==='KeyR')act('sheathe')
 else if(k==='KeyM')toggleAudio()
 else if(k==='KeyF')toggleScreen()
 else if(k==='KeyQ')quality()
 else if(k==='Enter'){if(mode==='title'||demo&&mode==='fight')fresh();else resume()}
 else if(k==='Space')act('roll')
 else if(k==='KeyJ')act('attack')
 else if(k==='KeyE')act('heal')
})
window.addEventListener('keyup',e=>{keys.delete(e.code);if(!demo&&e.code==='KeyJ')d.release();if(!demo&&e.code==='KeyK')d.releaseGuard()})
function bindButton(el,action){
 let id=null
 el.addEventListener('pointerdown',e=>{
  if(e.button!==0||id!==null)return
  e.preventDefault();id=e.pointerId;try{el.setPointerCapture?.(id)}catch{}act(action)
 })
 function up(e){if(e.pointerId!==id)return;id=null;if(action==='attack'&&!demo)d.release();if(action==='guard'&&!demo)d.releaseGuard()}
 for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,up)
}
canvas.addEventListener('mousedown',e=>{
 if(mode!=='fight'||demo||d.result)return
 e.preventDefault()
 if(e.button===0)act(e.ctrlKey?'sweep':'attack')
 if(e.button===1)focus()
 if(e.button===2)act('sweep')
})
window.addEventListener('mouseup',e=>{if(!demo&&e.button===0)d.release()})
window.addEventListener('mousemove',e=>{
 if(demo||mode!=='fight'||d.result)return
 if(isMouse||e.target===canvas)view.look(clamp(e.movementX||0,-210,210),clamp(e.movementY||0,-170,170),locked)
})
canvas.addEventListener('wheel',e=>{
 if(inspection){
  e.preventDefault();inspection.range=clamp(inspection.range*Math.exp(e.deltaY*.0013),.48,1.74);return
 }
 if(mode!=='fight'||demo)return
 e.preventDefault();view.zoomBy(clamp(e.deltaY*.005,-.31,.31))
},{passive:false})
bindButton($('leap'),'jump');bindButton($('block'),'guard');bindButton($('cut'),'sweep');bindButton($('attack'),'attack');bindButton($('dodge'),'roll');bindButton($('medicine'),'heal')
canvas.oncontextmenu=e=>e.preventDefault()
const pad=$('pad')
function joystick(e){
 if(e.pointerId!==joy.id)return
 const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
 const scale=r.width*.36/max(r.width*.36,Math.hypot(x,y))
 joy.x=x*scale/(r.width*.36);joy.y=-y*scale/(r.width*.36)
 $('knob').style.transform='translate('+x*scale+'px,'+y*scale+'px)'
}
pad.onpointerdown=e=>{joy.id=e.pointerId;pad.setPointerCapture(e.pointerId);joystick(e)}
pad.onpointermove=joystick
pad.onlostpointercapture=pad.onpointerup=pad.onpointercancel=e=>{if(joy.id===e.pointerId){joy.id=-1;joy.x=joy.y=0;$('knob').style.transform=''}}
function lost(){if(mode==='fight'&&!d.result)pause();releaseInput()}
window.addEventListener('blur',lost)
document.addEventListener('visibilitychange',()=>{if(document.hidden)lost();meter.reset();last=0})
function down(a,b){return +(keys.has(a)||keys.has(b))}
const deadZone=n=>Math.sign(n||0)*clamp((Math.abs(n||0)-.16)/.84)
let gpX=0,gpY=0,gpSprint=false
function gamepad(dt){
 let gp
 try{gp=Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.mapping==='standard')}catch{}
 if(!gp){if(tracked){d.release();d.releaseGuard();gpX=gpY=0;gpSprint=false;prevButtons=[];tracked=null;hasPad=false}return}
 const btn=gp.buttons.map(b=>b.pressed||b.value>.48)
 tracked=gp;hasPad=true
 const tap=i=>btn[i]&&!prevButtons[i],release=i=>!btn[i]&&prevButtons[i]
 if(inspection&&(tap(1)||tap(4)||tap(5)))examine(tap(1)?-1:(inspection.index+(tap(5)?1:viewCount-1))%viewCount)
 else if(mode==='title'&&tap(0))fresh()
 else if((mode==='pause'||mode==='guide'||mode==='result')&&tap(0))resume()
 else if(tap(9))pause()
 else if(mode==='fight'&&!demo&&!d.result){
  gpX=deadZone(gp.axes[0]);gpY=-deadZone(gp.axes[1]);gpSprint=!!(btn[5]||btn[10])
  view.look(deadZone(gp.axes[2])*dt*1260,deadZone(gp.axes[3])*dt*870,locked)
  if(tap(11))focus()
  if(tap(12))adjustCamera('KeyV')
  if(tap(13))adjustCamera('KeyZ')
  if(tap(6))act('jump')
  if(tap(0))act('roll')
  if(tap(1))act('sweep')
  if(tap(2))act('heal')
  if(tap(3))act('attack')
  if(release(3))d.release()
  if(tap(7))act('guard')
  if(release(7))d.releaseGuard()
  if(tap(4))act('sheathe')
 }
 prevButtons=btn
}
function frame(now){
 if(!document.hidden)meter.frame(now,high)
 let real=last?min(.08,max(0,(now-last)*.001)):.016;last=now
 if(practice.active){
  if(practice.duel!==rehearsal){rehearsal=practice.duel;view.reset()}
  const dt=practice.tick(real)
  view.draw(dt,real,practice.display,true,practice.inspect,practice.bones)
  requestAnimationFrame(frame);return
 }
 gamepad(real)
 if(mode!=='pause'&&mode!=='result'){
  let dt=real
  const title=mode==='title'||mode==='guide'
  if(!title){
   if(!solo&&!demo&&!isMouse&&!hasPad&&!window.matchMedia?.('(pointer: coarse)').matches&&d.clock<6&&d.clock>2.65&&!locked)txt('fallback','鼠标移出窗口时，按 Tab 锁定狰')
   else if($('fallback').textContent)txt('fallback','')
   d.keys.x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+joy.x+gpX
   d.keys.y=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')+joy.y+gpY
   d.keys.yaw=view.yaw;d.keys.lock=locked
   d.keys.walk=keys.has('KeyC')
   d.keys.sprint=gpSprint||keys.has('ShiftLeft')||keys.has('ShiftRight')
   if(freeze>0){dt=max(0,real-freeze);freeze=max(0,freeze-real)}
   else if(slow>0){slow-=real;dt*=.29}
   // Slow the practice clock only. Input polling and UI stay at wall time.
   if(solo&&slowStudy)dt*=.4
   acc+=dt
   while(acc>=1/120){
    if(demo&&!d.result)watch(d)
    sampler.beforeStep(d);d.tick(1/120);acc-=1/120
    if(freeze>0){
     dt=max(0,dt-acc)
     freeze=max(.001,freeze-acc);acc=0;break
    }
   }
   if(d.result)sinceEnd+=real
  }
  view.draw(dt,real,title?d:sampler.read(d,acc*120,freeze>0),title,inspection,boneOverlay,solo)
  if(!title){hud(real);if(sinceEnd>2.1)dialog('result')}
  if(skip>0){skip-=real;avg=frames=0}
  else if(high&&frames>65){
   avg+=real
   if(frames>=185){if(avg>3.75){high=false;resize()}avg=0;frames=65}
  }
  frames++
 }
 requestAnimationFrame(frame)
}
fresh(true)
frame(performance.now())
$('load').hidden=true
