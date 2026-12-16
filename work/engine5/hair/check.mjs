import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {buildPortrait} from '../../v10/Shanhai-X-src/portrait.js'
import {makeHair} from './index.mjs'

function rig(){
 const scene=new T.Scene(),head=new T.Bone()
 scene.add(head)
 const root=buildPortrait(head)
 const original=root.getObjectByName('束发 · 朱绳')
 const camera=new T.PerspectiveCamera(42,16/9,.04,100)
 camera.position.set(.17,.06,.56)
 return {scene,head,root,original,camera}
}
function hash(root){
 const h=createHash('sha256')
 root.traverse(m=>{
  if(m.isMesh){
   for(const a of Object.values(m.geometry.attributes))h.update(a.array)
   h.update(m.geometry.index.array)
   for(const map of [m.material.map,m.material.normalMap])if(map?.isDataTexture)h.update(map.image.data)
  }
 })
 return h.digest('hex')
}
test('hair follows the head bone, restores the original and releases its own meshes only',()=>{
 const {scene,head,root,original,camera}=rig()
 const before=hash(root),base=root.children.slice()
 const hair=makeHair({root:head},scene)
 const added=root.children.filter(m=>!base.includes(m))
 assert(original.visible)
 assert(added.length&&added.length<=3)
 const releases=[],textures=new Set()
 for(const m of added){
  assert(!m.visible)
  for(const a of [m.geometry,m.material])a.addEventListener('dispose',()=>releases.push(a))
  for(const map of [m.material.map,m.material.normalMap])if(map)textures.add(map)
 }
 assert.equal(textures.size,2)
 let bytes=0
 for(const tex of textures){
  bytes+=tex.image.data.byteLength
  assert(tex.generateMipmaps&&tex.minFilter===T.LinearMipmapLinearFilter)
  tex.addEventListener('dispose',()=>releases.push(tex))
 }
 assert.equal(bytes,hair.stats.textureBytes)
 hair.update(true,camera,1/30)
 assert(!original.visible)
 for(const m of added)assert(m.visible&&m.material.depthWrite&&!m.material.transparent)
 let headDelta=0
 for(let i=0;i<180;i++){
  head.position.y=Math.sin(i/7)*.052
  head.rotation.set(.083*Math.sin(i/11),.02*i,.014*Math.cos(i/6))
  hair.update(true,camera,1/30)
  scene.updateMatrixWorld(true)
  for(const m of added)headDelta+=m.matrixWorld.equals(head.matrixWorld)?0:1
 }
 assert.equal(headDelta,0)
 hair.update(false,camera,0)
 assert(original.visible)
 for(const m of added)assert.equal(m.visible,false)
 hair.update(true,camera,0)
 hair.dispose();hair.dispose()
 assert.equal(releases.length,added.length*2+textures.size)
 assert(original.visible&&hash(root)===before)
 assert.deepEqual(root.children,base)
})
test('repeatable strand geometry and finite attributes, no host random draws',()=>{
 const a=rig(),b=rig(),saved=Math.random
 let calls=0
 try{
  Math.random=()=>{calls++;return .5}
  for(const {scene,camera,root} of [a,b]){
   const start=root.children.length,hair=makeHair(null,scene)
   hair.update(true,camera,0)
   for(const o of root.children.slice(start)){
    const g=o.geometry
    for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite))
    assert(g.index.array.every(i=>i<g.attributes.position.count))
    assert(g.attributes.position.count<65535)
    assert(!g.boundingSphere||g.boundingSphere.radius<.25)
   }
  }
 }finally{Math.random=saved}
 assert.equal(calls,0)
 assert.equal(hash(a.root),hash(b.root))
})
test('distance bands retain the knot while trimming subpixel strands',()=>{
 const {scene,root,camera}=rig(),start=root.children.length,hair=makeHair(null,scene)
 function count(distance){
  camera.position.z=distance;hair.update(true,camera,0)
  return root.children.slice(start).reduce((k,m)=>k+(m.visible?Math.min(m.geometry.drawRange.count,m.geometry.index.count)/3:0),0)
 }
 const a=count(.7),b=count(2.7),c=count(7)
 assert(a>b&&b>c&&c>5000)
 assert(a<27000&&b<15000&&c<11000)
 camera.fov=12;camera.updateProjectionMatrix()
 assert.equal(count(5.7),a)
 camera.fov=42;camera.updateProjectionMatrix()
 assert.equal(a,count(.7))
 assert.equal(a,hair.stats.triangles)
 console.log({near:a,medium:b,far:c,...hair.stats})
 hair.dispose()
})
