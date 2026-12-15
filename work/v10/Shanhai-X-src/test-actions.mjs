import assert from 'node:assert/strict'
import {defineActionSet,deriveActionSet,slots,trackPhase} from './action-set.js'
import {attackFor,advanceFor,duanyueRules} from './weapon.js'
import {greatsword} from './greatsword.js'
import {trainingKit} from './example-moveset.js'
import {Duel} from './duel.js'

const train=trainingKit.weapon
const custom={
 id:'tempo', settings:{chargeTime:1.15}, blendTime:{slash:.103},grips:[0,-.183],
 actions:{secondary:{id:'testArc',seconds:1.08,contact:.49},heavy:{seconds:1.32}}
}
const tempo=deriveActionSet(greatsword,custom)
custom.actions.secondary.seconds=0
custom.grips[1]=1
custom.blendTime.slash=.9
assert.equal(greatsword.rules,duanyueRules)
assert.equal(train.rules.attacks[0].id,'stepSlash')
assert.equal(train.rules.attacks[1].id,'arc')
assert.equal(tempo.rules.attacks[0].id,'cleave')
assert.equal(tempo.rules.attacks[1].id,'testArc')
assert.equal(tempo.rules.attacks[1].seconds,1.08)
assert.equal(tempo.rules.attacks[2].seconds,1.32)
assert.equal(tempo.rules.chargeTime,1.15)
assert.equal(tempo.grips[1],-.183)
assert.equal(tempo.blendTime.slash,.103)
assert.equal(tempo.tracks.testArc,greatsword.tracks.arc)
assert.equal(train.tracks.arc,greatsword.tracks.arc)
assert.notEqual(train.tracks.stepSlash,greatsword.tracks.cleave)
assert.deepEqual(duanyueRules.attacks.map(a=>a.seconds),[.98,1.04,1.2,1.4])
assert.equal(duanyueRules.chargeTime,1.38)
assert.equal(greatsword.grips[1],-.215)
assert.equal(greatsword.blendTime.slash,.129)
assert.throws(()=>{tempo.rules.attacks[1].seconds=2},TypeError)
assert.throws(()=>{train.grips[0]=Infinity},TypeError)

let count=0
for(const set of [greatsword,train,tempo]){
 for(const [index,slot] of slots.entries()){
  const s={combo:Math.min(index,2),chain:index===3?2:0,state:'slash',time:0}
  const clip=attackFor(s,set.rules)
  assert.equal(clip.slot,slot)
  assert.equal(advanceFor(s,set.rules),clip.advance)
  assert.equal(trackPhase(clip,-.1),0)
  assert.equal(trackPhase(clip,clip.contact),clip.visualContact)
  assert.equal(trackPhase(clip,1.01),1)
  let previous=-1
  for(let i=0;i<=100;i++){
   const phase=trackPhase(clip,i/100)
   assert(phase>previous&&Number.isFinite(phase))
   previous=phase
  }
  // The sampler must really use the authored marker after time remapping.
  const out=new Float64Array(14).fill(NaN)
  set.sample(out,{...s,t:clip.contact},{run:0,bounce:0},0)
  assert(out.every(Number.isFinite))
  assert.deepEqual(out.slice(0,12),set.tracks[clip.id](clip.visualContact))
  // Verify the same definition against the real simulation at 120 Hz.
  const events=[]
  const d=new Duel(e=>{if(e==='strike'||e==='miss')events.push(d.p.t)},false,set.rules)
  d.ai=()=>{}
  Object.assign(d.p,{sheathed:false,chain:s.chain})
  d.slash(s.combo)
  assert.equal(d.p.d,clip.seconds)
  for(let k=0;k<Math.ceil(clip.seconds*120)+2;k++)d.tick(1/120)
  assert.equal(events.length,1)
  assert(events[0]>=clip.contact&&events[0]<=clip.contact+1/(120*clip.seconds)+1e-9)
  count++
 }
}
for(const bad of [
 {seconds:NaN},{advance:-1},{seconds:0},{contact:0},{visualContact:1},{aimUntil:.61},
 {stepEnd:.084},{stepStart:-1},{contact:.4},{follow:.42},{missRoll:.6},{missEnd:.44},
 {missFollow:1.5},{id:'arc'},{secons:.2},{track:null},{seconds:.2}
]){
 assert.throws(()=>deriveActionSet(greatsword,{id:'invalid',actions:{primary:bad}}),TypeError)
}
for(const bad of [{actions:{unknown:{}}},{tip:-3},{carry:[1,2]},{grips:[NaN]},
 {settings:{chargedAt:1.03}},{trailWindow:[.6,.3]},{blendTime:{slash:-1}}]){
 assert.throws(()=>deriveActionSet(greatsword,{id:'invalid',...bad}),TypeError)
}
assert.throws(()=>defineActionSet({...greatsword,tracks:{}}),TypeError)
console.log('Action set checks passed:',count,'slot replays across three profiles, independent overrides and invalid definitions')
