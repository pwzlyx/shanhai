import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {hunter} from './index.mjs'

const hashes={
 'LeePerrySmith.glb':'402b8a8ac9f03232e6d64b5962929703a069daf99d3c49ac8eb0e48bedc9c576',
 'skin.jpg':'4fc7297835e2081cb914d1a8507fc837687102eed7bd3c6bed25b72960a09e08',
 'Infinite-Level_02_Tangent_SmoothUV.jpg':'36925e51ad9b324b94e8faf4692da1b4132809f2762bb8d5bd549ffd215d4ca6',
 'Map-SPEC.jpg':'cbb96b60e355b804d9b6c7338372d13ec8cc7adf664f50a00a3d32c66afd293a'
}
function bytes(path){
 const a=readFileSync(new URL('../../visual1/'+path,import.meta.url))
 assert.equal(createHash('sha256').update(a).digest('hex'),hashes[path.split('/')[1]])
 return new Uint8Array(a).buffer
}
const io={bytes,texture:(path,srgb=false)=>{
 bytes(path)
 const t=new T.Texture()
 if(srgb)t.colorSpace=T.SRGBColorSpace
 return t
}}
const model=await hunter(io)
model.updateMatrixWorld(true)
test('The source scan and the three attributed maps load with the intended UV convention',()=>{
 const {material,geometry}=model.getObjectByName('猎人 · 扫描皮肤')
 assert.equal(geometry.index.count,53052)
 assert.equal(material.map.colorSpace,T.SRGBColorSpace)
 assert.equal(material.normalMap.colorSpace,T.NoColorSpace)
 for(const m of [material.map,material.normalMap,material.specularIntensityMap])assert.equal(m.flipY,true)
})
test('Both corneas have outward normals and a shared line of sight',()=>{
 const eyes=model.getObjectsByProperty('name','眼 · 茶褐虹膜')
 assert.equal(eyes.length,2)
 const look=eyes.map(({geometry})=>{
  const {normal,position}=geometry.attributes,k=(position.count-1)/2
  // A mirrored grid reverses its triangle winding. Three flips the normal back in a double-sided pass.
  const v=new T.Vector3().fromBufferAttribute(normal,k).multiplyScalar(Math.sign(position.getX(k)))
  assert(v.z>.95);return v
 })
 assert(look[0].dot(look[1])>.999)
})
test('The figure is finite, planted on the ground and in metre-scale bounds',()=>{
 const b=new T.Box3().setFromObject(model,true)
 assert(Math.abs(b.min.y)<.001)
 assert(b.max.y>1.79&&b.max.y<1.87)
 const shoulders=new T.Box3(),v=new T.Vector3()
 let facets=0
 model.traverse(o=>{
  if(!o.isMesh)return
  for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite),o.name)
  if(o.name==='连肩衣身'){
   const p=o.geometry.attributes.position
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
    if(v.y>1.392)shoulders.expandByPoint(v)
   }
  }
  facets+=o.geometry.index.count/3
 })
 console.log({facets,bounds:b,shoulders})
 assert(!shoulders.isEmpty()&&shoulders.max.x-shoulders.min.x<.56)
})
test('The irises share an aim and the four lids use the projected skin atlas',()=>{
 const lids=model.getObjectsByProperty('name','眼 · 睑缘')
 assert.equal(lids.length,4)
 for(const {geometry,material} of lids){
  assert.equal(material.map,model.getObjectByName('猎人 · 扫描皮肤').material.map)
  assert(geometry.attributes.uv.array.every(v=>v>0&&v<1))
 }
 const eyes=model.getObjectsByProperty('name','眼 · 茶褐虹膜')
 const axes=eyes.map(({geometry})=>{
  const {normal,position,color}=geometry.attributes
  const s=Math.sign(position.getX(0))
  let closest=Infinity,j
  for(let i=0;i<position.count;i++){
   const distance=Math.hypot(position.getX(i)-s*.636+.038,position.getY(i)-1.697)
   if(distance<closest){j=i;closest=distance}
  }
  assert(closest<.003)
  assert(color.getX(j)<.009)
  return new T.Vector3().fromBufferAttribute(normal,j).multiplyScalar(s)
 })
 assert(axes[0].dot(axes[1])>.999)
})
