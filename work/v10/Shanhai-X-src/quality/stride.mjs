// Straight stops. Sample the solved skeleton, independently of gait flags,
// using the same 120 Hz simulation and interpolated pose as live play.
import {pathToFileURL} from 'node:url'
import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {hunter} from '../loadout.js'
import {trainingKit} from '../example-moveset.js'
import {Duel} from '../duel.js'
import {Presentation} from '../pose-clock.js'

const {abs,min,max,hypot,cos,PI}=Math
const levels=['慢走','跑步','冲刺']
// 18 release times span a full walking, running, or sprint cycle. The
// 7-tick stride puts releases both on and between rendered frames.
const releases=Array.from({length:18},(_,i)=>144+i*7)
const flatLimit=cos(2*PI/180)
const sole=m=>m[13]-.112*m[5]+.056*m[9]-hypot(.072*m[1],.149*m[9])

function stop(kit,hz,mode,release){
 const rig=makeBiped(kit.profile),motion=animateBiped(rig,kit.weapon)
 const d=new Duel(()=>{},false,kit.weapon.rules),clock=new Presentation()
 const {root,limbs,profile:{scale}}=rig
 d.ai=()=>{}
 Object.assign(d.p,{a:PI,x:0,z:9})
 Object.assign(d.b,{x:-13,z:-6})
 Object.assign(d.keys,{walk:mode===0,sprint:mode===2})
 const label=kit.weapon.id+' '+levels[mode]+' '+hz+' Hz，第 '+release+' 步松键'
 const contacts=limbs.map(()=>({flat:false,drift:0,lift:0}))
 let gap=0,flight=0,air=0,slide=0,at=0,unstable=0,pairs=0,depth=0
 let footSpeed=0
 for(let tick=1;tick<=release+120;tick++){
  d.keys.y=+(tick>60&&tick<=release)
  clock.beforeStep(d)
  d.tick(1/120)
  if(tick%(120/hz))continue
  const s={...clock.read(d,.5).p,dt:1/hz,time:tick/120}
  root.position.set(s.x,s.y,s.z);root.rotation.y=s.a
  motion.update(s);root.updateMatrixWorld(true)
  const stopping=tick>release,lowSpeed=hypot(s.vx,s.vz)<=.5
  let floor=Infinity,both=true
  for(const [j,l] of limbs.entries()){
   const m=l.ankle.matrixWorld.elements,c=contacts[j]
   if(!m.every(Number.isFinite))throw Error(label+' 脚踝矩阵无效')
   const x=m[12],z=m[14],h=sole(m),flat=abs(m[13]/scale-.112)<=.004&&m[5]/scale>=flatLimit
   floor=min(floor,h);depth=max(depth,-h*1000)
   if(!stopping&&tick>60)c.lift=max(c.lift,h)
   if(stopping){
    // True world displacement in millimetres, even on the shorter rig.
    if(flat&&c.flat){
     pairs++;c.drift+=1000*hypot(x-c.x,z-c.z)
     if(c.drift>slide){slide=c.drift;at=tick}
    }else c.drift=0
    footSpeed=max(footSpeed,hypot(x-c.x,m[13]-c.y,z-c.z)*hz)
    // Heading is pi. The two final ankle targets must be close to rest.
    if(!flat||hypot((s.x-x)/scale-l.side*.193,(s.z-z)/scale-l.side*.153)>.060)both=false
   }
   c.x=x;c.y=m[13];c.z=z;c.flat=flat
  }
  // Allow the normal airborne phase at speed. Measure support after release.
  if(stopping&&lowSpeed){
   air=floor>.004*scale?air+1:0
   gap=max(gap,floor*1000);flight=max(flight,1000*air/hz)
  }
  if(tick>=release+90&&!both)unstable++
 }
 return {label,gap,flight,slide,at,depth,footSpeed,
   ok:contacts.every(c=>c.lift>.025)&&unstable===0&&pairs>=hz/3&&depth<=1&&footSpeed<=18}
}

export function checkStride(){
 const rows=[]
 for(const kit of [hunter,trainingKit])for(const hz of [30,60,120])
  for(let mode=0;mode<3;mode++)for(const at of releases)rows.push(stop(kit,hz,mode,at))
 const unsupported=rows.filter(x=>x.flight>0),bad=rows.filter(x=>!x.ok)
 const peak=k=>max(...rows.map(r=>r[k])).toFixed(2)
 const worst=rows.reduce((a,b)=>a.slide>b.slide?a:b)
 return [
  {id:'BR-01',name:'直线刹停后低速双脚离地',value:unsupported.length,limit:0,unit:'例',
   detail:rows.length+' 例，两套体型 × 三档帧率 × 走跑冲刺 × 18 个松键时点。速度 ≤0.5 m/s 时，至少一脚的鞋底椭圆距地 ≤4 mm（按体型缩放）。较低鞋底距地峰值 '+peak('gap')+' mm，超限最长 '+peak('flight')+' ms'+(unsupported.length?'。首例 '+unsupported[0].label:'')},
  {id:'BR-02',name:'刹停单次平脚接地累计滑移',value:worst.slide,limit:5,unit:'mm',
   detail:'松键后 1 秒内，连续平脚帧累计世界水平路程，落差按体型归一至 ±4 mm，倾角 ≤2°。最大值 '+worst.label+'，第 '+worst.at+' 步'},
  {id:'BR-03',name:'起步与刹停复位异常',value:bad.length,limit:0,unit:'例',
   detail:'两脚在移动中各离地 >25 mm，停步后连续接地帧对合计 ≥1/3 秒，最后 0.25 秒双脚平放且距待机目标 ≤60 mm（体型归一）。鞋底穿地 ≤1 mm，刹停踝速 ≤18 m/s，实测 '+peak('depth')+' mm、'+peak('footSpeed')+' m/s'+(bad.length?'。首例 '+bad[0].label:'')}
 ]
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const row of checkStride()){
  const ok=Number.isFinite(row.value)&&row.value>=0&&row.value<=row.limit
  console.log(ok?'通过':'失败',row.id,row.name,+row.value.toFixed(4),row.unit,row.detail)
  if(!ok)process.exitCode=1
 }
}
