import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeBiped} from '../../v10/Shanhai-X-src/biped.js'
import {buildTrainingBody} from '../../v10/Shanhai-X-src/training-body.js'
import {makeSkin} from './index.mjs'

function fixture(){
 const scene=new T.Scene(),hero=makeBiped()
 const {mesh:body}=buildTrainingBody(hero)
 scene.add(hero.root)
 const [face,eye,hair]=['面部 · 暖肤','眼 · 棕黑','束发 · 朱绳'].map(s=>scene.getObjectByName(s))
 return {scene,hero,body,face,eye,hair}
}
function compile(mesh){
 const shader={...T.ShaderLib.standard,uniforms:{}}
 mesh.material.onBeforeCompile(shader,{})
 return shader
}
function topo(geo){
 assert(geo.index.array.every(i=>i<geo.attributes.position.count))
 for(const a of Object.values(geo.attributes)){
  assert.equal(a.count,geo.attributes.position.count)
  assert(a.array.every(Number.isFinite))
 }
 assert(geo.boundingSphere.radius>0&&geo.boundingSphere.radius<.2)
}
test('E5 toggles preserve E4 meshes, transforms, skeleton, morphs and RNG',()=>{
 const {scene,hero,body,face,eye,hair}=fixture()
 const camera=new T.PerspectiveCamera(),camera0=camera.clone()
 const meshes=[body,face,eye,hair]
 const saved=meshes.map(m=>[m.geometry,m.material,m.material.onBeforeCompile,m.material.customProgramCacheKey])
 const skeleton=body.skeleton,influences=body.morphTargetInfluences
 const random=Math.random
 let calls=0
 Math.random=()=>{calls++;return .1}
 try{
  const layer=makeSkin(hero,scene)
  console.log(layer.stats)
  const [s,a,e]=meshes.slice(0,3).map(compile)
  assert.equal(e.uniforms.sh5Enabled,a.uniforms.sh5Enabled)
  assert.equal(s.uniforms.sh5Enabled,a.uniforms.sh5Enabled)
  assert.equal(a.uniforms.sh5Enabled.value,false)
  assert.equal(face.geometry,saved[1][0])
  assert.equal(eye.geometry,saved[2][0])
  const tex=a.uniforms.sh5Atlas.value
  assert.equal(tex,s.uniforms.sh5Atlas.value)
  assert(tex.isDataTexture&&tex.generateMipmaps)
  assert.equal(tex.colorSpace,T.NoColorSpace)
  assert.equal(tex.wrapS,T.RepeatWrapping);assert.equal(tex.wrapT,T.RepeatWrapping)
  assert.equal(tex.image.width,1024);assert.equal(tex.image.height,1024)
  assert.equal(layer.stats.bytes,4*1024*1024)
  for(const shader of [s,a,e]){
   assert.equal(shader.fragmentShader.match(/uniform bool sh5Enabled/g).length,1)
   assert.equal(shader.fragmentShader.match(/#include <clearcoat_normal_fragment_begin>/g).length,1)
  }
  assert.throws(()=>layer.update(1,camera,.016),/boolean/)
  layer.update(true,camera,.016)
  const first=face.geometry,iris=eye.geometry
  let released=0
  for(const resource of [first,iris,tex])resource.addEventListener('dispose',()=>released++)
  topo(first);topo(iris)
  assert(layer.stats.refinedTriangles>3*layer.stats.originalTriangles)
  for(const on of [true,false,true,false,true]){
   layer.update(on,camera,.016)
   assert.equal(a.uniforms.sh5Enabled.value,on)
   assert.equal(layer.stats.enabled,on)
   assert.equal(face.geometry,on?first:saved[1][0]);assert.equal(eye.geometry,on?iris:saved[2][0])
   assert.equal(body.geometry,saved[0][0]);assert.equal(hair.geometry,saved[3][0])
   assert.equal(body.skeleton,skeleton);assert.equal(body.morphTargetInfluences,influences)
   assert.equal(hair.material.onBeforeCompile,saved[3][2])
  }
  layer.dispose();layer.dispose()
  assert.equal(released,3)
  assert.throws(()=>layer.update(true,camera,.016),/disposed/)
  meshes.forEach((m,i)=>[m.geometry,m.material,m.material.onBeforeCompile,m.material.customProgramCacheKey].forEach((value,j)=>assert.equal(value,saved[i][j])))
  assert(camera.position.equals(camera0.position)&&camera.quaternion.equals(camera0.quaternion))
  assert(camera.projectionMatrix.equals(camera0.projectionMatrix))
  assert.equal(calls,0)
 }finally{Math.random=random}
})
test('scene root fallback and incompatible input',()=>{
 const {scene,hero,face}=fixture()
 assert.throws(()=>makeSkin(hero,null),/scene/)
 assert.throws(()=>makeSkin({root:new T.Group()},scene),/Missing/)
 const layer=makeSkin({root:scene},scene)
 layer.update(true)
 layer.dispose()
 face.geometry=new T.BoxGeometry()
 assert.throws(()=>makeSkin(hero,scene),/topology/)
})
