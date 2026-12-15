// All values below come from solved joint transforms in actor space. The
// character may cross ±π in a turn. Never subtract raw world Euler angles.
import {Vector3} from 'three'
import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {hunter} from '../loadout.js'
import {trainingKit} from '../example-moveset.js'
import {Duel} from '../duel.js'
import {Presentation} from '../pose-clock.js'

const {PI,atan2,sin,cos,abs,min,max}=Math
const deg=180/PI
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const span=a=>max(...a)-min(...a)
function correlation(a,b){
 const ma=mean(a),mb=mean(b)
 let xx=0,yy=0,xy=0
 for(let i=0;i<a.length;i++){
  const x=a[i]-ma,y=b[i]-mb
  xx+=x*x;yy+=y*y;xy+=x*y
 }
 return xx*yy>1e-14?xy/Math.sqrt(xx*yy):NaN
}
// Switch on the simulation clock. 59/61 ticks alternately put the
// reversal on a rendered sample or between two displayed samples.
const cuts=[
 {name:'前后折返',first:[0,1],then:[0,-1]},
 {name:'直角急拐',first:[1,0],then:[0,1]},
 {name:'锁定横移折返',first:[1,0],then:[-1,0],lock:true}
]
function sample(kit,hz,sprint,curve,cut,walk=false){
 const rig=makeBiped(kit.profile),actor=animateBiped(rig,kit.weapon)
 const d=new Duel(()=>{},false,kit.weapon.rules),clock=new Presentation()
 d.ai=()=>{}
 Object.assign(d.p,{a:PI,x:0,z:9})
 Object.assign(d.b,{x:-13,z:-6})
 const {root,body,head,limbs:[left,right]}=rig
 const frames=[],chestReference=new Vector3(),probe=new Vector3()
 let drift=0,clearance=Infinity
 d.keys.walk=walk
 for(let i=1;i<=420;i++){
  // Start after 0.5s idle. For arcs run straight 0.5s, turn 1.5s and
  // then continue straight for 1s. Straight trials end in a full stop.
  const t=(i-60)/120
  if(cut){
   const [x,y]=i%120>60?cut.first:cut.then
   Object.assign(d.keys,{x:t>0?x:0,y:t>0?y:0,sprint,lock:!!cut.lock})
  }else{
   const angle=curve*1.8*min(1.5,max(0,t-.5))
   const moving=t>0&&(curve!==0||t<=2)
   Object.assign(d.keys,{x:moving?sin(angle):0,y:moving?cos(angle):0,sprint})
  }
  clock.beforeStep(d)
  d.tick(1/120)
  if(i%(120/hz))continue
  const s={...clock.read(d,.5).p,dt:1/hz,time:i/120}
  root.position.set(s.x,s.y,s.z);root.rotation.y=s.a
  actor.update(s)
  root.updateMatrixWorld(true)
  // This witness lies on the upper blade near the harness on the two
  // current loadouts. It is specified independently of the runtime socket
  // solver. A new item with a different back pose needs its own local point.
  if(i>=60){
   if(!s.sheathed)throw Error('Expected a carried item throughout ground movement')
   const {weapon,tip}=rig.sockets
   probe.set(0,.5,0).applyMatrix4(weapon.matrixWorld)
   rig.torso.worldToLocal(probe) // remove root motion and profile scale
   if(i===60)chestReference.copy(probe)
   drift=max(drift,probe.distanceTo(chestReference)*1000)
   clearance=min(clearance,probe.setFromMatrixPosition(tip.matrixWorld).y*1000)
  }
  const inv=root.quaternion.clone().invert()
  const point=n=>new Vector3().setFromMatrixPosition(n.matrixWorld)
  const axis=(a,b)=>point(b).sub(point(a)).applyQuaternion(inv)
  const spine=axis(body,head).normalize()
  const hips=axis(left.thigh,right.thigh),chest=axis(left.arm,right.arm)
  const face=new Vector3(0,0,1).transformDirection(head.matrixWorld).applyQuaternion(inv)
  frames.push({t,spine,pitch:atan2(spine.z,spine.y)*deg,bank:atan2(spine.x,spine.y)*deg,
    hipYaw:atan2(-hips.z,hips.x)*deg,chestYaw:atan2(-chest.z,chest.x)*deg,headYaw:atan2(face.x,face.z)*deg})
 }
 const values=(k,a,b)=>frames.filter(f=>f.t>a&&f.t<=b).map(f=>f[k])
 const avg=(k,a,b)=>mean(values(k,a,b))
 let peakRate=0
 for(let i=1;i<frames.length;i++)peakRate=max(peakRate,frames[i].spine.angleTo(frames[i-1].spine)*deg*hz)
 const common=frames.filter((f,i)=>(i+1)%(hz/30)===0).map(f=>f.spine)
 const label=kit.weapon.id+' '+(walk?'步行':sprint?'冲刺':'跑步')+(cut?cut.name:curve?(curve>0?'右弯':'左弯'):'直行')+' '+hz+' Hz'
 const data={label,peakRate,common,drift,clearance}
 if(cut||walk)return data
 if(curve){
  // Positive input steers to actor-local −X, hence the sign below.
  return {...data,bank:-curve*avg('bank',1,2),exit:avg('bank',2.7,3),peak:max(...values('bank',.5,2.7).map(abs))}
 }
 const steady=k=>values(k,.6,2)
 const running=mean(steady('pitch')),rest=avg('pitch',-.4,0)
 // Use a full 1/15 s window to reject a one-frame spike as an accent.
 function smoothPitch(a,b){
  const pitch=values('pitch',a,b),n=hz/15
  return pitch.slice(n-1).map((_,i)=>mean(pitch.slice(i,i+n)))
 }
 const hips=steady('hipYaw'),chest=steady('chestYaw')
 return {...data,start:max(...smoothPitch(0,1/3))-running,brake:rest-min(...smoothPitch(2,2.4)),
  settled:max(...values('pitch',2.7,3).map(p=>abs(p-rest))),bank:mean(steady('bank')),
  hip:span(hips),chest:span(chest),face:span(steady('headYaw')),corr:correlation(hips,chest)}
}

