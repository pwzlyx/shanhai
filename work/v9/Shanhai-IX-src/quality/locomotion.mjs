import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {greatsword} from '../greatsword.js'
import {Duel} from '../duel.js'

const rates=[30,60,120]
const trials=[
 ['直跑',4.81,0],['冲刺',7.05,0],
 ['横移+',2.65,Math.PI/2],['横移−',2.65,-Math.PI/2],
 ['后退',2.65,Math.PI]
]
const {cos,sin,abs,hypot,min,max}=Math

// Replay the same fixed-step root at three render rates. Include 0.5 s of
// acceleration before sampling [0.5 s, 3.5 s). Deliberately omit camera and AI.
// +/- lateral directions are relative to the +Z heading, in rig coordinates.
function measure([label,speed,turn],hz){
 const rig=makeBiped(), actor=animateBiped(rig,greatsword)
 const d=new Duel(), p=d.p
 Object.assign(p,{x:0,z:0,y:0,vx:0,vz:0,a:.37,sprinting:speed>6,sheathed:speed>3})
 const feet=rig.limbs.map(()=>({flat:false,contacts:0,pairs:0,drift:0,bouts:0}))
 let peak=0,depth=0,width=Infinity,frames=0,peakTime=0
 for(let tick=0;tick<420;tick++){
  if(tick)d.run(1/120,p.a+turn,1,speed)
  if(tick%(120/hz))continue
  const time=tick/120
  rig.root.position.set(p.x,0,p.z)
  rig.root.rotation.y=p.a
  actor.update({...p,time,dt:1/hz,state:p.speed>.053?'run':'idle'})
  rig.root.updateMatrixWorld(true)
  if(tick<60)continue
  frames++
  for(let j=0;j<2;j++){
   const f=feet[j], m=rig.limbs[j].ankle.matrixWorld.elements
   const x=m[12],y=m[13],z=m[14]
   if(!m.every(Number.isFinite))throw Error(label+' '+hz+' Hz '+time+' s 脚踝矩阵无效')
   // The unit-scale boot in hero.js has a 112 mm ankle-to-sole distance.
   // A flat contact needs both the right height and the right inclination.
   const flat=abs(y-.112)<=.004&&m[5]>=Math.cos(2*Math.PI/180)
   // Continuous ellipse enclosing the bottom 20-sided boot ring from hero.js.
   // Its minimum world Y also detects heel/toe penetration on tilted frames.
   const floor=y-.112*m[5]+.056*m[9]-hypot(.072*m[1],.149*m[9])
   depth=max(depth,-floor*1000)
   if(flat){
    f.contacts++
    if(f.flat){
     f.pairs++
     // Sum travelled distance within one continuous planted bout. Integrating
     // per bout also detects a slow slide that stays below a per-frame cap.
     f.drift+=1000*hypot(x-f.x,z-f.z)
     if(f.drift>peak){peak=f.drift;peakTime=time}
    }else{f.bouts++;f.drift=0}
   }
   f.flat=flat
   f.x=x;f.z=z
  }
  const dx=feet[1].x-feet[0].x, dz=feet[1].z-feet[0].z
  width=min(width,1000*(dx*cos(p.a)-dz*sin(p.a)))
 }
 return {label,hz,peak,peakTime,width,depth,
  coverage:feet.map(f=>100*f.contacts/frames),
  pairs:feet.map(f=>100*f.pairs/(frames-1)),
  bouts:feet.map(f=>f.bouts)}
}

const where=r=>r.label+' '+r.hz+' Hz'
const metric=(id,name,value,limit,unit,detail)=>({
 id,name,value:+value.toFixed(6),limit,unit,detail
})

export function checkLocomotion(){
 const rows=trials.flatMap(t=>rates.map(hz=>measure(t,hz)))
 const peak=rows.reduce((a,b)=>a.peak>b.peak?a:b)
 const narrow=rows.reduce((a,b)=>a.width<b.width?a:b)
 const deepest=rows.reduce((a,b)=>a.depth>b.depth?a:b)
 const samples=rows.flatMap(r=>r.coverage)
 const invalid=rows.reduce((n,r)=>n+r.coverage.filter((v,i)=>
  v<20||v>60||r.pairs[i]<12||r.bouts[i]<4||r.bouts[i]>12).length,0)
 let spread=0,caseName=''
 for(const [label] of trials)for(let side=0;side<2;side++){
  const v=rows.filter(r=>r.label===label).map(r=>r.coverage[side])
  const diff=max(...v)-min(...v)
  if(diff>spread){spread=diff;caseName=label}
 }
 const count=rows.length*2
 return [
  metric('LO-01','单脚接地覆盖异常',invalid,0,'组',
   count+' 组单脚，各 3 秒。接地占比 20–60%，连续接地帧对占比 ≥12%，接地段数 4–12。实测占比 '+min(...samples).toFixed(1)+'–'+max(...samples).toFixed(1)+'%'),
  metric('LO-02','单次接地累计滑移峰值',peak.peak,15,'mm',
   where(peak)+'，峰值采样在 '+peak.peakTime.toFixed(3)+' 秒。相邻两帧踝高 112±4 mm、倾角 ≤2° 时累加水平路程，离地清零'),
  metric('LO-03','鞋底穿地峰值',deepest.depth,1,'mm',
   '所有采样帧检测鞋底椭圆最低点，包含脚尖与脚跟。'+(deepest.depth<1e-6?'未见穿地':where(deepest))),
  metric('LO-04','脚踝横向间距不足量',max(0,144-narrow.width),0,'mm',
   '按角色横轴计算有符号间距，低于鞋底宽度 144 mm 计不足。最窄 '+narrow.width.toFixed(1)+' mm，'+where(narrow)),
  metric('LO-05','跨帧率接地占比最大差',spread,3,'百分点',
   '同一路径同一只脚在 30、60、120 Hz 下的最大差。最大差场景为'+(caseName||'各场景相同')),
  {...metric('LO-06','接地滑移改进目标',peak.peak,5,'mm',
   '与 LO-02 同口径，目标是将一次接地的滑移压到 5 mm 以内。'),goalOnly:true}
 ]
}

