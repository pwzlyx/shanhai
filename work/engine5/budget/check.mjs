// CPU-side geometry, switching and continuous motion checks. The separate
// check.py compares the actual color buffers and renderer.info submissions.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {makeRiver} from '../../engine3/river/route.mjs'
import {makeMirrorBudget} from './index.mjs'
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}

function shell(w,h,visit){
 return {
  shadowMap:{autoUpdate:true},extensions:{has:()=>false},target:null,
  setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(w,h),
  getRenderTarget(){return this.target},setRenderTarget(t){this.target=t},
  render(scene,camera){
   scene.updateMatrixWorld(true);camera.updateMatrixWorld(true)
   const target=this.target,scissor=target?.scissor.clone(),test=target?.scissorTest
   const projection=camera.projectionMatrix.clone()
   scene.onBeforeRender(this,scene,camera,target)
   try{visit(scene,camera,target)}finally{scene.onAfterRender(this,scene,camera)}
   assert.equal(this.target,target)
   assert.equal(target?.scissorTest,test)
   if(target)assert.deepEqual(target.scissor,scissor)
   assert.deepEqual(camera.projectionMatrix,projection)
  }
 }
}

test('rigid opt-in preserves spanning triangles, original order and source buffers',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,20)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([
  -4,-2,-1, 4,-2,-1, 0,6,-1, 15,0,-1, 16,0,-1, 16,1,-1
 ],3))
 const ids=[]
 for(let i=0;i<2048;i++)ids.push(...(i===7||i===2016?[0,1,2]:[3,4,5]))
 geometry.setIndex(ids)
 const member=new T.Mesh(geometry,new T.ShaderMaterial())
 const other=member.clone(),dynamic=member.clone(),caster=member.clone()
 caster.castShadow=true
 scene.add(member,other,dynamic,caster)
 const original=scene.onBeforeRender,end=scene.onAfterRender
 const budget=makeMirrorBudget(scene,{dynamic:[dynamic],mirrorRigid:o=>o!==other})
 let enabled=false
 const device=shell(720,720,()=>{
  for(const m of [other,dynamic,caster])assert.equal(m.geometry,geometry)
  if(!enabled)return assert.equal(member.geometry,geometry)
  const g=member.geometry
  assert.equal(g.drawRange.count,64*3)
  assert.deepEqual([...g.index.array.slice(0,64*3)],ids.slice(0,96).concat(ids.slice(-96)))
  assert.equal(g.attributes.position,geometry.attributes.position)
 })
 for(const state of [false,true,true,false]){
  enabled=state;budget.update(camera,state);device.render(scene,camera)
  assert.equal(member.geometry,geometry)
  assert.equal(budget.stats.mainRemovedTriangles,state?1984:0)
 }
 budget.dispose();budget.dispose()
 assert.equal(scene.onBeforeRender,original)
 assert.equal(scene.onAfterRender,end)
})

function projectedSamples(camera,target,field,margin){
 // Check the complete live water patch, including interpolated points on
 // triangles spanning the eye. Expand to the maximum material distortion.
 const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 const {width:w,height:h,scissor:r}=target,v=new T.Vector4()
 const box=field.geometry.boundingBox
 let checked=0
 for(let i=0;i<=24;i++)for(let j=0;j<=24;j++){
  const x=T.MathUtils.lerp(box.min.x,box.max.x,i/24),z=T.MathUtils.lerp(box.min.z,box.max.z,j/24)
  v.set(x,0,z,1).applyMatrix4(vp)
  if(v.w<=.001)continue
  const u=.5+.5*v.x/v.w,t=.5+.5*v.y/v.w
  if(u+margin<0||u-margin>1||t+margin<0||t-margin>1)continue
  assert(r.x<=Math.max(0,(u-margin)*w)&&r.y<=Math.max(0,(t-margin)*h))
  assert(r.x+r.z>=Math.min(w,(u+margin)*w)&&r.y+r.w>=Math.min(h,(t+margin)*h))
  checked++
 }
 return checked
}

test('180 live mirrored and direct traversals retain the actor and the complete water lookup range',async()=>{
 const W=1920,H=1080
 const {makeStage}=await import('../../engine2/stage.mjs')
 let budget,primary,field,actor,geometry,checks=0,seen=0,impulses=0,frames=0
 const device=shell(W,H,(scene,camera,target)=>{
  assert.equal(actor.geometry,geometry)
  assert(actor.visible)
  if(camera===primary){assert.equal(target,null);return}
  assert.equal(target.texture,field.userData.water.reflector.value)
  const {wake,passTime}=field.userData.water
  const strength=wake.value.reduce((s,q)=>{
   const age=passTime.value-q.z
   return s+(age>=0&&age<=.95?Math.abs(q.w):0)
  },0)
  if(strength>0)impulses++
  checks+=projectedSamples(camera,target,field,.083+.65*.047*strength)
  seen+=budget.stats.coverage
  frames++
 })
 function engineFactory(r,scene,options){
  scene.traverse(o=>{
   if(o.userData.water?.wake)field=o
   if(o.isSkinnedMesh&&o.castShadow&&o.material?.isMeshStandardMaterial&&!actor)actor=o
  })
  field.geometry.computeBoundingBox()
  geometry=actor.geometry
  budget=makeMirrorBudget(scene,{...options,mirrorRigid:o=>!!o.material.uniforms?.field})
  return {track(){},resize(){},reset(){},meter:{reset(){}},prepare(camera){
   primary=camera;budget.update(camera,true)
  },render(s,c){r.render(s,c)}}
 }
 const stage=makeStage(device,{metrics:false,engineFactory})
 stage.select('path');stage.size(W,H,true)
 const route=makeRiver(stage.game)
 route.reset()
 let main=0,mirror=0
 for(let index=0;index<=180;index++){
  route.step(index);stage.frame(index?1/30:0,index?1/30:.65)
  const stats=budget.stats
  assert(stats.active&&stats.coverage>0&&stats.coverage<=1)
  main+=stats.mainRemovedTriangles;mirror+=stats.removedTriangles
 }
 assert.equal(frames,181)
 assert(checks>1000&&impulses>0&&seen<frames&&main>0&&mirror>0)
 console.log({frames,checks,impulses,coverage:seen/frames,main:Math.round(main/frames),mirror:Math.round(mirror/frames)})
 budget.dispose()
})
