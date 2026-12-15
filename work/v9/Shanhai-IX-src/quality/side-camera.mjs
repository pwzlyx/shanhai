// Test final projections, including animated feet and the topknot witness.
// No WebGL, authored meshes or snapshot fixtures are used here.
import {pathToFileURL} from 'node:url'
import {PerspectiveCamera,Vector3} from 'three'
import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {greatsword} from '../greatsword.js'
import {SoloPractice} from '../sessions.js'
import {createCameraRig} from '../camera.js'

const {sin,cos,min,max,PI,hypot,abs}=Math
const camera=ratio=>new PerspectiveCamera(42,ratio,.088,340)
const rates=[30,60,120]
const equal=(a,b)=>a.position.distanceTo(b.position)<1e-7&&a.quaternion.angleTo(b.quaternion)<1e-6&&abs(a.fov-b.fov)<1e-7
const frame=(a=PI,x=0,z=0)=>({p:{x,z,y:0,a,state:'idle'},b:{x:0,z:-50},keys:{lock:false},dist:50})
function exercise(hz,aspect,mode,m){
 const cam=camera(aspect),rig=createCameraRig(cam),dt=1/hz
 const d=new SoloPractice(),body=makeBiped(),actor=animateBiped(body,greatsword)
 const {head,limbs,root}=body,point=new Vector3()
 let clipped=false,jumped=false,peak=0
 function probe(bone,y,z){
  point.set(0,y,z).applyMatrix4(bone.matrixWorld).project(cam)
  peak=max(peak,abs(point.x),abs(point.y))
  if(!(peak<=.96&&abs(point.z)<1))clipped=true
  return point.y
 }
 rig.study(mode)
 // Run out to the shoreline, then reverse and jump. Front and rear
 // cameras both encounter a nearby bank along the path.
 Object.assign(d.p,{x:0,z:9,a:PI-rig.yaw})
 for(let i=1;i<=6*120;i++){
  d.keys.y=i<=120?0:i<=4.95*120?1:-1
  d.keys.sprint=i>180
  d.keys.yaw=rig.yaw
  if(i===318||i===536)d.press('jump')
  d.tick(1/120)
  if(i%(120/hz))continue
  const {p}=d
  root.position.set(p.x,p.y,p.z);root.rotation.y=p.a
  actor.update({...p,dt,time:i/120})
  root.updateMatrixWorld(true)
  rig.update(dt,dt,d,false,null,true,p.a)
  const top=probe(head,.17,-.07)
  let bottom=Infinity
  for(const l of limbs){
   bottom=min(bottom,probe(l.ankle,-.112,-.072),probe(l.ankle,-.112,.19))
   probe(l.hand,-.075,0);probe(l.fore,0,0)
  }
  if(p.y>.55)jumped=true
  if(i===120&&aspect>=1){
   const h=(top-bottom)/2
   m.lo=min(m.lo,h);m.hi=max(m.hi,h)
   if(!(h>=.63&&h<=.76))clipped=true
  }
  if(!(cam.position.y>=.18&&hypot(cam.position.x,cam.position.z)<=19.221))clipped=true
 }
 m.peak=max(m.peak,peak);m.samples++
 if(clipped||!jumped)m.frames.push([hz,aspect,mode,peak,jumped].join('/'))
}
function boundary(hz,m){
 const a=frame(.46,2,5),dt=1/hz
 const cam=camera(16/9),rig=createCameraRig(cam)
 // Input is checked against an identical drivable rig, so any residual
 // angular damping is present even in the run without mouse motion.
 const twin=camera(16/9),control=createCameraRig(twin)
 const tick=(n,solo=true,facing=a.p.a)=>{for(let i=0;i<n;i++){
  rig.update(dt,dt,a,false,null,solo,facing)
  control.update(dt,dt,a,false,null,solo,facing)
 }}
 const bad=key=>m.controls.push(hz+' Hz '+key)
 for(const c of [rig,control]){c.look(192,42,false);c.zoomBy(.3)}
 tick(2*hz)
 const free=cam.clone(),yaw=rig.yaw
 for(const idx of [-1,4,1.5]){
  let caught=false
  try{rig.study(idx)}catch(e){caught=e instanceof RangeError}
  if(!caught||rig.studyIndex!==0)bad('索引校验')
 }
 for(const mode of [1,2,3]){
  rig.study(mode);control.study(mode)
  // Deliberately give the presentation a different heading to the sim.
  const f=-1.3
  tick(2*hz,true,f)
  const dir=cam.getWorldDirection(new Vector3())
  const along=dir.x*sin(f)+dir.z*cos(f),right=dir.x*cos(f)-dir.z*sin(f)
  if(rig.studyIndex!==mode||!(mode===1?right>.98:mode===2?along<-.98:along>.98))bad('朝向 '+mode)
  rig.look(180,0,false);tick(hz,true,f)
  if(abs(rig.yaw-yaw)>1e-8||!equal(cam,twin))bad('水平输入泄漏')
 }
 const before=cam.clone()
 rig.look(0,70,false);rig.zoomBy(.7);tick(hz,true,-1.3)
 if(cam.position.distanceTo(before.position)<.5||cam.quaternion.angleTo(before.quaternion)<.08)bad('俯仰或缩放')
 const held=cam.clone()
 rig.update(0,0,a,false,null,true,1.6)
 if(!equal(cam,held))bad('暂停漂移')
 rig.study(0);tick(2*hz)
 if(!equal(cam,free))bad('自由构图还原')
 rig.study(1);tick(1,false)
 if(!equal(cam,free)||rig.studyIndex)bad('狩猎隔离')
 rig.study(2);rig.reset()
 if(rig.studyIndex)bad('重置')
 for(const mode of [1,2,3]){
  rig.study(mode);tick(hz*2)
  for(let i=1;i<=hz*4;i++){
   // A smooth arc across ±π, a reversal, and a return to the initial bearing.
   const t=i/hz
   const f=t<=2?a.p.a+1.85*t:t<=3?a.p.a+3.7-PI:a.p.a
   const prev=cam.quaternion.clone()
   tick(1,true,Math.atan2(sin(f),cos(f)))
   const speed=prev.angleTo(cam.quaternion)*hz*180/PI
   m.speed=max(m.speed,speed)
   if(!(speed<=280))m.turns.push(hz+' Hz '+mode+' '+t+' s')
  }
 }
}
export function checkSideCamera(){
 const m={frames:[],controls:[],turns:[],samples:0,lo:1,hi:0,speed:0,peak:0}
 for(const hz of rates){
  for(const aspect of [16/9,4/3,9/16])for(const mode of [1,2,3])exercise(hz,aspect,mode,m)
  boundary(hz,m)
 }
 const row=(id,name,list,text)=>({id,name,value:list.length,limit:0,unit:'例',detail:text+(list.length?'。首例 '+list[0]:'')})
 const pct=n=>(n*100).toFixed(1)+'%'
 return [
  row('CM-08','练习跟拍构图异常',m.frames,m.samples+' 组走位与跑跳，发髻、鞋底、手肘和手部投影距边至少 '+pct((1-m.peak)/2)+'，横屏站姿占高 '+pct(m.lo)+' 至 '+pct(m.hi)+'。检查岸边机位与离地高度'),
  row('CM-09','练习跟拍输入或复位异常',m.controls,'30 / 60 / 120 Hz，检查表现朝向、侧跑向右、输入方向、俯仰缩放、暂停、退出和狩猎隔离'),
  row('CM-10','练习跟拍转向超限',m.turns,'三档跟拍跨越 ±π 和反转。镜头峰值转速 '+m.speed.toFixed(2)+'°/s，限 280°/s')
 ]
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const r of checkSideCamera()){
  console.log(r.id,r.name,r.value,r.unit,r.detail)
  if(r.value>r.limit)process.exitCode=1
 }
}
