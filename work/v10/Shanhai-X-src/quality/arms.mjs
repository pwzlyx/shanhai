// The measured points are the solved bones, not targets or gait channels.
// Subtract pelvis translation and root yaw/scale. Keep actual torso rotation.
import {Vector3} from 'three'
import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {hunter} from '../loadout.js'
import {trainingKit} from '../example-moveset.js'
import {Duel} from '../duel.js'
import {Presentation} from '../pose-clock.js'

const {min,max,PI}=Math
const strides=[{name:'步行',walk:true},{name:'跑步'},{name:'冲刺',sprint:true}]
const heldStride={name:'持剑移动',holding:true}
// Independent inputs on the 120 Hz simulation clock. Alternate 59/61 ticks
// so the two reversals fall at different points relative to display frames.
const reverse=i=>i%120>60?1:-1
const switches=[
  {name:'频繁冲刺启停',keys:i=>({y:+(i%55>25),sprint:true})},
  {name:'频繁跑步启停',keys:i=>({y:+(i%77>26)})},
  {name:'跑步切冲刺',keys:i=>({y:1,sprint:i%72>24})},
  {name:'走跑切换',keys:i=>({y:1,walk:i%89>48})},
  {name:'步行切冲刺',keys:i=>({y:1,walk:i%96>36,sprint:true})},
  {name:'W/S 跑步折返',keys:i=>({y:reverse(i)})},
  {name:'W/S 冲刺折返',keys:i=>({y:reverse(i),sprint:true})},
  {name:'锁定横移折返',keys:i=>({y:0,x:reverse(i),lock:true})},
  {name:'冲刺转弯',keys:i=>({x:Math.sin(i/30),y:Math.cos(i/30),sprint:true})},
  {name:'锁定前后折返',keys:i=>({y:reverse(i),lock:true})}
]
const span=a=>max(...a)-min(...a)
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
function correlation(a,b){
  const ma=mean(a),mb=mean(b)
  let aa=0,bb=0,ab=0
  for(let i=0;i<a.length;i++){
    const x=a[i]-ma,y=b[i]-mb
    aa+=x*x;bb+=y*y;ab+=x*y
  }
  // Flat signals should never pass a phase test.
  return aa*bb>1e-16?ab/Math.sqrt(aa*bb):NaN
}
function measure(kit,hz,{name,walk=false,sprint=false,holding=false,keys}){
  const label=kit.weapon.id+' '+name+' '+hz+' Hz'
  const rig=makeBiped(kit.profile),actor=animateBiped(rig,kit.weapon)
  const d=new Duel(()=>{},false,kit.weapon.rules),clock=new Presentation()
  d.ai=()=>{}
  Object.assign(d.p,{a:PI,x:0,z:14,sheathed:!holding})
  Object.assign(d.b,{x:9,z:0})
  const arms=rig.limbs.map(()=>({z:[],y:[],foot:[],flex:[]}))
  let turn=0,flare=0,lo=180,hi=0,hinge=0,speed=0,grip=0,stop=0
  for(let i=1;i<=600;i++){
    Object.assign(d.keys,keys?keys(i):{walk,sprint,y:+(i>60&&i<=480)})
    clock.beforeStep(d)
    d.tick(1/120)
    if(i%(120/hz))continue
    const s={...clock.read(d,.5).p,dt:1/hz,time:i/120}
    rig.root.position.set(s.x,s.y,s.z);rig.root.rotation.y=s.a
    actor.update(s)
    rig.root.updateMatrixWorld(true)
    const pivot=rig.body.getWorldPosition(new Vector3())
    const rotation=rig.root.quaternion.clone().invert()
    const point=node=>node.getWorldPosition(new Vector3()).sub(pivot)
      .applyQuaternion(rotation).divideScalar(rig.profile.scale)
    const steady=i>120&&i<=480
    for(const [j,l] of rig.limbs.entries()){
      if(holding){
        const target=new Vector3(0,kit.weapon.grips[j],0).applyMatrix4(rig.sockets.weapon.matrixWorld)
        grip=max(grip,target.distanceTo(l.hand.getWorldPosition(new Vector3()))*1000)
        continue
      }
      const hand=point(l.hand),a=arms[j]
      if(a.prev){
        const v=hand.distanceTo(a.prev)*hz
        speed=max(speed,v)
        if(i>564)stop=max(stop,v)
      }
      a.prev=hand
      // Changes of direction have no fixed sagittal stride or steady window.
      if(keys)continue
      const shoulder=point(l.arm),elbow=point(l.fore)
      const upper=elbow.clone().sub(shoulder),forearm=hand.clone().sub(elbow)
      const normal=new Vector3().crossVectors(upper,forearm)
      const flex=180-upper.angleTo(forearm)*180/PI
      const orientation=l.hand.getWorldQuaternion(rotation.clone()).premultiply(rotation)
      if(a.orientation){
        turn=max(turn,orientation.angleTo(a.orientation)*hz)
        // A near-straight idle elbow does not define a stable bend plane.
        if(flex<170&&a.lastFlex<170)hinge=max(hinge,normal.angleTo(a.normal)*hz)
      }
      a.normal=normal;a.lastFlex=flex;a.orientation=orientation
      if(!steady)continue
      flare=max(flare,1000*l.side*upper.x)
      lo=min(lo,flex);hi=max(hi,flex)
      a.flex.push(flex)
      a.z.push(hand.z);a.y.push(hand.y);a.foot.push(point(l.ankle).z)
    }
  }
  if(holding)return {label,grip}
  if(keys)return {label,speed}
  const [a,b]=arms
  const fore=correlation(a.z,b.z),rise=correlation(a.y,b.y)
  const opposite=min(correlation(a.z,b.foot),correlation(b.z,a.foot))
  const reaches=arms.map(a=>span(a.z)*1000)
  const coordinated=fore<=-.8&&opposite>=.60&&stop<.1&&
    (walk?min(...reaches)>=160&&max(...reaches)<=500:
      min(...reaches)>=320&&rise<.5&&arms.every(a=>span(a.y)>.04))
  // Check both elbows separately. A rigid bent arm could pass the phase test.
  const bend=lo>=45&&hi<=(walk?175:155)&&hinge<=24&&turn<=24&&arms.every(a=>span(a.flex)>1)
  return {label,walk,reach:max(...reaches),flare,coordinated,bend,speed,lo,hi,hinge,turn,fore,rise,opposite,stop}
}

