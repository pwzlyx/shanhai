import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {V,C,add,grid,fibers,matte,lerp,sat,smooth,rng,sin,cos,abs,PI,exp,pow} from './shape.mjs'
import {groom} from './hair.mjs'
import {wardrobe} from './robe.mjs'

// Project the scanned face into its own local XY space for fitting brows and eyelids.
// This table is used during assembly only. The rendered face and eyes are actual meshes.
function fit(g){
 const pos=g.attributes.position,idx=g.index.array,n=360,rows=414,b=new Float32Array(n*rows),res=100
 const xx=x=>res*(x+1.8),yy=y=>res*(y+.65)
 for(let i=0;i<idx.length;i+=3){
  const [a,c,d]=[idx[i],idx[i+1],idx[i+2]].map(j=>V(xx(pos.getX(j)),yy(pos.getY(j)),pos.getZ(j)))
  if(Math.max(a.z,c.z,d.z)<0)continue
  const xmax=Math.min(n-1,Math.max(a.x,c.x,d.x)),ymax=Math.min(rows-1,Math.max(a.y,c.y,d.y)),
   xmin=Math.max(0,Math.ceil(Math.min(a.x,c.x,d.x))),ymin=Math.max(0,Math.ceil(Math.min(a.y,c.y,d.y)))
  c.sub(a);d.sub(a)
  const det=c.x*d.y-d.x*c.y;if(!det)continue
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
   const s=((x-a.x)*d.y-(y-a.y)*d.x)/det,t=((y-a.y)*c.x-(x-a.x)*c.y)/det
   if(s>=0&&t>=0&&s+t<=1)b[y*n+x]=Math.max(b[y*n+x],a.z+s*c.z+t*d.z)
  }
 }
 return (x,y)=>{
  const X=xx(x),Y=yy(y),i=Math.floor(X),j=Math.floor(Y),k=j*n+i
  if(i<0||i>=n-1||j<0||j>=rows-1)return 0
  return lerp(lerp(b[k],b[k+1],X-i),lerp(b[k+n],b[k+n+1],X-i),Y-j)
 }
}
const eyeY=1.682,eyeX=.646,ew=.294
function eye(root,side,z,threads){
 const R=rng(72827+side)
 const loc=t=>side*(eyeX+ew*t)
 const line=(t,f)=>eyeY+.022*t+(.075*f-.061*(1-f))*pow(Math.max(0,1-t*t),.85)-.009*t*t
 const point=(t,f)=>{
  const x=loc(t),y=line(t,f)
  return V(x,y,z(x,y)+.009+.019*(1-t*t)*sin(f*PI))
 }
 const color=(u,f,p)=>{
  const t=2*u-1,X=p.x-side*(eyeX-.018)+.028,Y=p.y-eyeY-.009,r=Math.hypot(X,Y)/.132,a=Math.atan2(Y,X)
  let c=C(0x91827b).lerp(C(0x82493a),smooth(.6,1,abs(t)))
  if(r<1.06){
   const rad=sin(a*21+r*4)*.07+sin(a*71-r*3)*.12+sin(a*120)*.15+sin(a*43)*.11
   const iris=C(0x684630).multiplyScalar(.84+rad)
    .lerp(C(0x251810),smooth(.69,.98,r)).lerp(C(0x140f0b),smooth(.49,.42,r))
   c.lerp(iris,smooth(1.06,.94,r))
  }
  c.multiplyScalar((.60+.26*sin(f*PI))*(1-.69*smooth(.42,1,f))*(1-.92*t*t))
  return c
 }
 const mat=new T.MeshPhysicalMaterial({roughness:.18,vertexColors:true,side:T.DoubleSide,clearcoat:.94,clearcoatRoughness:.098})
 const o=add(root,'眼 · 茶褐虹膜',grid(152,46,(u,f)=>point(2*u-1,f),color),mat)
 o.castShadow=false
 // The corneal normals converge at the same distant target for both eyes.
 const {position,normal}=o.geometry.attributes
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-side*eyeX,y=position.getY(i)-eyeY
  const n=V((x-.020)*3.29+.056,(y-.022)*3.56+.094,Math.sqrt(Math.max(.1,1-x*x*6-y*y*6))).normalize()
  normal.setXYZ(i,side*n.x,side*n.y,side*n.z)
 }
 for(const top of [0,1]){
  function rim(t,d){
   const p=point(t,top),y=p.y+(top?1:-1)*d*(.083-.040*t*t)
   return V(p.x,y,z(p.x,y)+.009+.018*sin(PI*pow(d,.60))*(1-t*t)-.051*d*d)
  }
  const lid=grid(64,12,(u,v)=>rim(2*u-1,v),(u,v,p)=>C(top?0x321a13:0x995e4b)
   .lerp(C(top?0xa26d56:0xbe835d),smooth(0,.48,v)).multiplyScalar(.71+.29*sin(u*PI)))
  const m=matte(0xffffff,top?.58:.47);m.vertexColors=true
  add(root,'眼 · 睑缘',lid,m)
  for(let k=0;k<(top?115:62);k++){
   const t=R()*1.82-.85,s=R()*.065+.027
   const a=rim(t,.18),b=a.clone().add(V(side*s*(.5+.42*t),top?-.017:-.018,s*.6)),
    c=a.clone().add(V(side*s*(.6+.66*t),s*(top?.32:-.63),s*(top?1:.78)))
   threads.curve([a,b,c],top?.0028:.0017,C(top?0x231712:0x523023),4,V(0,1,1))
  }
 }
 for(let i=0;i<310;i++){
  const t=R(),a=.176+t*.914,b=1.865+.069*sin(t*PI)+.052*t+.096*(.5-R())*pow(1-t,.48)
  const dx=.031+.085*R(),dy=.087*(1-t)-.038*t+.02*(R()-.45)
  const path=[0,.35,.68,1].map(u=>{
   const x=side*(a+dx*u),y=b+dy*u+.024*sin(u*PI)
   return V(x,y,z(x,y)+.001+.016*sin(u*PI))
  })
  threads.curve(path,.0024+.0019*R(),C(0x2e201b).multiplyScalar(.36+R()),5)
 }
}
async function portrait(io,root){
 const [glb,map,normalMap,specularIntensityMap]=await Promise.all([
  io.bytes('hunter/LeePerrySmith.glb'),io.texture('hunter/skin.jpg',true),
  io.texture('hunter/Infinite-Level_02_Tangent_SmoothUV.jpg'),io.texture('hunter/Map-SPEC.jpg')])
 const scan=(await new GLTFLoader().parseAsync(glb,'')).scene.children[0].geometry
 const pos=scan.attributes.position,colors=[]
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i)+.087,y=pos.getY(i),z=pos.getZ(i)
  const center=abs(x),gate=smooth(1.03,1.75,z),eye=exp(-(((center-.66)/.52)**2+((y-1.67)/.34)**2))
  z+=gate*(eye*.046-.083*exp(-((x/.29)**2+((y-1.4)/.7)**2))-.075*exp(-((x/.52)**2+((y-.14)/.7)**2)))
  x*=1+.046*exp(-((y-.11)**2))+.016*eye
  if(y<-1.45){const w=smooth(-1.45,-2.91,y);z*=1-.42*w;x*=1-.27*w}
  pos.setXYZ(i,x,y,z)
  const ao=(1-.28*eye*gate)*(1-.44*smooth(2.45,3.15,y))*(1-.32*smooth(-.38,-1.5,y))
  colors.push(ao,ao*(1-.062*gate*eye),ao*(1-.068*gate*eye))
 }
 scan.computeVertexNormals()
 scan.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const z=fit(scan)
 for(const tex of [map,normalMap,specularIntensityMap]){tex.flipY=true;tex.needsUpdate=true}
 const skin=new T.MeshPhysicalMaterial({map,normalMap,specularIntensityMap,normalScale:new T.Vector2(.63,.63),color:0xe1c4a9,
  roughness:.505,vertexColors:true,specularIntensity:.78})
 // The supplied JPEG is a grayscale intensity map, without an alpha channel.
 skin.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',
   T.ShaderChunk.lights_physical_fragment.replace('texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a',
    '(0.41+0.91*texture2D( specularIntensityMap, vSpecularIntensityMapUv ).r)'))
 }
 add(root,'猎人 · 扫描皮肤',scan,skin)
 const threads=fibers()
 for(const s of [-1,1])eye(root,s,z,threads)
 threads.mesh(root,'睫毛与眉锋')
 groom(root,z)
}
export async function hunter(io){
 const root=new T.Group(),head=new T.Group()
 root.name='行山者';head.name='面部与发髻'
 head.scale.setScalar(.0486);head.position.set(0,1.58,.012)
 head.rotation.set(.034,-.148,-.014);root.add(head)
 await portrait(io,head)
 wardrobe(root)
 return root
}
