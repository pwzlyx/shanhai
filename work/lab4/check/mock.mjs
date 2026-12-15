// Synthetic asymmetric test pattern through the real V10 post-process.
import * as T from 'three'
import {makeFinish} from '../../v10/Shanhai-X-src/finish.js'
export function makeStage(renderer) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,16/9,.1,100)
  scene.background=new T.Color(0x293541)
  camera.position.z=4
  const shape=new T.Mesh(new T.BoxGeometry(1.2,1.4,.45),new T.MeshBasicMaterial())
  shape.position.y=.32
  scene.add(shape)
  const finish=makeFinish(renderer)
  return {draw({version,view,width,height,clay,fast}){
    renderer.setSize(width,height,false)
    shape.material.color.setHex(clay?0xa2a2a2:version==='A'?0xe43816:0x199cf3)
    shape.rotation.y=['face','full','eye','side','paw','front'].indexOf(view)*.42
    finish.resize(!fast)
    finish.render(scene,camera,1.3,4,0,0)
  }}
}
