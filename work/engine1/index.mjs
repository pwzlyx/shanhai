import * as T from 'three'
import {morning} from '../v10/Shanhai-X-src/daylight.js'
import {makeSunCache} from './sun.mjs'
import {makeIrradiance} from './irradiance/index.mjs'
import {makeSpecular} from './specular/index.mjs'
import {makeIndirect} from './indirect/index.mjs'
import {makeTemporal} from './temporal/index.mjs'
import {makeAtmosphere} from './atmosphere.mjs'
import {makeOutput} from './output.mjs'

export const defaults=Object.freeze({sun:true,gi:true,ibl:true,ao:true,air:true,taa:true,ev:0,version:'B',debug:''})
export function makeBackend(){
 const config={...defaults},stats={}
 let solar,gi,ibl,staticRoots,clear=()=>{}
 function prepareStatic(scene){
  // Retain only a read-only list. Creating Three objects here would consume
  // random UUIDs before the original FX layer has seeded its haze sprites.
  staticRoots=scene.children.slice()
 }
 function bake(scene){
  const captured=Object.create(scene)
  captured.children=staticRoots
  solar=makeSunCache(captured,morning);gi=makeIrradiance(captured);ibl=makeSpecular(captured,morning)
  Object.assign(stats,{sun:solar.stats,irradiance:gi.stats,specular:ibl.stats})
 }
 function connect({renderer,scene,reference}){
  bake(scene)
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
  const source=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthTexture:depth})
  stats.hdr=hdr
  const ao=makeIndirect(renderer,hdr),air=makeAtmosphere(renderer,hdr,solar,morning)
  const temporal=makeTemporal(renderer,hdr),display=makeOutput(renderer,hdr)
  const size=new T.Vector2(),fog=scene.fog.density
  let high=true,index=0,moving=false,accumulating=false
  const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
  const hemi=scene.children.find(o=>o.isHemisphereLight),fill=scene.children.find(o=>o.isDirectionalLight&&!o.castShadow)
  const original=[sun.intensity,hemi.intensity,fill.intensity]
  // A must run the unmodified material programs, not just zero-intensity
  // variants of B. Three caches both binaries for instant subsequent swaps.
  const programs=new Map()
  let installed=true
  scene.traverse(node=>{
   const m=node.material
   for(const mat of Array.isArray(m)?m:[m]){
    if(!mat||programs.has(mat))continue
    const before=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey()
    gi.install(mat);ibl.install(mat);solar.install(mat)
    const after=mat.onBeforeCompile,newKey=mat.customProgramCacheKey()
    if(before===after)continue
    // r180 keeps programs per key, but the last compiled uniform table per
    // material. B -> A -> cached B would otherwise lose the atlas bindings:
    // an unbound sampler then reads another texture (often a normal map).
    // Preserve custom uniforms on both variants. The linked program uploads
    // only active slots. Neither the original GLSL nor its key changes.
    const shared=new Map()
    function variant(compile,key){
     return [function(s,r){
      const base=new Set(Object.keys(s.uniforms))
      compile.call(this,s,r)
      for(const [k,v] of Object.entries(s.uniforms))if(!base.has(k))shared.set(k,v)
      for(const [k,v] of shared)if(!(k in s.uniforms))s.uniforms[k]=v
     },()=>key]
    }
    const pair=[variant(before,oldKey),variant(after,newKey)]
    programs.set(mat,pair)
    mat.onBeforeCompile=pair[1][0];mat.customProgramCacheKey=pair[1][1]
   }
  })
  // A replay can clear history while retaining the phase of the sample.
  function reset(phase=0){temporal.reset();index=phase&7;stats.samples=0}
  clear=reset
  function resize(detail){
   high=detail;reference.resize(detail);renderer.getDrawingBufferSize(size)
   source.setSize(size.x,size.y);reset()
  }
  function prepare(camera,{dt}){
   const on=config.version==='B',shadow=on&&config.sun
   if(on!==installed){
    for(const [m,pair] of programs){
     const [callback,key]=pair[+on]
     m.onBeforeCompile=callback;m.customProgramCacheKey=key;m.needsUpdate=true
    }
    installed=on
   }
   if(on)solar.prepare(renderer,shadow||config.debug==='sun',on)
   gi.setEnabled(on&&config.gi);ibl.setEnabled(on&&config.ibl)
   scene.fog.density=on&&config.air?0:fog
   sun.intensity=on?5.0:original[0]
   hemi.intensity=on?1.6:original[1]
   fill.intensity=on?.48:original[2]
   moving=dt>0
   accumulating=on&&config.taa&&!config.debug
  }
  function render(scene,camera,time,focus,cinema,hit){
   if(config.version==='A'){reference.render(scene,camera,time,focus,cinema,hit);return}
   const w=size.x,h=size.y,debug=config.debug
   // Keep the reflected and gameplay views unjittered. Only the colour
   // render sees subpixel offsets. Restore matrices even on a failed draw.
   if(accumulating)temporal.jitter(camera,w,h,index)
   try{
    renderer.setRenderTarget(source);renderer.render(scene,camera)
    let rgb=source.texture
    if((config.ao||debug==='ao')&&debug!=='sun')rgb=ao.render(rgb,depth,camera,w,h,high,debug==='ao')
    if((config.air||debug==='sun')&&debug!=='ao')rgb=air.render(rgb,depth,camera,w,h,high,accumulating?index:0,debug==='sun')
    if(accumulating){
     rgb=temporal.resolve(rgb,depth,camera,w,h,moving)
     index=(index+1)%8;stats.samples=Math.min(8,stats.samples+1)
    }else stats.samples=1
    display.render(rgb,w,h,config.ev,!!debug)
   }finally{renderer.setRenderTarget(null);if(accumulating)camera.updateProjectionMatrix()}
  }
  function dispose(){
   ao.dispose();air.dispose();temporal.dispose();display.dispose();source.dispose();solar.dispose();gi.dispose();ibl.dispose?.()
  }
  return {prepare,resize,reset,render,dispose}
 }
 function set(params){
  for(const [key,v] of Object.entries(params))if(key in defaults&&config[key]!==v){config[key]=v;clear()}
 }
 return {prepareStatic,connect,config,stats,set,reset:phase=>clear(phase)}
}
