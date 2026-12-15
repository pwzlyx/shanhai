// Recovery of a single connected first attack. The world root has already stopped.
import {makeBiped} from '../biped.js'
import {greatsword} from '../greatsword.js'
import {animateBiped} from '../humanoid.js'
import {Vector3} from 'three'
const lo=.63, seconds=greatsword.rules.attacks[0].seconds,sole=.112
const clamp=t=>Math.min(1,Math.max(0,t))
const smooth5=u=>u*u*u*(10+u*(-15+6*u))
export const state=(t,dt)=>({time:t*seconds,dt,sheathed:false,state:'slash',combo:0,chain:0,struck:true,connected:true,t,a:0,x:0,y:0,z:0})
const endpoints=[0,1].map(i=>[lo,1].map(t=>{const f={};greatsword.feet(state(t,0),i,f);return f}))
export function trajectory(plan,i,t,f){
 const u=clamp(((t-lo)/(1-lo)-plan[i].a)/(plan[i].b-plan[i].a))
 const [from,to]=endpoints[i]
 // The foot rises before moving horizontally. Velocity & acceleration match rest at either end.
 const w=smooth5(clamp((u-.082)/.836))
 for(const k of ['x','z','yaw'])f[k]=from[k]+(to[k]-from[k])*w
 f.y=sole+plan[i].h*(4*u*(1-u))**3
 f.pitch=0;f.plant=+(u===0||u===1)
}
export function withPlan(plan){
 if(!plan)return greatsword
 return {...greatsword,feet(s,i,f){
  greatsword.feet(s,i,f)
  if(s.state==='slash'&&s.combo===0&&s.connected&&!s.draw&&s.t>=lo)trajectory(plan,i,s.t,f)
 }}
}
const point=b=>new Vector3().setFromMatrixPosition(b.matrixWorld)
export function evaluate(plan,count=74,details=false){
 const ch=animateBiped(makeBiped(),withPlan(plan))
 const paths=[],slip=[0,0],touch=[0,0],height=[0,0]
 let gap=0,effort=0,load=0,speed=0,contact=0,under=0
 const dt=(1-lo)*seconds/count
 for(let k=0;k<=count;k++){
  const t=lo+(1-lo)*k/count
  ch.update(state(t,dt))
  ch.root.updateMatrixWorld(true)
  const rig=ch.rig,foot=rig.limbs.map(l=>point(l.ankle)),knee=rig.limbs.map(l=>point(l.shin)),pelvis=point(rig.body)
  let flat=0
  const row={foot,knee,pelvis}
  if(details){row.tip=point(ch.tip);row.t=t}
  for(let i=0;i<2;i++){
   const p=foot[i],y=p.y-sole,grounded=Math.abs(y)<=.004
   height[i]=Math.max(height[i],y);under=Math.max(under,-y)
   if(grounded)flat++
   if(k){
    const q=paths[k-1].foot[i],d=Math.hypot(p.x-q.x,p.z-q.z)
    if(grounded&&Math.abs(q.y-sole)<=.004){slip[i]+=d;touch[i]++}
    speed=Math.max(speed,p.distanceTo(q)/dt)
    if(k>1){
     const dd=p.clone().sub(q).sub(q).add(paths[k-2].foot[i]).length()/dt**2
     const bend=knee[i].clone().addScaledVector(paths[k-1].knee[i],-2).add(paths[k-2].knee[i]).length()/dt**2
     effort+=dt*(dd*dd+.22*bend*bend)
    }
   }
  }
  if(!flat)gap++
  if(flat===1){
   // Pelvis to supporting foot is only a kinematic proxy, not a balance simulation.
   const fixed=Math.abs(foot[0].y-sole)<=.004?foot[0]:foot[1]
   load+=dt*((fixed.x-pelvis.x)**2+(fixed.z-pelvis.z)**2)
   contact++
  }
  paths.push(row)
 }
 const score=slip.reduce((a,b)=>a+b)*110+effort*.005+load*100+gap*1000+under*200+Math.max(0,speed-1.45)**2*4
 return {score,gap,slip,touch,height,effort,load,speed,under,contact,...(details?{paths}:{})}
}
// Fast filter on coarse samples. The archived plan is separately retested
// at seven densities, including 8000 intervals and full rig comparisons.
export const speedCap=1.45
export const eligibleRecovery=(m,count)=>m.gap===0 && m.under<=.0001 &&
  m.touch.every(n=>n>=count/2) && m.slip.every(d=>d<=.005) && m.speed<=speedCap
export function search(){
 let best=null,tried=0,eligible=0
 // Both possible orders, 7 phase divisions, 3 double support durations, 4 clearances per foot.
 for(let first=0;first<2;first++)for(let i=-3;i<=3;i++)for(const gap of [.02,.05,.08])
 for(const a of [.031,.038,.045,.052])for(const b of [.031,.038,.045,.052]){
  const split=.5+i*.025
  const plan=[{a:0,b:split-gap/2,h:a},{a:split+gap/2,b:1,h:b}]
  if(first)plan.reverse()
  const m=evaluate(plan,60);tried++
  if(!eligibleRecovery(m,60))continue
  eligible++
  if(!best||m.score<best.score)best={plan,score:m.score}
 }
 return {plan:null,score:null,...best,tried,eligible}
}
