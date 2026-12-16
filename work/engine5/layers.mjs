// Content is owned by the host. All switches go through one transition so
// toggling several features cannot accidentally retain a stale history.
import {createEngine,defaults as renderDefaults} from '../engine4/core/index.mjs'
import {makeMirrorBudget} from './budget/index.mjs'
export {makeScaler,fitPixels} from '../engine4/core/index.mjs'

export const features=Object.freeze({terrain:true,botany:true,skin:true,hair:true,economy:true,detail:false})
const keys=Object.keys(features)
export const defaults=Object.freeze({...renderDefaults,...features})
export function integrate(renderer,scene,options,install,poseCamera){
 const roots=[...(options.staticRoots??scene.children)]
 const settings={...features}
 const layers=install(scene,{...options,renderer,staticRoots:roots},settings)
 let engine,mirror,ended=false
 function teardown(){
  if(ended)return
  ended=true
  mirror?.dispose()
  engine?.dispose()
  for(const layer of Object.values(layers).reverse())layer.dispose()
 }
 try{
  engine=createEngine(renderer,scene,{...options,staticRoots:roots})
  mirror=makeMirrorBudget(scene,{...options,renderer,staticRoots:roots})
 }catch(e){teardown();throw e}
 const modules=Object.entries(layers)
 const stats=engine.stats
 for(const [id,module] of modules)stats[id]=module.stats
 stats.mirror=mirror.stats
 const config={...engine.config,...settings}
 function set({version,...patch}){
  if(version!==undefined&&!['A','B'].includes(version))throw RangeError('Expected A or B')
  const next=version?{...features}:{...settings}
  for(const key of keys){
   if(Object.hasOwn(patch,key)){
    if(typeof patch[key]!=='boolean')throw TypeError('Invalid switch '+key)
    next[key]=patch[key];delete patch[key]
   }
   if(version==='A')next[key]=false
  }
  // Both sides use the complete E4 renderer. A leaves every E5 layer off.
  engine.set({...patch,version:'B'})
  if(keys.some(k=>settings[k]!==next[k]))engine.reset()
  Object.assign(settings,next)
  Object.assign(config,engine.config,settings,{version:version??config.version})
 }
 // The hosted game supplies prepare + mirror + render. The second world
 // calls draw. Start accounting before the new layers submit any work.
 let view=null,frameTime=0
 const begin=engine.meter.begin
 engine.meter.begin=()=>{
  begin()
  if(!view)return
  for(const [id,module] of modules){
   // Skin owns the full mesh. Apply its optional index reduction last.
   module.update(id==='detail'?settings.skin&&settings.detail:settings[id],view,frameTime)
  }
  mirror.update(view,settings.economy)
 }
 function submit(camera,frame,fn){
  if(ended)throw Error('Renderer was disposed')
  if(view)throw Error('Renderer is already preparing a view')
  poseCamera?.(camera)
  view=camera;frameTime=frame?.dt??0
  try{return fn(camera,frame)}
  catch(e){engine.meter.end();throw e}
  finally{view=null}
 }
 function resetLOD(){
  engine.resetLOD()
  for(const [,module] of modules)module.resetLOD?.()
  engine.reset()
 }
 return {...engine,config,set,resetLOD,prepare:(cam,frame)=>submit(cam,frame,engine.prepare),
  draw:(cam,frame)=>submit(cam,frame,engine.draw),dispose:teardown}
}
