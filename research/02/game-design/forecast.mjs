// V10 rig only. No combat system, player, objects, gameplay changes or rendered frames.
import {makeBeast} from '../../../work/v10/Shanhai-X-src/beast.js'
import assert from 'node:assert/strict'
import {driveGround,driveAir,movementProfile} from '../../../work/v10/Shanhai-X-src/movement.js'
const rig=makeBeast(), HZ=120, dt=1/HZ
const paws=rig.feet.filter(f=>f.front).sort((a,b)=>a.side-b.side)
assert.deepEqual(paws.map(p=>p.side),[-1,1])
// Warm up on a straight line ending at the origin. Only after frame zero do paths diverge.
function replay(speed,warm,branch){
  rig.reset()
  const rows=[]
  let x=0,z=-speed*warm*dt
  for(let frame=-warm;frame<=72;frame++){
    const a=frame<=0?0:branch*Math.min(1,frame/54)*Math.PI/2
    if(frame>-warm){x+=speed*dt*Math.sin(a);z+=speed*dt*Math.cos(a)}
    rig.root.position.set(x,0,z);rig.root.rotation.y=a
    rig.update({x,z,a,time:frame*dt,state:'chase',dt})
    rig.root.updateMatrixWorld(true)
    if(frame>=-6)rows.push({x,z,a,h:paws.map(p=>p.paw.matrixWorld.elements[13])})
  }
  return rows
}
const diff=(a,b)=>a>b?0:a<b?1:-1
function predict(prefix){
  const [l,r]=prefix.at(-1).h,[oldL,oldR]=prefix[0].h
  return {alwaysLeft:0,high:diff(l,r),coarse:Math.abs(l-r)<.05?-1:diff(l,r),descending:diff(oldL-l,oldR-r)}
}
function observed(rows,limit){
  for(let i=7;i<rows.length;i++){
    const cross=rows[i].h.map((h,k)=>h<=limit && rows[i-1].h[k]>limit)
    if(cross.some(Boolean))return {side:cross.every(Boolean)?-1:cross.indexOf(true),delay:i-6}
  }
  return {side:-1,delay:-1}
}
const scores=[]
for(const speed of [1.50,4.64]){
 const samples=[]
 for(let warm=120;warm<194;warm++){
   const trials=[-1,0,1].map(b=>replay(speed,warm,b))
   const prefix=trials[0].slice(0,7)
   for(const r of trials)assert.deepEqual(r.slice(0,7),prefix)
   assert(trials[0].at(-1).x<0&&trials[2].at(-1).x>0)
   const guess=predict(prefix)
   if(warm===147&&speed===4.64)console.log('warm 147 straight',JSON.stringify([0,1,2,3,4,5,6,7,8,9,38].map(i=>[i,...trials[1][6+i].h.map(v=>+(v*1000).toFixed(2))])))
   for(const limit of [.227,.25])for(let i=0;i<trials.length;i++){
     samples.push({warm,turn:i-1,limit,guess,...observed(trials[i],limit)})
   }
 }
 for(const limit of [.227,.25])for(const moving of [false,true]){
   const part=samples.filter(s=>!!s.turn===moving&&s.limit===limit)
   const good=part.filter(s=>s.side!==-1)
   const errors=good.filter(s=>s.guess.high!==s.side)
   const delayed=good.filter(s=>s.delay>=12)
   const hits=(arr,k)=>arr.filter(s=>s.side===s.guess[k]).length
   scores.push({speed,limit,path:moving?'bend':'line',total:part.length,unresolved:part.length-good.length,
     left:hits(good,'alwaysLeft'),high:hits(good,'high'),coarse:hits(good,'coarse'),descending:hits(good,'descending'),
     high100ms:hits(delayed,'high')+'/'+delayed.length,coarseAbstain:good.filter(r=>r.guess.coarse===-1).length,firstMiss:errors.length?
       [errors[0].warm,errors[0].turn,errors[0].delay,errors[0].guess.high,errors[0].side].join('/'):null})
 }
}
console.table(scores)
console.log('All 148 straight prefixes identical across each triplet, paired left/right futures opposite.')

// A separate check on V10's free movement integrators. No monster trajectory is derived from this.
for(const drive of [driveGround,driveAir])for(const initial of [0,movementProfile.run]){
 const p={x:0,z:0,vx:0,vz:initial}
 for(let f=0;f<12;f++)drive(p,dt,Math.PI/2,1,movementProfile.run)
 console.log(drive.name,'initial',initial,'after 100 ms',JSON.stringify([p.x,p.z,p.vx,p.vz].map(v=>+v.toFixed(3))))
}
