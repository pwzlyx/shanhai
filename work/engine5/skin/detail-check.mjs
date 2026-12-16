import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeBiped} from '../../v10/Shanhai-X-src/biped.js'
import {buildTrainingBody} from '../../v10/Shanhai-X-src/training-body.js'
import {makeHair} from '../hair/index.mjs'
import {makeSkin} from './index.mjs'
import {makeDetail} from './detail.mjs'

function fixture(){
 const hero=makeBiped(),scene=new T.Scene(),camera=new T.PerspectiveCamera(45,16/9,.04,100)
 buildTrainingBody(hero)
 scene.add(hero.root)
 const [face,eye]=['面部 · 暖肤','眼 · 棕黑'].map(name=>scene.getObjectByName(name))
 const skin=makeSkin(hero,scene)
 const head=face.parent
 camera.position.copy(head.getWorldPosition(new T.Vector3()))
 camera.position.z+=3
 return {hero,scene,head,face,eye,skin,camera}
}
function compile(m){
 const shader={...T.ShaderLib.standard,uniforms:{}}
 m.onBeforeCompile(shader,{})
 return shader
}

test('E5 shader sees exactly the same zones, eye corners and brow triangles',()=>{
 const {hero,scene,face,eye,skin,camera}=fixture()
 const detail=makeDetail(hero,scene)
 const shader=compile(face.material),iris=compile(eye.material)
 const thresholds=[[0,0],...Array.from(shader.vertexShader.matchAll(/if\(gl_VertexID>=(\d+)\) sh5Zone=(\d+)\.;/g),m=>[+m[1],+m[2]])]
 assert.deepEqual(thresholds.map(x=>x[1]),[0,1,2,3,4,5,1,2,3,4,5,6,7])
 skin.update(true,camera,0)
 const high=face.geometry,cornea=eye.geometry
 detail.update(true,camera,0)
 const low=face.geometry,irisLow=eye.geometry
 assert.equal(detail.stats.level,0)
 assert.equal(shader.uniforms.sh5Enabled.value,true)
 assert.equal(iris.uniforms.sh5Enabled,shader.uniforms.sh5Enabled)
 assert.equal(detail.stats.fullTriangles,42856)
 assert.equal(detail.stats.triangles,10972)
 assert.equal(detail.stats.savedTriangles,31884)
 assert.equal(detail.stats.indexBytes,65832)
 for(const [a,b,n] of [[high,low,5288],[cornea,irisLow,682]]){
  assert.notEqual(a,b)
  for(const key in a.attributes)assert.equal(a.attributes[key],b.attributes[key])
  assert.equal(b.boundingSphere,a.boundingSphere)
  assert.equal(new Set(b.index.array).size,n)
  assert(b.index.array.every(id=>id<a.attributes.position.count))
 }
 const zones=new Uint8Array(high.attributes.position.count)
 for(const [i,zone] of thresholds)zones.fill(zone,i)
 function classify(g){
  const counts=Array(8).fill(0),brow=[]
  for(let i=0;i<g.index.count;i+=3){
   const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2)
   assert.equal(zones[a],zones[b]);assert.equal(zones[a],zones[c])
   counts[zones[a]]++
   if(zones[a]===4)brow.push(a,b,c)
  }
  return {counts,brow}
 }
 const refined=classify(high),far=classify(low)
 assert.deepEqual(far.counts,[7476,616,384,384,288,144,240,240])
 assert.deepEqual(far.brow,refined.brow)
 const anchors=new Set(low.index.array)
 for(const [base,zone] of thresholds){
  if(zone!==2&&zone!==3)continue
  // Inner/outer corners and every other lash attachment in both lids.
  for(let i=0;i<=48;i+=2)assert(anchors.has(base+i))
 }
 const eyeIds=new Set(irisLow.index.array)
 for(const base of [0,61*21])for(let i=0;i<=60;i+=2){
  assert(eyeIds.has(base+i));assert(eyeIds.has(base+61*20+i))
 }
 detail.dispose();skin.dispose()
})