const between=(x,a,b)=>a<=x&&x<=b
const range=(rows,k)=>min(...rows.map(r=>r[k])).toFixed(2)+' 至 '+max(...rows.map(r=>r[k])).toFixed(2)
const peak=(rows,k)=>max(...rows.map(r=>r[k])).toFixed(2)
const fastest=rows=>rows.reduce((a,b)=>a.rate>b.rate?a:b).label
function metric(id,name,rows,accept,detail){
 const bad=rows.filter(r=>!accept(r))
 return {id,name,value:bad.length,limit:0,unit:'例',
  detail:rows.length+' 例，'+detail+(bad.length?'。首例 '+bad[0].label:'')}
}

// Compare all rate pairs at the same 30 Hz sample instants. Check
// instantaneous angular speeds on each native timeline separately.
function timingSample(label,paths){
 let gap=0
 for(const [m,path] of paths.entries())for(const other of paths.slice(m+1))
  for(const [i,v] of path.common.entries())gap=max(gap,v.angleTo(other.common[i])*deg)
 return {label,gap,rate:max(...paths.map(p=>p.peakRate))}
}
export function checkRunning(){
 const direct=[],arcs=[],timing=[],changes=[],carried=[]
 for(const kit of [hunter,trainingKit])for(const hz of [30,60,120])
  carried.push(sample(kit,hz,false,0,null,true))
 for(const kit of [hunter,trainingKit])for(const sprint of [false,true]){
  const tracks=[30,60,120].map(hz=>[0,-1,1].map(turn=>sample(kit,hz,sprint,turn)))
  for(const [line,a,b] of tracks){
   carried.push(line,a,b)
   direct.push(line)
   arcs.push({label:line.label,straight:abs(line.bank),left:a.bank,right:b.bank,
    diff:abs(a.bank-b.bank),peak:max(a.peak,b.peak),
    exit:max(abs(a.exit-line.bank),abs(b.exit-line.bank))})
  }
  const label=kit.weapon.id+' '+(sprint?'冲刺':'跑步')
  for(const [j,move] of ['直跑','左弯','右弯'].entries())
   timing.push(timingSample(label+move,tracks.map(t=>t[j])))
  for(const cut of cuts){
   const paths=[30,60,120].map(hz=>sample(kit,hz,sprint,0,cut))
   changes.push(timingSample(label+cut.name,paths))
   carried.push(...paths)
  }
 }
 const worst=carried.reduce((a,b)=>a.drift>b.drift?a:b)
 const clearance=min(...carried.map(r=>r.clearance))
 return [
  metric('RN-01','起跑前倾异常',direct,r=>between(r.start,1.5,10),
   '两种体型跑步与冲刺，起跑后首 1/3 秒相对稳态的躯干额外前倾应为 1.5–10°，测得 '+range(direct,'start')+'°。启停峰值均用 1/15 秒滑动均值'),
  metric('RN-02','制动回摆或复位异常',direct,r=>between(r.brake,1,10)&&r.settled<=1.5,
   '松键后 0.4 秒内相对待机向后摆 1–10°，测得 '+range(direct,'brake')+'°。0.7–1 秒回稳误差 ≤1.5°，实测最大 '+peak(direct,'settled')+'°'),
  metric('RN-03','转弯倾斜或出弯复位异常',arcs,r=>r.straight<=2&&between(r.left,4,18)&&between(r.right,4,18)&&r.diff<=3&&r.peak<=24&&r.exit<=2.5,
   '转向 1.8 rad/s 持续 1.5 秒，末秒平均内倾 4–18°，左右差 ≤3°，峰值 ≤24°。直行平均偏斜 ≤2°，出弯 0.7 秒后平均偏离直行 ≤2.5°。左转 '+range(arcs,'left')+'°，右转 '+range(arcs,'right')+'°，直行偏斜最大 '+peak(arcs,'straight')+'°'),
  metric('RN-04','直跑肩髋配合或头部朝向异常',direct,r=>between(r.hip,3,16)&&between(r.chest,7,20)&&r.corr<=-.45&&r.face<=10,
   '稳态髋线与肩线相对根的水平转角峰峰值各 3–16°、7–20°，相关系数 ≤−0.45。头部朝向峰峰值 ≤10°。实测髋 '+range(direct,'hip')+'°，肩 '+range(direct,'chest')+'°，头部最大 '+peak(direct,'face')+'°'),
  metric('RN-05','躯干转动突变或跨帧率异常',timing,r=>r.rate<=280&&r.gap<=3,
   '直行启停与左右弧线，骨盆到颈部的方向在根空间转速 ≤280°/s，实测峰值 '+peak(timing,'rate')+'°/s。30 / 60 / 120 Hz 两两同刻夹角 ≤3°，实测最大 '+peak(timing,'gap')+'°'),
  metric('RN-06','急转躯干转动突变或跨帧率异常',changes,r=>r.rate<=330&&r.gap<=4,
   '约每半秒切换方向，测前后折返、直角急拐及锁定横移折返。根空间脊柱转速 ≤330°/s，实测峰值 '+peak(changes,'rate')+'°/s（'+fastest(changes)+'）。同刻夹角差 ≤4°，实测最大 '+peak(changes,'gap')+'°'),
  {id:'RN-07',name:'背挂参考点相对胸廓漂移峰值',value:max(...carried.map(r=>r.drift)),limit:15,unit:'mm',
   detail:carried.length+' 例，两套现有装配，测走跑冲刺启停、双向弧线和急转。装备局部 (0, 0.5, 0) 转到胸廓坐标，消除体型缩放后与起步前比三维位置。峰值出现在 '+worst.label+'。装备末端距地最低 '+clearance.toFixed(1)+' mm，仅观察'}
 ]
}
