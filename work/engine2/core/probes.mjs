// One atlas for up to four overlapping reflection volumes. The first probe
// is global. Local probes use a box intersection to correct parallax.
import * as T from 'three'
import {collect,raster,prefilter,W,H,BANDS} from '../../engine1/specular/index.mjs'
const shader=`
uniform sampler2D shAtlas;
uniform vec3 shOrigins[4],shExtents[4];
uniform int shCount;
uniform bool shUseSpec;
vec3 shRadiance(vec3 r,float rough,int i){
 float u=(dot(r.xz,r.xz)<1.e-10?0.:atan(r.x,r.z))*.1591549431+.5;
 float v=clamp(.5+asin(clamp(r.y,-1.,1.))*.318309886,.5/${H}.,1.-.5/${H}.);
 float layer=clamp(rough,0.,1.)*${BANDS-1}.;
 float a=min(floor(layer),${BANDS-2}.);
 float band=1./(${BANDS}.*float(shCount));
 vec2 uv=vec2(u,(v+a+float(i)*${BANDS}.)*band);
 vec3 lo=texture2D(shAtlas,uv).rgb;
 vec3 hi=texture2D(shAtlas,uv+vec2(0.,band)).rgb;
 return mix(lo*lo,hi*hi,layer-a)*4.;
}
vec3 shBlend(vec3 p,vec3 r,float rough){
 vec3 s=shRadiance(r,rough,0);
 for(int i=1;i<4;i++){
  if(i>=shCount)break;
  vec3 q=p-shOrigins[i],e=shExtents[i],f=abs(q)/e;
  float amount=1.-smoothstep(.55,1.,max(max(f.x,f.y),f.z));
  if(amount>0.){
   vec3 side=step(vec3(0.),r)*2.-1.;
   vec3 edge=(side*e-q)/(side*max(abs(r),vec3(1.e-5)));
   float dist=min(min(edge.x,edge.y),edge.z);
   vec3 parallax=normalize(q+r*dist);
   s=mix(s,shRadiance(normalize(mix(parallax,r,rough*rough*.82)),rough,i),amount);
  }
 }
 return s;
}
`
const insert=`
#ifndef USE_ENVMAP
 if(shUseSpec){
  float rough=material.roughness;
  vec3 dir=normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,rough*rough));
  dir=(vec4(dir,0.)*viewMatrix).xyz;
  vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
  vec3 energy=EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,rough);
  reflectedLight.indirectSpecular+=shBlend(p,dir,rough)*max(energy,vec3(0.));
 }
#endif
`
export function makeProbes(scene,dir,volumes=[]){
 if(volumes.length>3)throw RangeError('At most 3 local volumes')
 const origin=Array.from({length:4},()=>new T.Vector3())
 const size=origin.map(()=>new T.Vector3(1,1,1))
 const skip=new WeakSet(),space=collect(scene,dir,skip,{})
 const n=volumes.length+1,bytes=new Uint8Array(W*H*BANDS*4*n)
 const stats={count:n,bytes:bytes.length,probes:[]}
 origin[0].copy(space.origin)
 for(let i=0;i<n;i++){
  if(i){
   const {center,extent}=volumes[i-1]
   if(![center,extent].every(a=>a?.length===3&&a.every(Number.isFinite))||extent.some(k=>k<=0))throw RangeError('Invalid reflection box')
   origin[i].fromArray(center);size[i].fromArray(extent)
  }
  const stat={origin:origin[i].toArray(),triangles:0,covered:0}
  const layer=prefilter(raster({...space,origin:origin[i]},dir,stat),stat)
  bytes.set(layer.image.data,i*layer.image.data.length);layer.dispose()
  stats.probes.push(stat)
 }
 const atlas=new T.DataTexture(bytes,W,H*BANDS*n,T.RGBAFormat)
 atlas.wrapS=T.RepeatWrapping;atlas.magFilter=atlas.minFilter=T.LinearFilter;atlas.needsUpdate=true
 const active={value:true}
 const uniforms={shAtlas:{value:atlas},shUseSpec:active,shCount:{value:n},shOrigins:{value:origin},shExtents:{value:size}}
 function install(m){
  if(!m.isMeshStandardMaterial||skip.has(m)||m.envMap||scene.environment||m.userData.water)return
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|sh-probes-2'
  m.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   if(s.uniforms.metalSky||s.uniforms.reflector||s.uniforms.mirrorVP)return
   const hook='#include <lights_fragment_end>'
   if(!s.fragmentShader.includes(hook))return
   Object.assign(s.uniforms,uniforms)
   s.fragmentShader=shader+s.fragmentShader.replace(hook,hook+insert)
    .replace(/outgoingLight\s*\+=\s*rainEnv\s*\*[^;]+;/,'if(!shUseSpec){ $& }')
  }
 }
 return {install,setEnabled(v){active.value=v},dispose(){atlas.dispose()},stats}
}
