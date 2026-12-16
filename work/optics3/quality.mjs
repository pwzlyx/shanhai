// Geometry only. No camera registry, fitted alignment or renderer dependency.
import {Vector3} from 'three'
import {observe} from '../optics2/observations.mjs'
import {geometryErrors} from '../optics2/geometry.mjs'

function check(mesh,needNormal=false){
  const p=mesh?.attributes?.position,f=mesh?.index
  if(!mesh?.isBufferGeometry||p?.itemSize!==3||f?.itemSize!==1||f.count%3!==0)
    throw new TypeError('Expected indexed triangle BufferGeometry')
  if(!f.array.every(i=>Number.isInteger(i)&&i>=0&&i<p.count))
    throw new RangeError('Triangle index outside the vertex buffer')
  for(const attr of needNormal?[p,mesh.attributes.normal]:[p]){
    if(attr?.itemSize!==3||attr.count!==p.count)throw new TypeError('Expected one normal per position')
    for(let i=0;i<p.count;i++)if(!Number.isFinite(attr.getX(i))||!Number.isFinite(attr.getY(i))||!Number.isFinite(attr.getZ(i)))
      throw new RangeError('Nonfinite position or normal at vertex '+i)
  }
}

// Face components share an undirected index edge. Do not weld UV seams or
// connect faces at a lone touching vertex. Degenerate triangles still count
// as faces; each distinct non-loop edge contributes at most once per face.
export function topology(mesh){
  check(mesh)
  const p=mesh.attributes.position,f=mesh.index.array,triangles=f.length/3
  const parent=new Int32Array(triangles).fill(-1)
  const first=new Map(),incidence=new Uint8Array(f.length)
  const numericKeys=p.count*p.count<=Number.MAX_SAFE_INTEGER
  const a=new Vector3(),ab=new Vector3(),ac=new Vector3()
  let components=triangles,largest=triangles?1:0,degenerateFaces=0
  function root(i){
    while(parent[i]>=0){
      if(parent[parent[i]]>=0)parent[i]=parent[parent[i]]
      i=parent[i]
    }
    return i
  }
  function edge(x,y,corner){
    const lo=Math.min(x,y),hi=Math.max(x,y)
    const key=numericKeys?lo*p.count+hi:lo+'/'+hi
    const other=first.get(key)
    if(other===undefined){
      first.set(key,corner)
      incidence[corner]=1
      return
    }
    if(incidence[other]<3)incidence[other]++
    let i=root(Math.floor(corner/3)),j=root(Math.floor(other/3))
    if(i===j)return
    if(parent[i]>parent[j])[i,j]=[j,i]
    parent[i]+=parent[j]
    parent[j]=i
    largest=Math.max(largest,-parent[i])
    components--
  }
  for(let i=0;i<f.length;i+=3){
    const x=f[i],y=f[i+1],z=f[i+2]
    a.fromBufferAttribute(p,x)
    ab.fromBufferAttribute(p,y).sub(a)
    ac.fromBufferAttribute(p,z).sub(a)
    // Exact zero area in the stored coordinates. No minimum size cutoff.
    if(ab.cross(ac).lengthSq()===0)degenerateFaces++
    if(x!==y)edge(x,y,i)
    if(z!==x&&z!==y){
      edge(y,z,i+1)
      if(x!==y)edge(z,x,i+2)
    }
  }
  let boundaryEdges=0,nonManifoldEdges=0
  for(const n of incidence){
    if(n===1)boundaryEdges++
    if(n===3)nonManifoldEdges++  // incidence saturates at three
  }
  return {triangles,components,smallFaces:triangles-largest,boundaryEdges,nonManifoldEdges,degenerateFaces}
}

// Both inputs already include the same uniform scale. Keep the 0.428 m
// projection fixed. Only axial distances are converted to original-size mm.
// A per-view p95 is averaged like each other scalar, never pooled by pixel.
export function evaluate(source,mesh,angles,scale=1){
  if(!Number.isFinite(scale)||scale<=0)throw new RangeError('Expected positive scale')
  if(!Array.isArray(angles)||!angles.length)throw new RangeError('Expected at least one view')
  for(const v of angles)if(!Array.isArray(v)||v.length!==2||!Number.isFinite(v[0])||!Number.isFinite(v[1]))
    throw new RangeError('Expected [yaw, pitch] pairs in degrees')
  check(source,true)
  check(mesh,true)
  const mean={iou:0,depthMeanMM:0,normalMeanDeg:0,depthP95MM:0}
  const views=angles.map(([yaw,pitch])=>{
    const reference=observe(source,yaw,pitch,512,.428,true)
    const candidate=observe(mesh,yaw,pitch,512,.428,true)
    // geometryErrors rejects disjoint silhouettes. An undefined normal or
    // depth error must not silently contribute a zero to the mean.
    const m=geometryErrors(reference,candidate)
    const view={yaw,pitch,iou:m.iou,depthMeanMM:m.depthMeanMM/scale,
      normalMeanDeg:m.normalMeanDeg,depthP95MM:m.depthP95MM/scale}
    for(const key of Object.keys(mean))mean[key]+=view[key]
    return view
  })
  for(const key of Object.keys(mean))mean[key]/=views.length
  return {views,mean}
}
