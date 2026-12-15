import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {makeBeast} from './beast.js'
import {Duel,watch} from './duel.js'

// No rendering required. Coordinates are in world metres, time in seconds.
const animal=makeBeast()
const point=new Vector3()
const links=animal.feet.flatMap(l=>[l.upper,l.lower,l.wrist,l.paw])
function step(a,s){
 a.root.position.set(s.x||0,s.y||0,s.z||0);a.root.rotation.y=s.a||0
 a.update(s);a.root.updateMatrixWorld()
}
function support(a,scenario='forward',hz=60){
 a.reset?.()
 // The same above-ground tolerance works against the old geometry-only rig.
 const feet=a.feet?.map(l=>l.paw)??[4,8,12,16].map(i=>a.root.children[0].children[i])
 let total=0,time=0,max=0
 const prev=feet.map(()=>new Vector3())
 for(let i=0;i<3*hz;i++){
  let t=i/hz,A=t*1.73
  const [x,z,yaw]=scenario==='forward'?[0,4.64*t,0]:scenario==='lateral'?[1.92*t,0,0]:
   scenario==='pivot'?[0,0,A]:[2.82*(1-Math.cos(A)),2.82*Math.sin(A),A]
  step(a,{x,z,a:yaw,state:'chase',time:t,dt:1/hz,speed:scenario==='lateral'?.36:scenario==='pivot'?0:.815})
  feet.forEach((paw,j)=>{
   point.setFromMatrixPosition(paw.matrixWorld)
   if(t>.33&&point.y<=.227&&prev[j].y<=.227){
    const movement=Math.hypot(point.x-prev[j].x,point.z-prev[j].z)
    time+=1/hz;total+=movement;max=Math.max(max,movement)
   }
   prev[j].copy(point)
  })
 }
 return {mean:total/time,max,groundRatio:time/(4*(3-.33))}
}
const rates=[30,60,120]
const rows=[]
const legacy=process.argv[2]?(await import(process.argv[2])).makeBeast():null
for(const hz of rates)for(const name of ['forward','lateral','pivot','curve']){
 const stats=support(animal,name,hz)
 const old=legacy&&support(legacy,name,hz)
 assert(stats.groundRatio>.37&&stats.groundRatio<.61,'Expected both swing and stance')
 assert(stats.max<.006&&stats.mean<.01,'Paw slipped during '+name+' at '+hz+' Hz')
 rows.push({hz,name,mean:+stats.mean.toFixed(5),max:+stats.max.toFixed(5),ground:+stats.groundRatio.toFixed(2),
   ...(old?{priorMean:+old.mean.toFixed(5),priorMax:+old.max.toFixed(5)}:{})})
}
console.table(rows)

for(const hz of rates){
 const d=new Duel(),dt=1/hz
 animal.reset()
 let worstPaw=0,worstLeg=0,worstJaw=0,worstAt='',lastJaw=0,maxLegAt=''
 const jaw=animal.root.children[0].children[0].children[0].children[0]
 const prev=animal.feet.map(()=>new Vector3()),samples=new Set()
 for(let i=0;i<100*hz&&!d.result;i++){
  for(let j=0;j<120/hz;j++){watch(d);d.tick(1/120)}
  const {p,b}=d
  const sample={...b,t:Math.min(1,b.t),time:i*dt,dt,targetX:p.x,targetZ:p.z}
  step(animal,sample)
  samples.add(b.state+(b.state==='attack'?b.move:''))
  for(const node of links)assert(node.matrixWorld.elements.every(Number.isFinite))
  animal.feet.forEach((l,k)=>{
   point.setFromMatrixPosition(l.paw.matrixWorld)
   const speed=point.distanceTo(prev[k])*hz
   const scale=Math.max(l.upper.scale.y,l.lower.scale.y)
   if(i&&speed>worstPaw){worstPaw=speed;worstAt=[k,b.state,b.move,b.t.toFixed(2),d.clock.toFixed(2)].join(' ')}
   if(scale>worstLeg){worstLeg=scale;maxLegAt=[k,b.state,b.move,b.t.toFixed(2),d.clock.toFixed(2)].join(' ')}
   prev[k].copy(point)
  })
  if(i)worstJaw=Math.max(worstJaw,Math.abs(jaw.rotation.x-lastJaw)*hz)
  lastJaw=jaw.rotation.x
  if(i%36===0){
   const snap=links.map(l=>l.matrixWorld.elements.slice())
   step(animal,{...sample,dt:0})
   links.forEach((l,j)=>assert.deepEqual(l.matrixWorld.elements,snap[j]))
  }
 }
 assert(worstLeg<1.35,'Unexpected leg stretch')
 assert(worstJaw<5,'Discontinuous jaw movement')
 assert(worstPaw<46,'Foot teleported')
 console.log(hz,'Hz',d.result,[...samples].join(' '),{worstPaw,worstAt,worstLeg,maxLegAt,worstJaw})
}

function snapshot(){
 animal.reset()
 step(animal,{state:'idle',time:1.23,dt:1/60,x:-1,z:1,a:.32})
 return links.map(l=>l.matrixWorld.elements.slice())
}
const first=snapshot()
for(let i=1;i<12;i++)step(animal,{state:'chase',time:i/60,dt:1/60,x:-1,z:1+i*.1,a:.32})
assert(animal.feet.some(leg=>leg.step))
assert.deepEqual(snapshot(),first)
for(const move of ['claw','dash','leap','burst'])for(const state of ['wind','attack','recover','stun','dead']){
 for(let i=0;i<=60;i++){
  step(animal,{state,move,t:i/60,time:i/60,dt:1/60,x:-1,z:1,a:.32,hit:i===20?1:0})
  for(const node of links)assert(node.matrixWorld.elements.every(Number.isFinite))
 }
}
assert.deepEqual(snapshot(),first)
console.log('Quadruped poses, freeze and reset passed')
