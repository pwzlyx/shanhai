// A layer for the original training portrait. All modelling measurements are
// millimetres in the head joint's local coordinates. Runtime units are metres.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'
import {facialHair} from './features.mjs'

const {sin,cos,PI,floor}=Math,TAU=2*PI
const V=(...a)=>new T.Vector3(...a)
const color=(c,k=1)=>new T.Color(c).multiplyScalar(k)
const ramp=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
function stream(seed){
 return (a=0,b=1)=>a+(b-a)*((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}

// The hairline, skull and topknot all follow the source portrait. We sample
// its UV chart here so individual ribbons stay flush with the curved base.
function patch(g,start,cols,rows){
 const {position,normal}=g.attributes
 return function point(u,v){
  const x=(u-floor(u))*cols,y=T.MathUtils.clamp(v,0,1)*rows
  const ix=floor(x),iy=Math.min(floor(y),rows-1)
  const first=start+ix+(cols+1)*iy
  const read=(a,o)=>V().fromBufferAttribute(a,first+o)
   .lerp(V().fromBufferAttribute(a,first+o+1),x-ix)
  const sample=a=>read(a,0).lerp(read(a,cols+1),y-iy)
  return {p:sample(position).multiplyScalar(1000),n:sample(normal).normalize()}
 }
}
function batch(){
 const pos=[],norm=[],colors=[],uv=[],idx=[],ends=[]
 function grid(nx,ny,point){
  const base=pos.length/3
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const [p,n,c,u=i/nx,v=j/ny]=point(i/nx,j/ny)
   pos.push(p.x*.001,p.y*.001,p.z*.001);norm.push(n.x,n.y,n.z)
   colors.push(c.r,c.g,c.b);uv.push(u,v)
   if(i&&j){
    const d=base+j*(nx+1)+i,a=d-nx-2
    idx.push(a,a+1,d-1,a+1,d,d-1)
   }
  }
 }
 // Sweep an open cross section. Width and crown refer to actual millimetres,
 // not the projected camera footprint. A second node raises the centreline
 // of larger clumps, leaving the narrowest strands as two-vertex ribbons.
 function strand(segments,tip,across=1,crown=0){
  const line=[]
  for(let j=0;j<=segments;j++)line.push(tip(j/segments))
  for(let j=0;j<=segments;j++){
   const row=line[j],flow=line[Math.min(segments,j+1)].p.clone().sub(line[Math.max(0,j-1)].p).normalize()
   row.side=V().crossVectors(flow,row.n).normalize()
   row.n=V().crossVectors(row.side,flow).normalize()
  }
  grid(across,segments,(u,t)=>{
   const {p,n,w,side,c,x=0}=line[Math.round(t*segments)]
   const edge=u*2-1
   const normal=n.clone().addScaledVector(side,crown*edge*4).normalize()
   const point=p.clone().addScaledVector(side,edge*w*.5).addScaledVector(n,crown*w*(1-edge*edge))
   return [point,normal,c,x+u*w*.002,t]
  })
 }
 function seal(){ends.push(idx.length)}
 function mesh(name,mat){
  const g=allocate(T.BufferGeometry)
  for(const [key,data,size] of [['position',pos,3],['normal',norm,3],['color',colors,3],['uv',uv,2]])
   g.setAttribute(key,new T.Float32BufferAttribute(data,size))
  g.setIndex(idx);g.computeBoundingSphere()
  const obj=allocate(T.Mesh,g,mat)
  obj.name=mat.name=name;obj.visible=false;obj.castShadow=obj.receiveShadow=true
  return {obj,counts:ends}
 }
 return {grid,strand,seal,mesh}
}

// Periodic multiscale fibre field. U crosses a bundle, V travels along it.
// Tangent-space slopes and pigment share the same direction and phase.
function fibreMaps(){
 const W=1024,H=128
 const color=new Uint8ClampedArray(4*W*H),normal=new Uint8ClampedArray(color.length)
 const random=stream(386313),noise=Float32Array.from({length:W},()=>random(-1,1))
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const k=4*(j*W+i),u=i*TAU/W,v=j*TAU/H
  const a=u+.007*sin(u*7+v)+.003*sin(u*19-2*v)
  const b=a*293+.57*cos(u*73+v),d=a*157+.74*sin(31*u-2*v)
  const bundle=.16*cos(a*57+v)+.13*sin(u*27-v)
  const strand=.15*sin(d)+.16*cos(b)+.08*noise[i]
  const pigment=255*(.71+bundle+strand)
  color[k]=pigment;color[k+1]=pigment;color[k+2]=pigment;color[k+3]=255
  const q=.22*sin(b)-.16*cos(d)+.085*sin(57*a+v)
  normal[k]=128+q*127;normal[k+1]=128;normal[k+2]=128+127*Math.sqrt(1-q*q);normal[k+3]=255
 }
 function texture(bytes){
  const map=allocate(T.DataTexture,new Uint8Array(bytes.buffer),W,H)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return map
 }
 return {map:texture(color),normalMap:texture(normal)}
}

