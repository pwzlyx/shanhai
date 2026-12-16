// Cluster culling and screen-space LOD for opaque static Three.js geometry.
// The source meshes remain the lighting proxies. Only the direct and mirror
// views receive a compact index stream; their vertex buffers are shared.
import * as T from 'three'
import {allocate} from './resources.mjs'

const levels=['near','medium','far']
function partition(mesh,span,pad){
 const g=mesh.geometry,p=g.attributes.position,src=g.index?.array
 const count=src?.length??p.count
 const grouped=new Map()
 const opt=src??Uint32Array.from({length:count},(_,i)=>i)
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(let i=0;i<count;i+=3){
  const A=opt[i],B=opt[i+1],C=opt[i+2]
  a.fromBufferAttribute(p,A);b.fromBufferAttribute(p,B);c.fromBufferAttribute(p,C)
  const cell=1/(span*3)
  const x=Math.floor((a.x+b.x+c.x)*cell),y=Math.floor((a.y+b.y+c.y)*cell),z=Math.floor((a.z+b.z+c.z)*cell)
  const id=x+4096*(z+4096*y)
  let part=grouped.get(id)
  if(!part){part={box:new T.Box3(),ids:[]};grouped.set(id,part)}
  part.box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  part.ids.push(A,B,C)
 }
 const arrayType=opt.constructor
 return Array.from(grouped.values(),item=>({box:item.box.expandByScalar(pad),levels:[new arrayType(item.ids)]}))
}

function eligible(o,minimum){
 if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.isBatchedMesh||!o.frustumCulled)return false
 const m=o.material,g=o.geometry,p=g?.attributes?.position
 if(!p||!m||Array.isArray(m)||m.transparent||!m.depthWrite||(!m.isMeshStandardMaterial&&!m.isMeshLambertMaterial))return false
 const n=g.index?.count??p.count
 return n>=minimum*3&&n%3===0&&!g.morphAttributes.position&&g.drawRange.start===0&&g.drawRange.count>=n&&p.usage!==T.DynamicDrawUsage
}

function streams(source,parts){
 const length=parts.reduce((n,p)=>n+p.levels[0].length,0)
 const large=source.attributes.position.count>65534
 return Array.from({length:2},()=>{
  const g=allocate(T.BufferGeometry)
  g.attributes=source.attributes
  g.boundingBox=source.boundingBox
  g.boundingSphere=source.boundingSphere
  g.setIndex(new T.BufferAttribute(large?new Uint32Array(length):new Uint16Array(length),1).setUsage(T.DynamicDrawUsage))
  g.setDrawRange(0,0)
  return {g,chosen:new Int8Array(parts.length).fill(-2),last:new Int8Array(parts.length).fill(-1)}
 })
}
function detail(pixels,prev){
 // Keep the previous band through the transition margin in both directions.
 if(prev===0&&pixels>116)return 0
 if(prev===2&&pixels<46)return 2
 if(pixels>(prev===-1?134:151))return 0
 return pixels<(prev===-1?38:31)?2:1
}

const report=()=>({cells:0,visible:0,culled:0,near:0,medium:0,far:0,
  triangles:0,rockTriangles:0,visibleFull:0,uploaded:0,changes:0,draws:0})
