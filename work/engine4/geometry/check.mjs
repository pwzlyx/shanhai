// Run the normal camera and water passes without a GPU. Instead of drawing
// pixels, inspect the exact index ranges that Three would submit in each pass.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {makeRiver} from '../../engine3/river/route.mjs'
import {makePlanar} from '../../engine2/core/planar.mjs'
import {makeGeometry} from './index.mjs'
import {planGeometry} from './host.mjs'
import {outcrop} from './rock.mjs'

const W=1280,H=720
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
let seed=192938
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const results={views:{}}
let checkActor
function guardedBuild(scene,options){
 const old=Math.random
 let calls=0
 try{
  Math.random=()=>{calls++;return old()}
  const api=makeGeometry(scene,options)
  assert.equal(calls,0,'geometry changed the host RNG')
  return api
 }finally{Math.random=old}
}
function submit(scene,camera,target,inspect){
 scene.updateMatrixWorld(true);camera.updateMatrixWorld(true)
 scene.onBeforeRender(renderer,scene,camera,target)
 try{inspect?.()}finally{scene.onAfterRender(renderer,scene,camera)}
}
const renderer={
 shadowMap:{autoUpdate:true},extensions:{has:()=>false},
 setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(W,H),
 setRenderTarget(t){this.target=t},getRenderTarget(){return this.target},
 render(scene,camera){
  submit(scene,camera,this.target,()=>{
   audit(scene,camera)
   checkActor?.(camera)
  })
 }
}
function thresholds(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,W/H,.05,1500)
 let record
 const geo=guardedBuild(scene,{layout:{batches:[()=>record=outcrop([[0,0,0,1,.8,.7,0,.123,0x778860]])]}})
 const {mesh,parts:[part]}=record
 const focal=Math.abs(camera.projectionMatrix.elements[5])*H
 const bands=[],triangles=[]
 for(const diameter of [12,40,60,132,160,125,105,34,25]){
  const d=focal*part.radius/diameter+.4*part.radius
  camera.position.copy(part.center);camera.position.z+=d;camera.lookAt(part.center)
  geo.update(camera,H,true)
  submit(scene,camera,null,()=>{
   const main=geo.stats.main
   assert.equal(main.visible,1)
   bands.push(['near','medium','far'].find(name=>main[name]))
   triangles.push(main.rockTriangles)
   assert.equal(mesh.geometry.drawRange.count,main.rockTriangles*3)
  })
 }
 assert.deepEqual(bands,['far','far','medium','medium','near','near','medium','medium','far'])
 assert.deepEqual(triangles,[224,224,960,960,3968,3968,960,960,224])
 assert.equal(geo.stats.switches,4)
 results.hysteresis={bands,triangles,switches:geo.stats.switches}
 geo.dispose()
}
function crossing(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,W/H,.05,150)
 // All three vertices of the first triangle are outside the frustum. Its
 // centroid is also outside. The triangle spans the view and must survive.
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([
  -2,-2,-1, 60,-2,-1, -2,4,-1,
  -1,0,1, 0,1,1, 1,0,1,
  22,-1,-2, 22,1,-2, 24,0,-2
 ],3))
 const o=new T.Mesh(g,new T.MeshStandardMaterial())
 scene.add(o)
 const geo=guardedBuild(scene,{minTriangles:1,boundsPad:0,cellSize:.25})
 assert.equal(geo.stats.instances,0)
 geo.update(camera,H,true)
 const reverse=camera.clone()
 reverse.lookAt(0,0,1)
 let direct
 submit(scene,camera,null,()=>{
  direct=o.geometry.index
  assert.equal(o.geometry.drawRange.count,3)
  assert.deepEqual([...direct.array.slice(0,3)],[0,1,2])
 })
 submit(scene,reverse,{height:H/2},()=>{
  assert.notEqual(o.geometry.index,direct)
  assert.equal(o.geometry.drawRange.count,3)
  assert.deepEqual([...o.geometry.index.array.slice(0,3)],[3,4,5])
 })
 submit(scene,camera,null,()=>{
  assert.equal(o.geometry.index,direct)
  assert.equal(geo.stats.main.uploaded,0)
 })
 assert.equal(o.geometry,g)
 geo.dispose()
}
// A reference independent of the cluster builder. Reject a triangle only
// when all three *vertices* fail the very same clip plane. Otherwise its
// original oriented index triple must occur in the compacted stream.
function auditSource(source,object,camera){
 const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(object.matrixWorld)
 const planes=new T.Frustum().setFromProjectionMatrix(m).planes
 const p=source.attributes.position,v=new T.Vector3(),mask=new Uint8Array(p.count)
 const g=object.geometry,indices=g.index.array,count=g.drawRange.count
 const sourceIDs=source.index?.array,n=sourceIDs?.length??p.count
 assert.equal(source.attributes.position,g.attributes.position)
 assert.equal(count%3,0);assert(count<=n)
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i)
  for(let j=0;j<6;j++)if(planes[j].distanceToPoint(v)<0)mask[i]|=1<<j
 }
 const present=sourceIDs?new Map():new Uint8Array(n/3)
 const key=p.count<=200000?((a,b,c)=>(a*p.count+b)*p.count+c):((a,b,c)=>a+'/'+b+'/'+c)
 for(let i=0;i<count;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  assert(a<p.count&&b<p.count&&c<p.count)
  if(sourceIDs){
   const id=key(a,b,c)
   present.set(id,(present.get(id)??0)+1)
  }else{
   assert(a%3===0&&b===a+1&&c===a+2)
   present[a/3]++
  }
 }
 let required=0
 for(let i=0;i<n;i+=3){
  const a=sourceIDs?.[i]??i,b=sourceIDs?.[i+1]??i+1,c=sourceIDs?.[i+2]??i+2
  if(mask[a]&mask[b]&mask[c])continue
  if(sourceIDs){
   const id=key(a,b,c),copies=present.get(id)
   assert(copies>0,'dropped indexed triangle')
   present.set(id,copies-1)
  }else assert.equal(present[i/3],1,'dropped or duplicated triangle')
  required++
 }
 return required
}

