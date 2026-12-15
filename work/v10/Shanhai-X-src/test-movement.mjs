import assert from 'node:assert/strict'
import {Duel} from './duel.js'
import {movementProfile,jumpProfile,jumpPhase,defineMovement} from './movement.js'
import {Presentation} from './pose-clock.js'

const dt=1/120
function close(actual,expected,tol=1e-8){
 assert(Math.abs(actual-expected)<=tol,actual+' differs from '+expected)
}
// Use real input resolution, simulation, arena limits and collisions. The
// enemy is recovering away from the test line and can still inflict hits.
function fixture(sheathed=true,profile=movementProfile){
 const events=[],clock=new Presentation()
 const d=new Duel(name=>events.push([name,Math.round(d.clock*120)]),false,undefined,profile)
 Object.assign(d.p,{x:0,z:0,a:0,sheathed})
 Object.assign(d.b,{x:10,z:-8,state:'recover',d:60})
 d.keys.yaw=Math.PI
 function tick(n=1){for(let j=0;j<n;j++){clock.beforeStep(d);d.tick(dt)}}
 return {d,events,clock,tick,p:d.p,k:d.keys}
}

// Walking is a speed modifier. It keeps the normal locomotion and action
// transitions and takes precedence over sprint even when a weapon is drawn.
for(const [sheathed,walk,sprint,speed] of [
 [true,true,false,1.65],[false,true,true,1.65],
 [true,false,false,4.81],[false,false,false,2.65],[true,false,true,7.05]
]){
 const {d,k,p,tick}=fixture(sheathed)
 Object.assign(k,{y:1,walk,sprint})
 tick(168)
 assert.equal(p.state,'run');assert.equal(p.walking,walk)
 assert.equal(p.sheathed,sheathed);assert.equal(p.sprinting,sprint&&!walk)
 close(p.vz,speed)
 if(walk)close(p.sp,100)
 Object.assign(k,{x:1,y:1})
 tick(168)
 close(Math.hypot(p.vx,p.vz),speed)
 Object.assign(k,{x:0,y:0})
 tick(60)
 assert.equal(p.state,'idle');assert(!p.sprinting&&!p.walking)
 d.press('jump');d.clearInput();tick()
 assert.equal(p.state,'idle')
}
{
 const {d,k,p,tick,events}=fixture(true,{walk:1.31,jump:{flight:.5,height:.47}})
 Object.assign(k,{walk:true,y:1});tick(180)
 close(p.vz,1.31)
 d.press('jump');tick(43)
 close(p.d,.75);close(p.y,.47);close(jumpPhase(p.t,p.jumpProfile).height,p.y)
 tick(48)
 assert.deepEqual(events,[['jump',193],['land',253]])
 assert.equal(p.state,'run')
 assert.throws(()=>defineMovement({walk:-1}))
 assert.throws(()=>defineMovement({jump:{takeoff:NaN}}))
 assert.throws(()=>defineMovement({jump:{flight:0}}))
 assert.throws(()=>defineMovement({sprintSpeed:4}))
 assert.equal(movementProfile.walk,1.65)
}

assert.equal(jumpProfile.seconds,.85)
assert.equal(jumpPhase(-1).height,0);assert.equal(jumpPhase(2).height,0)
// Compare fixed 120 Hz simulation traces, including the render interpolation
// path at refresh rates which do not divide 120. The timing oracle uses ticks
// and the intended ballistic path, independently of the movement profile.
function replay(hz,sheathed){
 const {d,p,tick,clock,events}=fixture(sheathed),trace=[]
 d.press('jump')
 let n=0
 for(let frame=1;frame<=hz;frame++){
  const target=frame*120/hz
  for(;n<Math.floor(target);n++){
   if(n===24)d.press('jump')
   tick()
   if(n<102){assert.equal(p.state,'jump');close(p.t,n/102)}
   else assert.equal(p.state,'idle')
   const u=Math.max(0,Math.min(1,(n-12)/72))
   close(p.y,2.4*u*(1-u))
   close(p.inv,0);close(p.sp,100);close(p.x,0);close(p.z,0)
   assert.equal(p.sheathed,sheathed)
   trace.push(p.y)
  }
  const sample=clock.read(d,target-n).p
  assert(sample.y>=0&&sample.y<=.600001)
  if(sample.state==='jump')close(sample.y,jumpPhase(sample.t).height,.00012)
 }
 assert.deepEqual(events,[['jump',13],['land',85]])
 close(Math.max(...trace),.6)
 return trace
}
const reference=replay(120,true)
for(const hz of [30,60,90,120,144])for(const sheathed of [true,false])
 assert.deepEqual(replay(hz,sheathed),reference)

// A free jump preserves takeoff momentum. Opposite steering must not instantly
// reverse the trajectory. Touchdown returns full control to the ground drive.
for(const steer of [0,-1]){
 const {d,p,k,tick}=fixture()
 k.y=1;tick(126)
 const running=p.vz
 k.y=0;d.press('jump');tick(13)
 assert(p.vz>.97*running)
 k.y=steer
 const takeoff=p.vz
 for(let i=0;i<72;i++){
  const prev=p.vz
  tick();assert(Math.abs(p.vz-prev)<=3.2*dt+1e-9)
 }
 assert(p.vz>(steer?.5:.9)*takeoff)
 const touchdown=p.vz,target=steer*4.81
 tick(30)
 close(p.vz,target+(touchdown-target)*Math.exp(-(steer?16:20)*.25))
}

// Jump is not a cancel. There is no second jump, free dodge or aerial hit.
// A late input still uses the same short buffer when the feet recover.
for(const action of ['attack','sweep','roll','guard']){
 const {d,tick,p,events}=fixture(false)
 d.press('jump');tick(20);d.press(action);d.release();d.releaseGuard()
 tick(63);assert.equal(p.state,'jump')
 tick(48);assert.equal(p.state,'idle')
 assert.deepEqual(events.map(e=>e[0]),['jump','land'])
}
for(const action of ['attack','roll']){
 const {d,tick,p,events}=fixture(false)
 d.press('jump');tick(80);d.press(action);d.release()
 tick(23);assert.equal(p.state,'idle');close(p.y,0)
 tick();assert.equal(p.state,action==='attack'?'slash':'roll')
 assert.equal(events.at(-1)[0],action==='attack'?'swing':'roll')
}
for(const action of ['attack','roll','guard']){
 const {d,tick,events}=fixture(false)
 d.press(action);d.release();tick(2);d.press('jump');d.releaseGuard();tick(200)
 assert(!events.some(e=>e[0]==='jump'))
}

// Interrupt before takeoff, at takeoff, rising, at apex, falling and after
// touchdown. Hurt/dead must replace the pose without teleporting the root.
for(const fatal of [false,true])for(const hit of [6,12,23,48,75,84,97]){
 const {d,tick,p,events}=fixture()
 if(fatal)p.hp=1
 d.press('jump');tick(hit+1)
 const before=p.y
 d.hurt()
 assert.equal(p.state,fatal?'dead':'hurt');assert(p.hp<100)
 close(p.y,before);assert.equal(d.result,fatal?'lose':'')
 for(let i=hit+1;i<=119;i++){tick();close(p.y,hit<12?0:reference[i])}
 assert.equal(events.filter(e=>e[0]==='jump').length,+(hit>=12))
 assert.equal(events.filter(e=>e[0]==='land').length,+(hit>=12))
 assert.equal(d.interruptedJump,null);close(p.y,0)
}
console.log('Movement passed: walk/run/sprint, 30–144 Hz playback, 0.60 m apex, takeoff/landing +12/+84 ticks, inputs and 14 damage interruptions')
