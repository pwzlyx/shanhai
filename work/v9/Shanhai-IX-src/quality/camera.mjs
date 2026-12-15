// Evaluate the final lens independently of the renderer, gameplay and camera's
// smoothing formulas. Input frames are immutable and repeatable at every rate.
import {PerspectiveCamera,Vector3} from 'three'
import {createCameraRig} from '../camera.js'

const {abs,max,min,sin,cos,PI,hypot}=Math
const deg=180/PI, rates=[30,60,120]
const angle=(a,b)=>deg*a.quaternion.angleTo(b.quaternion)
const same=(a,b)=>a.position.distanceTo(b.position)<1e-6&&angle(a,b)<1e-4&&abs(a.fov-b.fov)<1e-6
const project=(cam,p,h)=>new Vector3(p.x,p.y+h,p.z).project(cam)
const inside=v=>abs(v.x)<=.95&&abs(v.y)<=.95&&abs(v.z)<1
const fixed=Object.freeze
function frame({z=0,y=0,speed=0,sprint=false,xB=0,zB=-10,lock=false}={}){
 const p=fixed({x:0,y,z,a:PI,vx:0,vz:-speed,speed:min(1,abs(speed)/5.25),sprinting:sprint,
  state:y?'jump':speed?'run':'idle',t:0,charge:0,sheathed:true})
 const b=fixed({x:xB,y:0,z:z+zB,a:Math.atan2(-xB,-zB),state:'idle',t:0,speed:0})
 return fixed({p,b,keys:fixed({lock}),dist:hypot(xB,zB)})
}
function driver(hz,solo=false){
 const cam=new PerspectiveCamera(42,16/9,.088,340),rig=createCameraRig(cam)
 rig.reset()
 function tick(d,n=1,title=false,inspect=null,dt=1/hz){
  let state
  for(let i=0;i<n;i++){
   state=rig.update(dt,dt,d,title,inspect,solo)
   if(!Number.isFinite(rig.yaw)||!(cam.fov>0&&cam.fov<180)||!(abs(cam.quaternion.length()-1)<=1e-6)||
    !cam.matrixWorldInverse.elements.every(Number.isFinite)||!cam.projectionMatrix.elements.every(Number.isFinite))
    throw Error('无效镜头矩阵 '+hz+' Hz')
  }
  return state
 }
 return {rig,cam,tick}
}

function checkControls(hz,fail){
 const {rig,cam,tick}=driver(hz),idle=frame(),lock=frame({lock:true})
 const bad=what=>fail.push(hz+' Hz '+what)
 const distance=[]
 for(const i of [1,2,0]){
  rig.choose(i);tick(idle,hz*2)
  distance[i]=hypot(cam.position.x,cam.position.z)
 }
 if(!(distance[1]>distance[0]+.2&&distance[0]>distance[2]+.2))bad('预设切换')
 const origin=cam.clone()
 rig.look(280,110,false);rig.zoomBy(.65);tick(idle,hz)
 rig.recenter(idle.p,false);tick(idle,hz*2)
 const facing=cam.clone()
 if(abs(rig.yaw)>.001||abs(hypot(cam.position.x,cam.position.z)-distance[0])>.005||
    abs(cam.position.y-origin.position.y)>.005)bad('自由回正')
 rig.impact(.12)
 if(!(tick(idle).shake>0)||same(cam,facing))bad('受击反馈未生效')
 rig.setFeedback(false);rig.impact(.2)
 if(tick(idle).shake!==0||!same(cam,facing))bad('关闭受击反馈')
 tick(lock,hz*2)
 const tracked=cam.clone()
 rig.look(50,90,true);rig.zoomBy(.6);tick(lock,hz)
 rig.recenter(lock.p,true);tick(lock,hz*2)
 if(angle(cam,tracked)>.1||cam.position.distanceTo(tracked.position)>.005)bad('锁定回正')
 // Two key events may arrive before the same draw, especially at 30 Hz.
 rig.recenter(idle.p,false);tick(idle,hz*2)
 if(angle(cam,facing)>.1||cam.position.distanceTo(facing.position)>.005)bad('解锁同帧回正')
}

