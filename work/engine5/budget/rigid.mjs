// A conservative index stream for static custom vertex shaders. The host
// explicitly opts in a rigid mesh. Keep triangle winding and submission order.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'

function group(o){
 const g=o.geometry,p=g.attributes.position,index=g.index.array
 if(!g.boundingSphere)g.computeBoundingSphere()
 const cells=[],v=new T.Vector3()
 for(let i=0;i<index.length;){
  // Short runs bound the screen footprint even for long strips of terrain.
  const end=Math.min(i+32*3,index.length)
  const box=new T.Box3()
  for(let j=i;j<end;j++)box.expandByPoint(v.fromBufferAttribute(p,index[j]))
  cells.push({box:box.expandByScalar(.015),indices:index.subarray(i,end)})
  i=end
 }
 const streams=[0,1].map(()=>{
  const target=allocate(T.BufferGeometry)
  target.attributes=g.attributes
  target.boundingBox=g.boundingBox
  target.boundingSphere=g.boundingSphere
  target.setIndex(new T.BufferAttribute(new index.constructor(index.length),1).setUsage(T.DynamicDrawUsage))
  target.setDrawRange(0,0)
  return {target,visible:new Uint8Array(cells.length)}
 })
 return {o,g,cells,streams,index,p,version:g.index.version,pVersion:p.version}
}

export function rigidStreams(scene,options){
 const groups=[],omitted=new Set(options.dynamic??[]),seen=new Set()
 function visit(o){
  if(seen.has(o)||omitted.has(o))return
  seen.add(o)
  const g=o.geometry,p=g?.attributes?.position
  if(o.isMesh&&o.frustumCulled&&!o.castShadow&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&
    o.material?.isShaderMaterial&&!o.material.transparent&&p&&p.usage===T.StaticDrawUsage&&!g.morphAttributes.position&&
    g.index?.count>=3072&&g.index.count%3===0&&!g.groups.length&&g.drawRange.start===0&&
    g.drawRange.count>=g.index.count&&options.mirrorRigid(o))groups.push(group(o))
  for(const c of o.children)visit(c)
 }
 if(options.mirrorRigid)for(const o of options.staticRoots??scene.children)visit(o)
 const frustum=new T.Frustum(),local=new T.Matrix4(),clip=new T.Matrix4()
 const changed=[]
 function draw(camera,mirror,stats){
  if(!groups.length)return
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  for(const {o,g,cells,streams,index,p,version,pVersion} of groups){
   if(!o.visible||!o.layers.test(camera.layers)||o.castShadow||o.geometry!==g||g.index.version!==version||
    g.index.array!==index||g.attributes.position!==p||p.version!==pVersion)continue
   const {target,visible}=streams[+mirror]
   frustum.setFromProjectionMatrix(local.multiplyMatrices(clip,o.matrixWorld))
   let dirty=false
   for(let i=0;i<cells.length;i++){
    const keep=+frustum.intersectsBox(cells[i].box)
    if(keep!==visible[i]){visible[i]=keep;dirty=true}
   }
   if(dirty){
    let end=0
    for(let i=0;i<cells.length;i++)if(visible[i]){
     const {indices}=cells[i]
     target.index.array.set(indices,end)
     end+=indices.length
    }
    target.setDrawRange(0,end)
    if(end){
     target.index.clearUpdateRanges()
     target.index.addUpdateRange(0,end)
     target.index.needsUpdate=true
    }
   }
   const removed=(index.length-target.drawRange.count)/3
   if(mirror){
    stats.removedTriangles+=removed
    if(!target.drawRange.count)stats.culled++
   }else stats.mainRemovedTriangles+=removed
   if(removed){o.geometry=target;changed.push(o,g)}
  }
 }
 function restore(){
  for(let i=0;i<changed.length;i+=2)changed[i].geometry=changed[i+1]
  changed.length=0
 }
 function dispose(){
  restore()
  for(const {streams} of groups)for(const {target} of streams){
   target.attributes={}
   target.dispose()
  }
  groups.length=0
 }
 return {draw,restore,dispose}
}
