// Repeatable close inspection in the actual E4 world. Inspection lenses are
// applied by this test only. Path retains the production follow camera.
import * as T from 'three'
import {makeStage as original} from '../../engine1/stage.mjs'
import {createEngine} from '../../engine4/core/index.mjs'
import {identify} from '../../engine4/materials/host.mjs'
import {planGeometry} from '../../engine4/geometry/host.mjs'
import {makeSkin} from './index.mjs'
export const atGate=()=>false
export function makeStage(renderer){
 let roots,engine,head,skin,lens,on
 function connect({scene,reference}){
  let body=scene.getObjectByName('练功服 · 贴身蒙皮')
  head=scene.getObjectByName('面部 · 暖肤').parent
  if(!process.env.ORIGINAL)skin=makeSkin({root:body.parent},scene)
  const [sun,fill]=scene.children.filter(o=>o.isDirectionalLight)
  const hemi=scene.children.find(o=>o.isHemisphereLight),leaves=new Set()
  scene.traverse(o=>{if(o.isMesh&&o.material?.isMeshLambertMaterial&&o.material.alphaTest>0&&o.material.vertexColors)leaves.add(o.material)})
  const options={sun,fill,hemi,metrics:false,staticRoots:roots,leaves,identify,reference,
   span:43,lighting:{sun:5,hemi:1.6,fill:.48},density:.90,
   volumes:[{center:[-7,1.65,-11],extent:[9,6,9]},{center:[0,1.6,6],extent:[12,7,10]}]}
  engine=createEngine(renderer,scene,{...options,layout:planGeometry(scene,options)})
  const before=engine.prepare
  engine.prepare=(camera,frame)=>{
   if(lens!=='path'){
    head.updateWorldMatrix(true,false)
    const [x,y,z,focus,fov]={
     face:[.095,.022,.62,-.008,32],left:[-.46,.048,.54,-.012,29],
     upper:[.23,.006,1.24,-.27,43],back:[-.22,.067,-1.22,-.354,44],
     iris:[.05,.009,.38,-.017,23]
    }[lens]
    camera.position.copy(head.localToWorld(new T.Vector3(x,y,z)))
    camera.lookAt(head.localToWorld(new T.Vector3(0,focus,.046)))
    camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   }
   skin?.update(on,camera,frame.dt)
   before(camera,frame)
  }
  return engine
 }
 const stage=original(renderer,false,()=>({prepareStatic(scene){roots=scene.children.slice()},connect}))
 engine.track(stage.view.hero.root)
 return {engine,get stats(){return engine.stats},get camera(){return stage.view.camera},draw({view,version,samples=1}){
  lens=view;on=version==='B'
  stage.select(view==='path'?'path':'figure')
  stage.size(1280,720)
  engine.set({version:'B',auto:false})
  for(let i=0;i<samples;i++)stage.frame(0,!i&&lens==='path'?.65:0)
 }}
}
