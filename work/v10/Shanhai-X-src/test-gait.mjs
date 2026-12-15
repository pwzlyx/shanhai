import assert from 'node:assert/strict'
import {createGait} from './gait.js'
const {abs,max,min,hypot,sin,cos}=Math
let pairs=0,peakSlide=0,worstSeparation=2,worstFrame=0
function scenario(vx,vz,turn,hz,scale=1,duration=2.4){
 const dt=1/hz,g=createGait({scale}),s={state:'idle',x:0,z:0,a:0,dt}
 const prev=[null,null]
 let locks=0,contacts=0,air=0,peak=0,pivot=0,clearance=2,minDist=2,drift=0
 g.update(s)
 for(let i=0;i<Math.round((duration+1)*hz);i++){
  if(i<Math.round(duration*hz)){
   s.state='run';s.sprinting=vz>=7;s.a+=dt*turn
   s.x+=scale*dt*(vx*cos(s.a)+vz*sin(s.a));s.z+=scale*dt*(vz*cos(s.a)-vx*sin(s.a))
  }else{s.state='idle';s.sprinting=false}
  const o=g.update(s)
  const [a,b]=o.feet
  minDist=min(minDist,hypot(a.x-b.x,a.y-b.y,a.z-b.z)/scale)
  for(const [j,f] of o.feet.entries()){
   const x=f.x*cos(s.a)+f.z*sin(s.a)+s.x,z=f.z*cos(s.a)-f.x*sin(s.a)+s.z
   const p=prev[j]
   if(p){
    if(p.plant&&f.plant){
     pairs++
     drift=max(drift,hypot(x-p.x,z-p.z))
     if(i<duration*hz)locks++
    }
    if(f.plant&&!p.plant)contacts++
    peak=max(peak,hypot(p.u-f.x,p.v-f.z,p.y-f.y)/scale)
   }
   if(f.y/scale>.148)air++
   pivot=max(pivot,abs(f.yaw))
   const toe=f.pitch>=0?.205:.093
   clearance=min(clearance,f.y/scale-.112*cos(f.pitch)-toe*abs(sin(f.pitch)))
   prev[j]={x,z,u:f.x,v:f.z,y:f.y,plant:f.plant}
  }
 }
 const o=g.update({...s,dt:0})
 assert(o.feet.every(f=>f.plant&&abs(f.y/scale-.112)<1e-6))
 assert(o.run<.001&&o.sprint<.001)
 assert(air>0&&contacts>0,'never stepped')
 assert(locks>0,'missing supporting beat')
 assert(drift<1e-6,'grounded target drift')
 assert(peak<.19*60/hz,'abrupt leg displacement')
 assert(clearance>-.00001,'sole below ground')
 assert(minDist>.15,'ankles crossing')
 peakSlide=max(peakSlide,drift);worstSeparation=min(worstSeparation,minDist)
 worstFrame=max(worstFrame,peak*hz)
 if(process.env.DEBUG&&hz===60)console.log({vx,vz,turn,locks,contacts,air,peak,pivot,clearance,minDist,drift})
 return contacts
}

const cases=[
 [0,.24,0],[0,1.36,0],[0,2.65,0],[0,4.81,0],[0,7.05,0],
 [0,-4.81,0],[-2.65,0,0],[4.81,0,0],[2.65,1.1,.5],
 [0,0,1],[0,0,7],[0,0,11],[0,4.81,8],[0,2.7,0,undefined,.09]
]
for(const [x,z,w,scale,duration] of cases){
 const tests=[30,60,120,144].map(hz=>scenario(x,z,w,hz,scale,duration))
 assert(max(...tests)-min(...tests)<=3,'frame-rate dependent step counts '+[x,z,w,tests])
}
scenario(0,4.81,0,60,1.22)
// Running draw, shoulder check and different movement directions. World
// travel is deliberately independent from the requested / normalized speed.
const locomotion=createGait(),dt=1/60
let x=0,z=0,v=0
for(const [state,target,count] of [
 ['idle',0,6],['run',7.05,38],['sheathe',2.04,30],['heal',1.36,32],
 ['charge',0,48],['brace',2,12],['slash',1,35],['roll',4.1,30],['hurt',-1,25],['guard',0,54]
]){
 for(let i=0;i<count;i++){
  v+=(target-v)*.29;x+=v*dt*.42;z+=v*dt*.91
  const o=locomotion.update({x,z,a:.19,dt,state,sprinting:target>6})
  assert(o.feet.every(f=>Object.values(f).every(Number.isFinite)))
  assert(o.sprint>=0&&o.sprint<=1&&o.run>=0&&o.run<=1)
  if(['brace','slash','roll','hurt'].includes(state))assert(o.feet.every(f=>!f.plant))
 }
}
assert(locomotion.update({dt:0}).feet.every(f=>f.plant))
const g=createGait()
const initial=structuredClone(g.update({state:'idle',dt:0}))
g.update({state:'run',dt:1/60,x:.04,z:0})
const locked=structuredClone(g.update({state:'run',dt:1/60,x:.08,z:.04}))
assert.deepEqual(g.update({state:'roll',dt:0,x:20,z:1}),locked)
g.reset()
assert.deepEqual(g.update({state:'idle',dt:0}),initial)
console.log('Gait checks passed. Planted sample pairs:',pairs,
 'maximum target displacement (m):',peakSlide.toExponential(2),
 'minimum ankle separation (m):',worstSeparation.toFixed(3),
 'peak root-relative speed (m/s):',worstFrame.toFixed(2))
