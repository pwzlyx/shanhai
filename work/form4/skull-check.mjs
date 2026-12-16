import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Box3,Vector3,Ray} from 'three'
import {restModel} from '../form2/profiles/beast.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
import {optics,sculpt} from '../form1/zheng/face.mjs'
import {fitSkull as form3} from '../form3/skull.mjs'
import {coat} from './coat.mjs'
import {fitSkull} from './skull.mjs'
const {root:beast}=restModel()
musculature(beast)
sculpt(beast)
optics(beast)
coat(beast)
beast.updateMatrixWorld(true)
const head=beast.getObjectByName('独角'),parts=new Map(),ambient=new Map()
const absolute=head.matrixWorld.clone()
const inverse=absolute.clone().invert()
const hash=(...arrays)=>{
 const h=createHash('sha256')
 for(const a of arrays)if(a?.array)h.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength))
 return h.digest('hex').slice(0,16)
}
function geometrySignature(m){
 const g=m.geometry
 return hash(g.index,...Object.values(g.attributes))
}
const limits=(m,a)=>{
 const b=new Box3(),frame=inverse.clone().multiply(m.matrixWorld)
 for(let i=0;i<a.count;i++)b.expandByPoint(new Vector3().fromBufferAttribute(a,i).applyMatrix4(frame))
 return [b.min,b.max].map(p=>p.toArray())
}
head.traverseVisible(m=>{
 if(!m.isMesh)return
 const g=m.geometry,a=g.attributes
 parts.set(m,{index:hash(g.index,a.uv),position:a.position.clone(),matrix:m.matrixWorld.clone(),vertices:a.position.count})
})
beast.traverseVisible(m=>{if(m.isMesh&&!parts.has(m))ambient.set(m,geometrySignature(m))})
assert.equal(fitSkull(beast),beast)
head.updateWorldMatrix(true,true)
assert(absolute.equals(head.matrixWorld),'whole-head transform changed')
for(const [m,h] of ambient)assert.equal(geometrySignature(m),h,m.name+' changed outside skull')
let hairs=0,flipped=0,fixed=0
const fangs=[]
const normal=(a,index,i)=>{
 let [p,q,r]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(a,index.getX(i+j)))
 return q.sub(p).cross(r.sub(p)).normalize()
}
for(const [m,ref] of parts){
 const g=m.geometry,a=g.attributes
 assert(m.visible&&m.matrixWorld.equals(ref.matrix),m.name+' hidden or detached')
 assert.equal(a.position.count,ref.vertices)
 assert.equal(ref.index,hash(g.index,a.uv))
 for(const attr of Object.values(a))assert(attr.array.every(Number.isFinite))
 if(m.userData.fibres){
  const t=new Vector3(),n=t.clone()
  for(let i=0;i<g.instanceCount;i++){
   n.fromBufferAttribute(a.normal,i)
   t.fromBufferAttribute(a.spine,i)
   assert(Math.abs(n.length()-1)<.0001&&t.length()>.00001)
   assert(Math.abs(n.dot(t))<.0001)
   assert(a.root.getW(i)>0&&a.spine.getW(i)>0)
   for(const c of ['getX','getY','getZ'])assert(Math.abs(a.sourcePoint[c](i)-a.root[c](i))<.00001)
  }
  hairs+=g.instanceCount
  continue
 }
 const frame=inverse.clone().multiply(m.matrixWorld)
 const p=new Vector3(),q=new Vector3()
 for(let i=0;i<ref.position.count;i++){
  p.fromBufferAttribute(ref.position,i).applyMatrix4(frame)
  if(p.z<=-.42){
   q.fromBufferAttribute(a.position,i).applyMatrix4(frame)
   assert(p.distanceTo(q)<1e-6)
   fixed++
  }
 }
 if(m.name==='狰 · 上犬齿'){
  const [min,max]=limits(m,a.position)
  fangs.push(max[0]-min[0])
 }
 let minDot=1,count=0
 for(let i=0;i<g.index.count;i+=3){
  const n=normal(ref.position,g.index,i),q=normal(a.position,g.index,i)
  if(n.length()===0)continue
  const d=n.dot(q)
  if(d<=0)count++
  minDot=Math.min(minDot,d)
 }
 flipped+=count
 if(count)console.error(m.name||m.material.name,{minDot,count})
}
assert.equal(flipped,0)
assert(fixed>0&&hairs>0)
assert.equal(fangs.length,2)
assert(Math.abs(fangs[0]-fangs[1])<.005)
const snapshot=[...parts.keys()].map(geometrySignature)
fitSkull(beast)
assert.deepEqual([...parts.keys()].map(geometrySignature),snapshot)
console.log({hairs,fixed,flipped,meshes:parts.size,outside:ambient.size})
// Check visibility from both central and lateral viewpoints. Count only
// skin and actual lip triangles. A hair or painted mark cannot hide a leak.
function exposedCanines(head){
 const cover=[],crowns=[]
 const inverse=head.matrixWorld.clone().invert()
 head.traverseVisible(m=>{
  if(!m.isMesh||m.userData.fibres||m.userData.groom)return
  const tooth=m.name==='狰 · 上犬齿'
  if(!tooth&&m.material.name!=='mane'&&m.name!=='狰 · 唇缘')return
  const g=m.geometry
  const frame=inverse.clone().multiply(m.matrixWorld)
  const points=Array.from({length:g.attributes.position.count},(_,i)=>
   new Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(frame))
  if(tooth){crowns.push(...points);return}
  for(let i=0;i<(m.userData.skinIndexCount||g.index.count);i+=3){
   const tri=[0,1,2].map(k=>points[g.index.getX(i+k)])
   if(tri.some(p=>p.y<-.12&&p.z>.37))cover.push(tri)
  }
 })
 const ray=new Ray(),hit=new Vector3()
 const counts=[]
 for(const [x,y,z] of [[0,0,1],[.95,.16,.72],[1,0,0]]){
  let exposed=0
  for(const p of crowns){
   ray.origin.copy(p)
   ray.direction.set(Math.sign(p.x)*x,y,z).normalize()
   if(!cover.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)))exposed++
  }
  counts.push(exposed)
 }
 assert(crowns.length>0)
 return {vertices:crowns.length,counts}
}
// Project in neutral skull axes. Front widths use the active skin only.
// Brow depth is the frontmost brow point minus the frontmost corneal
// point, not a measurement of orbital depth in a biological specimen.
function faceMeasurements(head){
 const inverse=head.matrixWorld.clone().invert()
 const byRole={face:[],jaw:[],nose:[],cornea:[],lip:[]}
 head.traverseVisible(m=>{
  if(!m.isMesh||m.userData.fibres||m.userData.groom)return
  const g=m.geometry,a=g.attributes.position
  const transform=inverse.clone().multiply(m.matrixWorld)
  const vertices=new Set()
  for(let k=0;k<(m.userData.skinIndexCount||g.index.count);k++)vertices.add(g.index.getX(k))
  for(const i of vertices){
   const p=new Vector3().fromBufferAttribute(a,i).applyMatrix4(transform)
   if(m.name==='狰 · 颧弓、眼眶、吻部')byRole.face.push(p)
   else if(m.name==='狰 · 角膜')byRole.cornea.push(p)
   else if(m.name==='狰 · 唇缘')byRole.lip.push(p)
   else if(m.material.name==='wet'&&p.z>.8)byRole.nose.push(p)
   else if(m.parent.name==='颔'&&m.material.name==='mane'&&p.z>.53)byRole.jaw.push(p)
  }
 })
 const bounds=points=>new Box3().setFromPoints(points)
 const {face,jaw,nose,cornea,lip}=byRole
 for(const points of Object.values(byRole))assert(points.length,'empty facial landmark')
 const eye=bounds(cornea.filter(p=>p.x>0))
 const eyeCtr=eye.getCenter(new Vector3())
 const noseTip=bounds(nose).getCenter(new Vector3())
 const eyes=eyeCtr.x-bounds(cornea.filter(p=>p.x<0)).getCenter(new Vector3()).x
 const width=points=>bounds(points).getSize(new Vector3()).x
 const local=(x,y,r)=>bounds(face.filter(p=>Math.hypot(Math.abs(p.x)-x,p.y-y)<r)).max.z
 const brow=local(.312,.241,.038)-eye.max.z
 const arch=local(.425,.014,.040)-local(.425,-.166,.048)
 const chin=bounds(jaw).min.y
 const fossa=width(face.filter(p=>p.z>=-.08&&Math.abs(p.y+.229)<.045))
 const cheek=width(face.filter(p=>p.z>=-.08&&Math.abs(p.y)<.071))
 return {brow,arch,lowerCheek:fossa/cheek,
   cheekToEye:cheek/eyes,biteToCheek:width(lip)/cheek,noseToEye:width(nose)/eyes,
   nasalDrop:(eyeCtr.y-noseTip.y)/eyes,chinDrop:(eyeCtr.y-chin)/eyes}
}

const original=restModel().root
sculpt(original)
form3(original)
const prior=original.getObjectByName('独角')
const before=faceMeasurements(prior)
const after=faceMeasurements(head)
for(const row of [before,after])assert(Object.values(row).every(Number.isFinite))
const summary=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(4)]))
console.table({before:summary(before),after:summary(after)})
// Local regression checks. The concept drawing guides the direction of
// change, with the original spacing and pose held approximately constant.
assert(after.brow>before.brow+.02)
assert(after.arch>before.arch+.01)
assert(after.lowerCheek<before.lowerCheek-.015)
assert(after.biteToCheek<before.biteToCheek-.02)
assert(Math.abs(after.nasalDrop-before.nasalDrop)<.04)
assert(Math.abs(after.cheekToEye-before.cheekToEye)<.1)
const oldCrowns=exposedCanines(prior),newCrowns=exposedCanines(head)
console.log({oldCrowns,newCrowns})
assert.equal(oldCrowns.vertices,newCrowns.vertices)
assert(oldCrowns.counts.some(n=>n>0),'control must detect the exposed Form III teeth')
assert.deepEqual(newCrowns.counts,[0,0,0],'exposed canine in closed-mouth pose')
