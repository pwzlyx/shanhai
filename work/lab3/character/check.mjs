// Read-only, headless geometry and projection checks. Run from any directory.
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {makePair,pose,snapshot,bodyName,poses} from './model.mjs'
import {render,framing} from './raster.mjs'
const pair=makePair(),[a,b]=pair
const actual=makeBeast()
const [ga,gb]=pair.map(o=>o.root.getObjectByName(bodyName).geometry)
for(const key of ['skinIndex','skinWeight'])assert.deepEqual(ga.attributes[key].array,gb.attributes[key].array)
assert.deepEqual(ga.index.array,gb.index.array)
const [pa,pb]=[ga,gb].map(g=>g.attributes.position.array)
let changed=0,peak=0,peakAt=0
for(let i=0;i<pa.length;i+=3){
 const mm=1000*Math.hypot(pa[i]-pb[i],pa[i+1]-pb[i+1],pa[i+2]-pb[i+2])
 assert(Number.isFinite(mm))
 if(pa[i+2]<0||pa[i+2]>1.98||Math.abs(pa[i])<.18)assert.equal(mm,0)
 if(mm>10)changed++
 if(mm>peak){peak=mm;peakAt=i/3}
}
assert(changed>3000&&peak>100&&peak<160)
console.log('Shoulder & foreleg, >10 mm:',changed,'/',pa.length/3,'peak mm:',peak.toFixed(3),'vertex:',peakAt)
const count=parts=>parts.reduce((s,o)=>s+o.idx.length/3,0)
function low(parts){
 let min=Infinity
 for(const m of parts)if(/腕|掌|趾|硬爪/.test(m.name))for(let i of m.idx)min=Math.min(min,m.pts[3*i+1])
 return min
}
function clawLength(claw){
 const p=claw.geometry.attributes.position
 const point=i=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(claw.matrixWorld)
 return point(0).distanceTo(point(p.count-16))
}
const originalLengths=new Map()
let spreadLoaded,spreadLifted
for(let s=0;s<poses.length;s++){
 for(const actor of [...pair,actual])pose(actor,s)
 const [A,B,control]=[...pair,actual].map(snapshot)
 // The lightweight material factory must never change the reference mesh.
 assert.equal(count(A),107230);assert.equal(count(control),count(A))
 for(let i=0;i<A.length;i++){
  assert.deepEqual(A[i].idx,control[i].idx)
  assert.deepEqual(A[i].pts,control[i].pts)
 }
 const delta=count(B)-count(A)
 assert(delta>0&&delta<=10000)
 for(const m of B){
  assert.equal(m.idx.length%3,0)
  assert(m.pts.every(Number.isFinite)&&m.normals.every(Number.isFinite))
  assert(m.idx.every(i=>i<m.pts.length/3))
 }
 for(let i=0;i<4;i++)for(const j of ['paw','wrist','upper','lower'])
  assert.deepEqual(a.feet[i][j].matrixWorld.elements,b.feet[i][j].matrixWorld.elements)
 assert(low(A)<-.14&&low(A)>-.16)
 assert(Math.abs(low(B))<1e-6)
 for(const side of b.study)for(const {claw} of side.toes){
  const length=clawLength(claw)
  if(s===0)originalLengths.set(claw,length)
  assert(Math.abs(originalLengths.get(claw)-length)<1e-7)
 }
 const toes=b.study[1].toes,spread=toes[3].digit.position.x-toes[0].digit.position.x
 if(s===0)spreadLoaded=spread
 if(s===1)spreadLifted=spread
 const W=304,H=332,cam=framing(1,s,a.feet[1].tip)
 const [left,right]=[A,B].map(o=>render(o,cam,W,H))
 let changedPixels=0
 for(let i=0;i<left.length;i+=4)if(Math.abs(left[i]-right[i])>15)changedPixels++
 assert(changedPixels>W*H*.035)
 console.log(poses[s].name,'A/B faces:',count(A),count(B),'minimum forepaw height in mm:',(low(A)*1000).toFixed(2),(low(B)*1000).toFixed(2),'changed wrist-view pixels:',changedPixels)
}
assert(spreadLoaded-spreadLifted>.10)
console.log('Outer digit origins (loaded / raised), mm:',(spreadLoaded*1000).toFixed(1),(spreadLifted*1000).toFixed(1))
console.log('ZHENG-LAB PASS')
