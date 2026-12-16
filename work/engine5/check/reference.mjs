// The renderer and scene are imported only from the released 04 host.
// For the two new viewpoints, replace the eye and target immediately
// before 04 prepares the frame. Do not load any of 05's asset layers.
import * as T from 'three'
import {makeStage as previous,atGate} from '../../engine4/stage.mjs'
export {atGate}

export function makeStage(renderer,options){
  const api=previous(renderer,options)
  const draw=api.draw
  api.draw=shot=>{
    const portrait=shot.view==='portrait'
    if(!portrait&&shot.view!=='grove')return draw(shot)
    api.select('bank')
    if(portrait)api.game.select('figure')
    Object.assign(api.game.inspect,{x:0,y:0,range:1})
    const prepare=api.engine.prepare
    const focus=new T.Vector3()
    const az=portrait?.47:.65,alt=portrait?.057:.205
    const head=portrait&&api.game.view.scene.getObjectByName('面部 · 暖肤').parent
    api.engine.prepare=(camera,frame)=>{
      camera.position.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),Math.cos(az)*Math.cos(alt))
        .multiplyScalar(portrait?.84:3.68)
      if(portrait){
        head.updateWorldMatrix(true,false)
        focus.set(0,-.022,.02)
        camera.position.add(focus)
        head.localToWorld(camera.position)
        head.localToWorld(focus)
      }else{
        focus.set(-10.14,.32,-15.19)
        camera.position.add(focus)
      }
      camera.lookAt(focus)
      camera.fov=portrait?32:43
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      return prepare(camera,frame)
    }
    try{return draw({...shot,view:'bank',fresh:false})}
    finally{api.engine.prepare=prepare}
  }
  return api
}
