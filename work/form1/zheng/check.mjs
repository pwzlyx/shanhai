import * as T from 'three'
import assert from 'node:assert/strict'
import {zheng} from './index.mjs'

const beast=await zheng()
const tips=[],soles=[]
let fibres=0,horns=0,eyes=0,canines=0,whiskers=0
beast.updateMatrixWorld(true)
const point=new T.Vector3()
beast.traverseVisible(m=>{
 if(!m.isMesh)return
 const g=m.geometry
 if(!m.userData.fibres){
  assert(g.attributes.position.array.every(Number.isFinite), m.name+' positions')
  assert(g.attributes.normal.array.every(Number.isFinite), m.name+' normals')
 }
 if(m.name==='狰 · 上犬齿')canines++
 if(m.name==='狰 · 触须'){
  const points=g.attributes.position
  whiskers=points.count/(26*5)
  for(let i=0;i<points.count;i+=26*5){
   const a=new T.Vector3().fromBufferAttribute(points,i)
   const b=new T.Vector3().fromBufferAttribute(points,i+65)
   const c=new T.Vector3().fromBufferAttribute(points,i+125)
   assert(new T.Line3(a,c).closestPointToPoint(b,true,point).distanceTo(b)>.025)
  }
 }
 if(m.userData.fibres){
  assert.equal(g.instanceCount,m.userData.fibres)
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite))
  // Each shaft has its own attached root. A width or length of zero would
  // make the side vector undefined when normalising the fibre frame.
  const {root,spine,normal}=g.attributes
  const n=new T.Vector3()
  for(let i=0;i<g.instanceCount;i++){
   assert(root.getW(i)>0)
   assert(point.fromBufferAttribute(spine,i).cross(n.fromBufferAttribute(normal,i)).lengthSq()>1e-10)
  }
  fibres+=g.instanceCount
 }else if(m.material.name==='iris')eyes++
 else if(m.material.name==='horn'){
  if(m.parent.parent.name==='独角')horns++
  else{
   const bounds=new T.Box3().setFromObject(m,true)
   assert(Math.abs(bounds.min.y)<.002)
   soles.push(bounds.getCenter(new T.Vector3()))
  }
 }else if(g.attributes.coatPart?.getX(0)===7){
  let far=-Infinity,tip=new T.Vector3()
  for(let i=0;i<g.attributes.position.count;i++){
   point.fromBufferAttribute(g.attributes.position,i)
   if(point.z>far){tip.copy(point);far=point.z}
  }
  tips.push(tip.applyMatrix4(m.matrixWorld))
 }
})
assert.equal(horns,1)
assert.equal(canines,2)
assert.equal(whiskers,70)
assert.equal(eyes,1)
assert.equal(soles.length,4)
assert.equal(tips.length,5)
assert(fibres>600000)
const front=soles.filter(p=>p.z>0).sort((a,b)=>a.x-b.x)
const rear=soles.filter(p=>p.z<0).sort((a,b)=>a.x-b.x)
assert.equal(front.length,2)
assert.equal(rear.length,2)
// Compare the previous ground contact coordinates, in metres. Neither
// the static stance nor the distance between the feet may mask the change.
for(const [pair,x,y,z] of [[front,.693,.07,1.472],[rear,.623,.077,-1.306]]){
 for(const [i,p] of pair.entries())assert(p.distanceTo(new T.Vector3(i?x:-x,y,z))<.001)
}
for(const a of tips){
 assert(a.y>.14)
 for(const b of tips)if(a!==b)assert(a.distanceTo(b)>.45)
}
const rounded=v=>v.toArray().map(x=>+x.toFixed(3))
console.log({horns,canines,whiskers,fibres,tips:tips.map(rounded),soles:soles.map(rounded)})
