import {makeAtlas} from './atlas.mjs'
import {refinePortrait} from './shape.mjs'
import {common,face,eyes,eyeReflection,cloth} from './shaders.mjs'

const hook='#include <clearcoat_normal_fragment_begin>'
function patch(source,marker,code){
 if(!source.includes(marker))throw Error('Hunter surface requires '+marker)
 return source.replace(marker,code+'\n'+marker)
}

export function makeSkin(hero,scene){
 if(!scene?.isScene||!hero?.root?.isObject3D)throw TypeError('Expected a scene and a hunter subtree')
 const find=name=>{
  const mesh=hero.root.getObjectByName(name)
  if(!mesh?.isMesh||!mesh.material.isMeshStandardMaterial)throw TypeError('Missing hunter mesh '+name)
  return mesh
 }
 const body=find('练功服 · 贴身蒙皮'),portrait=find('面部 · 暖肤'),eye=find('眼 · 棕黑')
 const initial=portrait.geometry,baseEye=eye.geometry
 const shaped=refinePortrait(initial),cornea=refinePortrait(baseEye,true)
 const atlas=makeAtlas()
 const enabled={value:false},bindings=[],stats={enabled:false,materials:3,textures:1,bytes:atlas.image.data.byteLength,
  originalTriangles:(initial.index.count+baseEye.index.count)/3,
  refinedTriangles:(shaped.geo.index.count+cornea.geo.index.count)/3}
 let closed=false
 function attach(mesh,type,code){
  const m=mesh.material,prior=m.onBeforeCompile,oldKey=m.customProgramCacheKey
  const key=oldKey.call(m)+'|sh-hunter-skin-1:'+type
  const after=function(s,renderer){
   prior.call(this,s,renderer)
   s.uniforms.sh5Enabled=enabled
   if(type!=='eye')s.uniforms.sh5Atlas={value:atlas}
   if(type!=='body'){
    const vary='varying vec3 sh5Point;\n'+(type==='eye'?'varying vec3 sh5Axis,sh5Side;\n':'varying float sh5Zone;\n')
    const vertex=type==='eye'?'sh5Axis=normalMatrix[2];sh5Side=normalMatrix[0];':'sh5Zone=0.;\n'+shaped.partCode
    s.vertexShader=vary+patch(s.vertexShader,'#include <begin_vertex>','sh5Point=position*1000.;\n'+vertex)
    s.fragmentShader=vary+s.fragmentShader
   }
   s.fragmentShader=common+patch(s.fragmentShader,hook,code)
   if(type==='eye')s.fragmentShader=patch(s.fragmentShader,'#include <opaque_fragment>',eyeReflection)
  }
  m.onBeforeCompile=after;m.customProgramCacheKey=()=>key;m.needsUpdate=true
  bindings.push(()=>{if(m.onBeforeCompile===after){m.onBeforeCompile=prior;m.customProgramCacheKey=oldKey;m.needsUpdate=true}})
 }
 attach(body,'body',cloth);attach(portrait,'face',face);attach(eye,'eye',eyes)
 function update(on,camera,dt){
  if(closed)throw Error('Hunter skin disposed')
  if(typeof on!=='boolean')throw TypeError('Expected boolean')
  if(enabled.value===on)return
  enabled.value=stats.enabled=on
  portrait.geometry=on?shaped.geo:initial
  eye.geometry=on?cornea.geo:baseEye
 }
 function dispose(){
  if(closed)return
  update(false);closed=true
  for(const restore of bindings)restore()
  atlas.dispose();shaped.geo.dispose();cornea.geo.dispose()
 }
 return {update,dispose,stats}
}
