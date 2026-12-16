// Host-side art for the V10 valley. Keep static lighting roots untouched.
import * as T from 'three'
import {makeGeometry} from '../../engine4/geometry/index.mjs'
import {slate} from './strata.mjs'
const {sin,cos,min,max,floor,ceil}=Math
function deposit(random){
 const records=[]
 const r=(a,b)=>a+(b-a)*random()
 const palette=[0x595d5b,0x545453,0x706d62,0x535857,0x606360,0x5c5b53,0x5a5c5c,0x66665e]
 function piece(x,z,w,d,h,yaw,lean,pitch){
  const tone=palette[floor(random()*palette.length)]
  records.push({x,z,w,d,h,yaw,lean,pitch,tone})
 }
 function ledge(x,z,w,d,h,yaw,lean,pitch,n){
  const C=cos(yaw),S=sin(yaw)
  piece(x,z,w,d,h,yaw,lean,pitch)
  // Adjacent stepped beds, a narrow broken lip on the stream side, then
  // half-buried angular debris that gets finer away from the parent bed.
  function splitter(u,v,length,wide,rise,turn){
   piece(x+C*u*w-S*v*d,z+S*u*w+C*v*d,length*w,wide*d,rise*h,yaw+turn,lean+r(-.13,.16),pitch+r(-.18,.15))
  }
  if(h>.26){
   splitter(.59,.54,.48,.71,.65,-.074)
   splitter(-.43,.91,.57,.44,.39,.09)
   splitter(.31,1.06,.39,.41,.273,-.032)
   splitter(-1.04,.31,.28,.47,.48,.33)
  }
  for(let i=0;i<n;i++){
   const u=r(-1.33,1.43),v=r(.67,1.93)
   const length=min(.38,r(.046,.267)/w)*(1.1-.36*(v-1))
   const width=length*r(.28,.78)*w/d
   splitter(u,v,length,width,length*r(.11,.54)*w/h,r(-.76,.78))
  }
 }
 // The west escarpment descends into the water in dipping, offset slabs.
 ledge(-13.27,-13.37,1.55,.87,.74,-.52,.23,-.29,17)
 ledge(-11.52,-14.53,.86,.65,.42,-.89,.21,-.21,8)
 ledge(-9.93,-15.64,1.10,.56,.49,-.86,.31,-.17,17)
 ledge(-8.86,-16.31,.63,.49,.26,-.57,.16,-.15,9)
 ledge(-6.79,-17.21,1.03,.48,.35,-.92,.12,-.28,16)
 ledge(-5.62,-17.88,.72,.50,.38,-.43,-.21,-.17,7)
 ledge(-4.04,-18.47,1.13,.72,.57,-.25,.20,-.13,7)
 ledge(-14.75,-9.81,1.07,.72,.36,-.88,-.16,-.23,7)
 ledge(-10.52,-13.02,.60,.37,.19,-.89,.16,-.29,7)
 ledge(-8.54,-14.66,.56,.27,.093,-.55,.29,-.32,12)
 ledge(-6.17,-14.36,.75,.42,.125,-.88,.36,-.28,8)
 // Exposed bars off the travel corridor. Tread height stays at y=0.
 for(const [x,z,az] of [[-7.8,3.09,-.61],[-5.15,4.2,-.5],[-2.76,3.92,.63],
  [-2.71,9.45,.39],[.59,4.27,-.25],[5.84,5.87,-.61],[5.47,-.17,-.29],
  [-5.9,-5.47,.7],[-2.63,-3.46,.41],[3.71,-6.23,.5],[-4.17,-9.81,-.48],
  [3.77,-10.42,-.17],[-1.9,-14.68,-.57],[7.52,-5.11,-.79]]){
  const w=r(.52,.87)
  ledge(x,z,w,w*r(.36,.64),r(.091,.212),az,r(-.27,.32),r(-.34,-.11),8)
 }
 return records
}
// Existing V10 bedData.a stores contact attenuation. Retain the original
// RGB bytes (flow, water, moss) and never mutate the source pixel buffer.
function footprints(texture,stones,plants=[]){
 if(!texture?.image?.data)return {apply(){},pixels:0,plantCount:0}
 const {data,width,height}=texture.image
 const stoneData=new Map(),plantData=new Map()
 const alternate=data.slice()
 function stamp(dst,x,z,w,d,yaw,strength){
  const C=cos(yaw),S=sin(yaw),r=max(w,d)
  const scaledX=width/56,scaledZ=height/56
  const i0=max(0,floor((x+28-r)*scaledX)),i1=min(width,ceil((x+28+r)*scaledX))
  const j0=max(0,floor((z+28-r)*scaledZ)),j1=min(height,ceil((z+28+r)*scaledZ))
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
   const dx=(i+.5)/scaledX-28-x,dz=(j+.5)/scaledZ-28-z
   const a=(dx*C+dz*S)/w,b=(dz*C-dx*S)/d
   const fall=max(0,1-a*a-b*b),k=4*(j*width+i)+3
   if(fall<=0)continue
   const base=dst.get(k)??data[k]
   const alpha=max(4,floor(base*(1-strength*fall*fall)))
   if(alpha<base)dst.set(k,alpha)
  }
 }
 for(const {x,z,w,d,h,yaw} of stones)stamp(stoneData,x,z,1.40*w+.061,1.52*d+.061,yaw,min(.89,.38+1.1*h))
 for(const [x,z,r,intensity] of plants)if(r>0)stamp(plantData,x,z,r,r,0,min(1,max(0,intensity)))
 const offsets=Uint32Array.from(new Set([...stoneData.keys(),...plantData.keys()]))
 const alpha=Array.from({length:3},()=>new Uint8Array(offsets.length))
 offsets.forEach((k,i)=>{
  const base=data[k],a=stoneData.get(k)??base,b=plantData.get(k)??base
  alpha[0][i]=a
  alpha[1][i]=b
  alpha[2][i]=max(4,Math.round(a*b/base))
 })
 let mode=0
 function apply(on,botany){
  const next=(on?1:0)|(plants.length&&botany?2:0)
  if(next===mode)return
  mode=next
  if(mode){
   const values=alpha[mode-1]
   for(let i=0;i<offsets.length;i++)alternate[offsets[i]]=values[i]
  }
  texture.image.data=mode?alternate:data
  texture.needsUpdate=true
 }
 return {apply,pixels:offsets.length,plantCount:plants.length}
}
export function makeTerrain(scene,options={}){
 const stats={enabled:false,pieces:0,triangles:0,footprintPixels:0,plants:0,replaced:false}
 if(options.sky)return {update(){},dispose(){},stats}
 let seed=749115
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const records=deposit(random),field=scene.children.find(o=>o.userData.water)
 const bed=footprints(field?.userData.water.bedData?.value,records,options.botanyFootprints)
 const shore=scene.getObjectByName('西涧 · 水蚀断岸')?.material
 const geometry=makeGeometry(scene,{staticRoots:[],layout:{batches:[()=>slate(records,random,shore)]}})
 Object.assign(stats,{pieces:records.length,triangles:geometry.stats.fullTriangles,footprintPixels:bed.pixels,
  plants:bed.plantCount,main:geometry.stats.main,mirror:geometry.stats.mirror})
 const size=new T.Vector2()
 let old,mask,disposed=false
 function update(on,camera,dt){
  if(disposed)throw Error('Terrain was disposed')
  if(!old){
   old=scene.children.find(o=>o.name==='层岩 · 冲蚀与节理'&&o.material?.userData.shSurface==='rock')
   if(old)mask=old.layers.mask
  }
  // The outer E4 geometry pass rewrites .visible each frame. Using the
  // layer mask suppresses both views without touching E4 buffers or LOD.
  if(old)old.layers.mask=on?0:mask
  stats.enabled=!!on;stats.replaced=!!on&&!!old
  bed.apply(!!on,options.botanyEnabled?.()??!!on)
  const height=options.renderer?.getDrawingBufferSize(size).y||720
  geometry.update(camera,height,!!on)
 }
 function dispose(){
  if(disposed)return
  disposed=true
  if(old)old.layers.mask=mask
  bed.apply(false,false)
  geometry.dispose();stats.enabled=stats.replaced=false
 }
 return {update,dispose,stats,resetLOD:geometry.resetLOD}
}
