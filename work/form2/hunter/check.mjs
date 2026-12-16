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
const cache=new Map()
const io={bytes,texture:(path,srgb=false)=>{
 bytes(path)
 const t=new T.Texture()
 t.flipY=false;cache.set(path,t)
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
 for(const m of [material.map,material.normalMap,material.specularIntensityMap]){
  assert.equal(m.flipY,true)
  assert(![...cache.values()].includes(m))
 }
 assert.equal(cache.size,3)
 for(const asset of cache.values())assert.equal(asset.flipY,false,'shared input UV state changed')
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
test('Skin and eyelids sample the red channel of the grayscale reflectance map',()=>{
 const scan=model.getObjectByName('猎人 · 扫描皮肤')
 for(const part of [scan,...model.getObjectsByProperty('name','眼 · 睑缘')]){
  const {material}=part,program={fragmentShader:T.ShaderLib.physical.fragmentShader}
  assert.equal(material.specularIntensityMap,scan.material.specularIntensityMap)
  material.onBeforeCompile(program)
  assert.match(program.fragmentShader,/texture2D\(specularIntensityMap,vSpecularIntensityMapUv\)\.r/)
  assert.match(program.fragmentShader,/roughnessFactor=clamp\([^;]+skinOil/)
  assert.match(program.fragmentShader,/specularIntensityFactor \*= [^;]+skinOil/)
  assert(!program.fragmentShader.includes('texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a'))
 }
})
test('Each strand carries a unit tangent orthogonal to its shading normal',()=>{
 for(const name of ['发 · 顺向梳理','鬓边垂发','髻 · 束发']){
  const {material,geometry}=model.getObjectByName(name)
  assert(material.anisotropy>0&&material.anisotropy<=1)
  const {normal,tangent,position}=geometry.attributes
  assert.equal(tangent.count,position.count)
  const n=new T.Vector3(),t=new T.Vector3()
  for(let k=0;k<tangent.count;k++){
   n.fromBufferAttribute(normal,k);t.fromBufferAttribute(tangent,k)
   assert(Math.abs(n.lengthSq()-1)<.00001)
   assert(Math.abs(t.lengthSq()-1)<.00001)
   assert(Math.abs(n.dot(t))<.00001)
   assert.equal(tangent.getW(k),1)
  }
 }
})
test('The corneas and eyelids meet at the rim and remain clear of the scan from five angles',()=>{
 const head=model.getObjectByName('面部与发髻')
 assert.deepEqual(head.position.toArray(),[0,1.58,.012])
 assert.deepEqual(head.rotation.toArray().slice(0,3),[.034,-.148,-.014])
 assert.deepEqual(head.scale.toArray(),[.0486,.0486,.0486])
 const lids=head.getObjectsByProperty('name','眼 · 睑缘')
 const eyes=head.getObjectsByProperty('name','眼 · 茶褐虹膜')
 const blockers=[head.getObjectByName('猎人 · 扫描皮肤'),...lids]
 const ray=new T.Raycaster(),q=new T.Vector3(),target=new T.Vector3()
 let samples=0
 for(const eye of eyes){
  const p=eye.geometry.attributes.position
  const side=Math.sign(p.getX(0))
  const rims=lids.filter(lid=>Math.sign(lid.geometry.attributes.position.getX(0))===side)
  assert.equal(rims.length,2)
  for(const [top,lid] of rims.entries()){
   const points=lid.geometry.attributes.position
   for(let i=0;i<=4;i++){
    target.fromBufferAttribute(p,153*46*top+38*i)
    q.fromBufferAttribute(points,i*23)
    assert(target.distanceTo(q)<1e-5,'separation at lid margin')
   }
  }
  for(const yaw of [0,.4,-.4,.65,-.65]){
   const camera=head.localToWorld(new T.Vector3(12*Math.sin(yaw),2.198,12*Math.cos(yaw)))
   // Sample the visible centre of the aperture, excluding the wet rim,
   // canthi and eyelashes. Do not assume that a closed scan fits this pose.
   for(let i=153*2;i<p.count-153*2;i+=53){
    const t=(i%153)/152
    if(t<.04||t>.96)continue
    target.fromBufferAttribute(p,i).applyMatrix4(eye.matrixWorld)
    ray.far=target.distanceTo(camera)-.000005
    ray.set(camera,q.subVectors(target,camera).normalize())
    const [hit]=ray.intersectObjects(blockers)
    assert(!hit,'occlusion at '+[side,yaw,i,hit?.object.name])
    samples++
   }
  }
 }
 assert.equal(samples,1140)
})
