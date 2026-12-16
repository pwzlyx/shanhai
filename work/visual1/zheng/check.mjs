import * as T from 'three'
import assert from 'node:assert/strict'
import {zheng} from './index.mjs'

const beast=await zheng()
const tips=[],soles=[]
let fibres=0,horns=0,eyes=0
beast.updateMatrixWorld(true)
const point=new T.Vector3()
beast.traverseVisible(m=>{
 if(!m.isMesh)return
 const g=m.geometry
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
assert.equal(eyes,1)
assert.equal(soles.length,4)
assert.equal(tips.length,5)
assert(fibres>0)
for(const a of tips){
 assert(a.y>.14)
 for(const b of tips)if(a!==b)assert(a.distanceTo(b)>.45)
}
const rounded=v=>v.toArray().map(x=>+x.toFixed(3))
console.log({horns,fibres,tips:tips.map(rounded),soles:soles.map(rounded)})
