// Cleaved slate. Each prism has eight clipped, asymmetric corners, inclined
// bedding and two sets of joints. All detail levels share the contact ring.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'
const {sin,cos,abs,min,max,exp,floor}=Math
const clamp=x=>max(0,min(1,x))
const topology=new Map()
function pattern(samples,rows,detail){
 const key=[samples,rows,detail].join('/')
 if(topology.has(key))return topology.get(key)
 const U=samples*8,top=U*rows,bottom=top+1
 const lod=[]
 for(const step of detail?[1,2,4]:[1]){
  const ids=[]
  for(let i=0;i<U;i+=step){
   const next=(i+step)%U
   ids.push(bottom,i,next)
   for(let j=0;j<rows;j+=step){
    const a=j*U+i,b=j*U+next
    if(j+step===rows)ids.push(a,top,b)
    else ids.push(a,a+U*step,b,b,a+U*step,b+U*step)
   }
  }
  lod.push(ids)
 }
 topology.set(key,lod)
 return lod
}
// Width, height, and erosion along successive cross-sections. Dense sampling
// at the broken lip keeps the transition from bedrock to scree angular.
const profile=[
 [1.025,-.63],[1.023,.064],[1.005,.312],[.994,.543],
 [.936,.798],[.833,.924],[.589,.965],[.287,.994],[0,1]
]
function section(t){
 const f=t*8,k=min(floor(f),7),s=f-k
 return profile[k].map((v,i)=>v+(profile[k+1][i]-v)*s)
}
export function slate(records,random,shore){
 const rand=(a,b)=>a+(b-a)*random()
 let count=0,faces=0
 const pieces=records.map(stone=>{
  const {w}=stone
  const [samples,rows]=w>=.94?[8,32]:w>=.47?[4,24]:w>=.18?[4,12]:w>=.1?[2,8]:[1,6]
  const lod=pattern(samples,rows,samples>1)
  const first=count
  count+=8*samples*rows+2
  faces+=lod[0].length/3
  return {stone,samples,rows,lod,first}
 })
 const pos=new Float32Array(3*count),color=new Float32Array(3*count)
 const ids=count>65534?Uint32Array:Uint16Array,high=new ids(faces*3)
 const point=new T.Vector3(),parts=[]
 let offset=0
 for(const {stone,samples,rows,lod,first} of pieces){
  const {x,z,w,d,h,yaw,lean,pitch,tone}=stone
  const box=new T.Box3(),C=cos(yaw),S=sin(yaw),q=rand(0,30)
  const bevel=()=>rand(.13,.68)
  const corners=[[-1,-1+bevel()],[-1+bevel(),-1],[1-bevel(),-1],[1,-1+bevel()],
   [1,1-bevel()],[1-bevel(),1],[-1+bevel(),1],[-1,1-bevel()]]
  const skew=rand(-.31,.31),shear=rand(-.14,.18),fault=rand(-.52,.58)
  const band=rand(.22,.71),pitch2=rand(-.26,.24)
  const c=new T.Color(tone),depth=max(.012,h*.63)
  function vertex(id,u,v,t,width,elevation){
   const across=u*width,along=v*width
   const top=clamp((t-.54)*2.6)
   const bed=elevation+.144*across-.127*along+.048*sin(6*across+5*along+q)
   const crack=across+.40*along+.37*elevation-fault+.031*sin(9*along+7*elevation+q)
   const joint=exp(-380*crack*crack)
   const vein=exp(-230*(bed-band)*(bed-band))
   const fold=Math.tanh(crack*15)
   const rough=sin(across*22+along*13+bed*11+q)*cos(along*17-across*10+q)
   const cut=(.124*joint+.044*vein)*(1-.85*top)
   const chip=.056*sin(across*7-along*4+5*bed+q)+.023*rough+.046*cos(along*5+bed*3+q)
   const front=1-cut+chip+.021*fold+.031*sin(23*bed+q)*(1-top)
   const bx=(across*front+skew*along+shear*elevation)*w
   const bz=(along*(front+.041*sin(6*across+bed*11+q))+pitch2*elevation)*d
   const X=x+C*bx-S*bz,Z=z+S*bx+C*bz
   const rise=(lean*across+pitch*along)+.071*fold-.109*joint+.14*chip+.024*rough
   const Y=t===0?-depth:h*(elevation+rise*clamp(t*4))
   point.set(X,Y,Z);point.toArray(pos,3*id);box.expandByPoint(point)
   const streak=sin(23*bed+q)+.34*sin(29*along-5*across+q)
   const tone=(.94+.16*top+.078*streak+.12*rough+.25*chip)*(1-.57*joint-.39*vein)
   const moss=top*clamp(.34+.53*sin(.87*X-3.42*Z+q)+.21*rough+.34*chip)
   const quartz=.021*exp(-1550*(bed-band-.071)**2)
   color[3*id]=c.r*tone*(1-.14*moss)+quartz
   color[3*id+1]=c.g*tone*(1+.069*moss)+quartz*.97
   color[3*id+2]=c.b*tone*(1-.374*moss)+quartz*.84
  }
  let id=first
  for(let j=0;j<rows;j++){
   const t=j/rows,[width,elevation]=section(t)
   for(let k=0;k<8;k++){
    const [u,v]=corners[k],[a,b]=corners[(k+1)%8]
    for(let i=0;i<samples;i++)vertex(id++,u+i/samples*(a-u),v+i/samples*(b-v),t,width,elevation)
   }
  }
  vertex(id++,0,0,1,0,1)
  vertex(id,0,0,0,0,-.63)
  const levels=lod.map(order=>ids.from(order,i=>first+i))
  high.set(levels[0],offset);offset+=levels[0].length
  parts.push({box:box.expandByScalar(.0001),levels})
 }
 const g=allocate(T.BufferGeometry)
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('color',new T.BufferAttribute(color,3))
 g.setIndex(new T.BufferAttribute(high,1))
 g.computeVertexNormals()
 const m=allocate(T.MeshStandardMaterial,{vertexColors:true,roughness:.73,metalness:0,name:'西涧 · 青板岩'})
 m.userData.shSurface='rock'
 // Capture the valley's pre-E4 material hook before the host wraps it.
 // It supplies the same joint, lichen, bump and cloud fields as the cliff.
 // Reuse the uniforms by reference. Do not clone the host's texture maps.
 const prior=shore?.onBeforeCompile,key=shore?.customProgramCacheKey()
 if(prior)m.userData.shaleFrequency=.596
 m.customProgramCacheKey=()=>'sh5-slate-v2|'+(key??'plain')
 m.onBeforeCompile=function(s,renderer){
  prior?.call(this,s,renderer)
  const hook='#include <clearcoat_normal_fragment_begin>'
  // The water table is the actual plane y=0. Thin sediment bands belong
  // to a common tilted bed, not to individual rock texture coordinates.
  s.fragmentShader=s.fragmentShader.replace(hook,`
   {
    vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    if(cameraPosition.y<-.01&&p.y<-.001)discard;
    float run=.74*p.x+.67*p.z;
    float bed=p.y-.114*p.x+.078*p.z+.013*sin(5.3*run)+.005*sin(14.7*p.z-8.1*p.x);
    float band=sin(35.*bed+1.5*sin(7.*bed))+ .44*sin(85.*bed+run)+.19*sin(149.*bed);
    float damp=.058+.016*sin(4.*run+sin(11.*p.x))+.007*sin(17.*p.z-12.*p.x);
    float wet=1.-smoothstep(damp*.50,damp*1.84,p.y);
    float feet=smoothstep(-.014,.064,p.y);
    float line=1.-smoothstep(.001,.009,abs(p.y-damp));
    float fleck=smoothstep(1.18,1.53,band);
    diffuseColor.rgb*=vec3(1.+band*.083)+vec3(.18,.15,.109)*fleck;
    diffuseColor.rgb*=mix(vec3(.55,.57,.59),vec3(1.),feet)*(1.-.13*wet+.11*line);
    roughnessFactor=mix(roughnessFactor,.245+.039*band,wet*.88);
   }
   `+hook)
 }
 const mesh=allocate(T.Mesh,g,m)
 mesh.name='西涧 · 沉积断层';mesh.receiveShadow=true;mesh.castShadow=true
 return {mesh,parts}
}
