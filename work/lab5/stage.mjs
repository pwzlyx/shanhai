import {plume} from './plume.mjs'
import {contactPatch} from '../lab4/contact.mjs'
import {feather} from '../lab4/brush.mjs'
import * as T from 'three'
import {makeBeast} from '../v10/Shanhai-X-src/beast.js'
import {makeLandscape} from '../v10/Shanhai-X-src/world.js'
import {lightValley,bindDaylight} from '../v10/Shanhai-X-src/daylight.js'
import {makeFinish} from './lens.mjs'
import {sculptZheng} from '../lab4/character/sculpt.mjs'
import {refineFur} from '../lab4/surface/fur.mjs'

import {refineHead} from './character/head.mjs'
import {refineTorso} from './torso/body.mjs'
import {refineCoat} from './surface/coat.mjs'
import {refineEyes} from './eyes/eye.mjs'
import {refineDetail} from './detail/material.mjs'
import {refineShore} from './valley/shore.mjs'

export function makePair(){
 const A=refineFur(sculptZheng(makeBeast())),B=sculptZheng(makeBeast())
 refineHead(B)
 refineTorso(B)
 refineFur(B)
 refineCoat(B)
 refineEyes(B)
 refineDetail(B)
 const before=layTails(A),after=layTails(B,true)
 return {A,B,comb(){before();after()}}
}
const V=(...a)=>new T.Vector3(...a),clamp=T.MathUtils.clamp
// target (m), horizontal & vertical orbit (rad), vertical span (m), lens FOV
export const lenses={
 face:[.04,2.339,2.34,-.676,.071,2.51,26],
 eye:[.24,2.06,2.715,.60,.042,1.16,24],
 full:[0,1.78,-.83,1.042,.089,5.42,29],
 side:[0,1.86,-1.40,1.574,.046,5.70,25],
 stride:[0,1.84,-1.25,1.434,.047,5.84,24],
 lift:[0,1.95,.16,.681,.054,5.59,28],
 paw:[.595,.454,1.446,.49,.205,1.73,31],
 front:[0,2.337,2.38,0,.05,2.76,26],
 horn:[.10,2.883,2.17,-.67,.065,1.175,25]
}
export function layTails(actor,revised=false){
 // Reorient each *whole* chain at its own pivot in the same space as its
 // tip tuft. Mesh and end effector remain under the same rigid transform.
 const body=actor.root.getObjectByName('豹躯'),siblings=body.children.slice()
 const brushes=[]
 const tails=siblings.filter(m=>m.material?.name==='tail')
 tails.forEach((m,i)=>{
  const tip=siblings[siblings.indexOf(m)+1]
  if(!tip?.isGroup||!tip.children.some(n=>n.material?.name==='mane'))throw Error('Tail hierarchy changed')
  const socket=new T.Group(),p=V(.14*(i-2),.039,-1.754),local=new T.Group()
  body.add(socket);socket.position.copy(p);socket.add(local);local.position.copy(p).negate()
  local.add(m,tip)
  brushes.push(feather(m,tip.children.find(n=>n.material?.name==='mane').material,i))
  socket.rotation.order='YXZ'
  socket.rotation.x=-[1.212,.944,.335,.475,.715][i]
  socket.rotation.y=[-.67,-.29,.01,.13,.64][i]
  if(revised)brushes.push(plume(tip,socket,m,i))
 })
 return ()=>brushes.forEach(fn=>fn())
}
function specimen(actor){
 let faces=0,meshes=0
 const gray=new Map(),parts=[]
 actor.root.traverse(m=>{
  if(!m.isMesh)return
  const g=m.geometry,mat=m.material
  const n=g.index?.count||g.attributes.position.count
  faces+=n/3;meshes++
  if(!gray.has(mat.side))gray.set(mat.side,new T.MeshStandardMaterial({color:0xaaa6a0,roughness:.71,side:mat.side}))
  parts.push({m,mat,clay:gray.get(mat.side),from:g.drawRange.start,count:g.drawRange.count,skin:m.userData.groom?0:m.userData.skinIndexCount})
 })
 let last=false
 return {actor,faces,meshes,show(visible,clay){
  actor.root.visible=visible
  if(!visible||last===clay)return
  last=clay
  for(const {m,mat,clay:g,from,count,skin} of parts){
   m.material=clay?g:mat
   if(skin!=null)m.geometry.setDrawRange(clay?0:from,clay?skin:count)
  }
 }}
}
// Pose checks reuse the production locomotion and paw channels. Projecting
// the last step back into the inspection space keeps ground, camera and
// shadow distances identical on both sides of the split.
export function checkPose(actor,pose,sample){
 actor.reset()
 if(pose==='stride'){
  for(let i=0;i<=(sample??33);i++)actor.update({state:'chase',time:i/60,dt:1/60,x:0,z:4.64*i/60,a:0,speed:.815})
 }else if(pose==='lift')actor.update({state:'wind',move:'claw',t:(sample??72)/100,time:1.23,dt:1/60,x:0,z:0,a:0})
 else throw new Error('Unknown pose')
 actor.root.updateMatrixWorld(true)
}
export function makeStage(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.043,340)
 lightValley(scene,renderer)
 const sun=scene.children.find(n=>n.isDirectionalLight&&n.castShadow)
 const fill=scene.children.find(n=>n.isDirectionalLight&&!n.castShadow)
 const sky=scene.children.find(n=>n.isHemisphereLight)
 const land=makeLandscape(scene)
 const shore=refineShore(scene,land)
 const {A,B,comb}=makePair()
 const stain=contactPatch(scene)
 const casts={A:specimen(A),B:specimen(B)}
 scene.add(A.root,B.root)
 const contact={root:A.root,feet:A.feet}
 const light=bindDaylight(scene,{root:B.root},contact,land.field)
 const finish=makeFinish(renderer)
 sun.shadow.normalBias=.006;sun.shadow.bias=-.00007;sun.shadow.radius=2.25
 Object.assign(sun.shadow.camera,{left:-6.8,right:6.8,top:6.8,bottom:-6.8,near:39,far:69})
 sun.shadow.camera.updateProjectionMatrix()
 sun.intensity=5.05
 sky.intensity=1.26;sky.groundColor.setHex(0xa28c74)
 fill.color.setHex(0xffedda);fill.intensity=2.52
 // Keep the low valley sun for the rim. A high soft key needs its own
 // visibility test, or the orbit and the far cheek are lit through the skull.
 fill.castShadow=true
 fill.shadow.mapSize.set(1536,1536)
 Object.assign(fill.shadow.camera,{left:-5.4,right:5.4,top:5.4,bottom:-5.4,near:.3,far:16})
 fill.shadow.camera.updateProjectionMatrix()
 fill.shadow.bias=-.00012;fill.shadow.normalBias=.006;fill.shadow.radius=2.1
 const rim=new T.DirectionalLight(0xcce4ff,.93);rim.position.set(3,2,-4)
 scene.add(rim)
 const target=V(),dir=V()
 let lastSize='',lastTime=-1,lastPose=''
 function draw({version='B',view='face',clay=false,width=1280,height=720,yaw=0,pitch=0,zoom=1,time=1.3,lightAngle=0,fast=false,plainShore=false,sample}={}){
  const [x,y,z,h,v,span,fov]=lenses[view]
  shore.setActive(!plainShore)
  const key=width+'x'+height+'/'+fast
  if(lastSize!==key){renderer.setSize(width,height,false);finish.resize(!fast);lastSize=key}
  const dist=.5*span/Math.tan(fov*Math.PI/360)*Math.max(1,1.687*height/width)/zoom
  const tilt=clamp(v+pitch,-.52,1.42)
  camera.fov=fov;camera.aspect=width/height
  target.set(x,y,z);dir.setFromSphericalCoords(dist,Math.PI/2-tilt,h+yaw)
  camera.position.copy(target).add(dir);camera.position.y=Math.max(.065,camera.position.y)
  camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  fill.position.set(5*Math.sin(lightAngle-.79),5.65,5*Math.cos(lightAngle-.79))
  const pose=view==='lift'||view==='stride'?view:''
  const poseKey=pose?pose+'/'+(sample??(pose==='stride'?33:72)):''
  if(poseKey!==lastPose){lastTime=-1;lastPose=poseKey}
  if(pose&&lastTime<0){
   checkPose(A,pose,sample);checkPose(B,pose,sample);comb();lastTime=time
  }else if(!pose&&time!==lastTime){
   for(const actor of [A,B]){
    if(lastTime<0||time<lastTime||time-lastTime>.1)actor.reset()
    actor.update({x:0,z:0,a:0,time,dt:lastTime<0||time<lastTime||time-lastTime>.1?0:time-lastTime,state:'idle',speed:0})
   }
   comb();lastTime=time
  }
  for(const k in casts)casts[k].show(k===version,clay)
  contact.root=casts[version].actor.root;contact.feet=casts[version].actor.feet
  stain(contact);light(time);land.update(time,camera,{x:0,z:0},{x:0,z:0})
  finish.render(scene,camera,time,dist,1,0)
  return casts[version].faces
 }
 return {draw,casts,camera}
}
