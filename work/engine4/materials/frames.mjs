// Isolate the material layer from changes in other Engine IV systems. Keep
// the unmodified Engine III lighting, film, geometry and camera on both sides.
import {makeStage as host} from '../../engine2/stage.mjs'
import {createEngine,defaults} from '../../engine3/core/index.mjs'
import {makeMaterials} from './index.mjs'
import {identify} from './host.mjs'
import {strict as assert} from 'node:assert'
export {atGate} from '../../engine2/stage.mjs'
export function makeStage(renderer){
 function engineFactory(renderer,scene,options){
  const leaves=new Set()
  scene.traverse(o=>{
   const m=o.material
   if(o.isMesh&&(m?.name==='山门 · 叶'||(m?.isMeshLambertMaterial&&m.alphaTest>0&&m.vertexColors)))leaves.add(m)
  })
  const surfaces=identify(scene,options)
  const surface=makeMaterials(scene,{surfaces})
  for(const mat of surfaces.keys())surface.install(mat)
  assert.equal(surface.stats.materials,options.sky?7:5)
  const engine=createEngine(renderer,scene,{...options,leaves})
  engine.surface=surface
  return engine
 }
 const api=host(renderer,{engineFactory,metrics:false})
 api.draw=({view,version})=>{
  api.select(view);api.size(1280,720,true)
  api.engine.surface.setEnabled(version==='B')
  api.engine.set({...defaults,version:'B',auto:false})
  api.frame(0,view==='path'?.65:0)
 }
 return api
}