test('projected size handles zoom, scale, orthographic views, reset and 180 frames of jitter',()=>{
 const {hero,scene,head,skin,camera}=fixture()
 const detail=makeDetail({root:scene},scene),p=head.getWorldPosition(new T.Vector3())
 skin.update(true,camera,0)
 function frame(fraction){
  const d=.11865*Math.abs(camera.projectionMatrix.elements[5])/fraction
  camera.position.set(p.x+.33,p.y,p.z+d)
  detail.update(true,camera,1/60)
  assert(Math.abs(fraction-detail.stats.projectedHeight)<1e-6)
  return detail.stats.level
 }
 assert.equal(frame(.11),0)
 for(let i=0;i<90;i++)assert.equal(frame(.155+.018*Math.sin(i)),0)
 assert.equal(frame(.181),1)
 for(let i=0;i<90;i++)assert.equal(frame(.155+.018*Math.sin(i)),1)
 assert.equal(frame(.13),0)
 assert.equal(detail.stats.switches,2)
 assert.equal(frame(.16),0);detail.resetLOD();assert.equal(frame(.16),1)
 camera.fov=76;camera.updateProjectionMatrix();detail.update(true,camera,0)
 assert.equal(detail.stats.level,0)
 camera.fov=20;camera.updateProjectionMatrix();detail.update(true,camera,0)
 assert.equal(detail.stats.level,1)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,.03,50)
 ortho.position.z=4;detail.update(true,ortho,0);assert.equal(detail.stats.level,0)
 ortho.position.z=.4;detail.update(true,ortho,0);assert.equal(detail.stats.level,0)
 hero.root.scale.setScalar(2);detail.update(true,ortho,0);assert.equal(detail.stats.level,1)
 detail.dispose();skin.dispose()
})

test('disabling skin or just detail restores the correct mesh without releasing borrowed buffers',()=>{
 const {hero,scene,head,face,eye,skin,camera}=fixture()
 const former=face.geometry,oldEye=eye.geometry
 const material=face.material,eyeMaterial=eye.material
 const hair=makeHair(hero,scene)
 const children=head.children.slice(),saved=Math.random
 let draws=0,free=0,hostDisposals=0
 try{
  Math.random=()=>{draws++;return .5}
  const detail=makeDetail(hero,scene)
  detail.update(false,camera,0)
  assert.equal(face.geometry,former)
  assert.throws(()=>detail.update(true,camera,0),/enabled E5/)
  skin.update(true,camera,0)
  const full=face.geometry,cornea=eye.geometry
  assert.throws(()=>makeDetail(hero,scene),/original V10/)
  for(const g of [former,oldEye,full,cornea])g.addEventListener('dispose',()=>hostDisposals++)
  detail.update(true,camera,0)
  const low=face.geometry,eyeLow=eye.geometry
  for(const g of [low,eyeLow])g.addEventListener('dispose',()=>{
   assert.deepEqual(Object.keys(g.attributes),[]);free++
  })
  for(const [on,lod] of [[true,false],[true,true],[false,false],[false,false],[true,false],[true,true]]){
   skin.update(on,camera,0)
   detail.update(lod,camera,0)
   hair.update(on,camera,0)
   assert.equal(face.geometry,lod?low:on?full:former)
   assert.equal(eye.geometry,lod?eyeLow:on?cornea:oldEye)
   assert.equal(face.material,material);assert.equal(eye.material,eyeMaterial)
   assert.equal(face.parent,head);assert.equal(eye.parent,head)
   assert.deepEqual(head.children,children)
   assert.equal(detail.stats.triangles,on&&!lod?42856:10972)
  }
  detail.dispose();detail.dispose()
  assert.equal(free,2);assert.equal(face.geometry,full);assert.equal(eye.geometry,cornea)
  assert.equal(draws,0)
  skin.update(false,camera,0)
  assert(full.attributes.position.count>former.attributes.position.count)
  assert.equal(face.geometry,former);assert.equal(eye.geometry,oldEye)
 }finally{Math.random=saved}
 assert.equal(hostDisposals,0)
 hair.dispose();skin.dispose()
 assert.equal(hostDisposals,2)
})
