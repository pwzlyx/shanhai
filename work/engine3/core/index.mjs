// The same engine shell owns the two pipelines, materials and render targets.
// Native A passthrough remains the SDK default contract. The showcase's A
// preset instead selects the full previous renderer (enhanced=false).
import {createEngine as compose,defaults as base} from '../../engine2/core/index.mjs'
import {makeFilm} from '../../engine2/core/film.mjs'
import {makeAtmosphere} from '../../engine1/atmosphere.mjs'
import {makeMotion} from '../../engine2/motion/index.mjs'
import {makeOptics} from './optics.mjs'
import {makeContact} from './contact.mjs'
import {makeLeaves} from './leaves.mjs'
import {filter} from './history.mjs'
import {makeMist} from './mist.mjs'
export {makeScaler,fitPixels} from '../../engine2/perf/index.mjs'
export const defaults=Object.freeze({...base,enhanced:true,contact:true,foliage:true,optics:true,reconstruct:true,mist:true})

function connect({renderer,scene,dir,hdr,cfg,solar,density,options,meter}){
 const pass=meter.pass
 const contact=makeContact(renderer,scene,dir),leaves=makeLeaves(options.leaves??[])
 const oldAir=makeAtmosphere(renderer,hdr,solar,dir,density),newAir=makeMist(renderer,hdr,solar,dir,density)
 const air={
  render(...args){return (cfg.enhanced&&cfg.mist?newAir:oldAir).render(...args)},
  dispose(){oldAir.dispose();newAir.dispose()}
 }
 const motion=makeMotion(renderer,hdr,{filter,pass,enabled:()=>cfg.enhanced&&cfg.reconstruct})
 const optics=makeOptics(renderer,hdr,pass),original=makeFilm(renderer,hdr,pass)
 const film={
  render(...args){return (cfg.enhanced&&cfg.optics?optics:original).render(...args)},
  reset(){original.reset();optics.reset()},
  dispose(){original.dispose();optics.dispose()}
 }
 function prepare(on){
  const use=on&&cfg.enhanced
  leaves.set(use&&cfg.foliage)
  if(use&&cfg.sun&&cfg.contact&&contact.stats.tracked)pass('近距动影',()=>contact.render(true))
  else contact.render(false)
 }
 return {prepare,air,motion,film,track:contact.track,layers:[contact,leaves],
  stats:{contact:contact.stats,leaves:leaves.stats},dispose:contact.dispose}
}
export function createEngine(renderer,scene,options={}){
 return compose(renderer,scene,options,{defaults,connect,separateTimers:true})
}