let inspected=0,auditEnabled=false
const worlds=new Map()
function audit(scene,camera){
 if(!auditEnabled)return
 const world=worlds.get(scene)
 const {sources,geo,extra}=world,main=camera===world.camera
 const sample=geo.stats[main?'main':'mirror']
 if(main)world.directIndex=extra.geometry.index
 else world.mirrorIndex=extra.geometry.index
 let actual=extra.geometry.drawRange.count/3
 let activeFull=extra.geometry.index.count/3
 for(const [object,source] of sources){
  if(object.geometry===source)continue
  inspected+=auditSource(source,object,camera)
  actual+=object.geometry.drawRange.count/3
  activeFull+=(source.index?.count??source.attributes.position.count)/3
 }
 world[main?'activeMain':'activeMirror']=activeFull
 assert.equal(actual,sample.triangles)
 assert(sample.culled>0&&sample.visible>0&&sample.triangles<geo.stats.fullTriangles)
 assert(sample.visibleFull>sample.triangles)
}
function engineFactory(r,scene,options){
 const sources=new Map(),roots=scene.children.slice()
 scene.traverse(o=>{if(o.isMesh)sources.set(o,o.geometry)})
 const before=scene.onBeforeRender,after=scene.onAfterRender
 const geo=guardedBuild(scene,{...options,layout:planGeometry(scene,options)})
 const extra=scene.children.find(o=>!roots.includes(o)),original=extra.geometry
 const plane=makePlanar(scene,true)
 const world={scene,geo,extra,sources,before,after,roots,original,plane}
 worlds.set(scene,world)
 const prepare=camera=>{world.camera=camera;geo.update(camera,H,true)}
 return {
  meter:{reset(){}},track(){},resize(){},reset(){},prepare,
  draw(camera){prepare(camera);plane.render(r,camera,W,H,true);r.render(scene,camera)},
  render(s,c){r.render(s,c)},world
 }
}
function restored({extra,sources,original}){
 for(const [object,source] of sources)assert.equal(object.geometry,source)
 assert.equal(extra.geometry,original)
}
function summary(sample){
 const {visible,culled,near,medium,far,triangles,rockTriangles,visibleFull,draws}=sample
 return {visible,culled,near,medium,far,triangles,rockTriangles,visibleFull,draws}
}
function take(stage,name){
 stage.select(name);stage.size(W,H)
 const world=stage.engine.world
 const {geo,extra}=world
 world.mirrorIndex=null;world.activeMirror=0
 auditEnabled=true
 stage.frame(0,name==='path'?.65:0)
 auditEnabled=false
 const {main,mirror,sourceTriangles,fullTriangles,clusters,instances}=geo.stats
 assert(main.triangles)
 // The court camera faces away from the foreground basin, skipping the
 // reflection pass. The other five views have registered, visible water.
 if(name==='court')assert.equal(world.mirrorIndex,null)
 else assert(world.mirrorIndex&&mirror.triangles,name+' no reflection')
 assert.notEqual(world.directIndex,world.mirrorIndex)
 restored(world)
 const view=results.views[name]={sourceTriangles,fullTriangles,clusters,instances,main:{...summary(main),activeFull:world.activeMain},mirror:{...summary(mirror),activeFull:world.activeMirror}}
 // The main view must not invalidate the mirror stream, or vice versa.
 stage.frame(0,0)
 assert.equal(main.uploaded,0,name+' repeated camera re-uploaded')
 assert.equal(mirror.uploaded,0,name+' repeated mirror re-uploaded')
 assert.deepEqual(summary(main),summary(view.main))
 assert.deepEqual(summary(mirror),summary(view.mirror))
 geo.update(stage.camera,H,false)
 assert(!extra.visible)
 submit(world.scene,stage.camera,null,()=>restored(world))
 assert.equal(geo.stats.main.triangles,0)
}
function path(stage){
 stage.select('path');stage.size(W,H)
 const {geo,extra}=stage.engine.world,river=makeRiver(stage.game)
 const ray=new T.Raycaster(),v=new T.Vector3()
 let checks=0,intersections=0,triangles=0,mirrorTriangles=0,near=0,transitions=0
 function rays(camera){
  if(camera!==stage.camera)return
  const {p}=stage.game.simulation
  for(const y of [.115,.85,1.70]){
   v.set(p.x,y,p.z).sub(camera.position)
   ray.far=v.length()-.12;ray.set(camera.position,v.normalize())
   checks++
   if(ray.intersectObject(extra,false).length)intersections++
  }
 }
 river.reset()
 for(let frame=0;frame<=180;frame++){
  checkActor=frame?rays:null
  river.step(frame);stage.frame(frame?1/30:0,frame?1/30:.65)
  checkActor=null
  if(!frame)continue
  // Also cast against the restored high mesh, so accidental culling
  // cannot turn a camera collision into a passing check.
  rays(stage.camera)
  const {main,mirror}=geo.stats
  triangles+=main.triangles;mirrorTriangles+=mirror.triangles
  near+=main.near;transitions+=main.changes+mirror.changes
 }
 assert.equal(checks,1080)
 assert.equal(intersections,0,'added rocks block the actor')
 assert(near>0&&transitions>0)
 results.river={checks,intersections,transitions,avgMain:Math.round(triangles/180),avgMirror:Math.round(mirrorTriangles/180)}
}
function dispose(){
 for(const world of worlds.values()){
  const {scene,geo,extra,after,before,plane}=world
  plane.dispose();geo.dispose();geo.dispose()
  assert.equal(scene.onBeforeRender,before)
  assert.equal(scene.onAfterRender,after)
  assert(!scene.children.includes(extra))
  restored(world)
 }
}
const nativeRandom=Math.random
try{
 Math.random=rand
 thresholds();crossing()
 const {makeStage}=await import('../../engine2/stage.mjs')
 const stage=makeStage(renderer,{metrics:false,engineFactory})
 for(const name of ['gate','court','stone','valley','bank','path'])take(stage,name)
 path(stage)
 results.requiredSourceTriangles=inspected
 console.log(JSON.stringify(results,null,2))
}finally{
 dispose()
 Math.random=nativeRandom
}
