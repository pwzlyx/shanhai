import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'

const {sin,PI,floor}=Math
const V=(...v)=>new T.Vector3(...v)
const tint=(c,k)=>new T.Color(c).multiplyScalar(k)
export function facialHair(face,batch,rand){
 const pos=face.geometry.attributes.position
 const vertex=i=>V().fromBufferAttribute(pos,i).multiplyScalar(1000)
 // Evaluate the actual two triangles of a quad so a root sits right on
 // the brow or lid, even on the curved outer half near the temple.
 function sample(i,width,x,y){
  const a=i+floor(x)+floor(y)*width,fx=x-floor(x),fy=y-floor(y)
  const opposite=fx+fy>1,base=vertex(a+(opposite?width+1:0))
  return base.clone().addScaledVector(vertex(a+1).sub(base),opposite?1-fy:fx)
   .addScaledVector(vertex(a+width).sub(base),opposite?1-fx:fy)
 }
 const cap=85*45
 batch.seal();batch.seal()
 for(const side of [-1,1]){
  const lid=cap+1+(side===-1?0:581)+23*8
  const brow=lid+2*25*5
  for(let i=0;i<134;i++){
   const u=rand(0,.9),v=rand(.08,.87),du=rand(.048,.1)*(1-.53*Math.exp(-13*u))
   const dv=rand(.06,.34)+.21*Math.exp(-9*u)-.29*u*u
   const tone=rand(.75,1.34),w=rand(.16,.41)
   batch.strand(3,t=>{
    const p=sample(brow,19,(u+t*du)*18,Math.min(.998,v+t*dv)*4)
    const n=V(side*(.17+u*.5),0,1).normalize()
    p.addScaledVector(n,.15+.34*sin(PI*t))
    if(v+t*dv>.998)p.y+=(v+t*dv-.998)*3.4
    return {p,n,w:w*(1-.92*t),c:tint(i%7?0x2f201c:0x5a3928,tone)}
   })
  }
  for(let j=0;j<43;j++){
   const u=(j+rand(.11,.93))/43
   const start=sample(lid,25,u*24,.17)
   const len=(1.37+2.24*sin(PI*u*.86))*rand(.8,1.1)
   const width=rand(.12,.27)
   batch.strand(3,t=>{
    const p=start.clone().add(V(side*(u+.041)*len*t,.78*len*t*t-.11*len*t,len*t))
    return {p,n:V(0,1,.24),w:width*(1-.85*t),c:tint(0x302220,.74+.16*t)}
   })
  }
  // Sample the cheek and chin by triangle, leaving the lips and nostrils
  // alone. The existing painted jaw shadow remains visible beneath stubble.
  for(let i=0;i<480;i++){
   const y=rand(.21,11.85),u=rand(.01,18.9)
   const a=floor(u),edge=side<0?84-a-1:a
   const p=sample(0,85,edge+rand(),y)
   if(p.y< -112||p.y> -57||p.z<27||Math.abs(p.x)>58)continue
   if(Math.abs(p.x)<28&&p.y> -81&&p.y< -60)continue
   if(Math.abs(p.x)<8&&p.y> -83)continue
   if(Math.abs(p.x)>31&&Math.abs(p.x)<44&&rand()<.48)continue
   const n=V(p.x*.018,Math.min(0,(p.y+99)*.07),.9).normalize()
   const w=rand(.12,.31),len=rand(.48,1.64)
   const dir=n.clone().multiplyScalar(.58).add(V(-side*rand(.02,.31),-.87,0))
   const c=tint(i%7?0x392820:0x705243,rand(.69,1.25))
   batch.strand(1,t=>({p:p.clone().addScaledVector(n,.2).addScaledVector(dir,len*t),n,w:w*(1-.87*t),c}))
  }
 }
 batch.seal()
 return batch.mesh('猎人 · 眉睫与胡茬',allocate(T.MeshStandardMaterial,{side:T.DoubleSide,vertexColors:true,roughness:.73}))
}
