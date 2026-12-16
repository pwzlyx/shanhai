import {bridge} from './resources/bridge.mjs'
import {hills} from './hills.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Reflector} from 'three/addons/objects/Reflector.js'

export const level=-.14
const smooth=T.MathUtils.smoothstep
export function seed(i){return ()=>((i=Math.imul(i,1664525)+1013904223>>>0)/4294967296)}
const rnd=seed(14123),samples=Float32Array.from({length:65536},()=>rnd()*2-1)
const v=(i,j)=>samples[((i&255)<<8)|(j&255)]
function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z),a=smooth(x-i,0,1),b=smooth(z-j,0,1)
 return (v(i,j)*(1-a)+v(i+1,j)*a)*(1-b)+(v(i,j+1)*(1-a)+v(i+1,j+1)*a)*b
}
const ridge=(x,z)=>noise(x,z)+noise(2.27*x,2.27*z)*.44+noise(5.34*x,5.34*z)*.17+noise(10.7*x,10.7*z)*.07
export const center=z=>3.32+Math.sin(z*.305)*.80+Math.sin(z*.121)*2.6*smooth(-z,3,18)+.34*noise(z*.42,3)
export const width=z=>1.82+.28*Math.cos(z*.53)+.34*noise(0,z*.29)
export const bank=(x,z)=>Math.abs(x-center(z))-width(z)+.17*noise(x*1.37,z*1.11)
const clear=(x,z)=>smooth(Math.max(Math.abs(x)-.79,Math.abs(z)-1.52),0,.72)
export function height(x,z){
 const b=bank(x,z),n=ridge(.42*x,.42*z),shore=1-smooth(b,-1.5,0)
 const rise=Math.max(0,b-.6)*Math.max(.04,.235+.27*noise(x*.078,z*.097)+.083*n)
 const surface=(level-.47*shore)*(1-smooth(b,-.02,.86))+.11*n+.03*noise(x*4,z*4)+smooth(b,.80,3.51)*(.28+rise+.49*ridge(.15*x,.18*z))
 const wall=Math.min(surface,5+1.7*ridge(.17*x,.22*z)+Math.abs(x)*.10)
 return (Math.min(0,wall)+Math.max(0,wall)*(.055+.945*smooth(Math.hypot(x,z*.55),1.35,7.9)))*clear(x,z)
}
const ramp=(x,z)=>smooth(bank(x,z)+noise(1.2*x,1.2*z)*.32+noise(.27*x,.45*z)*.35,.1,1.92)
function sampler(tex){
 const c=document.createElement('canvas');c.width=c.height=1024
 const ctx=c.getContext('2d');ctx.drawImage(tex.image,0,0,1024,1024)
 const a=ctx.getImageData(0,0,1024,1024).data
 return (u,v)=>a[((Math.floor(v*1024)&1023)*1024+(Math.floor(u*1024)&1023))*4]/255
}
async function floor(io){
 const names=['forest_leaves_02_diffuse_2k','forest_leaves_02_nor_gl_1k','forest_leaves_02_arm_1k','forest_leaves_02_disp_1k','river_small_rocks_diff_2k','river_small_rocks_nor_gl_1k','river_small_rocks_arm_1k','river_small_rocks_disp_1k']
 const textures=await Promise.all(names.map((n,i)=>io.texture('resources/river/'+n+'.jpg',i%4===0)))
 for(const t of textures){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.needsUpdate=true}
 const [map,normalMap,arm,disp,pebble,pebbleN,pebbleARM,pebbleD]=textures
 const leafH=sampler(disp),riverH=sampler(pebbleD)
 const geometry=new T.PlaneGeometry(1,1,624,668)
 const {position:p,uv}=geometry.attributes
 const strata=new Float32Array(p.count*3)
 // Dense triangle spacing is tied to the near shelf of the valley. Both banks
 // share vertices with the riverbed even where the two scans overlap.
 for(let i=0;i<p.count;i++){
  const a=p.getX(i)*2,b=-p.getY(i)*2
  const x=1+7.8*a+58*a**5,z=8.7*b+(b<0?71:45)*b**5-1.3
  const t=ramp(x,z),u=x/3+.03*noise(.35*x,.30*z),w=z/3+.032*noise(.19*x,.43*z)
  const h=height(x,z)+((leafH(u,w)-.5)*.085*t+(riverH(u*1.035,w*1.035)-.5)*.142*(1-t))*(.36+.64*clear(x,z))*smooth(Math.hypot(x,z),.29,.58)
  p.setXYZ(i,x,h,z);uv.setXY(i,u,1-w)
  strata.set([t,1-smooth(h+.045*noise(x*5,z*5),level-.009,level+.21),.94+.17*noise(x*.81,z*.67)],i*3)
 }
 geometry.setAttribute('edge',new T.BufferAttribute(strata,3))
 geometry.computeVertexNormals()
 const mat=new T.MeshStandardMaterial({map,normalMap,roughness:.96})
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{arm:{value:arm},pebble:{value:pebble},pebbleN:{value:pebbleN},pebbleARM:{value:pebbleARM}})
  s.vertexShader='attribute vec3 edge; varying vec3 routeEdge;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n routeEdge=edge;')
  s.fragmentShader='varying vec3 routeEdge;uniform sampler2D arm,pebble,pebbleN,pebbleARM;\n'+s.fragmentShader
    .replace('#include <map_fragment>',`
      vec2 pu=(vMapUv-vec2(0,1))*1.035+vec2(0,1);
      vec3 f=texture2D(map,vMapUv).rgb, pRock=texture2D(pebble,pu).rgb;
      float a=smoothstep(.17,.82,routeEdge.x+.51*(f.g-pRock.g));
      vec3 m=mix(texture2D(pebbleARM,pu).rgb,texture2D(arm,vMapUv).rgb,a);
      diffuseColor.rgb*=mix(pRock*.79,f*vec3(.80,.84,.73),a)*routeEdge.z*(1.-.51*routeEdge.y)*mix(.52,1.,m.r);
    `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(max(.52,m.g),.275,routeEdge.y);')
    .replace('#include <normal_fragment_maps>',`
      vec3 mapped=mix(texture2D(pebbleN,pu).xyz,texture2D(normalMap,vNormalMapUv).xyz,a)*2.-1.;
      mapped.xy*=1.22;normal=normalize(tbn*mapped);
    `)
 }
 const mesh=new T.Mesh(geometry,mat);mesh.name='溪谷河床';mesh.receiveShadow=true;mesh.castShadow=true
 return mesh
}

