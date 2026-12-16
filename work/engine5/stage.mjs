import * as T from 'three'
import {atGate,makeStage as host} from '../engine2/stage.mjs'
import {morning} from '../v10/Shanhai-X-src/daylight.js'
import {identify} from '../engine4/materials/host.mjs'
import {planGeometry} from '../engine4/geometry/host.mjs'
import {integrate,defaults} from './layers.mjs'
import {makeTerrain} from './terrain/index.mjs'
import {makeBotany} from './botany/index.mjs'
import {makeSkin} from './skin/index.mjs'
import {makeHair} from './hair/index.mjs'
import {makeDetail} from './skin/detail.mjs'
export {atGate}
export const shots=Object.freeze({bank:'林下水岸',grove:'溪畔近景',portrait:'人物近景',path:'第三人称',valley:'洄水滩',gate:'雨后山门'})

function addAssets(scene,options,settings){
 if(options.sky)return {}
 const hero={root:scene.getObjectByName('练功服 · 贴身蒙皮').parent}
 const modules={}
 try{
  modules.botany=makeBotany(scene,options)
  modules.terrain=makeTerrain(scene,{...options,botanyFootprints:modules.botany.footprints,botanyEnabled:()=>settings.botany})
  modules.skin=makeSkin(hero,scene)
  modules.hair=makeHair(hero,scene)
  modules.detail=makeDetail(hero,scene)
  return modules
 }catch(e){for(const m of Object.values(modules).reverse())m?.dispose();throw e}
}

// Match the lighting of the two E4 sample worlds, including custom sky and
// reed shaders. The new close cameras only change the eye and the target.
function world(renderer,scene,options,poseCamera){
 const gate=!!options.sky,leaves=new Set(),sky=new Set()
 const base=options.sun.position.clone(),dawn=base.clone().normalize()
 scene.traverse(o=>{
  const m=o.material
  if(o.isMesh&&(m?.name==='山门 · 叶'||(m?.isMeshLambertMaterial&&m.alphaTest>0&&m.vertexColors)))leaves.add(m)
  if(!gate&&m?.isShaderMaterial&&m.uniforms.sun?.value?.isVector3)sky.add(m.uniforms.sun.value)
 })
 function attachSun(mat){
  if(gate)return
  const prior=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'|valley-live-sun'
  mat.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   const fixed='normalize(vec3(-.30,.32,-1.))'
   if(!s.fragmentShader.includes(fixed))return
   s.uniforms.riverLight={value:dawn}
   s.fragmentShader='uniform vec3 riverLight;\n'+s.fragmentShader.replaceAll(fixed,'riverLight')
  }
 }
 function syncSun(dir){
  dawn.copy(dir)
  if(!gate){morning.copy(dir);for(const v of sky)v.copy(dir)}
 }
 const engine=integrate(renderer,scene,{...options,leaves,identify,attachSun,syncSun,
  mirrorRigid:o=>!gate&&o.material?.isShaderMaterial&&o.material.uniforms?.field&&o.frustumCulled&&!o.material.transparent,
  layout:planGeometry(scene,options)},addAssets,poseCamera)
 engine.rotateSun=degrees=>{
  const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
  engine.sun.position.set(c*base.x+s*base.z,base.y,c*base.z-s*base.x)
 }
 return engine
}

export function makeStage(renderer,{metrics=true}={}){
 let name,head
 const look=new T.Vector3()
 function aim(camera){
  if(name!=='portrait'&&name!=='grove')return
  const {x,y,range}=stage.game.inspect,face=name==='portrait'
  const az=x+(face?.47:.65),alt=y+(face?.057:.205)
  const r=range*(face?.84:3.68)
  camera.position.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),Math.cos(az)*Math.cos(alt)).multiplyScalar(r)
  if(face){
   head.updateWorldMatrix(true,false)
   look.set(0,-.022,.02);camera.position.add(look)
   head.localToWorld(camera.position);head.localToWorld(look)
  }else{
   look.set(-10.14,.32,-15.19);camera.position.add(look)
  }
  camera.lookAt(look);camera.fov=face?32:43
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 const stage=host(renderer,{metrics,engineFactory:(r,s,o)=>world(r,s,o,aim)})
 function select(view){
  if(!Object.hasOwn(shots,view))throw RangeError('Unknown camera '+view)
  name=view
  const custom=view==='portrait'||view==='grove'
  stage.select(custom?'bank':view)
  if(custom){
   if(view==='portrait'){
    stage.game.select('figure')
    head=stage.game.view.scene.getObjectByName('面部 · 暖肤').parent
   }
   Object.assign(stage.game.inspect,{x:0,y:0,range:1})
  }
 }
 function draw({view='bank',version='B',width=1280,height=720,samples=1,debug='',fast=false,switches={},fresh=true,angle}={}){
  if(fresh||name!==view)select(view)
  stage.size(width,height,!fast)
  stage.engine.set({...defaults,version,debug,...switches})
  if(angle!==undefined||fresh)stage.engine.rotateSun(stage.engine.config.liveLight?(angle??0):0)
  for(let i=0;i<(debug||!stage.engine.config.taa?1:samples);i++)stage.frame(0,!i&&view==='path'?.65:0)
 }
 return {select,draw,frame:stage.frame,size:stage.size,get name(){return name},
  get stats(){return stage.stats},get camera(){return stage.camera},get game(){return stage.game},get engine(){return stage.engine}}
}
