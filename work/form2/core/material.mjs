import * as T from 'three'
import {relief} from './relief.mjs'

// Pigment is an sRGB swatch. The generator supplies linear albedo, tangent
// normals and packed roughness (G) / bare-metal fraction (B) for each stock.
const stocks={
 hide: {color:0x79442a,normal:1.05,absorb:.285,flatten:.33,film:.19,wetFilm:.64,gloss:.37},
 metal:{color:0xcca36c,normal:.91,absorb:.035,flatten:.16,film:0,wetFilm:.45,gloss:.24},
 twill:{color:0x48636a,normal:.91,absorb:.36,flatten:.25,film:0,wetFilm:.18,gloss:.51,sheen:.34,fuzz:.68},
 wool: {color:0x69412e,normal:1.08,absorb:.44,flatten:.19,film:0,wetFilm:.12,gloss:.62,sheen:.56,fuzz:.87}
}
const keys=new Set(['stock','color','scale','roughness','wear','wet'])

export function validateMaterial(spec){
 if(!spec||typeof spec!=='object'||Array.isArray(spec))throw TypeError('material: expected an object')
 for(const k of Object.keys(spec))if(!keys.has(k))throw TypeError('material: unknown field '+k)
 const {stock}=spec
 if(typeof stock!=='string'||!Object.hasOwn(stocks,stock))
  throw TypeError('material.stock: expected hide, metal, twill or wool')
 const {color=stocks[stock].color,scale=1,roughness=1,wear=0,wet=0}=spec
 if(!Number.isInteger(color)||color<0||color>0xffffff)throw RangeError('material.color: expected 0xRRGGBB')
 if(!Number.isFinite(scale)||scale<=0)throw RangeError('material.scale: expected positive repeats')
 for(const [k,x,limit] of [['roughness',roughness,2],['wear',wear,1],['wet',wet,1]]){
  if(!Number.isFinite(x)||x<0||x>limit)throw RangeError('material.'+k+': expected 0..'+limit)
 }
 return {stock,color,scale,roughness,wear,wet}
}

// Do not multiply dye by vColor. R is cavity visibility, G is local stretch
// and B is exposure. WebGL's unset generic attribute is black on a bare VAO.
const masks=`
 vec3 shMask=vec3(1.,0.,1.);
 #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
  if(vColor.r>0.) shMask=clamp(vColor.rgb,0.,1.);
 #endif
 float shWet=shFinish.y*(.44+.56*shMask.b);
 float shStretch=shMask.g;
 float shWear=clamp(shFinish.x*shMask.b*(1.+.27*shStretch),0.,1.);
`
const finish=`
 // The metal map already contains patina. Only abrasion on exposed ridges
 // can remove it. Restore conductor colour, reflectance and polish together.
 #ifdef USE_METALNESSMAP
  float shOxide=1.-metalnessFactor;
  float shBare=smoothstep(.04,.98,shWear*(1.22-.31*shOxide));
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.928,.912,.867),shBare);
  metalnessFactor=mix(metalnessFactor,metalness,shBare);
  roughnessFactor=mix(roughnessFactor,.23*roughness,shBare);
  roughnessFactor*=1.-.245*shWet;
  float shSmooth=.37*shBare;
 #else
  // Dye wears first at raised fibres and leather grain. Keep recesses deep.
  float shRidge=.34+.66*smoothstep(.51,.914,sampledDiffuseColor.r);
  float shScuff=shWear*shRidge;
  #ifdef USE_SHEEN
   vec3 shFibre=mix(diffuseColor.rgb,vec3(.52,.421,.274),.347);
   diffuseColor.rgb=mix(diffuseColor.rgb,shFibre,shScuff);
   roughnessFactor*=1.+.118*shScuff-.249*shWet-.071*shStretch;
   float shSmooth=.173*shStretch-.09*shScuff;
  #else
   vec3 shLeather=diffuseColor.rgb*1.141+vec3(.104,.052,.018);
   diffuseColor.rgb=mix(diffuseColor.rgb,shLeather,shScuff);
   roughnessFactor*=1.-.245*shScuff-.376*shWet-.092*shStretch;
   float shSmooth=.342*shScuff+.129*shStretch;
  #endif
 #endif
 diffuseColor.rgb=clamp(diffuseColor.rgb*(1.-shFinish.z*shWet),0.,1.);
 roughnessFactor=clamp(roughnessFactor*shFinish.w,.063,1.);
`
const layers=`
 #ifdef USE_SHEEN
  material.sheenColor*=1.+.183*shWear-.48*shWet-.176*shStretch;
 #endif
 #ifdef USE_CLEARCOAT
  material.clearcoat*=mix(1.-.42*shWear,.44+.56*shMask.b,shWet);
 #endif
`

// Clone sampler transforms only. All swatches refer to the same immutable
// pixel sources, and metalness/roughness keep one packed ORM sampler view.
function views(pack,scale){
 const out={}
 for(const k of ['map','normalMap','roughnessMap']){
  const t=out[k]=pack[k].clone()
  if(scale!==undefined)t.repeat.setScalar(scale)
 }
 if(pack.metalnessMap)out.metalnessMap=out.roughnessMap
 return out
}
class StockMaterial extends T.MeshPhysicalMaterial {
 constructor(){
  super()
  this.defaultAttributeValues={color:[1,0,1],uv:[0,0]}
  this.vertexColors=true
  this.side=T.DoubleSide
 }
 customProgramCacheKey(){return 'form2-stock-'+this.userData.stock}
 onBeforeCompile(shader){
  const {stock,wear,wet,roughness}=this.userData.spec
  shader.uniforms.shFinish={value:new T.Vector4(wear,wet,stocks[stock].absorb,Math.max(1,roughness))}
  let src='uniform vec4 shFinish;\n'+shader.fragmentShader
  function patch(id,body,keep=true){
   const marker='#include <'+id+'>'
   if(!src.includes(marker))throw Error('material: missing shader chunk '+id)
   src=src.replace(marker,(keep?marker+'\n':'')+body)
  }
  patch('color_fragment',masks,false)
  patch('metalnessmap_fragment',finish)
  patch('normal_fragment_maps','normal=normalize(mix(nonPerturbedNormal,normal,1.-shSmooth));')
  patch('lights_physical_fragment',layers)
  patch('aomap_fragment',`
   reflectedLight.indirectDiffuse*=shMask.r;
   reflectedLight.indirectSpecular*=mix(1.,shMask.r,.76);`)
  shader.fragmentShader=src
 }
 copy(src){
  super.copy(src)
  Object.assign(this,views(src))
  return this
 }
 dispose(){
  for(const t of [this.map,this.normalMap,this.roughnessMap])t?.dispose()
  super.dispose()
 }
}

export function material(spec){
 const settings=validateMaterial(spec)
 const {stock,color,scale,roughness,wet}=settings
 const p=stocks[stock],m=new StockMaterial()
 m.name=stock
 m.userData={stock,spec:settings}
 Object.assign(m,views(relief(stock),scale))
 m.color.setHex(color)
 m.roughness=Math.min(1,roughness)
 m.metalness=stock==='metal'?1:0
 m.normalScale.setScalar(p.normal*(1-p.flatten*wet))
 m.clearcoat=p.film+(p.wetFilm-p.film)*wet
 m.clearcoatRoughness=p.gloss*(1-.51*wet)
 if(p.sheen){
  m.sheen=p.sheen
  m.sheenColor.copy(m.color).lerp(new T.Color(0xd9cbb3),.34)
  m.sheenRoughness=p.fuzz*(1-.178*wet)
 }
 return m
}
