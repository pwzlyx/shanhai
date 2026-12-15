// Pure kinematic experiment. No renderer or external dependency is needed.
// Optional --v10 also exercises the existing game's rig in CPU memory.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const source=new URL('../../../design/vol3/book/poses.js',import.meta.url)
const pose=runInNewContext(readFileSync(source,'utf8')+'\nzhengPose',{})
const home=pose('swipe',0)
const feet=['LF','RF','LH','RH']
const {sin,cos,hypot,PI,abs}=Math
const [v,r,cycle,duty]=[1.5,2.5,1.2,.78]
const ahead=cycle*duty/2
const mm=x=>+(1000*x).toFixed(2)||0
const round=x=>+x.toFixed(3)
function arc(s,sign){ // metres along a circle of fixed curvature, +X right, +Z forward
 const a=sign*s/r
 return {x:sign*r*(1-cos(a)),z:sign*r*sin(a),a}
}
function point({x,z,a},leg){
 const [u,,w]=home[leg][3]
 return [x+u*cos(a)+w*sin(a),z-u*sin(a)+w*cos(a)]
}
function diff(a,b){return hypot(a[0]-b[0],a[1]-b[1])}
const rows=[]
for(const sign of [1,-1]){
 const omega=sign*v/r
 const target=arc(v*ahead,sign)
 // Isolate JUST the root-translation branch. Both share future orientation.
 const linear={x:0,z:v*ahead,a:target.a}
 const signed=omega*180/PI*cycle<5?linear:target
 const symmetric=abs(omega*180/PI)*cycle<5?linear:target
 const accel=1.0 // m/s², fixed curvature, accelerates for the entire prediction interval
 const faster=arc(v*ahead+.5*accel*ahead**2,sign)
 for(const leg of feet){
  const [u,,w]=home[leg][3]
  const speed=hypot(omega*w,v-omega*u)
  const h=1e-5
  const delta=diff(point(arc(v*h,sign),leg),point(arc(-v*h,sign),leg))/(2*h)
  assert(abs(speed-delta)<1e-8)
  const error=(a,b)=>mm(diff(point(a,leg),point(b,leg)))
  rows.push({turn:sign===1?'R':'L',leg,speed:round(speed),linearMm:error(linear,target),
   signedMm:error(signed,target),symmetricMm:error(symmetric,target),speedChangeMm:error(target,faster)})
 }
}
for(const a of rows.slice(0,4)){
 const b=rows.find(b=>b.turn==='L'&&b.leg[0]!==a.leg[0]&&b.leg[1]===a.leg[1])
 assert.equal(a.speed,b.speed)
 assert.equal(a.speedChangeMm,b.speedChangeMm)
 assert.equal(a.symmetricMm,b.symmetricMm)
 assert.equal(a.signedMm,0)
 assert(b.signedMm>0)
}
console.log('Forecast from touchdown to support midpoint (s):',round(ahead))
console.table(rows)
if(process.argv.includes('--v10')){
 const {makeBeast}=await import('../../../work/v10/Shanhai-X-src/beast.js')
 const actor=makeBeast()
 function run(hz,sign,period,amplitude=1.5,meanSpeed=3,offset=0){
  // Positive speed with sinusoidal variation. No opponents or scenery.
  // Offset only changes the starting phase of the speed curve, not the foot sequence.
  actor.reset()
  const anchors=new Map(),steps=[]
  let peak=0,onset=0,parts=0,shortest=Infinity,when,actualLengthDelta
  const dt=1/hz
  const F=2*PI/period
  for(let i=0;i<=hz*5;i++){
   const t=i*dt
   const speed=meanSpeed-amplitude*cos(F*t+offset)
   const s=meanSpeed*t-amplitude*(sin(F*t+offset)-sin(offset))/F
   const {x,z,a}=sign?arc(s,sign):{x:0,z:s,a:0}
   actor.root.position.set(x,0,z)
   actor.root.rotation.y=a
   actor.update({x,z,a,time:t,dt,state:'chase',speed:speed/4.65})
   actor.root.updateMatrixWorld(true)
   for(const foot of actor.feet){
    const key=(foot.side===-1?'L':'R')+(foot.front?'F':'H')
    const m=foot.paw.matrixWorld.elements
    const position=[m[12],m[14]]
    assert(position.every(Number.isFinite))
    if(!foot.planted){anchors.delete(key);continue}
    if(!anchors.has(key)){
     anchors.set(key,{position,t})
     if(t>=1)steps.push({key,t,position})
    }
    const anchor=anchors.get(key)
    if(anchor.t<1)continue // skip warm-up and already active stances
    parts++
    peak=Math.max(peak,diff(position,anchor.position))
    const d=foot.hip.distanceTo(foot.ankle)
    const margin=foot.upperLength+foot.lowerLength-d
    if(margin<shortest){
     shortest=margin
     when=key+'@'+t.toFixed(4)
     actualLengthDelta=mm(foot.upper.scale.y+foot.lower.scale.y-foot.upperLength-foot.lowerLength)
    }
    if(d>foot.upperLength+foot.lowerLength+1e-6)onset++
   }
  }
  assert(parts>0&&steps.length>=12&&Number.isFinite(peak)&&Number.isFinite(shortest))
  const stride={inner:[],outer:[]},last={}
  for(const step of steps){
   if(step.key[1]!=='F')continue
   if(last[step.key]){
    const d=diff(step.position,last[step.key])
    const side=step.key[0]===(sign===-1?'L':'R')?'inner':'outer'
    stride[side].push(d)
   }
   last[step.key]=step.position
  }
  const mean=a=>round(a.reduce((s,x)=>s+x,0)/a.length)
  return {hz,turn:sign===0?'straight':sign>0?'R':'L',meanSpeed,amplitude,period,steps:steps.length,support:parts,
   slipMm:mm(peak),marginMm:mm(shortest),over:onset,when,boneDiffMm:actualLengthDelta,innerM:sign?mean(stride.inner):'-',outerM:sign?mean(stride.outer):'-'}
 }
 console.log('V10 world joint origins during support, 1..5 s. Period in seconds.')
 console.table([60,120,240].flatMap(hz=>[run(hz,0,2,0),run(hz,0,2,0,4.5),run(hz,0,4),...[0,1,-1].map(sign=>run(hz,sign,2))]))
 // Changing timing relative to the gait cycle can reverse a single-run result.
 const sweep=[]
 for(const hz of [120,240])for(const period of [2,4]){
  const margins=Array.from({length:8},(_,i)=>run(hz,0,period,1.5,3,i*PI/4).marginMm)
  sweep.push({hz,period,failures:margins.filter(m=>m<0).length,minMm:Math.min(...margins),maxMm:Math.max(...margins),margins:margins.join(' ')})
 }
 console.table(sweep)
}