export function checkArms(){
  const free=[],changes=[],held=[]
  for(const kit of [hunter,trainingKit])for(const hz of [30,60,120]){
    for(const stride of strides)free.push(measure(kit,hz,stride))
    for(const change of switches)changes.push(measure(kit,hz,change))
    held.push(measure(kit,hz,heldStride))
  }
  const runs=free.filter(r=>!r.walk)
  const peak=(group,key)=>group.reduce((a,b)=>a[key]>b[key]?a:b)
  const reach=peak(runs,'reach'),flare=peak(free,'flare'),grip=peak(held,'grip')
  const speed=peak([...free,...changes],'speed')
  const coordination=free.filter(r=>!r.coordinated),bend=free.filter(r=>!r.bend)
  const where=a=>a.length?'。首例 '+a[0].label:''
  const metric=(id,name,value,limit,unit,detail)=>({id,name,value,limit,unit,detail})
  return [
    metric('AR-01','跑动手腕前后跨度',reach.reach,740,'mm',reach.label+'。骨盆为原点，去除根旋转和体型缩放，稳态 3 秒取较大单手跨度'),
    metric('AR-02','肘部向外张开峰值',flare.flare,180,'mm',flare.label+'。步行、跑步和冲刺，按肩到肘沿角色横轴的向外投影测量'),
    metric('AR-03','手脚协调或收停异常',coordination.length,0,'例',
      free.length+' 例，双腕前后相关 ≤−0.8，与对侧踝 ≥0.6。步行摆幅 160–500 mm，跑动 ≥320 mm 且上下摆幅 >40 mm，双腕高度相关 <0.5，实测最高 '+peak(runs,'rise').rise.toFixed(3)+'。松键 0.7 秒后腕速 <0.1 m/s'+where(coordination)),
    metric('AR-04','肘部僵直、过伸、折叠或肘腕翻转',bend.length,0,'例',
      '稳态肘内角 45°–155°，步行上限 175°，每侧屈伸幅度 >1°。含启停，手腕朝向与肘弯曲平面角速度均 ≤24 rad/s，肘接近伸直时仅测手腕。肘峰值 '+peak(free,'hinge').hinge.toFixed(2)+'，腕峰值 '+peak(free,'turn').turn.toFixed(2)+' rad/s'+where(bend)),
    metric('AR-05','相对骨盆的手腕速度峰值',speed.speed,5,'m/s',
      speed.label+'。两套体型，30 / 60 / 120 Hz，双腕三维速度。常规启停 '+free.length+' 例，峰值 '+peak(free,'speed').speed.toFixed(3)+' m/s。另测 '+changes.length+' 例，覆盖短促启停、走跑冲切换、约每半秒 W/S 折返、锁定横移和前后折返、冲刺转弯'),
    metric('AR-06','持剑移动握点偏差',grip.grip,5,'mm',held.length+' 例，双手持握时对比求解后的手掌和各自挂点的世界位置，包含启停')
  ]
}
