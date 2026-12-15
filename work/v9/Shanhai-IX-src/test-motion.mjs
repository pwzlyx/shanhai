import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {track,PoseMixer,clampAngleStep} from './motion-core.js'
import {Presentation} from './pose-clock.js'
import {makeBiped} from './biped.js'
import {animateBiped} from './humanoid.js'
import {makeHunter,hunter} from './loadout.js'
import {trainingKit} from './example-moveset.js'
import {attackFor} from './weapon.js'
import {Duel,watch} from './duel.js'

const {abs,max,min,PI}=Math
const close=(x,y,tol=1e-6)=>assert(abs(x-y)<=tol,x+' differs from '+y)
const curve=track([[0,0],[.31,.4],[.82,1],[1,.95]])
assert.throws(()=>track([[0,1],[0,2]]))
for(let i=0;i<=100;i++)assert(curve(i/100)[0]<=1)
close(curve(.31)[0],.4)
close((curve(.31)[0]-curve(.30999)[0])*1e5,(curve(.31001)[0]-curve(.31)[0])*1e5,.001)
const blender=new PoseMixer(1)
blender.sample([0],'rest',.02)
blender.sample([.02],'rest',.02)
close(blender.sample([1],'cut',.00001,.13)[0],.02001,1e-7)
const point=blender.sample([1],'cut',.03,.13)[0]
close(blender.sample([-1],'evade',0,.08)[0],point)
close(blender.sample([-1],'evade',.09,.08)[0],-1)
const timer=new Presentation(),d=new Duel()
d.p.a=PI-.038
timer.beforeStep(d);d.p.a=-PI+.038;d.p.x+=1
close(timer.read(d,.5).p.a,PI);close(timer.read(d,.5).p.x,d.p.x-.5)
close(timer.read(d,.25,true).p.x,d.p.x)
close(timer.read(d,.11).p.x,d.p.x)
const p1=new Vector3(),p2=new Vector3(),oldTip=new Vector3()
let worst=0,checked=0
function check(h){
 const rig=h.rig
 h.root.updateMatrixWorld(true)
 const {profile:P,limbs}=rig
 for(const b of Object.values(rig.bones)){
  assert(b.matrixWorld.elements.every(Number.isFinite),b.name)
  close(b.quaternion.length(),1)
 }
 for(let i=0;i<2;i++){
  const l=limbs[i]
  for(const [a,b,n] of [[l.arm,l.fore,P.upperArm],[l.fore,l.hand,P.forearm],[l.thigh,l.shin,P.thigh],[l.shin,l.ankle,P.shin]]){
   p1.setFromMatrixPosition(a.matrixWorld);p2.setFromMatrixPosition(b.matrixWorld)
   close(p1.distanceTo(p2),n*P.scale)
  }
  if(h.pose[i+12]>.9999){
   p1.setFromMatrixPosition(l.hand.matrixWorld)
   p2.set(0,h.weapon.grips[i],0).applyMatrix4(rig.sockets.weapon.matrixWorld)
   worst=max(worst,p1.distanceTo(p2));checked++
  }
 }
}
function apply(h,s){
 h.root.position.set(s.x,s.y,s.z)
 h.root.rotation.y=s.a;h.update(s);check(h)
}
for(const kit of [hunter,trainingKit]){
 const h=makeHunter(kit)
 let fired=0,mark=0
 const g=new Duel(e=>{
  if(e==='strike'||e==='miss'){fired++;mark=g.p.t}
 },false,h.weapon.rules)
 g.ai=()=>{};g.p.sheathed=false;g.keys.lock=true
 g.press('attack');g.release()
 let first
 for(let i=0;i<185;i++){
  g.tick(1/120)
  const s={...g.p,dt:1/120,time:i/120}
  apply(h,s)
  if(!first)first=Array.from(h.pose)
  if(i%20===0){
   const before=Object.values(h.rig.bones).map(b=>b.matrixWorld.elements.slice())
   apply(h,{...s,dt:0});assert.deepEqual(Object.values(h.rig.bones).map(b=>b.matrixWorld.elements),before)
  }
 }
 const a=kit.weapon.rules.attacks[0]
 assert.equal(fired,1);assert(mark>=a.contact&&mark<=a.contact+1/(120*a.seconds)+1e-6)
 assert.equal(h.weapon.id,kit.weapon.id)
 assert.equal(h.rig.root.scale.x,kit.profile.scale)
 console.log('Rig',h.weapon.id,'scale',kit.profile.scale,'first contact',mark.toFixed(4),'marker',a.contact)
}
for(const hz of [30,60,120]){
 const h=animateBiped(makeBiped(),hunter.weapon)
 for(const scenario of ['hunt','sweep','roll','sheathe']){
  const g=new Duel()
  if(scenario!=='hunt')g.ai=()=>{}
  h.reset()
  let yaw=g.p.a,largest=0,minTip=10
  for(let i=0;i<(scenario==='hunt'?35:2.45)*hz&&!g.result;i++){
   if(i===Math.round(.45*hz)&&scenario!=='hunt')g.press(scenario)
   for(let j=0;j<120/hz;j++){if(scenario==='hunt')watch(g);g.tick(1/120)}
   const s={...g.p,dt:1/hz,time:i/hz}
   yaw=clampAngleStep(yaw,s.a,(s.state==='roll'?12:16)/hz);s.a=yaw
   apply(h,s)
   p1.setFromMatrixPosition(h.tip.matrixWorld)
   minTip=min(minTip,p1.y)
   if(i>0)largest=max(largest,oldTip.distanceTo(p1))
   oldTip.copy(p1)
  }
  if(scenario==='hunt')assert.equal(g.result,'win')
  assert(minTip>-.01,scenario+' tip below ground '+minTip)
  assert(largest*hz<90,scenario+' discontinuity '+largest*hz)
 }
}
assert(checked>10000&&worst<.005,'grip error '+worst)
console.log('Grip samples',checked,'peak error mm',+(worst*1000).toFixed(3))
console.log('Passed curves, interrupted blending, step interpolation, both loadouts, marker timing, rigid lengths and contact')
