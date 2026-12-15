// Read-only retargeting feasibility test. No animation or geometry is edited.
// A: copy guide socket and wrist positions verbatim. B: keep wrist, move
// socket radially by the least possible distance to restore two-link reach.
// B is a mathematical bound, not an animation prescription.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {makeBeast} from '../../work/v10/Shanhai-X-src/beast.js'

const src=['poses.js','signature.js'].map(f=>readFileSync(new URL('../../design/vol3/book/'+f,import.meta.url),'utf8'))
const pose=runInNewContext(src.join('\n')+'\nfieldPose',{})
const model=makeBeast()
const legs=new Map(model.feet.map(l=>[(l.side<0?'L':'R')+(l.front?'F':'H'),l]))
assert.equal(legs.size,4)
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const mm=x=>Number((1000*x).toFixed(2))
const reachError=(d,l)=>Math.max(0,Math.abs(l.upperLength-l.lowerLength)-d,d-l.upperLength-l.lowerLength)
const N=1000
const actions=['walk','run','swipe','bite','slam','horn','lash']
const rest=pose('swipe',0)
const totals=[]
for(const [key,leg] of legs){
 const [a,b,c]=rest[key]
 console.log(key,'guide upper / lower (mm)',mm(distance(a,b)),mm(distance(b,c)),
  'V10 (mm)',mm(leg.upperLength),mm(leg.lowerLength))
}
for(const action of actions){
 const stats={F:{peak:0,invalid:0,stance:0,worstPlanted:0},H:{peak:0,invalid:0,stance:0,worstPlanted:0}}
 for(let i=0;i<=N;i++){
  const p=pose(action,i/N)
  for(const [key,leg] of legs){
   const [socket,,wrist,pad]=p[key]
   const d=distance(socket,wrist)
   assert(d>1e-6&&Number.isFinite(d))
   const error=reachError(d,leg)
   const s=stats[key[1]]
   if(error>1e-6){
    s.invalid++
    if(error>s.peak){s.peak=error;s.where=key+'@'+(i*100/N).toFixed(1)+'%'}
    if(pad[1]<=1e-6){s.stance++;s.worstPlanted=Math.max(s.worstPlanted,error)}
   }
   // Check the bound against reconstructed points in the same local frame.
   const radius=Math.max(Math.abs(leg.upperLength-leg.lowerLength),Math.min(d,leg.upperLength+leg.lowerLength))
   const alt=socket.map((x,j)=>wrist[j]+(x-wrist[j])*radius/d)
   assert(Math.abs(distance(socket,alt)-error)<1e-9)
   assert(reachError(distance(alt,wrist),leg)<1e-9)
  }
 }
 for(const [kind,s] of Object.entries(stats)){
  totals.push({action,kind,samples:2*(N+1),unreachable:s.invalid,plantedUnreachable:s.stance,
    maxMm:mm(s.peak),maxPlantedMm:mm(s.worstPlanted),example:s.where||'-'})
 }
}
console.table(totals)
console.log('Guide point samples:',totals.reduce((n,x)=>n+x.samples,0),'Unreachable:',totals.reduce((n,x)=>n+x.unreachable,0))

// Compare only the ideal included knee angle of the right hind chain.
// A hard clamp can leave the two links collinear. B eases into the limit
// over the last 40 mm, preserving both length and derivative at onset.
const leg=legs.get('RH'),a=leg.upperLength,b=leg.lowerLength,r=a+b
const margin=.04,entry=r-margin
const soft=d=>d<=entry?d:r-margin*Math.exp(-(d-entry)/margin)
function probe(hz,mapper){
 let last,peak=0,extra=0,stance=0,minBend=180
 const frames=Math.round(hz*.60)
 for(let i=0;i<=frames;i++){
  const [hip,,hock,pad]=pose('run',i/frames).RH
  const raw=distance(hip,hock),d=mapper(raw)
  assert(reachError(d,leg)<1e-9)
  const bend=Math.acos(Math.min(1,Math.max(-1,(d*d-a*a-b*b)/(2*a*b))))*180/Math.PI
  minBend=Math.min(minBend,bend)
  if(last!==undefined)peak=Math.max(peak,Math.abs(bend-last)*hz)
  last=bend
  extra=Math.max(extra,raw-d)
  if(pad[1]<=1e-6)stance=Math.max(stance,raw-d)
 }
 return {hz,method:mapper===soft?'soft':'hard',minBendDeg:+minBend.toFixed(2),
   peakDegSec:+peak.toFixed(1),maxCorrectionMm:mm(extra),maxStanceMm:mm(stance)}
}
console.table([60,120,240].flatMap(hz=>[probe(hz,d=>Math.min(d,r)),probe(hz,soft)]))
