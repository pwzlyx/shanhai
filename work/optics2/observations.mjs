// Capture only geometry from the licensed GLB. All samples use metres.
import {readFileSync} from 'node:fs'
import {BufferGeometry,BufferAttribute,Vector3} from 'three'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export function original(){
 const raw=readFileSync(new URL('../visual1/hunter/LeePerrySmith.glb',import.meta.url))
 assert.equal(raw.toString('ascii',0,4),'glTF')
 const end=20+raw.readUInt32LE(12)
 const h=JSON.parse(raw.toString('utf8',20,end))
 const q=h.meshes[0].primitives[0]
 function get(i){
  const a=h.accessors[i],chunk=h.bufferViews[a.bufferView]
  assert(!chunk.byteStride&&[5123,5126].includes(a.componentType))
  const data=raw.byteOffset+end+8+(chunk.byteOffset||0)+(a.byteOffset||0)
  const n=a.type==='VEC3'?3:1
  const Type=a.componentType===5123?Uint16Array:Float32Array
  return new BufferAttribute(new Type(raw.buffer,data,a.count*n).slice(),n)
 }
 const g=new BufferGeometry()
 g.setAttribute('position',get(q.attributes.POSITION))
 g.setAttribute('normal',get(q.attributes.NORMAL))
 g.setIndex(get(q.indices))
 g.scale(.043,.043,.043)
 g.computeBoundingBox()
 g.userData.source=createHash('sha256').update(raw).digest('hex')
 return g
}

const rad=Math.PI/180
export function frame(yaw,pitch){
 const a=yaw*rad,b=pitch*rad
 const eye=new Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
 const right=new Vector3(Math.cos(a),0,-Math.sin(a))
 const up=eye.clone().cross(right)
 return {eye:eye.toArray(),right:right.toArray(),up:up.toArray()}
}

// Two-sided, orthographic, parallel projection at pixel centres. Depth
// increases towards the observer, with -Infinity reserved for empty rays.
export function observe(g,yaw,pitch,size=384,span=.48,normals=false){
 const basis=frame(yaw,pitch)
 const p=g.attributes.position,f=g.index.array
 const xyz=new Vector3()
 const E=new Vector3(...basis.eye),R=new Vector3(...basis.right),U=new Vector3(...basis.up)
 const x=new Float64Array(p.count),y=x.slice(),z=x.slice()
 const depth=new Float32Array(size*size).fill(-Infinity)
 const normal=normals?new Float32Array(3*size*size):null
 const n=g.attributes.normal
 for(let i=0;i<p.count;i++){
  xyz.fromBufferAttribute(p,i)
  x[i]=(xyz.dot(R)/span+.5)*size-.5
  y[i]=(.5-xyz.dot(U)/span)*size-.5
  z[i]=xyz.dot(E)
 }
 for(let k=0;k<f.length;k+=3){
  const a=f[k],b=f[k+1],c=f[k+2]
  const x1=x[b]-x[a],x2=x[c]-x[a],y1=y[b]-y[a],y2=y[c]-y[a]
  const det=x1*y2-x2*y1
  if(Math.abs(det)<1e-11)continue
  const left=Math.max(0,Math.ceil(Math.min(x[a],x[b],x[c])))
  const right=Math.min(size-1,Math.floor(Math.max(x[a],x[b],x[c])))
  const top=Math.max(0,Math.ceil(Math.min(y[a],y[b],y[c])))
  const bottom=Math.min(size-1,Math.floor(Math.max(y[a],y[b],y[c])))
  for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
   const j=(y2*(u-x[a])-x2*(v-y[a]))/det,r=(x1*(v-y[a])-y1*(u-x[a]))/det,t=1-r-j
   if(j<0||r<0||t<0)continue
   const i=v*size+u,d=z[a]*t+z[b]*j+z[c]*r
   if(d<=depth[i])continue
   depth[i]=d
   if(normal){
    const X=n.getX(a)*t+n.getX(b)*j+n.getX(c)*r,Y=n.getY(a)*t+n.getY(b)*j+n.getY(c)*r,Z=n.getZ(a)*t+n.getZ(b)*j+n.getZ(c)*r
    // Screen Y points down. Flip back-facing normals as in both renderers.
    const m=(det>0?-1:1)*(Math.hypot(X,Y,Z)||1)
    normal[i*3]=X/m;normal[i*3+1]=Y/m;normal[i*3+2]=Z/m
   }
  }
 }
 return {size,span,...basis,depth,...(normal?{normal}:{})}
}
export const inputAngles=[
 [0,0],[45,0],[90,0],[135,0],[180,0],[-135,0],[-90,0],[-45,0],
 [0,52],[90,52],[180,52],[-90,52],[0,-52],[90,-52],[180,-52],[-90,-52]
]
export function training(g=original(),size=384){
 return inputAngles.map(([a,b])=>observe(g,a,b,size))
}
