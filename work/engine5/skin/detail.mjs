// Optional, called AFTER skin.update. Only the index changes at distance.
// Keep the E5 vertex IDs unchanged because sh5Zone depends on gl_VertexID.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'

// Dimensions in V10 quads, with refinement factors from shape.mjs.
// Only the brows are unrefined. The 0x0 grid is the chin fan's pole.
const side=[[22,7],[24,4],[24,4],[18,4,1],[12,3]]
const skull=[[84,44],[0,0],...side,...side,[24,5],[24,5]]
const eyes=[[30,10],[30,10]]

function downsample(geometry,grids){
 const n=geometry.attributes.position.count
 const remap=new Uint16Array(n)
 let base=0,id=0,triangles=0
 for(const [w,h,k=2] of grids){
  for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   remap[id++]=base+y*k*(w*k+1)+x*k
  }
  base+=(w*k+1)*(h*k+1)
  triangles+=w?2*w*h*k*k:168
 }
 if(id!==n||!geometry.index)throw Error('Install detail before the first skin update')
 const array=new Uint16Array(geometry.index.count)
 for(let i=0;i<array.length;i++)array[i]=remap[geometry.index.getX(i)]
 // Reusing the source order keeps left/right winding, the chin fan, the
 // seam and all boundary samples intact. The full geometry is still private
 // to makeSkin until its first enabled update.
 const low=allocate(T.BufferGeometry)
 low.setIndex(new T.BufferAttribute(array,1))
 return {low,count:base,triangles,full:null}
}
function bind(part,current){
 if(part.full===current||part.low===current)return
 if(current.attributes.position.count!==part.count||current.index?.count!==part.triangles*3)
  throw Error('Expected the enabled E5 portrait after skin.update')
 if(part.full)throw Error('Portrait replaced; reinstall detail')
 part.full=current
 for(const [name,attribute] of Object.entries(current.attributes))part.low.setAttribute(name,attribute)
 part.low.boundingSphere=current.boundingSphere
 part.low.boundingBox=current.boundingBox
}

export function makeDetail(hero,scene){
 const root=(hero?.root??hero??scene)?.getObjectByName?.('束发 · 练功者')
 const face=root?.getObjectByName('面部 · 暖肤'),eye=root?.getObjectByName('眼 · 棕黑')
 if(face?.geometry?.attributes.position.count!==5288||eye?.geometry?.attributes.position.count!==682)
  throw TypeError('Expected the original V10 portrait before the first skin update')
 const head=downsample(face.geometry,skull),irises=downsample(eye.geometry,eyes)
 const lowTriangles=(head.low.index.count+irises.low.index.count)/3
 const fullTriangles=head.triangles+irises.triangles
 const stats={enabled:false,level:-1,projectedHeight:0,triangles:lowTriangles,savedTriangles:0,
  lowTriangles,fullTriangles,switches:0,indexBytes:head.low.index.array.byteLength+irises.low.index.array.byteLength}
 const center=new T.Vector3()
 let previous=-1,disposed=false
 function resetLOD(){previous=-1}
 function update(on,camera,dt){
  if(disposed)return
  if(typeof on!=='boolean')throw TypeError('Expected boolean')
  if(!on){
   // If skin just switched off, the host has already restored V10.
   // If only this experiment switched off, the host left our proxy in place.
   if(face.geometry===head.low)face.geometry=head.full
   if(eye.geometry===irises.low)eye.geometry=irises.full
   stats.enabled=false;stats.level=-1;stats.projectedHeight=0;stats.savedTriangles=0
   stats.triangles=(face.geometry.index.count+eye.geometry.index.count)/3
   resetLOD()
   return
  }
  if(!camera?.isCamera)throw TypeError('Expected a projection camera')
  bind(head,face.geometry);bind(irises,eye.geometry)
  // Approximate the vertical screen fraction of a centered 237.3 mm head.
  // Use optical depth so an off-axis portrait is not treated as farther away.
  root.getWorldPosition(center)
  camera.updateWorldMatrix(true,false)
  const depth=camera.isOrthographicCamera?1:Math.max(.001,-center.applyMatrix4(camera.matrixWorldInverse).z)
  const size=.11865*root.matrixWorld.getMaxScaleOnAxis()*Math.abs(camera.projectionMatrix.elements[5])/depth
  const threshold=previous===0?.175:previous===1?.135:.155
  const level=size>=threshold?1:0
  if(previous>=0&&previous!==level)stats.switches++
  face.geometry=level?head.full:head.low
  eye.geometry=level?irises.full:irises.low
  previous=level
  stats.enabled=true;stats.level=level;stats.projectedHeight=size
  stats.triangles=level?fullTriangles:lowTriangles
  stats.savedTriangles=fullTriangles-stats.triangles
 }
 function dispose(){
  if(disposed)return
  update(false)
  disposed=true
  for(const {low} of [head,irises]){
   // Three r180 removes every attached attribute on dispose. Detach the
   // borrowed buffers first so the full portrait can keep using its VAO.
   for(const name of Object.keys(low.attributes))low.deleteAttribute(name)
   low.dispose()
  }
 }
 return {update,resetLOD,stats,dispose}
}
