import {BufferAttribute,BufferGeometry,Vector3} from 'three'

// +X, -X, +Y, -Y, +Z, -Z. Each pair gives signed, one-based axes for
// increasing U and V. U × V points outwards; walls keep +Y upright.
const axes=[[-3,2],[3,2],[1,-3],[1,3],[1,2],[-1,2]]

// Orthogonal projection contracts area by |N · axis|, bounded below by
// 1 / sqrt(3) for the largest component of a unit face normal. Select
// the chart per face; interpolated shading normals must never select UVs.
export function chartSurface(geometry,repeats=5){
 if(!Number.isFinite(repeats)||repeats<=0)throw RangeError('chart repeats must be positive')
 if(!geometry?.isBufferGeometry||geometry.isInstancedBufferGeometry)throw TypeError('expected static BufferGeometry')
 const {position:p,normal,color}=geometry.attributes,index=geometry.index
 const corners=index?.count??p?.count
 if(!p?.count||p.itemSize!==3||normal?.count!==p.count||normal.itemSize!==3||
    (color&&(color.count!==p.count||color.itemSize<3)))throw Error('invalid position, normal or color')
 if(!corners||corners%3||(index&&index.itemSize!==1))throw Error('expected triangles')
 const capacity=Math.min(corners,6*p.count)
 const slots=new Uint32Array(6*p.count),source=new Uint32Array(capacity)
 const chart=new Uint8Array(capacity),ids=new Uint32Array(corners)
 let used=0
 function read(k){
  const i=index?index.getX(k):k
  if(!Number.isInteger(i)||i<0||i>=p.count)throw RangeError('invalid vertex index')
  return i
 }
 function split(i,side){
  const key=6*i+side
  if(!slots[key]){
   source[used]=i
   chart[used]=side
   slots[key]=++used
  }
  return slots[key]-1
 }
 const a=new Vector3(),ab=new Vector3(),ac=new Vector3()
 for(let k=0;k<corners;k+=3){
  const i=read(k),j=read(k+1),l=read(k+2)
  a.fromBufferAttribute(p,i)
  ab.fromBufferAttribute(p,j).sub(a)
  ac.fromBufferAttribute(p,l).sub(a)
  const {x,y,z}=ab.cross(ac)
  const u=Math.abs(x),v=Math.abs(y),w=Math.abs(z)
  if(!Number.isFinite(u+v+w)||u+v+w===0)throw RangeError('invalid triangle '+k/3)
  const side=u>=v&&u>=w?(x>0?0:1):v>=w?(y>0?2:3):(z>0?4:5)
  ids[k]=split(i,side)
  ids[k+1]=split(j,side)
  ids[k+2]=split(l,side)
 }
 const out=new BufferGeometry()
 out.name=geometry.name
 out.setIndex(new BufferAttribute(used<65536?new Uint16Array(ids):ids,1))
 // Copy the source storage, including normalised masks, without welding
 // coincident vertices or averaging across a seam. Never rebuild normals.
 function copy(key,attr){
  const {array,itemSize:size,normalized}=attr
  const stride=attr.isInterleavedBufferAttribute?attr.data.stride:size
  const start=attr.isInterleavedBufferAttribute?attr.offset:0
  const data=new array.constructor(used*size)
  for(let i=0;i<used;i++){
   const offset=source[i]*stride+start
   for(let j=0;j<size;j++)data[i*size+j]=array[offset+j]
  }
  out.setAttribute(key,new BufferAttribute(data,size,normalized))
 }
 copy('position',p)
 copy('normal',normal)
 if(color)copy('color',color)
 const uv=new Float32Array(used*2)
 for(let i=0;i<used;i++){
  const pair=axes[chart[i]]
  for(let j=0;j<2;j++){
   const axis=pair[j]
   uv[i*2+j]=Math.sign(axis)*p.getComponent(source[i],Math.abs(axis)-1)*repeats
  }
 }
 out.setAttribute('uv',new BufferAttribute(uv,2))
 for(const g of geometry.groups)out.addGroup(g.start,g.count,g.materialIndex)
 out.setDrawRange(geometry.drawRange.start,geometry.drawRange.count)
 out.computeBoundingBox()
 out.computeBoundingSphere()
 return out
}
