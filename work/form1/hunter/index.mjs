import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {V,C,add,grid,fibers,matte,lerp,sat,smooth,rng,sin,cos,abs,PI,exp,pow} from './shape.mjs'
import {groom} from './hair.mjs'
import {wardrobe} from './robe.mjs'

// Project the scanned face into its own local XY space for fitting brows and eyelids.
// This table is used during assembly only. The rendered face and eyes are actual meshes.
function fit(g){
 const pos=g.attributes.position,idx=g.index.array,n=360,rows=414,b=new Float32Array(n*rows),res=100
 const uv=g.attributes.uv,U=b.slice(),W=b.slice()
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
   if(s>=0&&t>=0&&s+t<=1){
    const dep=a.z+s*c.z+t*d.z,k=y*n+x
    if(dep<=b[k])continue
    b[k]=dep
    const j=idx[i],l=idx[i+1],m=idx[i+2]
    U[k]=uv.getX(j)*(1-s-t)+uv.getX(l)*s+uv.getX(m)*t
    W[k]=uv.getY(j)*(1-s-t)+uv.getY(l)*s+uv.getY(m)*t
   }
  }
 }
 const map=b=>(x,y)=>{
  const X=xx(x),Y=yy(y),i=Math.floor(X),j=Math.floor(Y),k=j*n+i
  if(i<0||i>=n-1||j<0||j>=rows-1)return 0
  return lerp(lerp(b[k],b[k+1],X-i),lerp(b[k+n],b[k+n+1],X-i),Y-j)
 }
 const z=map(b),u=map(U),v=map(W)
 z.uv=p=>[u(p.x,p.y),v(p.x,p.y)]
 return z
}
const eyeY=1.663,eyeX=.641,ew=.282
function eye(root,side,z,threads,skin){
 const R=rng(72827+side)
 const loc=t=>side*(eyeX+ew*t)
 const line=(t,f)=>eyeY+.014*t+.007*side+((.081+.008*side-.021*t)*f-(.043+.015*t)*(1-f))*pow(Math.max(0,1-t*t),.97)-.013*t*t
 const point=(t,f)=>{
  // Register both corneal grids on the same visual axis. The exposed area
  // above and below it varies with the asymmetric squint.
  const x=loc(t),y=line(t,f)-side*.011*(1-t*t)*sin(PI*f)
  return V(x,y,z(x,y)+.0018+.0052*(1-t*t)+.022*(1-t*t)*sin(f*PI))
 }
 const color=(u,f,p)=>{
  const t=2*u-1,X=p.x-side*(eyeX-.005)+.038,Y=p.y-eyeY-.034,r=Math.hypot(X,Y)/.122,a=Math.atan2(Y,X)
  let c=C(0x92847c).lerp(C(0x964b3e),smooth(.51,.98,abs(t)))
  if(r<1.06){
   const rad=sin(a*21+r*4)*.07+sin(a*71-r*3)*.12+sin(a*120)*.15+sin(a*43)*.11
   const iris=C(0x59402f).multiplyScalar(.84+rad)
    .lerp(C(0x251810),smooth(.69,.98,r)).lerp(C(0x140f0b),smooth(.46,.39,r))
   c.lerp(iris,smooth(1.06,.94,r))
  }
  c.multiplyScalar((.50+.33*sin(f*PI))*(1-.69*smooth(.42,1,f))*(1-.69*t*t))
  return c
 }
 const mat=new T.MeshPhysicalMaterial({roughness:.22,vertexColors:true,side:T.DoubleSide,clearcoat:.94,clearcoatRoughness:.125})
 const o=add(root,'眼 · 茶褐虹膜',grid(152,46,(u,f)=>point(2*u-1,f),color),mat)
 o.castShadow=false
 // The corneal normals converge at the same distant target for both eyes.
 const {position,normal}=o.geometry.attributes
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-side*eyeX,y=position.getY(i)-eyeY
  const n=V((x+.038)*3.94-.092,(y-.034)*4.39+.156,Math.sqrt(Math.max(.1,1-x*x*6-y*y*6))).normalize()
  normal.setXYZ(i,side*n.x,side*n.y,side*n.z)
 }
 for(const top of [0,1]){
  function rim(t,d){
   const p=point(t,top),zone=1-t*t
   const x=p.x+side*.082*t*d,y=p.y+(top?1:-1)*d*(.144-.067*t*t)
   const roll=top?.013*sin(PI*d)-.0065*exp(-(((d-.59)/.092)**2)):.008*sin(PI*d)
   const delta=(.007*(1-d)**2+roll)*zone**.83-.002*d
   return V(x,y,z(x,y)+delta)
  }
  const lid=grid(92,26,(u,v)=>rim(2*u-1,v),(u,v,p)=>{
   const hood=exp(-(((v-.625)/.11)**2))
   const base=top?C(0x6c433b):C(0xcb9080)
   return base.lerp(C(0xf0e7e6),smooth(0,.27,v)).multiplyScalar(.93-.13*hood-.09*sin(PI*u))
  },(u,v,p)=>z.uv(p))
  const m=skin.clone()
  m.side=T.DoubleSide;m.roughness=top?.49:.435
  m.normalScale.set(.31,.31)
  add(root,'眼 · 睑缘',lid,m)
  for(let k=0;k<(top?115:62);k++){
   const t=R()*1.82-.85,s=R()*.053+.019
   const a=rim(t,.095),b=a.clone().add(V(side*s*(.5+.42*t),top?-.017:-.018,s*.6)),
    c=a.clone().add(V(side*s*(.6+.66*t),s*(top?.32:-.63),s*(top?1:.78)))
   threads.curve([a,b,c],top?.0026:.0014,C(top?0x231712:0x523023),4,V(0,1,1))
  }
 }
 for(let i=0;i<447;i++){
  const t=R(),a=.12+t*.948+.078*R(),b=1.787+.095*sin(t*PI)+.12*t+.128*(.5-R())*pow(1-t,.44)+.035*side*(1-t)
  const dx=.031+.085*R(),dy=.068*(1-t)-.03*t+.039*(R()-.45)
  const path=[0,.35,.68,1].map(u=>{
   const x=side*(a+dx*u),y=b+dy*u+.024*sin(u*PI)
   return V(x,y,z(x,y)-.006+.013*sin(u*PI))
  })
  threads.curve(path,.0020+.0017*R(),C(0x422d25).multiplyScalar(.36+R()),5)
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
  const jaw=exp(-(((y-.04)/.73)**2)),cheek=exp(-(((center-.953)/.48)**2+((y-.933)/.36)**2))
  x*=1-.051*jaw+.021*eye
  z+=gate*(.042*exp(-(((center-.94)/.28)**2+((y-1.38)/.17)**2))-.045*cheek+.048*jaw*exp(-((center/.5)**2)))
  // One cheek carries more tension. Compress the mouth and lower the inside
  // of each brow independently so eye, brow and nasolabial motion agree.
  const lip=exp(-(((center-.424)/.23)**2+((y-.45)/.24)**2))
  const brow=exp(-(((center-.39)/.52)**2+((y-1.99)/.21)**2))
  const fold=exp(-(((center-.69+.47*(y-.426))/.13)**2+((y-.61)/.34)**2))
  y+=gate*(lip*(.017+.053*x)-brow*(.095-.071*x)+.048*cheek)
  z+=gate*(.076*brow-.028*fold+.064*cheek-.026*lip-.038*exp(-((x/.106)**2+((y-2)/.27)**2)))
  x+=gate*(.028*lip+.048*jaw)
  if(y<-1.45){const w=smooth(-1.45,-2.91,y);z*=1-.42*w;x*=1-.27*w}
  pos.setXYZ(i,x,y,z)
  const ao=(1-.28*eye*gate)*(1-.44*smooth(2.45,3.15,y))*(1-.32*smooth(-.38,-1.5,y))
  const wind=gate*exp(-(((center-.835)/.47)**2+((y-1.21)/.31)**2))
  colors.push(ao*(1+.043*wind),ao*(1-.062*gate*eye-.071*wind),ao*(1-.068*gate*eye-.069*wind))
 }
 scan.computeVertexNormals()
 scan.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const z=fit(scan)
 for(const tex of [map,normalMap,specularIntensityMap]){tex.flipY=true;tex.needsUpdate=true}
 const skin=new T.MeshPhysicalMaterial({map,normalMap,specularIntensityMap,normalScale:new T.Vector2(.63,.63),color:0xe1c4a9,
  roughness:.476,vertexColors:true,specularIntensity:.78})
 // The supplied JPEG is a grayscale intensity map, without an alpha channel.
 skin.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',
   T.ShaderChunk.lights_physical_fragment.replace('texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a',
    '(0.41+0.91*texture2D( specularIntensityMap, vSpecularIntensityMapUv ).r)'))
 }
 add(root,'猎人 · 扫描皮肤',scan,skin)
 const threads=fibers()
 for(const s of [-1,1])eye(root,s,z,threads,skin)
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
