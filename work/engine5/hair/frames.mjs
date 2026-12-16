// Validation with real V10 pose, E4 contact shadows and local sky probe.
// Keep the skin as shipped with E4, to measure only the hair change.
import * as T from 'three'
import {makeStage as host} from '../../engine2/stage.mjs'
import {createEngine} from '../../engine4/core/index.mjs'
import {planGeometry} from '../../engine4/geometry/host.mjs'
import {identify} from '../../engine4/materials/host.mjs'
import {makeHair} from './index.mjs'

export const atGate=()=>false
const shots={
 portrait:[.38,.024,.746,-.022,.02,32],
 knot:[-.31,.18,-.54,.042,-.03,32],
 hairline:[.19,.06,.45,.06,.03,30]
}
export function makeStage(renderer){
 let on,lens
 const stage=host(renderer,{metrics:false,engineFactory:(r,scene,options)=>{
  const layer=makeHair(null,scene)
  const engine=createEngine(r,scene,{...options,identify,layout:planGeometry(scene,options)})
  const head=scene.getObjectByName('束发 · 练功者'),prepare=engine.prepare
  engine.prepare=(camera,frame)=>{
   if(lens!=='path'){
    const [x,y,z,t,f,fov]=shots[lens]
    camera.position.copy(head.localToWorld(new T.Vector3(x,y,z)))
    camera.lookAt(head.localToWorld(new T.Vector3(0,t,f)))
    camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   }
   layer.update(on,camera,0)
   prepare(camera,frame)
  }
  return engine
 }})
 function draw({view,version,samples=1}){
  lens=view;on=version==='B'
  stage.select('path')
  if(lens!=='path')stage.game.select('figure')
  stage.size(1280,720)
  stage.engine.set({version:'B',auto:false})
  for(let i=0;i<samples;i++)stage.frame(0,!i&&lens==='path'?.65:0)
 }
 return {draw,get engine(){return stage.engine},get camera(){return stage.camera},get stats(){return stage.stats}}
}
