// One portable scene graph backend. No game, controls or map names in the SDK.
import {createEngine as compose,defaults as base} from '../../engine2/core/index.mjs'
import {makeOptics as makeOldFilm} from '../../engine3/core/optics.mjs'
import {makeLeaves} from '../../engine3/core/leaves.mjs'
import {makeMist} from '../../engine3/core/mist.mjs'
import {makeContact} from '../light/contact.mjs'
import {makeLighting} from '../light/index.mjs'
import {makeGeometry} from '../geometry/index.mjs'
import {makeMaterials} from '../materials/index.mjs'
import {makeOptics,makeMotion} from '../perf/index.mjs'
import {makeMeter} from '../meter/index.mjs'
export {validateSurface,surfaceChannels} from '../materials/index.mjs'
export {makeScaler,fitPixels} from '../../engine2/perf/index.mjs'

export const defaults=Object.freeze({...base,contact:true,foliage:true,liveLight:true,geometry:true,
 physical:true,fastFilm:true,fastHistory:true})
export const previous=Object.freeze({liveLight:false,geometry:false,physical:false,fastFilm:false,fastHistory:false})

export function createEngine(renderer,scene,config={}){
 if(!scene?.isScene||!renderer?.isWebGLRenderer)throw TypeError('Expected WebGLRenderer and Scene')
 const options={...config,staticRoots:[...(config.staticRoots??scene.children)]}
 const sun=options.sun??scene.children.find(o=>o.isDirectionalLight)
 if(!sun?.isDirectionalLight)throw TypeError('Supply a primary directional light')
 const buildMs={},measure=(key,fn)=>{
  const t=performance.now(),out=fn()
  buildMs[key]=performance.now()-t
  return out
 }
 const geometry=measure('geometry',()=>makeGeometry(scene,options))
 let pbr
 try{
  if(options.identify)options.surfaces=options.identify(scene,options)
  pbr=measure('materials',()=>makeMaterials(scene,options))
 }catch(error){geometry.dispose();throw error}
 let light
 const plugin={defaults,makeMeter,
  makeLighting(args){
   light=measure('lighting',()=>makeLighting(args))
   return light
  },
  connect({renderer,scene,dir,hdr,cfg,solar,density,options,meter}){
   const pass=meter.pass
   const contact=makeContact(renderer,scene,dir),leaves=makeLeaves(options.leaves??[])
   const air=makeMist(renderer,hdr,solar,dir,density)
   const motion=makeMotion(renderer,hdr,{pass,enabled:()=>cfg.fastHistory})
   const fast=makeOptics(renderer,hdr,pass),original=makeOldFilm(renderer,hdr,pass)
   const film={
    render(...args){return (cfg.fastFilm?fast:original).render(...args)},
    reset(){original.reset();fast.reset()},
    dispose(){original.dispose();fast.dispose()}
   }
   function beforeView(camera,height,on){
    geometry.update(camera,height,on&&cfg.geometry)
    pbr.setEnabled(on&&cfg.physical)
    options.syncSun?.(dir)
   }
   function prepare(on){
    leaves.set(on&&cfg.foliage)
    if(on&&cfg.sun&&cfg.contact&&contact.stats.tracked)pass('近距动影',()=>contact.render(true))
    else contact.render(false)
   }
   return {beforeView,prepare,air,motion,film,track:contact.track,first:[pbr],layers:[solarAdapter(options),contact,leaves],
    stats:{contact:contact.stats,leaves:leaves.stats,materials:pbr.stats,lighting:light.stats,geometry:geometry.stats,buildMs},
    dispose(){contact.dispose();pbr.dispose();geometry.dispose()}}
  }
 }
 try{
  const engine=measure('backend',()=>compose(renderer,scene,options,plugin))
  return Object.assign(engine,{sun,resetLOD:geometry.resetLOD,invalidate(){light.invalidate();engine.reset()}})
 }catch(error){light?.dispose();geometry.dispose();pbr.dispose();throw error}
}
function solarAdapter(options){
 return {install(m){options.attachSun?.(m)}}
}
