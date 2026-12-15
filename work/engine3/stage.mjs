// The only game-specific dispatch in the demo. The SDK does not inspect
// asset names. The host identifies the leaf material and alpha-cut foliage.
import {makeStage as host} from '../engine2/stage.mjs'
import {createEngine,defaults} from './core/index.mjs'
export {atGate,shots} from '../engine2/stage.mjs'
function compare(renderer,scene,options){
 const leaves=new Set()
 scene.traverse(o=>{
  const m=o.material
  if(o.isMesh&&(m?.name==='山门 · 叶'||(m?.isMeshLambertMaterial&&m.alphaTest>0&&m.vertexColors)))leaves.add(m)
 })
 const engine=createEngine(renderer,scene,{...options,leaves})
 const configure=engine.set
 engine.set=({version,...rest})=>{
  if(version!==undefined){
   if(version!=='A'&&version!=='B')throw RangeError('Select A or B')
   configure({...rest,version:'B',enhanced:version==='B'})
  }else configure(rest)
 }
 return engine
}
export function makeStage(renderer,{metrics=true}={}){
 const api=host(renderer,{metrics,engineFactory:compare})
 api.draw=({view='gate',version='B',width=1280,height=720,samples=1,debug='',fast=false,switches={},fresh=true}={})=>{
  if(fresh||api.name!==view)api.select(view)
  api.size(width,height,!fast)
  api.engine.set({...defaults,version,debug,...switches})
  for(let i=0;i<(debug||!api.engine.config.taa?1:samples);i++)api.frame(0,!i&&view==='path'?.65:0)
 }
 return api
}
