import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {V,C,add,grid,fibers,lerp,smooth,rng,sin,cos,abs,PI,exp,pow} from '../../form1/hunter/shape.mjs'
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
const eyeY=1.663,eyeX=.641,ew=.272
function eye(root,side,z,threads,skin){
 const R=rng(72827+side)
 const loc=t=>side*(eyeX+ew*t)
 // The upper arch crests on the nasal side. The low point of the
 // lower lid lies on the temporal side. Both meet at the same canthi.
 const line=(t,f)=>{
  const width=Math.max(0,1-t*t)
  const arch=(.086+.006*side-.025*t)*width**.94
  const lower=(.055+.021*t)*width**1.26
  return eyeY+.024*t+.004*side-.007*t*t+lerp(-lower,arch,f)
 }
 // The closed eyelids in the source scan have a strong crease. Following
 // every fold with the eye itself lets the skin poke through the whites.
 // Fit an ellipsoidal dome over the orbit and share its boundary with both lids.
 const front=z(side*eyeX,eyeY+.031)+.043
 const point=(t,f)=>{
  // Register both corneal grids on the same visual axis. The exposed area
  // above and below it varies with the asymmetric squint.
  const x=loc(t),y=line(t,f)-side*.011*(1-t*t)*sin(PI*f)
  const d=front-.146*t*t-.035*t-1.93*(y-eyeY-.028)**2
  const clearance=z(x,y)+.0065
  const join=Math.max(0,.027-abs(d-clearance))
  const depth=Math.max(d,clearance)+join*join/.108
  return V(x,y,lerp(clearance,depth,smooth(1,.877,abs(t))))
 }
 const color=(u,f,p)=>{
  const t=2*u-1,X=p.x-side*(eyeX-.005)+.038,Y=p.y-eyeY-.034,r=Math.hypot(X,Y)/.127,a=Math.atan2(Y,X)
  let c=C(0xbbb3a4).lerp(C(0xa76351),smooth(.48,.99,abs(t)))
  if(r<1.06){
   const rad=sin(a*21+r*4)*.07+sin(a*71-r*3)*.12+sin(a*120)*.15+sin(a*43)*.11
   const iris=C(0x705139).multiplyScalar(.83+rad+.145*cos(a*7.4+2*r))
    .lerp(C(0x231916),smooth(.74,.972,r)).lerp(C(0x100d0a),smooth(.50,.422,r))
   c.lerp(iris,smooth(1.06,.94,r))
  }
  c.multiplyScalar((.51+.35*sin(f*PI))*(1-.72*smooth(.44,.995,f))*(1-.78*t*t))
  return c
 }
 const mat=new T.MeshPhysicalMaterial({roughness:.31,vertexColors:true,side:T.DoubleSide,ior:1.38,clearcoat:.64,clearcoatRoughness:.164})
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
   const roll=top?.023*sin(PI*d)-.009*exp(-(((d-.71)/.099)**2)):.011*sin(PI*d)
   const delta=roll*zone**.83-.0036*smooth(.72,1,d)
   const lift=p.z-z(p.x,p.y)
   return V(x,y,z(x,y)+lift*(1-smooth(0,.89,d))+delta)
  }
  const lid=grid(92,26,(u,v)=>rim(2*u-1,v),(u,v,p)=>{
   const hood=exp(-(((v-.71)/.1)**2))
   const base=top?C(0x765041):C(0xeac6b2)
   return base.lerp(C(0xe7e6e2),smooth(0,.29,v)).multiplyScalar(.99-.095*hood-.05*sin(PI*u))
  },(u,v,p)=>z.uv(p))
  const m=skin.clone()
  m.onBeforeCompile=skin.onBeforeCompile
  m.side=T.DoubleSide;m.roughness=top?.515:.465
  m.normalScale.set(.31,.31)
  add(root,'眼 · 睑缘',lid,m)
  // Thin water line follows the lower lid, catches reflections only at
  // glancing angles and tapers to zero width towards the outer corner.
  if(!top){
   const tear=grid(88,5,(u,v)=>{
    const t=2*u-1,p=rim(t,.041*v)
    p.z+=(1-t*t)*(.0028+.0041*sin(PI*v))
    p.y-=.0025*(1-v)*(1-t*t)
    return p
   },(u,v)=>C(0x9b6552).lerp(C(0x9c8170),smooth(.06,.4,u)))
   const film=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.22,ior:1.38,clearcoat:.68,clearcoatRoughness:.18})
   add(root,'眼 · 泪线',tear,film).castShadow=false
  }
  for(let k=0;k<(top?95:36);k++){
   const t=R()*1.82-.85,s=R()*.053+.019
   const a=rim(t,.095),b=a.clone().add(V(side*s*(.5+.42*t),top?-.017:-.018,s*.6)),
    c=a.clone().add(V(side*s*(.6+.66*t),s*(top?.32:-.63),s*(top?1:.78)))
   threads.curve([a,b,c],top?.00176:.00114,C(top?0x231712:0x523023),4,V(0,1,1))
  }
 }
 for(let i=0;i<453;i++){
  const t=R(),a=.161+t*.916+.058*R()
  const b=1.885+.097*sin(t*PI)+.046*t-.048*t*t+.104*(.5-R())*pow(1-t,.32)+.027*side*(1-t)
  const dx=.037+.099*R(),dy=.077*(1-t)-.042*t+.031*(R()-.45)
  const path=[0,.35,.68,1].map(u=>{
   const x=side*(a+dx*u),y=b+dy*u+.024*sin(u*PI)
   return V(x,y,z(x,y)-.003+.012*sin(u*PI))
  })
  threads.curve(path,.0013+.00154*R(),C(0x402e25).multiplyScalar(.54+R()),5)
 }
}
async function portrait(io,root){
 const [glb,...textures]=await Promise.all([
  io.bytes('hunter/LeePerrySmith.glb'),io.texture('hunter/skin.jpg',true),
  io.texture('hunter/Infinite-Level_02_Tangent_SmoothUV.jpg'),io.texture('hunter/Map-SPEC.jpg')])
 // Own the UV convention. A/B entries load their images from one cache.
 const [map,normalMap,specularIntensityMap]=textures.map(texture=>{
  const copy=texture.clone()
  copy.flipY=true;copy.needsUpdate=true
  return copy
 })
 const scan=(await new GLTFLoader().parseAsync(glb,'')).scene.children[0].geometry
 const pos=scan.attributes.position,colors=[]
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i)+.087,y=pos.getY(i),z=pos.getZ(i)
  const center=abs(x),gate=smooth(1.03,1.75,z),eye=exp(-(((center-.66)/.52)**2+((y-1.67)/.34)**2))
  z+=gate*(eye*.059-.112*exp(-((x/.29)**2+((y-1.4)/.7)**2))-.075*exp(-((x/.52)**2+((y-.14)/.7)**2)))
  const jaw=exp(-(((y-.04)/.73)**2)),cheek=exp(-(((center-.953)/.48)**2+((y-.933)/.36)**2))
  x*=1-.027*jaw+.014*eye
  z+=gate*(.042*exp(-(((center-.94)/.28)**2+((y-1.38)/.17)**2))-.045*cheek+.048*jaw*exp(-((center/.5)**2)))
  // One cheek carries more tension. Compress the mouth and lower the inside
  // of each brow independently so eye, brow and nasolabial motion agree.
  const lip=exp(-(((center-.424)/.23)**2+((y-.45)/.24)**2))
  const brow=exp(-(((center-.39)/.52)**2+((y-1.99)/.21)**2))
  const fold=exp(-(((center-.69+.47*(y-.426))/.13)**2+((y-.61)/.34)**2))
  y+=gate*(lip*(.017+.053*x)-brow*(.046-.049*x)+.063*cheek)
  z+=gate*(.053*brow-.018*fold+.084*cheek-.026*lip-.026*exp(-((x/.106)**2+((y-2)/.27)**2)))
  x+=gate*(.012*lip+.024*jaw)
  // Flatten the shelf below the eye and lift its outer corner. Modulate
  // the jaw, nasal bridge and mouth corners independently of the cranium.
  const outer=exp(-(((center-.918)/.263)**2+((y-1.603)/.2)**2))
  const philtrum=exp(-(((y-.627)/.22)**2+((center-.17)/.17)**2))
  const cheekbone=exp(-(((center-1.087)/.341)**2+((y-1.241)/.412)**2))
  const bridge=exp(-(((y-1.57)/.57)**2+(x/.39)**2))
  x+=Math.sign(x)*(.05*cheekbone*gate+.062*jaw*smooth(.6,1.11,center))
  y+=gate*(.04*outer+.031*lip-.034*philtrum+.022*jaw)
  z+=gate*(.04*outer+.022*philtrum+.032*cheekbone-.029*bridge)
  z-=.041*jaw*smooth(1.23,2,z)
  if(y<-1.45){const w=smooth(-1.45,-2.91,y);z*=1-.42*w;x*=1-.27*w}
  pos.setXYZ(i,x,y,z)
  const ao=(1-.156*eye*gate)*(1-.44*smooth(2.57,3.163,y))*(1-.32*smooth(-.38,-1.5,y))
  const wind=gate*exp(-(((center-.835)/.47)**2+((y-1.21)/.31)**2))
  const chin=gate*exp(-(((y+.14-.22*center)/.321)**2))
  const beard=chin*.155+gate*.084*exp(-(((y-.711+.369*center)/.087)**2))*smooth(.57,.37,center)
  colors.push(ao*(1+.025*wind-beard),ao*(1+.064*gate*eye-.018*wind-.76*beard),ao*(1+.058*gate*eye-.021*wind-.53*beard))
 }
 scan.computeVertexNormals()
 scan.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const z=fit(scan)
 const skin=new T.MeshPhysicalMaterial({map,normalMap,specularIntensityMap,
  normalScale:new T.Vector2(.486,.486),color:0xdecfbb,ior:1.437,
  roughness:.567,vertexColors:true,specularIntensity:.76})
 // The grayscale scan has no alpha. Use its red channel to vary specular
 // energy AND lobe width. Cheeks retain a broader response than the nose.
 skin.onBeforeCompile=s=>{
  const physical=T.ShaderChunk.lights_physical_fragment.replace(
   'texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a','(.55+.57*skinOil)')
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float skinOil=smoothstep(.054,.91,texture2D(specularIntensityMap,vSpecularIntensityMapUv).r);
   float skinLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(skinLuma),.126);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+.048-.167*skinOil,.338,.686);
  `).replace('#include <lights_physical_fragment>',physical)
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
