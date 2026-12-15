import {Duel,clamp} from './duel.js'
import {Presentation} from './pose-clock.js'

// A rehearsal is a short input recording, not a second animation player.
// Timings are in combat ticks. The actor returns to its mark by walking,
// so repeating the sequence never teleports the root or clears foot plants.
const hz=120, tickDuration=1/hz, originZ=6
const programmes=[
 {period:672,retreat:453,cues:[
  [18,'attack'],[25,'release'],[108,'sweep'],[220,'attack'],[254,'release']
 ]},
 {period:588,retreat:438,cues:[
  [16,'attack'],[90,'guard'],[98,'releaseGuard'],[286,'release']
 ]},
 {period:496,retreat:278,cues:[
  [12,'guard'],[95,'roll'],[99,'releaseGuard'],[183,'guard'],[251,'releaseGuard']
 ],movement:[[94,98,0,1]]},
 {period:690,retreat:461,sheathed:true,cues:[],
  movement:[[18,100,0,.52],[100,166,0,1,true],[166,203,0,.51],
            [244,316,1,0],[341,422,-1,0]]}
]
const {hypot,sin,cos,atan2,exp}=Math
function drive(duel,plan,frame){
 const {p,b,keys}=duel
 keys.x=keys.y=0;keys.sprint=false
 for(const [at,action] of plan.cues)if(at===frame){
  if(action==='release')duel.release()
  else if(action==='releaseGuard')duel.releaseGuard()
  else duel.press(action)
 }
 if(plan.movement)for(const [start,end,x,y,sprint=false] of plan.movement){
  if(frame>=start&&frame<end){keys.x=x;keys.y=y;keys.sprint=sprint}
 }
 if(frame<plan.retreat)return
 // Express the direction home in the same target-relative frame as the
 // normal movement stick. Brake early enough to leave room for settling.
 const dx=-p.x,dz=originZ-p.z,d=hypot(dx,dz)
 if(d<.032)return
 const a=atan2(b.x-p.x,b.z-p.z),rate=p.sheathed?4.81:2.65
 const strength=clamp(6*d/rate,.16,1)/d
 keys.x=(dz*sin(a)-dx*cos(a))*strength
 keys.y=(dx*sin(a)+dz*cos(a))*strength
}

function label(p){
 if(p.state==='slash')return p.combo===1?'横扫':p.chain===2?'断岳':p.combo===2?'重斩':'纵斩'
 if(p.state==='charge')return p.stage===3?'满势':'蓄势'
 if(p.state==='guard')return '格挡'
 if(p.state==='brace')return '肩撞'
 if(p.state==='roll')return '翻滚'
 if(p.state==='run')return p.sprinting?'疾跑':'移步'
 return p.sheathed?'收剑':'持剑'
}

export function createPractice({canvas,focus,exit,rules,emit}){
 const $=id=>document.getElementById(id)
 const panel=$('drill'),preset=programmes.map((_,i)=>$('drill'+i))
 const status=$('drillState'),progress=$('drillMark')
 const speed=$('drillSpeed'),toggle=$('drillPause'),joints=$('drillBones')
 const sampler=new Presentation()
 const inspect={practice:true,x:1.16,y:.16,range:1}
 let duel=null,plan,index=0,frame=0,acc=0,drag=null
 let active=false,paused=false,slow=false,bones=false,nudge=false
 function buttons(){
  speed.setAttribute('aria-pressed',String(slow))
  speed.textContent=slow?'慢放 0.4×':'常速 1×'
  toggle.setAttribute('aria-pressed',String(paused))
  toggle.textContent=paused?'继续':'暂停'
  joints.setAttribute('aria-pressed',String(bones))
  $('drillStep').disabled=!paused
 }
 function current(){
  const next=label(duel.p)
  if(next!==status.textContent)status.textContent=next
  progress.style.transform='scaleX('+((frame+acc*hz)/plan.period)+')'
 }
 function choose(i){
  plan=programmes[index=(i+programmes.length)%programmes.length]
  frame=acc=0;paused=nudge=false
  sampler.reset()
  duel=new Duel(emit,false,rules)
  // An isolated spectator session keeps the enemy out of the exercise area.
  duel.ai=()=>{}
  Object.assign(duel.p,{x:0,z:originZ,a:Math.PI,sheathed:!!plan.sheathed})
  Object.assign(duel.b,{x:0,z:-13.5,a:0})
  duel.keys.lock=true
  preset.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===index)))
  buttons();current();focus()
 }
 function open(){
  active=true;drag=null;slow=bones=false
  Object.assign(inspect,{x:1.16,y:.16,range:1})
  panel.hidden=false;choose(0)
 }
 function close(){
  panel.hidden=true;drag=duel=null;active=false;sampler.reset()
 }
 function tick(real){
  if(!active||paused&&!nudge)return 0
  const dt=nudge ? 1/60 : clamp(real,0,.1)*(slow ? .4 : 1)
  nudge=false;acc+=dt
  while(acc+1e-10>=tickDuration){
   drive(duel,plan,frame)
   sampler.beforeStep(duel);duel.tick(tickDuration)
   if(++frame===plan.period)frame=0
   acc=Math.max(0,acc-tickDuration)
  }
  current()
  return dt
 }
 function key(code){
  if(!active)return false
  if(code==='KeyY'||code==='Escape'){exit();return true}
  if(code==='ArrowLeft'||code==='ArrowRight'){
   choose(index+(code==='ArrowRight'?1:-1));return true
  }
  if(/^Digit[1-4]$/.test(code)){choose(Number(code[5])-1);return true}
  if(code==='Space'||code==='KeyP'){paused=!paused;nudge=false}
  else if(code==='KeyS')slow=!slow
  else if(code==='KeyB')bones=!bones
  else if(code==='Period'){paused=true;nudge=true}
  else return false
  buttons();focus();return true
 }
 preset.forEach((button,i)=>button.onclick=()=>choose(i))
 for(const [id,code] of [['drillBack','Escape'],['drillPause','Space'],['drillStep','Period'],['drillSpeed','KeyS'],['drillBones','KeyB']])
  $(id).onclick=()=>key(code)
 canvas.addEventListener('pointerdown',e=>{
  if(!active||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  try{canvas.setPointerCapture?.(e.pointerId)}catch{}
 })
 canvas.addEventListener('pointermove',e=>{
  if(!active||!drag||drag.id!==e.pointerId)return
  inspect.x-=(e.clientX-drag.x)*.007
  inspect.y=clamp(inspect.y+(e.clientY-drag.y)*.005,-.13,.98)
  drag.x=e.clientX;drag.y=e.clientY
 })
 for(const name of ['pointerup','pointercancel','lostpointercapture'])
  canvas.addEventListener(name,e=>{if(e.pointerId===drag?.id)drag=null})
 canvas.addEventListener('wheel',e=>{
  if(!active)return
  e.preventDefault();inspect.range=clamp(inspect.range*exp(e.deltaY*.0013),.5,1.62)
 },{passive:false})
 return {open,close,tick,key,get active(){return active},get duel(){return duel},get display(){return duel&&sampler.read(duel,acc*hz)},
         get inspect(){return inspect},get bones(){return active&&bones}}
}
