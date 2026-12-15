// Exercise real command -> simulation -> sampled pose -> world-space bones.
// Independent expectations use the public movement contract, not internal
// gait phase or contact flags. Two action sets, including a scaled rig.
import {Duel} from '../duel.js'
import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {hunter} from '../loadout.js'
import {trainingKit} from '../example-moveset.js'
import {Presentation} from '../pose-clock.js'

const {max,min,hypot,abs}=Math
const modes=[['步行',1.65],['跑步',4.81],['冲刺',7.05]]
const world=b=>b.matrixWorld.elements
function distance(a,b){
  return hypot(a[12]-b[12],a[13]-b[13],a[14]-b[14])
}
// Elliptic boot ring from hero.js. The matrix columns include rig scale.
const sole=m=>m[13]-.112*m[5]+.056*m[9]-hypot(.072*m[1],.149*m[9])
const where=(label,i)=>label+' '+(i/120).toFixed(3)+' s'
const issue=(list,name,msg)=>list.push(name+' '+msg)
const first=list=>list.length?'。首例 '+list[0]:''

function replay(q,kit,hz,mode,running=false,sprintAt=0){
  const jumping=mode===null, jumpAt=sprintAt||121
  const label=kit.weapon.id+' '+hz+' Hz '+(sprintAt?'冲刺跳第 '+sprintAt+' 步':jumping?(running?'助跑跳':'原地跳'):modes[mode][0])
  const rig=makeBiped(kit.profile), P=rig.profile, actor=animateBiped(rig,kit.weapon)
  const bones=Object.values(rig.bones)
  const pairs=rig.limbs.flatMap(l=>[[l.thigh,l.shin,P.thigh],[l.shin,l.ankle,P.shin],
    [l.arm,l.fore,P.upperArm],[l.fore,l.hand,P.forearm]])
  const feet=rig.limbs.map(l=>({node:l.ankle,previous:null,up:false,times:[]}))
  const events=[],sample=new Presentation()
  const d=new Duel(name=>{
    if(['jump','land','swing','strike','miss'].includes(name))
      events.push({name,t:d.p.t,y:d.p.y})
  },false,kit.weapon.rules)
  // Keep normal collision, timing and input. Only the boss AI is disabled.
  d.ai=()=>{}
  Object.assign(d.p,{a:Math.PI,x:0,z:!jumping?14:running?12:4.1,sheathed:!jumping||running})
  Object.assign(d.b,{a:0,x:jumping&&!sprintAt?0:9,z:0})
  Object.assign(d.keys,{walk:mode===0,sprint:mode===2||!!sprintAt,y:+(!jumping||running)})
  let startZ=0,apex=0,raised=0,pre=0,post=0,air=0,touch=false,swing=false,rest=false
  const frames=sprintAt?sprintAt+129:jumping?396:480
  for(let i=1;i<=frames;i++){
    const elapsed=i-jumpAt
    if(jumping){
      if(elapsed===0)d.press('jump')
      if(!sprintAt&&elapsed===84)d.keys.y=0
      if(!sprintAt&&elapsed===112){d.press('attack');d.release()}
    }
    sample.beforeStep(d)
    d.tick(1/120)
    if(i%(120/hz))continue
    const s={...sample.read(d,.5).p,dt:1/hz,time:i/120}
    rig.root.position.set(s.x,s.y,s.z)
    rig.root.rotation.y=s.a
    actor.update(s)
    rig.root.updateMatrixWorld(true)
    q.frames++
    const invariant=b=>world(b).every(Number.isFinite)&&abs(1-b.quaternion.length())<=1e-6
    if(!bones.every(invariant)||!pairs.every(([a,b,n])=>abs(distance(world(a),world(b))-n*P.scale)<=1e-6)){
      q.invalid++
      q.badAt||=where(label,i)
      continue
    }
    if(i===60)startZ=s.z
    if(s.state==='jump'){
      const sink=P.height-rig.body.position.y
      if(s.t<=.1/.85)pre=max(pre,sink)
      if(s.t>=.7/.85)post=max(post,sink)
      apex=max(apex,s.y)
      if(s.y>.51){
        const heights=feet.map(f=>world(f.node)[13])
        raised=max(raised,(max(...heights)-s.y)/P.scale-P.sole)
        if(feet.every(f=>sole(world(f.node))>.40))air++
      }
    }
    if(jumping&&elapsed>=84&&elapsed<112&&s.y<.001&&feet.some(f=>abs(sole(world(f.node)))<.012))touch=true
    if(jumping&&s.state==='slash'&&s.y===0)swing=true
    if(jumping&&i===396&&s.state==='idle'&&s.y===0)rest=true
    for(const f of feet){
      const m=world(f.node),depth=-sole(m)*1000
      if(depth>q.depth){q.depth=depth;q.deepAt=where(label,i)}
      const speed=f.previous?distance(m,f.previous)*hz:0
      if(speed>q.speed){q.speed=speed;q.fastAt=where(label,i)}
      f.previous=m.slice()
      if(!jumping&&i>=60){
        // Hysteresis records one landing per swing. No reliance on gait flags.
        const h=m[13]/P.scale-P.sole
        if(h>.028)f.up=true
        if(f.up&&h<.012){f.up=false;f.times.push(i)}
      }
    }
  }
  if(jumping){
    const sequence=events.map(e=>e.name).join('/')
    if(!sprintAt){
      const marker=kit.weapon.rules.attacks[0], verdict=events.at(-1)
      const history=sequence==='jump/land/swing/strike'&&events.slice(2).every(e=>e.y===0)
      if(!history||!swing||!rest||!(verdict.t>=marker.contact&&verdict.t<=marker.contact+1/(120*marker.seconds)+1e-6))
        issue(q.flows,label,sequence||'无事件')
    }
    if((sprintAt&&sequence!=='jump/land')||abs(apex-.6)>.01||!touch||air<2||
       pre<.02||post<.02||raised<.04||raised>.5)
      issue(q.poses,label,sequence+'，峰值、预压、收腿、缓冲（mm） '+[apex,pre,raised,post].map(v=>Math.round(v*1000)).join('/')+'，双脚腾空 '+air+' 帧，足底落地 '+(touch?'是':'否'))
    return
  }
  const velocity=(startZ-rig.root.position.z)/3.5
  const rates=feet.map(({times})=>times.length>=3?(times.length-1)*7200/(times.at(-1)-times[0]):0)
  if(abs(velocity-modes[mode][1])>.03||rates.some(r=>!(r>0)))
    issue(q.gaits,label,'速度 '+velocity.toFixed(3)+'，足端着地次数 '+feet.map(f=>f.times.length).join('/'))
  return (rates[0]+rates[1])/2
}