function checkBoundary(hz,index,fail){
 const {rig,cam,tick}=driver(hz)
 rig.choose(index)
 const bad=what=>fail.push(hz+' Hz '+rig.preset+' '+what)
 const rim=16.85
 const visible=d=>inside(project(cam,d.p,.05))&&inside(project(cam,d.p,1.91))&&
  (!d.keys.lock||inside(project(cam,d.b,.5))&&inside(project(cam,d.b,2.55)))
 for(const lock of [false,true]){
  // Face the centre as the player retreats to the boundary. The enemy
  // stays at z=4. Sample the entire approach and a standing jump there.
  const start=frame({z:10,zB:-6,lock})
  rig.reset();rig.recenter(start.p);tick(start,2*hz)
  let clipped=false
  for(let i=1;i<=3*hz;i++){
   const t=i/hz,z=min(rim,10+7.05*t),u=max(0,min(1,(t-2)/.6))
   const d=frame({z,zB:4-z,y:2.4*u*(1-u),speed:z<rim?-7.05:0,sprint:z<rim,lock})
   tick(d)
   if(!visible(d))clipped=true
  }
  if(clipped)bad((lock?'锁定':'自由')+'跑跳裁切')
 }
 const close=frame({z:rim,xB:2.3*sin(.84),zB:-2.3*cos(.84),lock:true})
 tick(close,2*hz)
 if(!visible(close))bad('场边贴身锁定裁切')
 const flank=frame({z:rim,xB:12*sin(.54),zB:-12*cos(.54),lock:true})
 tick(flank,2*hz)
 if(!visible(flank))bad('斜向锁定裁切')
 // At extreme manual pitch, allow intentional cropping, but the eye
 // still needs to clear the water plane and its own near clip distance.
 const lock=frame({lock:true})
 rig.zoomBy(2);rig.look(0,-500,true);tick(lock,hz*2)
 if(cam.position.y<.10)bad('最大仰视眼位过低')
}

