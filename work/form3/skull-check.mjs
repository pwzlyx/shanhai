import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Box3,Vector3} from 'three'
import {zheng} from '../form2/zheng/index.mjs'
import {fitSkull} from './skull.mjs'
const beast=await zheng()
beast.updateMatrixWorld(true)
const head=beast.getObjectByName('独角'),parts=new Map(),ambient=new Map()
const inverse=head.matrixWorld.clone().invert()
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
 return [b.min,b.max].map(p=>p.toArray().map(v=>+v.toFixed(3)))
}
head.traverseVisible(m=>{
 if(!m.isMesh)return
 const g=m.geometry,a=g.attributes
 parts.set(m,{index:hash(g.index,a.uv),position:a.position.clone(),bounds:limits(m,a.position)})
})
beast.traverseVisible(m=>{if(m.isMesh&&!parts.has(m))ambient.set(m,geometrySignature(m))})
assert.equal(fitSkull(beast),beast)
for(const [m,h] of ambient)assert.equal(geometrySignature(m),h,m.name+' changed outside skull')
let hairs=0,flipped=0,fixed=0
const fangs=[]
const normal=(a,index,i)=>{
 let [p,q,r]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(a,index.getX(i+j)))
 return q.sub(p).cross(r.sub(p)).normalize()
}
for(const [m,ref] of parts){
 const g=m.geometry,a=g.attributes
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
  if(d<0)count++
  minDot=Math.min(minDot,d)
 }
 flipped+=count
 console.log(m.name||m.material.name,JSON.stringify(ref.bounds),JSON.stringify(limits(m,a.position)),minDot.toFixed(3),count)
}
assert.equal(flipped,0)
assert(fixed>0&&hairs>0)
assert.equal(fangs.length,2)
assert(Math.abs(fangs[0]-fangs[1])<.005)
const snapshot=[...parts.keys()].map(geometrySignature)
fitSkull(beast)
assert.deepEqual([...parts.keys()].map(geometrySignature),snapshot)
console.log({hairs,fixed,flipped,meshes:parts.size,outside:ambient.size})