export function makeGeometry(scene,options={}){
 const roots=Array.from(options.staticRoots??scene.children)
 const omitted=new Set(options.dynamic??[]),seen=new Set(),batches=[]
 const stats={enabled:false,sourceTriangles:0,fullTriangles:0,clusters:0,objects:0,instances:0,
  main:report(),mirror:report(),switches:0}
 function add(o,parts,extra=false){
  const source=o.geometry
  if(!source.boundingSphere)source.computeBoundingSphere()
  const full=parts.reduce((total,p)=>{
   p.radius=p.box.getSize(new T.Vector3()).length()*.5
   p.center=p.box.getCenter(new T.Vector3())
   return total+p.levels[0].length/3
  },0)
  if(extra)stats.instances+=parts.length
  else stats.sourceTriangles+=full
  stats.fullTriangles+=full;stats.clusters+=parts.length;stats.objects++
  batches.push({o,source,parts,extra,streams:streams(source,parts)})
 }
 function discover(o){
  if(omitted.has(o)||seen.has(o))return
  seen.add(o)
  if(eligible(o,options.minTriangles??2300)){
   const groups=partition(o,options.cellSize??4,options.boundsPad??.56)
   if(groups.length>1)add(o,groups)
  }
  for(const child of o.children)discover(child)
 }
 for(const o of roots)discover(o)
 for(const build of options.layout?.batches??[]){
  const {mesh,parts}=build()
  mesh.visible=false
  scene.add(mesh)
  add(mesh,parts,true)
 }
 const clip=new T.Matrix4(),mvp=new T.Matrix4(),planes=new T.Frustum(),center=new T.Vector3(),eye=new T.Vector3()
 let enabled=false,primary,mainHeight,disposed=false
 const before=scene.onBeforeRender,after=scene.onAfterRender
 function choose(camera,h,which){
  const out=which?stats.mirror:stats.main
  Object.assign(out,report())
  eye.setFromMatrixPosition(camera.matrixWorld)
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const focal=Math.abs(camera.projectionMatrix.elements[5])*h
  for(const {o,source,parts,streams,extra} of batches){
   if(!o.visible||!o.layers.test(camera.layers))continue
   const stream=streams[which],{chosen,last,g}=stream
   mvp.multiplyMatrices(clip,o.matrixWorld)
   planes.setFromProjectionMatrix(mvp)
   const scale=o.matrixWorld.getMaxScaleOnAxis()
   let changed=false
   out.cells+=parts.length
   for(let j=0;j<parts.length;j++){
    const part=parts[j]
    let band=-1
    if(planes.intersectsBox(part.box)){
     band=0
     if(part.levels.length>1){
      center.copy(part.center).applyMatrix4(o.matrixWorld)
      const distance=camera.isOrthographicCamera?1:Math.max(.01,eye.distanceTo(center)-part.radius*scale*.4)
      band=detail(focal*part.radius*scale/distance,last[j])
      if(last[j]>=0&&last[j]!==band){out.changes++;stats.switches++}
      last[j]=band;out[levels[band]]++
     }
     out.visibleFull+=part.levels[0].length/3
     out.visible++
    }else out.culled++
    if(band!==chosen[j]){chosen[j]=band;changed=true}
   }
   if(changed){
    let cursor=0
    for(let j=0;j<parts.length;j++)if(chosen[j]>=0){
     const idx=parts[j].levels[chosen[j]]
     g.index.array.set(idx,cursor)
     cursor+=idx.length
    }
    g.setDrawRange(0,cursor)
    if(cursor){
     g.index.clearUpdateRanges()
     g.index.addUpdateRange(0,cursor);g.index.needsUpdate=true
     out.uploaded+=cursor*g.index.array.BYTES_PER_ELEMENT
    }
   }
   const n=g.drawRange.count/3
   if(n)out.draws++
   out.triangles+=n
   if(extra)out.rockTriangles+=n
   o.geometry=g
  }
 }
 function restore(){
  for(const {o,source} of batches)o.geometry=source
 }
 function begin(renderer,world,camera,target){
  before.call(this,renderer,world,camera,target)
  if(!enabled||world!==scene)return
  const mirror=primary!==camera
  choose(camera,mirror?target?.height??mainHeight:mainHeight,+mirror)
 }
 function end(renderer,world,camera){
  if(enabled&&world===scene)restore()
  after.call(this,renderer,world,camera)
 }
 scene.onBeforeRender=begin;scene.onAfterRender=end
 function update(camera,height,on=true){
  if(disposed)throw Error('Geometry disposed')
  restore()
  enabled=stats.enabled=!!on
  primary=camera;mainHeight=height
  for(const b of batches)if(b.extra)b.o.visible=enabled
  if(!enabled){Object.assign(stats.main,report());Object.assign(stats.mirror,report())}
 }
 function dispose(){
  if(disposed)return
  enabled=stats.enabled=false;disposed=true;restore()
  if(scene.onBeforeRender===begin)scene.onBeforeRender=before
  if(scene.onAfterRender===end)scene.onAfterRender=after
  for(const b of batches){
   for(const {g} of b.streams){g.attributes={};g.dispose()}
   if(b.extra){scene.remove(b.o);b.source.dispose();b.o.material.dispose()}
  }
 }
 // A new independent take must not inherit the preceding camera's LOD band.
 // Keep the actual uploaded index ranges. choose() replaces them on demand.
 function resetLOD(){
  for(const batch of batches)for(const stream of batch.streams)stream.last.fill(-1)
 }
 return {update,dispose,stats,resetLOD}
}
