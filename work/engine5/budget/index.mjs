// Only the reflected pixels addressed by the water material must be shaded.
// The projection used to write depth, reflection UVs and the main view stays
// intact. Feed a tighter frustum only to the static cluster selector.
import * as T from 'three'
import {rigidStreams} from './rigid.mjs'

function windowFor(scene){
 const planes=[],pools=[]
 scene.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position)return
  const {planar,water}=o.userData
  if(Number.isFinite(planar?.height)&&o.material?.isMeshStandardMaterial)planes.push(o)
  if(water?.mirrorVP&&water?.reflector&&water?.wake&&water?.passTime)pools.push(o)
 })
 const vp=new T.Matrix4(),mvp=new T.Matrix4(),v=new T.Vector4()
 const vertices=new WeakMap()
 function positions(g){
  const p=g.attributes.position
  if(vertices.has(p))return vertices.get(p)
  const list=[]
  // Opted-in receivers are static planar meshes. Deduplicate shared corners.
  const seen=new Set()
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=x+','+y+','+z
   if(!seen.has(key)){list.push(x,y,z);seen.add(key)}
  }
  vertices.set(p,list)
  return list
 }
 function bounds(camera,target,rect){
  const pool=pools.find(o=>o.userData.water.reflector.value===target.texture)
  const receivers=pool?[pool]:planes
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const W=target.width,H=target.height
  let lowX=1,lowY=1,highX=0,highY=0
  // .047 is the maximum normal offset in E2's registered planar material.
  let guard=.047
  if(pool){
   const water=pool.userData.water
   // The two wind waves contribute at most .65 * hypot(.030,.049).
   // Rock normal offset is <= .028 * 1.62. Include every live impulse.
   guard=.087
   for(const q of water.wake.value){
    const age=water.passTime.value-q.z
    if(age>=0&&age<=.951)guard+=.65*.047*Math.abs(q.w)
   }
  }
  for(const o of receivers){
   if(!pool&&o.userData.planar.height!==planes[0].userData.planar.height)continue
   mvp.multiplyMatrices(vp,o.matrixWorld)
   const coords=positions(o.geometry)
   for(let i=0;i<coords.length;i+=3){
    v.set(coords[i],coords[i+1],coords[i+2],1).applyMatrix4(mvp)
    // A homogeneous linear inequality valid at all vertices holds across
    // each triangle. Behind-eye corners constrain a side only when they
    // violate its inequality. Track them independently below.
    if(v.w<=.0001)continue
    const x=.5+.5*v.x/v.w,y=.5+.5*v.y/v.w
    lowX=Math.min(lowX,x);highX=Math.max(highX,x)
    lowY=Math.min(lowY,y);highY=Math.max(highY,y)
   }
   for(let i=0;i<coords.length;i+=3){
    v.set(coords[i],coords[i+1],coords[i+2],1).applyMatrix4(mvp)
    if(v.w>.0001)continue
    if(v.x<(lowX*2-1)*v.w)lowX=0
    if(v.x>(highX*2-1)*v.w)highX=1
    if(v.y<(lowY*2-1)*v.w)lowY=0
    if(v.y>(highY*2-1)*v.w)highY=1
   }
  }
  const x=Math.max(0,Math.floor((lowX-guard)*W)-2)
  const y=Math.max(0,Math.floor((lowY-guard)*H)-2)
  const r=Math.min(W,Math.ceil((highX+guard)*W)+2)
  const t=Math.min(H,Math.ceil((highY+guard)*H)+2)
  return x<r&&y<t?rect.set(x,y,r-x,t-y):rect.set(0,0,W,H)
 }
 function matches(primary,camera,target){
  if(!target||!camera.isPerspectiveCamera||!primary?.isPerspectiveCamera||camera===primary)return false
  if(pools.some(o=>o.userData.water.reflector.value===target.texture))return true
  if(!planes.length||planes.some(o=>o.visible))return false
  const m=primary.matrixWorld.elements,n=camera.matrixWorld.elements
  return Math.abs(m[12]-n[12])+Math.abs(m[14]-n[14])+
   Math.abs(m[13]+n[13]-2*planes[0].userData.planar.height)<.0001
 }
 return {matches,bounds}
}

