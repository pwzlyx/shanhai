import {lightValley,bindDaylight} from './daylight.js'
import {skeletonView} from './skeleton-view.js'
import {createCameraRig} from './camera.js'
import {clampAngleStep} from './motion-core.js'
import * as T from 'three'
import {clamp,angle} from './duel.js'
import {assembleWorld} from './world.js'
import {makeFinish} from './finish.js'
import {effects} from './fx.js'
const {sin,cos,min,max,atan2,abs}=Math
// A modelling pass over the live objects. Keep the camera, pose, lighting,
// visibility, cloth simulation and shadow transforms identical across toggles.
function makeClayStudy(scene,hero,beast){
 const subjects=new Map(),ranges=new Map(),materials=new Map()
 const grayFor=mat=>{
  const cut=mat.alphaTest>0&&mat.map
  const key=cut?mat:mat.side
  if(!materials.has(key)){
   const m=new T.MeshStandardMaterial({name:'素陶',color:0x98948e,metalness:0,roughness:.83,side:mat.side})
   // Preserve silhouettes cut out by alpha, discard their pigment.
   if(cut){
    m.map=mat.map;m.alphaTest=mat.alphaTest
    m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
     'diffuseColor.a *= texture2D(map, vMapUv).a;')}
   }
   materials.set(key,m)
  }
  return materials.get(key)
 }
 function add(o){
  if(!o.isMesh)return
  const m=o.material,g=o.geometry
  subjects.set(o,[m,Array.isArray(m)?m.map(grayFor):grayFor(m)])
  const end=o.userData.groom?0:o.userData.skinIndexCount
  if(end!=null)ranges.set(g,[g.drawRange.start,g.drawRange.count,end])
 }
 hero.root.traverse(add);beast.root.traverse(add)
 scene.traverse(o=>{if(o.userData.studyStone)add(o)})
 let active=false
 return {
  set(on){
   if(!!on===active)return
   active=!!on
   for(const [o,pair] of subjects)o.material=pair[+active]
   for(const [g,[start,count,end]] of ranges)g.setDrawRange(active?0:start,active?end:count)
  },
  get active(){return active}
 }
}
export function makeView(renderer,preset,backend){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.088,340)
 lightValley(scene,renderer)
 const {hero,beast,landscape}=assembleWorld(scene,preset,backend?.prepareStatic)
 const {field,water,shoreline}=landscape
 const daylight=bindDaylight(scene,hero,beast,field)
 const clayStudy=makeClayStudy(scene,hero,beast)
 const ghosts=[],cutouts=new Map()
 const silhouette=new T.MeshBasicMaterial({color:0xcab999,depthFunc:T.GreaterDepth,transparent:true,depthWrite:false,opacity:.24,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 for(const rig of [hero,beast])rig.root.traverse(o=>{
  if(!o.isMesh||o.material.transparent)return
  o.castShadow=true;o.receiveShadow=true
  if(rig===hero){
   const {map,alphaTest}=o.material
   if(alphaTest&&map&&!cutouts.has(map)){
    const ghost=silhouette.clone();ghost.map=map
    ghost.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      'if(texture2D(map,vMapUv).a<.45)discard;')}
    cutouts.set(map,ghost)
   }
   const ghost= cutouts.get(map)||silhouette
   const m=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry,ghost):new T.Mesh(o.geometry,ghost)
   if(o.isSkinnedMesh)m.bind(o.skeleton,o.bindMatrix)
   if(o.morphTargetInfluences)m.morphTargetInfluences=o.morphTargetInfluences
   m.renderOrder=6;m.frustumCulled=false;ghosts.push([o,m])
  }
 })
 ghosts.forEach(([o,m])=>o.add(m))
 const fx=effects(scene,hero,beast,water),reference=makeFinish(renderer)
 const finish=backend?.connect({renderer,scene,camera,landscape,reference})??reference
 const diagram=skeletonView(hero.rig)
 scene.add(diagram.group)
 const mirror=new T.PerspectiveCamera(),reflected=new T.Vector3(),size=new T.Vector2()
 const pool=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false})
 pool.texture.name='洄水滩 · 倒影'
 function reflections(){
  if(!water?.reflectionGain.value)return
  // Reflect both the eye and its target about the water plane. The projected
  // coordinates use this exact view, so no screen-space flip is needed.
  mirror.copy(camera,false);mirror.position.y*=-1
  camera.getWorldDirection(reflected).add(camera.position);reflected.y*=-1
  mirror.lookAt(reflected);mirror.updateMatrixWorld()
  water.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
  const debug=diagram.group.visible
  diagram.group.visible=field.visible=false
  for(const m of shoreline)m.visible=false
  for(const [,m] of ghosts)m.visible=false
  try{
   renderer.setRenderTarget(pool);renderer.render(scene,mirror)
  }finally{
   field.visible=true;diagram.group.visible=debug
   for(const m of shoreline)m.visible=true
   renderer.setRenderTarget(null)
   for(const [,m] of ghosts)m.visible=silhouette.opacity>.02
  }
 }
 const lens=createCameraRig(camera)
 let time=1.23,facing
 function resize(w,h,high){
  renderer.setPixelRatio(min(window.devicePixelRatio||1,high?1.5:1,Math.sqrt((high?2500000:1090000)/(w*h))))
  renderer.setSize(w,h,false)
  camera.aspect=w/h;camera.updateProjectionMatrix()
  finish.resize(high)
  if(water){
   renderer.getDrawingBufferSize(size)
   const fraction=min(.46,760/max(size.x,size.y))
   pool.setSize(high?max(1,Math.round(size.x*fraction)):1,high?max(1,Math.round(size.y*fraction)):1)
   water.reflector.value=high?pool.texture:null
   water.reflectionGain.value=+high
  }
 }
 function reset(){
  finish.reset?.()
  hero.reset();beast.reset();facing=undefined;time=1.23
  fx.clear();water?.clear?.();lens.reset()
 }
 function draw(dt,real,d,title,inspect=null,bones=false,solo=false){
  time+=dt
  const {p,b}=d
  const drill=!!inspect?.practice
  // Simulation can pivot instantly when evading. The visual root catches up
  // before the airborne part of the roll, across the shortest angular arc.
  facing=facing===undefined?p.a:clampAngleStep(facing,p.a,(p.state==='roll'?12:16)*dt)
  hero.root.position.set(p.x,p.y,p.z);hero.root.rotation.y=facing
  const intent=angle(atan2(b.x-p.x,b.z-p.z)-facing)
  hero.inspectWeapon?.(inspect?.index===0&&!drill)
  hero.update({...p,a:facing,time,dt,t:clamp(p.t),lookYaw:d.keys.lock&&!drill?clamp(intent,-.48,.48):0})
  beast.root.visible=!drill&&!solo
  if(beast.root.visible){
   beast.root.position.set(b.x,b.y,b.z);beast.root.rotation.y=b.a
   beast.update({...b,targetX:p.x,targetZ:p.z,time,dt,t:clamp(b.t)})
  }
  daylight(time)
  diagram.draw((drill||solo)&&bones)
  const {focusDistance,cinema,shake}=lens.update(dt,real,d,title,inspect,solo,facing)
  const dist=d.dist,dir=atan2(b.x-p.x,p.z-b.z)
  const x=sin(lens.yaw),z=-cos(lens.yaw),angleDiff=angle(dir-lens.yaw)
  const masked=(p.x-b.x)*x+(p.z-b.z)*z
  silhouette.opacity=.33*max(clamp((2.1-dist)*1.41),clamp(masked*.9)*clamp(5-dist)*clamp(1.6-abs(sin(angleDiff))*dist))
  for(const g of cutouts.values())g.opacity=silhouette.opacity
  for(const [,m] of ghosts)m.visible=silhouette.opacity>.02
  fx.update(time,dt,d)
  finish.prepare?.(camera,{dt,real,time,inspect,solo})
  landscape.update(time,camera,p,b)
  // The same light-space depth map serves the mirrored and direct views.
  const autoUpdate=renderer.shadowMap.autoUpdate
  reflections()
  if(water?.reflectionGain.value)renderer.shadowMap.autoUpdate=false
  try{ finish.render(scene,camera,time,focusDistance,cinema,shake) }
  finally{ renderer.shadowMap.autoUpdate=autoUpdate }
 }
 return {resize,reset,draw,fx,camera,scene,hero,beast,lens,impact:lens.impact,look:lens.look,
  setClay:clayStudy.set,get clay(){return clayStudy.active},
  zoomBy:lens.zoomBy,get yaw(){return lens.yaw}}
}
