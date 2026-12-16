import * as T from 'three'
import {noise} from './core/relief.mjs'
import {material} from './core/material.mjs'
const {max,min,floor,abs,sqrt}=Math
const unit=x=>min(1,max(0,x))
export function surface(stock,color){
 const wear={hide:.42,metal:.47,twill:.15,wool:.094}[stock]
 return material({stock,color,wear,wet:stock==='hide'?.19:.058})
}

// Sparse, local occlusion for seams. The grid is built from clothing vertices
// in body space. Six axial lobes and eight diagonals cover 16 to 69 mm. Neither
// lighting nor camera enters the result. Allowance at the sample point keeps
// flat areas from darkening just because their tessellation is dense.
export function finishGarment(root){
 const meshes=root.children.filter(o=>o.isMesh)
 const scale=125,W=112,H=217,D=92,plane=W*H
 const occupancy=new Uint8Array(plane*D)
 const locate=(x,y,z)=>floor(x*scale+56)+(floor(y*scale+7))*W+floor(z*scale+45)*plane
 const pos=new T.Vector3(),normal=new T.Vector3(),nMat=new T.Matrix3()
 const offsets=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
 for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1])offsets.push([i,j,k])
 const dirs=offsets.map(([i,j,k])=>[i,j,k,i+j*W+k*plane,1/sqrt(i*i+j*j+k*k)])
 for(const m of meshes){
  m.updateMatrix()
  const p=m.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   pos.fromBufferAttribute(p,i).applyMatrix4(m.matrix)
   occupancy[locate(pos.x,pos.y,pos.z)]=1
  }
 }
 const materials=new Map()
 for(const m of meshes){
  const g=m.geometry,{position:p,normal:n,color:c}=g.attributes,mat=m.material
  if(!mat.userData.stock)continue
  if(!materials.has(mat)){
   const out=mat.clone();out.vertexColors=true;materials.set(mat,out)
  }
  m.material=materials.get(mat)
  const col=new Float32Array(3*p.count),stock=mat.userData.stock
  const hide=stock==='hide',cloth=stock==='wool'||stock==='twill'
  const hand=m.name==='连掌手套',boot=m.userData.fabric==='boot'||m.name==='足履'
  nMat.getNormalMatrix(m.matrix)
  for(let i=0;i<p.count;i++){
   pos.fromBufferAttribute(p,i).applyMatrix4(m.matrix)
   normal.fromBufferAttribute(n,i).applyMatrix3(nMat).normalize()
   const {x,y,z}=pos
   // Cloth panels may be authored from either side. Correct for winding
   // using each limb axis before querying neighbouring surfaces.
   const arm=hand||m.name==='臂缚'||m.name==='束袖'||(abs(x)>.20&&y>1.076)
   const leg=y<.55
   const cx=arm?.252:leg?.139:0,cz=arm?(x>.0?.13:-.059):leg?(x>.0?-.081:.057):-.013
   if((x-Math.sign(x)*cx)*normal.x+(z-cz)*normal.z<0)normal.negate()
   const base=locate(x,y,z)
   let occlusion=0
   for(const [dx,dy,dz,di,w] of dirs){
    const t=(dx*normal.x+dy*normal.y+dz*normal.z)*w
    if(t<.18)continue
    const hit=occupancy[base+2*di]?1:occupancy[base+3*di]?.7:occupancy[base+4*di]?.48:occupancy[base+5*di]?.27:0
    occlusion+=(t-.14)*hit
   }
   const a=noise(x+.41*z,y-.31*z,11)+.65*noise(x-.57*z,y+.29*z,37)+.34*noise(x+z,y*.9+z,125)
   const dirt=unit((.226-y+a*.137)*4.49)
   const hem=m.name.startsWith('袍')?unit((.683-y+a*.117)*8.88):0
   const wear=unit((a+.16)*.85)*((boot?.62:hand?.32:.14)+.76*dirt+.53*hem)
   const ridge=(cloth?.158:hide?.22:.06)*a
   const oc=1-min(.57,occlusion*(hide?.151:.179))
   // These are material masks, not sRGB paint. Generated skin and
   // fitted garments consume the same channel contract.
   const value=(c&&mat.vertexColors?c.getX(i):1)*oc*(1+ridge+.13*hem)
   col[i*3]=max(.18,min(1,value))
   col[i*3+1]=unit(.18+ridge+.26*hem)
   col[i*3+2]=unit(.127+wear*1.04+.163*hem+.488*dirt)
  }
  g.setAttribute('color',new T.BufferAttribute(col,3))
 }
}