export function makeMirrorBudget(scene,options={}){
 const streams=rigidStreams(scene,options),water=windowFor(scene)
 const before=scene.onBeforeRender,after=scene.onAfterRender
 const reset={active:false,width:0,height:0,pixels:0,shadedPixels:0,coverage:0,calls:0,triangles:0,
  culled:0,removedTriangles:0,mainRemovedTriangles:0}
 const stats={enabled:false,...reset}
 const rect=new T.Vector4(),saved=new T.Vector4(),crop=new T.Matrix4(),projection=new T.Matrix4(),inverse=new T.Matrix4()
 let primary,disposed=false,liveTarget=null,device=null,current=null,startCalls=0,startTriangles=0
 function restore(){
  streams.restore()
  if(liveTarget){
   liveTarget.scissor.copy(saved);liveTarget.scissorTest=false
   if(device.getRenderTarget()===liveTarget)device.setRenderTarget(liveTarget)
   device=liveTarget=null
  }
  current=null
 }
 function update(camera,on=true){
  if(disposed)throw Error('Mirror budget disposed')
  restore();primary=camera;Object.assign(stats,reset);stats.enabled=!!on
 }
 function begin(renderer,world,camera,target){
  if(world!==scene||!primary)return before.call(this,renderer,world,camera,target)
  const mirror=water.matches(primary,camera,target)
  if(!mirror&&camera!==primary)return before.call(this,renderer,world,camera,target)
  if(mirror){
   const info=renderer.info?.render
   startCalls=info?.calls??0;startTriangles=info?.triangles??0
   const {width,height}=target
   Object.assign(stats,{active:true,width,height,pixels:width*height,shadedPixels:width*height,coverage:1})
  }
  if(!stats.enabled){
   before.call(this,renderer,world,camera,target)
   if(mirror)current=camera
   return
  }
  current=camera
  let view=camera,frame=target
  try{
   if(mirror&&target.scissor&&!target.scissorTest&&renderer.getRenderTarget()===target){
    const W=target.width,H=target.height
    water.bounds(camera,target,rect)
    if(rect.z<W||rect.w<H){
     stats.shadedPixels=rect.z*rect.w;stats.coverage=stats.shadedPixels/stats.pixels
     saved.copy(target.scissor);liveTarget=target;device=renderer
     target.scissor.copy(rect);target.scissorTest=true
     renderer.setRenderTarget(target)
     crop.set(W/rect.z,0,0,(W-2*rect.x-rect.z)/rect.z,
       0,H/rect.w,0,(H-2*rect.y-rect.w)/rect.w,
       0,0,1,0,0,0,0,1)
     projection.multiplyMatrices(crop,camera.projectionMatrix)
     inverse.copy(projection).invert()
     // Match projected LOD in pixels: tighter focal length × shorter height.
     view=Object.create(camera)
     view.projectionMatrix=projection;view.projectionMatrixInverse=inverse
     frame=Object.create(target);frame.width=rect.z;frame.height=rect.w
    }
   }
   before.call(this,renderer,world,view,frame)
   streams.draw(view,mirror,stats)
  }catch(e){restore();throw e}
 }
 function end(renderer,world,camera){
  if(world===scene&&camera===current){
   if(camera!==primary){
    const info=renderer.info?.render
    stats.calls=(info?.calls??startCalls)-startCalls
    stats.triangles=(info?.triangles??startTriangles)-startTriangles
   }
   restore()
  }
  after.call(this,renderer,world,camera)
 }
 function dispose(){
  if(disposed)return
  restore();disposed=true
  if(scene.onBeforeRender===begin)scene.onBeforeRender=before
  if(scene.onAfterRender===end)scene.onAfterRender=after
  streams.dispose()
 }
 scene.onBeforeRender=begin;scene.onAfterRender=end
 return {update,dispose,stats}
}
