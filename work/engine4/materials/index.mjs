// Opt-in surface detail for Three r180. No scene names or asset URLs here.
import * as T from 'three'
import {makeField} from './field.mjs'

const schema={
 projection:'triplanar',tileMeters:1,uvMeters:1,normalStrength:.82,detail:1,wetness:0,
 swapUV:false,protectGloss:false,mapSpace:'srgb',kind:''
}
const channels=Object.freeze({map:'rgb',normalMap:'xyz',roughnessMap:'g',metalnessMap:'b',aoMap:'r'})
export const surfaceChannels=channels
function check(value,min,max,label){
 if(!Number.isFinite(value)||value<min||value>max)throw RangeError(label+' must be in ['+min+', '+max+']')
}
export function validateSurface(mat,input){
 if(!mat?.isMeshStandardMaterial||mat.transparent||!mat.depthWrite)
  throw TypeError('Surface requires opaque, depth-writing MeshStandardMaterial')
 if(!input||typeof input!=='object'||Array.isArray(input))throw TypeError('Missing surface profile')
 for(const key of Object.keys(input))if(!Object.hasOwn(schema,key))throw TypeError('Unknown profile attribute '+key)
 const p={...schema,...input}
 if(!['rock','wood','earth','oxide'].includes(p.kind))throw TypeError('Unknown surface kind')
 if(!['triplanar','xz','uv'].includes(p.projection))throw TypeError('Unknown projection')
 if(!['srgb','linear'].includes(p.mapSpace))throw TypeError('mapSpace must be srgb or linear')
 if(typeof p.swapUV!=='boolean'||typeof p.protectGloss!=='boolean')throw TypeError('Expected boolean flags')
 if(p.projection!=='uv'&&(p.swapUV||p.uvMeters!==1))throw TypeError('UV alignment requires uv projection')
 check(p.tileMeters,.02,100,'tileMeters');check(p.uvMeters,.01,100,'uvMeters')
 check(p.normalStrength,0,2,'normalStrength');check(p.wetness,0,1,'wetness');check(p.detail,0,2,'detail')
 check(mat.roughness,0,1,'roughness');check(mat.metalness,0,1,'metalness')
 for(const axis of ['r','g','b'])check(mat.color[axis],0,1,'linear baseColor.'+axis)
 for(const key of Object.keys(channels)){
  const tex=mat[key]
  if(tex===null)continue
  if(!tex?.isTexture||tex.isCubeTexture||tex.isDataArrayTexture||tex.isData3DTexture||tex.isDepthTexture)
   throw TypeError(key+' must be a 2D texture')
  if(!Number.isInteger(tex.channel)||tex.channel<0||tex.channel>3)throw RangeError(key+' UV channel')
  if(key==='map'){
   const ok=p.mapSpace==='srgb'?tex.colorSpace===T.SRGBColorSpace:
    tex.colorSpace===T.LinearSRGBColorSpace||tex.colorSpace===T.NoColorSpace
   if(!ok)throw TypeError('Base map color space does not match mapSpace')
  }else if(tex.colorSpace!==T.NoColorSpace)throw TypeError(key+' must use NoColorSpace')
  if((tex.format===T.RedFormat&&key!=='aoMap')||(tex.format===T.RGFormat&&!['aoMap','roughnessMap'].includes(key)))
   throw TypeError(key+' lacks required '+channels[key]+' channel')
  if([T.RedIntegerFormat,T.RGIntegerFormat,T.RGBIntegerFormat,T.RGBAIntegerFormat].includes(tex.format))
   throw TypeError(key+' must have normalized or floating-point channels')
 }
 if(mat.normalMap){
  if(mat.normalMapType!==T.TangentSpaceNormalMap)throw TypeError('Only tangent-space normal maps are supported')
  check(mat.normalScale.x,0,4,'normalScale.x');check(mat.normalScale.y,0,4,'normalScale.y')
 }
 return Object.freeze(p)
}
function geometryUV(mesh,mat,p){
 const requireUv=channel=>{
  const name=channel===0?'uv':'uv'+channel
  if(mesh.geometry?.attributes?.[name]?.itemSize!==2)throw TypeError('Missing vec2 '+name+' on '+mesh.name)
 }
 if(p.projection==='uv')requireUv(0)
 for(const key of Object.keys(channels))if(mat[key])requireUv(mat[key].channel)
}
const vertexHook='#include <uv_vertex>',hook='#include <clearcoat_normal_fragment_begin>'
const library=`
 uniform bool sh4Physical;
 uniform sampler2D sh4Field;
 uniform vec3 sh4Controls;
 uniform vec2 sh4Meters;
 vec4 sh4Tile(vec2 uv){
  vec4 a=texture2D(sh4Field,uv);
  vec4 b=texture2D(sh4Field,uv*2.673+vec2(.369,.473));
  return (a-.5)*.91+(b-.5)*.43;
 }
`
function surfaceCode(p){
 const wood=p.kind==='wood',oxide=p.kind==='oxide',earth=p.kind==='earth'
 const project=p.projection==='uv'?`
  vec2 c=sh4UV.${p.swapUV?'yx':'xy'}*sh4Meters.y/sh4Meters.x;
  ${wood?'c.y*=2.38;':''}
  vec4 f=sh4Tile(c);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 t=cross(dy,nonPerturbedNormal),b=cross(nonPerturbedNormal,dx);
  vec3 du=t*dFdx(c.x)+b*dFdy(c.x),dv=t*dFdx(c.y)+b*dFdy(c.y);
  vec3 g=du*inversesqrt(max(1.e-18,dot(du,du)))*f.r+dv*inversesqrt(max(1.e-18,dot(dv,dv)))*f.g;
 `:p.projection==='xz'?`
  vec4 f=sh4Tile(pos.xz);
  vec3 g=mat3(viewMatrix)*vec3(f.r,0.,f.g);
 `:`
  // Tilt the strata together on all three faces. The transpose rotates the
  // gradients back, so a vein has the same orientation across a corner.
  mat3 rot=mat3(.96,-.28,0.,.28,.96,0.,0.,0.,1.);
  vec3 q=rot*pos;
  vec3 w=abs(rot*wn);w*=w;w*=w;w/=max(.0001,dot(w,vec3(1.)));
  vec4 i=sh4Tile(q.zy+vec2(.63,.12)),j=sh4Tile(q.xz+vec2(.11,.57)),k=sh4Tile(q.xy);
  vec4 f=i*w.x+j*w.y+k*w.z;
  vec3 slope=vec3(0.,i.g,i.r)*w.x+vec3(j.r,0.,j.g)*w.y+vec3(k.r,k.g,0.)*w.z;
  vec3 g=mat3(viewMatrix)*(slope*rot);
 `
 return `
 if(sh4Physical){
  vec3 pos=(cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz)/sh4Meters.x;
  vec3 wn=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
  ${project}
  float coverage=${p.protectGloss?'smoothstep(.19,.34,roughnessFactor)':'1.'};
  // Long rain tracks follow gravity, independently of local grain orientation.
  // The broad scale breaks up repeats and follows adjacent beams and blocks.
  vec2 flow=vec2(.83*pos.x+.49*pos.z,pos.y*.32+pos.z*.16-pos.x*.11);
  vec4 weather=texture2D(sh4Field,flow*vec2(.58,.52)+vec2(.139,.26))-.5;
  float pores=clamp(.5+f.a+.47*weather.a,0.,1.);
  float wet=sh4Controls.z*(1.-smoothstep(.20,.80,pores))*(.43+.57*max(wn.y,0.));
  float pigment=clamp((f.b+.52*weather.b)*sh4Controls.x,-.63,.64);
  vec3 tint=${wood?'vec3(.50,1.04,1.58)':earth?'vec3(1.14,.92,.69)':oxide?'vec3(.36,1.17,1.25)':'vec3(1.21,1.,.75)'};
  vec3 dye=max(vec3(.19),vec3(1.+pigment)+(tint-1.)*f.a*sh4Controls.x);
  ${wood?`
   // Worn varnish reveals a lighter, less saturated fibre underneath.
   float worn=smoothstep(.61,.87,pores+.25*f.b+.28*weather.b);
   dye+=vec3(.31,.72,.78)*(worn*sh4Controls.x);
  `:earth||oxide?'':`
   // Iron-bearing runoff stains the sides, the exposed top stays cooler.
   float stain=smoothstep(.50,.89,pores+.42*weather.a)*(1.-max(wn.y,0.));
   dye*=vec3(1.)+vec3(.098,-.087,-.234)*(stain*sh4Controls.x);
  `}
  diffuseColor.rgb*=mix(vec3(1.),dye*(1.-wet*.24*(1.-metalnessFactor)),coverage);
  float r=roughnessFactor+(.27*f.a-.16*pigment)*sh4Controls.x;
  r=mix(r,min(r,.25),wet*.72);
  roughnessFactor=mix(roughnessFactor,clamp(r,.115,1.),coverage);
  ${oxide?'metalnessFactor*=1.-.72*coverage*smoothstep(.57,.89,pores);':''}
  g-=normal*dot(g,normal);
  normal=normalize(normal+coverage*g*sh4Controls.y*(1.-wet*.47));
 }`
}
export function makeMaterials(scene,options={}){
 if(!scene?.isScene)throw TypeError('Expected THREE.Scene')
 const src=options.surfaces??new Map()
 if(!(src instanceof Map))throw TypeError('surfaces must be Map<Material, profile>')
 const profiles=new Map(),textures=new Map(),links=new Map(),enable={value:true}
 const stats={enabled:true,materials:0,profiles:{},textures:0,bytes:0}
 for(const [mat,p] of src)profiles.set(mat,validateSurface(mat,p))
 if(profiles.size)scene.traverse(mesh=>{
  if(mesh.isMesh)for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(profiles.has(m))geometryUV(mesh,m,profiles.get(m))
  }
 })
 let closed=false
 function install(m){
  if(closed)throw Error('Surface layer is disposed')
  const p=profiles.get(m)
  if(!p||links.has(m))return
  const kind=p.kind==='oxide'?'rock':p.kind
  if(!textures.has(kind)){
   const tex=makeField(kind)
   textures.set(kind,tex);stats.textures++;stats.bytes+=tex.image.data.byteLength
  }
  const tex=textures.get(kind),before=m.onBeforeCompile,priorKey=m.customProgramCacheKey
  const key=priorKey.call(m)+'|sh-surface4:'+p.kind+':'+p.projection+':'+(+p.swapUV)+':'+(+p.protectGloss)
  const uniforms={sh4Physical:enable,sh4Field:{value:tex},
   sh4Controls:{value:new T.Vector3(p.detail,p.normalStrength,p.wetness)},
   sh4Meters:{value:new T.Vector2(p.tileMeters,p.uvMeters)}}
  const code=surfaceCode(p),declaration='varying vec2 sh4UV;\n'
  function compile(s,r){
   before.call(this,s,r)
   if(!s.fragmentShader.includes(hook))throw Error('Surface fragment hook missing')
   if(p.projection==='uv'){
    if(!s.vertexShader.includes(vertexHook))throw Error('Surface UV hook missing')
    s.vertexShader=declaration+s.vertexShader.replace(vertexHook,vertexHook+'\nsh4UV=uv;')
    s.fragmentShader=declaration+s.fragmentShader
   }
   s.fragmentShader=library+s.fragmentShader.replace(hook,code+'\n'+hook)
   Object.assign(s.uniforms,uniforms)
  }
  links.set(m,{compile,before,priorKey})
  m.onBeforeCompile=compile;m.customProgramCacheKey=()=>key;m.needsUpdate=true
  stats.materials++;stats.profiles[p.kind]=(stats.profiles[p.kind]??0)+1
 }
 function setEnabled(on){
  if(closed)throw Error('Surface layer is disposed')
  if(typeof on!=='boolean')throw TypeError('Surface state must be boolean')
  enable.value=stats.enabled=on
 }
 function dispose(){
  if(closed)return
  setEnabled(false);closed=true
  for(const [m,{compile,before,priorKey}] of links){
   if(m.onBeforeCompile===compile){m.onBeforeCompile=before;m.customProgramCacheKey=priorKey;m.needsUpdate=true}
  }
  for(const t of textures.values())t.dispose()
  links.clear();textures.clear();profiles.clear()
 }
 return {install,setEnabled,dispose,stats}
}