function groom(original){
 const random=stream(985233),b=batch()
 const scalp=patch(original.geometry,0,136,15)
 const bun=patch(original.geometry,137*16+50*30,56,10)
 const hairColor=0x302725
 function undercoat(f,nx,ny,twist,scale){
  b.grid(nx,ny,(u,t)=>{
   const {p,n}=f(u,t)
   const x=u+t*twist
   const tone=(1+.21*sin(28*x*TAU)+.14*sin(19*x*TAU+t*4))*(.67+.42*sin(t*PI))
   return [p,n,color(hairColor,tone),scale*x,t]
  })
 }
 undercoat(scalp,136,15,0,1)
 undercoat(bun,56,10,.24,.5)
 // These thicker, tapered locks stay visible at normal following distance.
 for(let j=0;j<52;j++){
  const u=(j+random(-.4,.4))/52,phase=random(0,TAU)
  const width=random(3.1,8.3),lift=random(.4,1.9),sweep=random(-.017,.017)
  const tone=random(.77,1.26),start=random(.005,.09)
  b.strand(13,t=>{
   const v=start+t*(.865-start)
   const w=Math.max(.05,width*(1-.72*t)*(.08+sin(PI*t)**.45))
   const {p,n}=scalp(u+sweep*t+.004*sin(4*t+phase),v)
   p.addScaledVector(n,(.36+lift)*sin(PI*t)**.57-.24)
   return {p,n,w,c:color(0x302620,tone*(.63+.51*sin(PI*t))),x:u}
  },2,.12)
 }
 // Gather hair around the tilted knot. A lock wraps from the binding
 // over its rim into the central hollow instead of ending at the top.
 for(let j=0;j<24;j++){
  const u=(j+random(-.35,.35))/24,w=random(3.8,8),turn=random(.21,.27)
  const tone=random(.81,1.25)
  b.strand(10,t=>{
   const v=.31+.66*t
   const {p,n}=bun(u-turn*v,v)
   p.addScaledVector(n,1.22*sin(t*PI)-.16)
   return {p,n,w:.06+w*sin(PI*t)**.54,c:color(0x332a25,tone*(.62+.53*sin(PI*t))),x:u}
  },2,.18)
 }
 b.seal()
 // Loose hair at the nape and temples. Keep each root under the cap.
 for(const side of [-1,1])for(let j=0;j<32;j++){
  const temple=j<12
  const u=side*(temple?random(.29,.316):random(.002,.187))
  const twist=random(-.012,.012),length=random(5,temple?25:16)
  const width=random(.3,temple?2.35:3.2),curl=random(1,5)
  b.strand(8,t=>{
   const {p,n}=scalp(u+twist*(1-t),.21*(1-t)**1.78)
   p.addScaledVector(n,-.5+1.68*Math.sin(t*2.36))
   p.y-=length*t*t*t;p.x-=side*curl*t*t;p.z+=t*t*(temple?7:1.9)
   return {p,n,w:.035+width*(1-t*t),c:color(0x32241f,.71+.6*t),x:u}
  })
 }
 // Two sizes of lifted wisps following the same scalp chart. Most travel
 // only part of the distance to the tie to keep the silhouette irregular.
 function outriders(k,thin){
  for(let j=0;j<k;j++){
   const u=random(),phase=random(0,TAU),a=random(0,.32),span=random(.19,.85-a)
   const w=thin?random(.14,.38):random(.45,.93),s=random(-.04,.04)
   const lift=random(2.4,thin?8.3:4.2)
   const tone=random(.82,1.55)
   b.strand(11,t=>{
    const {p,n}=scalp(u+s*t+.004*sin(phase+6*t),a+span*t)
    p.addScaledVector(n,Math.sin(PI*t)*lift-.57)
    return {p,n,w:.025+w*sin(PI*t)**.48,c:color(0x372c24,tone),x:u}
   })
  }
 }
 outriders(63,false)
 b.seal()
 outriders(159,true)
 // Break up the geometric boundary of the forehead. These fine hairs lie
 // almost flush on the skin, then turn up and disappear into the first locks.
 for(let i=0;i<126;i++){
  const root=(i+random())/126*.368+.316
  const h=random(.31,3.62),w=random(.15,.56),turn=random(-.012,.014)
  const span=random(.06,.19)
  const dye=color(0x3c3029,random(.72,1.42))
  b.strand(5,t=>{
   const {p,n}=scalp(root+turn*t,span*t*t)
   p.addScaledVector(n,.54+1.51*sin(PI*t)-.83*t)
   p.y-=h*(1-t)**2
   return {p,n,w:w*(.12+.88*sin(t*PI)**.52),c:dye,x:root}
  })
 }
 for(let i=0;i<59;i++){
  const u=random(),s=random(.22,.33),h=random(1.2,6.2),width=random(.14,.54)
  b.strand(10,t=>{
   const v=.33+.60*t,{p,n}=bun(u-v*s,v)
   p.addScaledVector(n,h*sin(PI*t)-.64)
   return {p,n,w:.035+width*sin(PI*t),c:color(0x3a3029),x:u}
  })
 }
 b.seal()
 const maps=fibreMaps()
 const material=allocate(T.MeshPhysicalMaterial,{...maps,normalScale:new T.Vector2(.38,.38),
  side:T.DoubleSide,vertexColors:true,roughness:.58,anisotropy:.65,ior:1.47,specularIntensity:.42})
 return b.mesh('猎人 · 乌发',material)
}