export function checkCamera(){
 const pull=[],framing=[],vertical=[],control=[],across=[],boundary=[]
 let gap=0,fovGap=0,fovRate=0,spin=0,bob=0,rise=0,checks=0,where=''
 for(const hz of rates){
  const idle=frame()
  // Same player, two enemy paths. Test each gameplay mode separately.
  for(const solo of [false,true]){
   const a=driver(hz,solo),b=driver(hz,solo)
   const start=frame({z:7})
   a.tick(start,hz*2);b.tick(start,hz*2)
   let changed=false
   for(let i=1;i<=hz*3;i++){
    const t=i/hz,speed=4.81,z=7-speed*t
    a.tick(frame({z,speed}));b.tick(frame({z,speed,xB:1.8,zB:6*t-9}))
    gap=max(gap,a.cam.position.distanceTo(b.cam.position));fovGap=max(fovGap,abs(a.cam.fov-b.cam.fov))
    if(!same(a.cam,b.cam))changed=true
   }
   if(changed)pull.push((solo?'自由练习':'未锁定')+' '+hz+' Hz')
  }
  // Isolate sprint field of view, without intentional charge or impact motion.
  const c=driver(hz)
  let z=11
  c.tick(frame({z}),hz*2)
  for(let i=0;i<hz*4;i++){
   const sprint=i>=hz&&i<3*hz,speed=sprint?7.05:4.81,before=c.cam.fov
   z-=speed/hz
   c.tick(frame({z,speed,sprint}))
   fovRate=max(fovRate,hz*abs(c.cam.fov-before))
  }

  // Acquire behind the player, orbit across +/- PI and pass very close,
  // then release while turning. Compare actual world orientation, never
  // subtract raw yaw angles at the seam.
  const a=driver(hz),previous=a.cam.quaternion.clone()
  a.tick(frame({xB:5*sin(PI-.6),zB:-5*cos(PI-.6)}),2*hz)
  for(let i=0;i<=hz*6;i++){
   const t=i/hz,theta=PI-.6+min(3,t)*1.3
   const r=t<3?5:5-10*min(1,t-3),side=.45*max(0,1-abs(2*t-7))
   const xB=r*sin(theta)+side*cos(theta),zB=-r*cos(theta)+side*sin(theta)
   previous.copy(a.cam.quaternion)
   a.tick(frame({xB,zB,lock:t<4.2}))
   const rate=previous.angleTo(a.cam.quaternion)*hz*deg
   if(rate>spin){spin=rate;where=hz+' Hz，第 '+t.toFixed(3)+' 秒'}
  }

  for(const distance of [3.2,6,12])for(const theta of [0,.5*PI,PI-.01,-PI+.01]){
   const d=frame({xB:distance*sin(theta),zB:-distance*cos(theta),lock:true})
   const view=driver(hz)
   view.tick(idle,hz*2);view.tick(d,hz*2)
   const pts=[project(view.cam,d.p,.05),project(view.cam,d.p,1.91),project(view.cam,d.b,.5),project(view.cam,d.b,2.55)]
   // Measure separation using the beast's head anchor, ahead of the trunk.
   // This is a composition check, not a pixel-level occlusion test.
   const neck={x:d.b.x-1.958*sin(theta),y:0,z:d.b.z+1.958*cos(theta)}
   const overlap=distance===3.2&&abs(pts[1].x-project(view.cam,neck,1.85).x)<.14
   checks++
   if(!pts.every(inside)||overlap||abs(pts[1].y-pts[0].y)<.24)
    framing.push(hz+' Hz，距离 '+distance+' m，方位 '+Math.round(theta*deg)+'°')
  }

  const j=driver(hz)
  let lo=Infinity,hi=-Infinity,croppedRun=false
  for(let i=0;i<hz*4;i++){
   const d=frame({z:10-4.81*i/hz,speed:4.81})
   j.tick(d)
   if(i>=hz*2){
    lo=min(lo,j.cam.position.y);hi=max(hi,j.cam.position.y)
    if(!inside(project(j.cam,d.p,1.91))||!inside(project(j.cam,d.p,.05)))croppedRun=true
   }
  }
  bob=max(bob,hi-lo)
  if(croppedRun||hi-lo>.002)vertical.push(hz+' Hz 匀速上下起伏或裁切')
  j.rig.reset();j.tick(idle,2*hz)
  const base=j.cam.position.y
  let peak=0,cropped=false
  for(let i=1;i<=2*hz;i++){
   const u=min(1,i/(hz*.6)),d=frame({y:2.4*u*(1-u)})
   j.tick(d)
   peak=max(peak,abs(j.cam.position.y-base))
   if(!inside(project(j.cam,d.p,1.91))||!inside(project(j.cam,d.p,.05)))cropped=true
  }
  rise=max(rise,peak)
  if(peak>.48||abs(j.cam.position.y-base)>.012||cropped)vertical.push(hz+' Hz 原地跳跟随或裁切')

  const m=driver(hz),fresh=driver(hz)
  m.tick(idle,hz*2)
  const origin=m.cam.clone()
  m.rig.look(210,22,false);m.tick(idle,hz)
  const turned=m.cam.clone()
  if(angle(turned,origin)<10)control.push(hz+' Hz 手动环绕')
  m.rig.zoomBy(.65);m.tick(idle,hz)
  if(m.cam.position.distanceTo(turned.position)<.2)control.push(hz+' Hz 缩放')
  across.push(m.cam.clone())
  m.rig.impact(.12);m.tick(idle,2)
  const paused=m.cam.clone()
  m.tick(idle,2,false,null,0)
  if(!same(m.cam,paused))control.push(hz+' Hz 零时间步')
  m.tick(idle,3,true,{practice:true,x:1.16,y:.16,range:1})
  for(let index=0;index<4;index++)m.tick(idle,3,true,{index,x:0,y:0,range:1})
  m.rig.reset()
  m.tick(idle,1,true);fresh.tick(idle,1,true)
  if(!same(m.cam,fresh.cam))control.push(hz+' Hz 山门复位')
  m.tick(idle,2*hz);fresh.tick(idle,2*hz)
  if(!same(m.cam,fresh.cam))control.push(hz+' Hz 对局复位')
  checkControls(hz,control)
  for(const index of [0,1,2])checkBoundary(hz,index,boundary)
 }
 const drift=max(...across.map(cam=>cam.position.distanceTo(across[0].position)))
 if(drift>.005||across.some(cam=>angle(cam,across[0])>.15))control.push('跨采样率差异')
 const first=list=>list.length?'。首例为 '+list[0]:''
 const row=(id,name,value,limit,unit,detail)=>({id,name,value,limit,unit,detail})
 return [
  row('CM-01','自由视角受对手牵引',pull.length,0,'例','两种模式各测三档采样率。玩家匀速直跑，只改变对手路径，镜头位置最大差 '+(gap*1000).toFixed(2)+' mm，视场角最大差 '+fovGap.toFixed(2)+'°'+first(pull)),
  row('CM-02','冲刺切换视场角速度',fovRate,30,'°/s','进入与退出冲刺，计算相邻采样的垂直视场角变化率峰值，不含蓄力与受击'),
  row('CM-03','锁定切换旋转速度',spin,320,'°/s','锁定、绕行跨越 ±π、贴身掠过和转向中解锁。取相邻画面镜头姿态的最小旋转角，峰值在 '+where),
  row('CM-04','稳定锁定构图异常',framing.length,0,'例',checks+' 例，16∶9，锁定两秒后检查人物足底、头顶和狰的躯干采样点，四边留宽高的 2.5%，人物高度至少占 12%，3.2 m 时头部参考点横向相距至少 7% 画宽'+first(framing)),
  row('CM-05','跑动起伏与跳跃跟随异常',vertical.length,0,'例','匀速直跑时镜头高度波动 '+(bob*1000).toFixed(2)+' mm（限 2），原地跳镜头升降 '+(rise*1000).toFixed(1)+' mm（限 480）。跑跳检查脚和头都在画内，落地后复位误差 ≤12 mm'+first(vertical)),
  row('CM-06','镜头控制、复位与跨帧率异常',control.length,0,'例','30 / 60 / 120 Hz，预设、旋转、缩放、回正、受击开关、时间冻结、演武及观物后复位。稳定位置跨采样率最大差 '+(drift*1000).toFixed(3)+' mm（限 5）'+first(control)),
  row('CM-07','边界构图与水面保护异常',boundary.length,0,'例','45 例，16∶9，三档镜头在 16.85 m 场边自由与锁定跑跳、斜向和贴身锁定，各采样点距边缘至少 2.5%。最远仰视时镜头高于水面至少 10 cm'+first(boundary))
 ]
}