function river(){
 const material={name:'石涧 · 水面',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},
 vertexShader:`
  uniform mat4 textureMatrix;varying vec4 st;varying vec3 world;
  void main(){world=(modelMatrix*vec4(position,1.)).xyz;st=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
  uniform sampler2D tDiffuse;varying vec4 st;varying vec3 world;
  float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  float ripple(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y)-.5;}
  void main(){
    vec2 p=world.xz;
    vec3 V=normalize(cameraPosition-world);
    float wave=ripple(p*vec2(1.6,3.2));
    vec2 q=p+vec2(.11,-.18)*wave;
    vec2 n=vec2(ripple(q*vec2(5.,12.)),ripple(q*vec2(9.,14.)+31.));
    n+=.48*vec2(ripple(q*22.),ripple(q*vec2(14.,34.)+12.))+.34*wave;
    vec3 N=normalize(vec3(n.x*.105,1.,n.y*.17));
    float fres=.032+.968*pow(1.-max(0.,dot(N,V)),4.5);
    vec2 uv=st.xy/st.w;uv+=n*vec2(.009,.031)*min(1.,7./st.w);
    vec3 reflections=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
    float local=clamp(.82+.72*wave-.32*abs(n.y),.58,1.);
    // Roll off direct solar reflections in the rough water. The bridge and
    // the dark crowns remain legible at grazing angles.
    reflections/=1.+max(0.,dot(reflections,vec3(.21,.72,.07))-.78)*.27/local;
    vec3 tint=vec3(.014,.078,.074);
    float opacity=.35+.62*pow(1.-max(0.,V.y),1.8);
    vec3 color=mix(tint,reflections,min(1.,(.082+fres)*1.1/opacity));
    gl_FragColor=vec4(color,opacity);
  }`}
 const water=new Reflector(new T.PlaneGeometry(21,86),{textureWidth:1600,textureHeight:1000,multisample:0,shader:material,clipBias:.0001})
 water.rotation.x=-Math.PI/2;water.position.set(3,level,-19);water.name='溪水 · 实时平面倒影'
 water.material.transparent=true;water.material.depthWrite=true;water.renderOrder=-20
 return water
}

async function scans(io){
 const gltf=new GLTFLoader(),g=new T.Group()
 const [rock,wood,moss]=await Promise.all(['boulder_01','dead_tree_trunk_02','rock_moss_set_01'].map(async k=>gltf.parseAsync(await io.bytes('resources/scans/'+k+'.glb'),'')))
 g.name='涧石与倒木'
 const forms=moss.scenes
 const rand=seed(774)
 function place(asset,x,z,size,yaw,bury=.08,stretch=1,tilt=0){
  const o=(asset.scene??asset).clone(true),box=new T.Box3().setFromObject(o)
  const dim=box.getSize(new T.Vector3()),scale=size/Math.max(dim.x,dim.z)
  o.rotation.set(tilt,yaw,tilt*.5,'YXZ');o.scale.set(scale,scale*stretch,scale)
  o.position.set(x,height(x,z)-size*bury-box.min.y*scale*stretch,z)
  o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}})
  g.add(o)
 }
 const pick=i=>forms[i%forms.length]
 place(wood,-2.36,-3.36,3.65,-.33,.161)
 place(wood,5.84,-5.61,4.36,1.95,.152,1,.08)
 place(rock,5.44,-2.88,2.8,1.17,.12,1.05)
 place(rock,-3.77,-5.41,3.24,.29,.19,1.35)
 place(pick(0),1.43,-4.65,1.05,.18,.11)
 place(pick(2),1.42,1.12,.63,1.08,.085)
 place(pick(3),4.64,2.08,1.75,.11,.122)
 for(let i=0;i<55;i++){
  const z=5-rand()*29,sign=i%2?1:-1,side=center(z)+sign*(width(z)+rand()*1.35-.85)
  if(Math.abs(z+12.6)<1.7)continue
  if(side<1.18&&side>-2.8&&z>-6)continue
  place(pick(i),side,z,.24+rand()**2*1.4,rand()*6.28,.16,.72+rand()*.55,rand()*.25)
 }
 for(let i=0;i<34;i++){
  const z=9-rand()*51,sign=i%2?1:-1,x=center(z)+sign*(width(z)+3+rand()*7)
  if(x>-3&&x<3&&z>-9)continue
  if(Math.abs(z+12.6)<2.4&&x>-4&&x<7.4)continue
  place(i%4?pick(i):rock,x,z,1.5+rand()*4.61,rand()*6,.27,1+rand()*1.4,rand()*.5)
 }
 return g
}

export async function valley(io){
 const group=new T.Group();group.name='章莪山 · 山涧'
 const [terrain,stones]=await Promise.all([floor(io),scans(io)])
 group.add(terrain,stones,river(),hills(ridge),bridge())
 return group
}