function wrap(original){
 const b=batch(),random=stream(25166)
 const start=137*16+50*30+57*11
 const cords=[]
 for(let i=0;i<4;i++){
  const f=patch(original.geometry,start+37*6*i,36,5)
  cords.push(f)
  b.grid(36,5,(u,v)=>{
   const {p,n}=f(u,v)
   return [p,n,color(i===2?0xc0442c:0x96271b,.44+.57*sin(PI*v))]
  })
 }
 for(const side of [-1,1]){
  const g=original.geometry,base=start+37*6*4+(side===1?42:0)
  b.grid(6,5,(u,v)=>{
   const i=base+Math.round(u*6)+Math.round(v*5)*7
   const p=V().fromBufferAttribute(g.attributes.position,i).multiplyScalar(1000)
   const n=V().fromBufferAttribute(g.attributes.normal,i)
   return [p,n,color(0xcf9652,.51+.54*sin(u*PI))]
  })
 }
 b.seal()
 // Shallow plied ribs on the red silk and a pair of visible gold stitches.
 for(const i of [0,2,3]){
  const f=cords[i]
  for(const v of [.32,.68])b.strand(80,t=>{
   const {p,n}=f(t,v)
   p.addScaledVector(n,.32)
   return {p,n,w:.64,c:color(i===2?0xe16b41:0xba3c27,random(.7,1.05))}
  },2,.21)
 }
 b.seal()
 for(const f of cords)for(let k=0;k<82;k++){
  b.strand(4,t=>{
   const {p,n}=f((k+.78*t)/82,.092+.816*t)
   p.addScaledVector(n,.11)
   return {p,n,w:.34,c:color(0xeb7752,.44+.46*sin(PI*t))}
  })
 }
 b.seal()
 return b.mesh('猎人 · 朱绳',allocate(T.MeshStandardMaterial,{side:T.DoubleSide,vertexColors:true,roughness:.61}))
}

export function makeHair(hero,scene){
 const root=(hero?.root??hero??scene)?.getObjectByName('束发 · 练功者')
 const hair=root?.getObjectByName('束发 · 朱绳'),face=root?.getObjectByName('面部 · 暖肤')
 if(hair?.geometry?.attributes.position.count!==5291||face?.geometry?.attributes.position.count!==5288)
  throw TypeError('Expected the V10 training portrait')
 const original=hair.visible
 const parts=[groom(hair),wrap(hair),facialHair(face,batch(),stream(94112))]
 const stats={enabled:false,triangles:0,draws:0,level:-1,original:hair.geometry.index.count/3,
  textureBytes:2*1024*128*4}
 for(const {obj} of parts)root.add(obj)
 const head=V(),eye=V()
 let disposed=false
 function update(on,camera,dt){
  if(disposed)return
  const active=!!on&&original
  let level=-1
  if(active){
   camera.getWorldPosition(eye);root.getWorldPosition(head)
   const distance=eye.distanceTo(head)/Math.abs(camera.projectionMatrix.elements[5])
   level=distance<.66?2:distance<1.95?1:0
  }
  if(level===stats.level)return
  hair.visible=active?false:original
  stats.enabled=active;stats.level=level;stats.triangles=stats.draws=0
  for(const {obj,counts} of parts){
   const count=active?counts[level]:0
   obj.visible=count>0
   obj.geometry.setDrawRange(0,count)
   stats.triangles+=count/3;stats.draws+=+obj.visible
  }
 }
 function dispose(){
  if(disposed)return
  hair.visible=original
  for(const {obj} of parts){
   root.remove(obj)
   obj.geometry.dispose()
   for(const tex of [obj.material.map,obj.material.normalMap])tex?.dispose()
   obj.material.dispose()
  }
  disposed=true
 }
 return {update,dispose,stats}
}