export function checkFoundation(){
  const q={gaits:[],flows:[],poses:[],frames:0,invalid:0,depth:0,speed:0}
  const deltas=[]
  for(const kit of [hunter,trainingKit])for(const hz of [30,60,120]){
    const [walk,run]=modes.map((_,i)=>replay(q,kit,hz,i))
    deltas.push(run-walk)
    if(run-walk<10)issue(q.gaits,kit.weapon.id+' '+hz+' Hz','跑步和步行的周期频率差 '+(run-walk).toFixed(2))
    for(const running of [false,true])replay(q,kit,hz,null,running)
    // Sweep the input over one sprint cycle. Replaying only one take-off
    // can miss large ankle jumps when the supporting foot is far behind.
    for(let i=85;i<=160;i+=3)replay(q,kit,hz,null,true,i)
  }
  const row=(id,name,value,limit,unit,detail)=>({id,name,value,limit,unit,detail})
  return [
    row('FN-01','走跑冲刺异常',q.gaits.length,0,'例',
      '两套动作与体型 × 三档帧率。1.65 / 4.81 / 7.05 m/s 误差 ≤0.03，稳态 3.5 秒每脚着地至少 3 次。跑步比步行每分钟至少多 10 个同脚周期，实测最小差 '+min(...deltas).toFixed(1)+first(q.gaits)),
    row('FN-02','落地接首招异常',q.flows.length,0,'例',
      '12 例，原地跳与助跑跳。起跳、落地、挥动、命中各一次，按对应动作标记判定并回到待机'+first(q.flows)),
    row('FN-03','基础动作骨架失真',q.invalid,0,'帧',
      q.frames+' 帧，30 / 60 / 120 Hz。矩阵有限，四元数长度误差 ≤0.000001，四肢骨长按比例误差 ≤0.001 mm'+(q.badAt?'。首例 '+q.badAt:'')),
    row('FN-04','基础动作鞋底穿地',q.depth<1e-6?0:q.depth,5,'mm',
      '世界坐标下按鞋底椭圆最低点计，含起步、跳跃、落地及后续首招。'+(q.depth>1e-6?'最深 '+q.deepAt:'未见穿地')),
    row('FN-05','基础动作脚踝速度峰值',q.speed,18,'m/s',
      '相邻画面帧脚踝世界坐标三维距离除以时间，检测瞬移。峰值 '+(q.fastAt||'无移动')),
    row('FN-06','跳跃姿态缺失',q.poses.length,0,'例',
      '12 例原地或助跑跳、156 例冲刺跳。根高峰值 600±10 mm，预压和落地时骨盆下沉各 ≥20 mm，空中收腿 40–500 mm（按体型归一）。双脚腾空后至少一脚接地'+first(q.poses))
  ]
}
