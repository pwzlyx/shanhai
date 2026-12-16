import {BufferGeometry,BufferAttribute,Float16BufferAttribute} from 'three'

// Only for experiments whose stated prior is a single connected object.
// Use the same face adjacency as topology(): one common undirected index
// edge. Touching at a point or having identical vertex coordinates is not
// enough. No welding, orientation repair, normal recomputation or smoothing.
export function mainSurface(mesh){
  const p=mesh?.attributes?.position,index=mesh?.index
  if(!mesh?.isBufferGeometry||p?.itemSize!==3||index?.itemSize!==1||index.count%3)
    throw new TypeError('Expected indexed triangle BufferGeometry')
  if(!index.count)throw new RangeError('No surface to select')
  const f=index.array,count=f.length/3
  if(!f.every(i=>Number.isInteger(i)&&i>=0&&i<p.count))throw new RangeError('Triangle index outside the vertex buffer')
  const parent=new Int32Array(count).fill(-1),first=new Map()
  const numericKeys=p.count*p.count<=Number.MAX_SAFE_INTEGER
  function root(i){
    while(parent[i]>=0){
      if(parent[parent[i]]>=0)parent[i]=parent[parent[i]]
      i=parent[i]
    }
    return i
  }
  for(let i=0;i<f.length;i++){
    const a=f[i],b=f[i%3===2?i-2:i+1]
    if(a===b)continue
    const lo=Math.min(a,b),hi=Math.max(a,b)
    const key=numericKeys?lo*p.count+hi:lo+'/'+hi
    const previous=first.get(key)
    const face=Math.floor(i/3)
    if(previous===undefined){first.set(key,face);continue}
    let x=root(face),y=root(previous)
    if(x===y)continue
    if(parent[x]>parent[y])[x,y]=[y,x]
    parent[x]+=parent[y]
    parent[y]=x
  }

  // Representatives depend on merge order. Break ties by the first face
  // in the input index buffer rather than the representative's index.
  let best=root(0)
  for(let i=1;i<count;i++){
    const r=root(i)
    if(parent[r]<parent[best])best=r
  }
  const ids=new Int32Array(p.count).fill(-1)
  const keep=new Array(-3*parent[best])
  let k=0
  for(let i=0;i<count;i++)if(root(i)===best){
    for(let j=0;j<3;j++){
      const old=f[3*i+j]
      keep[k++]=old
      ids[old]=0
    }
  }
  let size=0
  for(let i=0;i<ids.length;i++)if(ids[i]===0)ids[i]=size++
  if(size===p.count&&keep.length===f.length)return mesh
  for(let i=0;i<keep.length;i++)keep[i]=ids[keep[i]]
  const out=new BufferGeometry()
  out.setIndex(keep)
  // Copy stored values exactly, including normalized integer normals and
  // interleaved channels. Preserve original relative vertex and face order.
  for(const [name,a] of Object.entries(mesh.attributes)){
    if(a.isInstancedBufferAttribute||a.count!==p.count){
      if(name==='normal')throw new RangeError('Expected per-vertex normals')
      continue
    }
    const stride=a.isInterleavedBufferAttribute?a.data.stride:a.itemSize
    const offset=a.isInterleavedBufferAttribute?a.offset:0
    const src=a.array,dst=new src.constructor(size*a.itemSize)
    for(let i=0;i<ids.length;i++)if(ids[i]>=0)
      for(let j=0;j<a.itemSize;j++)dst[ids[i]*a.itemSize+j]=src[i*stride+offset+j]
    const Attribute=a.isFloat16BufferAttribute?Float16BufferAttribute:BufferAttribute
    out.setAttribute(name,new Attribute(dst,a.itemSize,a.normalized))
  }
  return out
}
