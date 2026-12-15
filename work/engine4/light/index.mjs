// A reflective sun map lights a field of world-space diffuse probes. The E3
// visibility/sky atlas stays resident between edits to the static world.
import * as T from 'three'
import {makeSunCache} from './sun.mjs'
import {makeIrradiance} from './irradiance.mjs'

const N=48,K=4,H=K*K,side=N*K,taps=20
const tile=`
 const float len=${N}.,tiles=${K}.,height=${H}.;
`
const inject=`
 uniform highp sampler2D flux,depth;
 uniform mat4 lightMatrix;
 uniform vec4 base;
 uniform vec3 upLight;
 uniform float halfSpan;
 ${tile}
 void main(){
  vec2 tile=floor(gl_FragCoord.xy/len);
  float bank=tile.x<tiles?1.:-1.;
  tile.x=mod(tile.x,tiles);
  vec2 id=mod(gl_FragCoord.xy,len);
  vec3 p=base.xyz+vec3(id.x,tile.x+tiles*tile.y+.5,id.y)*base.w;
  vec3 t=(lightMatrix*vec4(p,1.)).xyz*.5+.5;
  vec2 ray=vec2(.82,.5723635);
  mat2 rotor=mat2(-.7373689,.6754903,-.6754903,-.7373689);
  vec3 bounce=vec3(0.);
  float vertical=0.,weight=0.;
  float radius=4.*base.w;
  // Uniform projected area samples. Projection already accounts for the
  // cosine between the emitter normal and the sun direction.
  for(int i=0;i<${taps};i++){
   vec2 offset=ray*radius*sqrt((float(i)+.39)/${taps}.);
   ray=rotor*ray;
   vec2 uv=t.xy+offset/(2.*halfSpan);
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
   float z=texture2D(depth,uv).r;
   if(z>=1.)continue;
   vec4 surf=texture2D(flux,uv);
   float code=floor(surf.a*255.+.5);
   vec2 slope=(vec2(mod(code,16.),floor(code/16.))-7.)/7.;
   float r2=dot(slope,slope);
   vec3 n=vec3(2.*slope,1.-r2)/(1.+r2);
   vec3 delta=vec3(-offset,(z-t.z)*157.);
   float d2=dot(delta,delta);
   vec3 fromSurface=delta*inversesqrt(max(1.e-10,d2));
   // Separate upper and lower incident hemispheres. A level receiver
   // must not re-illuminate its own surface through an above-ground probe.
   float horizon=-bank*dot(fromSurface,upLight);
   if(horizon<=0.)continue;
   float c=max(0.,dot(n,fromSurface));
   float atten=(1.-smoothstep(radius*radius,4.*radius*radius,d2))*c/(d2+.5*base.w*base.w);
   bounce+=surf.rgb*atten;
   float w=atten*dot(surf.rgb,vec3(.2126,.7152,.0722));
   vertical+=w*horizon;weight+=w;
  }
  gl_FragColor=vec4(min(bounce*(radius*radius/${taps}.),vec3(1.)),vertical/max(weight,1.e-9));
 }
`
const sample=`
 uniform sampler2D e4LightField;
 uniform vec4 e4Base;
 uniform vec3 e4Irradiance;
 uniform bool e4Bounce;
 vec3 e4Indirect(vec3 p,vec3 n){
  ${tile}
  vec3 q=(p-e4Base.xyz)/e4Base.w-.5+n*.38;
  vec3 last=vec3(len,height,len)-1.;
  vec3 edge=min(q,last-q);
  float fade=smoothstep(0.,1.5,min(edge.y,min(edge.x,edge.z)));
  q=clamp(q,vec3(.001),last-.001);
  float layer=floor(q.y);
  vec2 a=vec2(mod(layer,tiles),floor(layer/tiles));
  vec2 b=vec2(mod(layer+1.,tiles),floor((layer+1.)/tiles));
  vec2 pos=(q.xz+.5)/len;
  vec2 inv=vec2(.5,1.)/tiles;
  vec2 p0=(a+pos)*inv,p1=(b+pos)*inv,lower=vec2(.5,0.);
  vec4 sky=mix(texture2D(e4LightField,p0),texture2D(e4LightField,p1),fract(q.y));
  vec4 ground=mix(texture2D(e4LightField,p0+lower),texture2D(e4LightField,p1+lower),fract(q.y));
  vec2 vertical=vec2(sky.a,ground.a);
  vec2 lateral=sqrt(max(vec2(0.),1.-vertical*vertical))*(.31831*length(n.xz));
  vec2 facing=lateral+vertical*max(vec2(0.),vec2(n.y,-n.y));
  return (sky.rgb*facing.x+ground.rgb*facing.y)*fade*e4Irradiance;
 }
`
function makeBounce(solar,span,center,sun){
 const cell=2*span/N,base={value:new T.Vector4(center[0]-span,center[1]-cell*5,center[2]-span,cell)}
 const field=new T.WebGLRenderTarget(2*side,side,{depthBuffer:false})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const upLight={value:new T.Vector3()}
 const material=new T.ShaderMaterial({depthWrite:false,depthTest:false,
  uniforms:{flux:{value:solar.map.texture},depth:solar.u.eSunDepth,lightMatrix:solar.u.eSunMatrix,
   base,upLight,halfSpan:{value:span}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:inject})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
 quad.frustumCulled=false;scene.add(quad)
 const u={e4LightField:{value:null},e4Bounce:{value:false},e4Irradiance:{value:new T.Color()},e4Base:base}
 const installed=new WeakSet(),stats={cells:N*N*H,banks:2,cell,taps,injections:0,active:false}
 function install(m){
  if(Array.isArray(m)){m.forEach(install);return}
  if(!(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||installed.has(m))return
  installed.add(m)
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|rsm4'
  m.onBeforeCompile=function(s,r){
   previous.call(this,s,r)
   const hook='reflectedLight.indirectDiffuse*=giDiffuse(giWorldP,giWorldN);'
   if(!s.fragmentShader.includes(hook))return
   Object.assign(s.uniforms,u)
   s.fragmentShader=sample+s.fragmentShader.replace(hook,hook+`
    if(e4Bounce&&giProbeMix>.5){
     reflectedLight.indirectDiffuse+=material.diffuseColor*e4Indirect(giWorldP,giWorldN);
    }`)
  }
 }
 let last=-1
 function prepare(renderer,enabled){
  stats.active=u.e4Bounce.value=false;u.e4LightField.value=null
  if(!enabled)return
  if(last!==solar.stats.renders){
   const prev=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
   try{
    upLight.value.set(0,1,0).transformDirection(solar.ortho.matrixWorldInverse)
    renderer.setRenderTarget(field);renderer.render(scene,camera)
    last=solar.stats.renders;stats.injections++
   }finally{renderer.setRenderTarget(prev,face,level)}
  }
  u.e4Irradiance.value.copy(sun.color).multiplyScalar(sun.intensity/Math.PI)
  stats.active=u.e4Bounce.value=true;u.e4LightField.value=field.texture
 }
 function dispose(){quad.geometry.dispose();material.dispose();field.dispose()}
 return {install,prepare,dispose,stats}
}

export function makeLighting({renderer,scene,sceneCopy,dir,sun,span=40,center=[0,0,0],options={}}){
 const solar=makeSunCache(sceneCopy,dir,{soft:true,span,center})
 const gi=makeIrradiance(sceneCopy),bounce=makeBounce(solar,span,center,sun)
 const install=gi.install,prepare=solar.prepare
 const start=dir.clone(),target=new T.Vector3(),next=new T.Vector3()
 const stats={live:false,changes:0,terrain:0,solar:solar.stats,bounce:bounce.stats}
 let dirty=false,liveGI=false,disposed=false
 gi.install=m=>{install(m);bounce.install(m)}
 solar.prepare=(r,active,forward)=>{
  prepare(r,active,forward)
  bounce.prepare(r,active&&liveGI)
 }
 function update(on,cfg,dt){
  if(disposed)throw Error('Lighting disposed')
  stats.live=!!(on&&cfg.liveLight)
  liveGI=!!(stats.live&&cfg.gi&&cfg.sun)
  if(stats.live){
   sun.getWorldPosition(next).sub(sun.target.getWorldPosition(target)).normalize()
   if(!(next.lengthSq()>.9))throw RangeError('Sun and target must have distinct finite positions')
  }else next.copy(start)
  if(dir.distanceToSquared(next)>1.e-14){
   dir.copy(next);solar.invalidate();stats.changes++
  }
  if(dirty){
   solar.refresh();gi.refresh()
   stats.terrain++;dirty=false
  }
 }
 function invalidate(){dirty=true}
 function dispose(){
  if(disposed)return
  disposed=true;bounce.dispose();solar.dispose();gi.dispose()
 }
 return {solar,gi,update,invalidate,dispose,stats}
}
