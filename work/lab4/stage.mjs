import {contactPatch} from './contact.mjs'
import {feather} from './brush.mjs'
import * as T from 'three'
import {makeBeast} from '../v10/Shanhai-X-src/beast.js'
import {makeLandscape} from '../v10/Shanhai-X-src/world.js'
import {lightValley,bindDaylight} from '../v10/Shanhai-X-src/daylight.js'
import {makeFinish} from './lens.mjs'
import {sculptZheng} from './character/sculpt.mjs'
import {refineFur} from './surface/fur.mjs'

const V=(...a)=>new T.Vector3(...a),clamp=T.MathUtils.clamp
// target (m), horizontal & vertical orbit (rad), vertical span (m), lens FOV
export const lenses={
 face:[.04,2.31,2.41,-.59,.06,3.025,28],
 eye:[.24,2.075,2.67,.495,.034,1.05,24],
 full:[0,1.93,-.62,.931,.105,5.72,31],
 side:[0,2.04,-1.45,1.54,.064,6.12,29],
 paw:[.595,.454,1.446,.49,.205,1.73,31],
 front:[0,2.39,2.38,0,.05,3.31,26]
}
export function layTails(actor){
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
export function makeStage(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.043,340)
 lightValley(scene,renderer)
 const sun=scene.children.find(n=>n.isDirectionalLight&&n.castShadow)
 const fill=scene.children.find(n=>n.isDirectionalLight&&!n.castShadow)
 const sky=scene.children.find(n=>n.isHemisphereLight)
 const land=makeLandscape(scene)
 const A=makeBeast(),B=sculptZheng(makeBeast())
 refineFur(B);const comb=layTails(B)
 const stain=contactPatch(scene)
 const casts={A:specimen(A),B:specimen(B)}
 scene.add(A.root,B.root)
 const contact={root:A.root,feet:A.feet}
 const light=bindDaylight(scene,{root:B.root},contact,land.field)
 const finish=makeFinish(renderer)
 sun.shadow.normalBias=.006;sun.shadow.bias=-.00007;sun.shadow.radius=2.25
 Object.assign(sun.shadow.camera,{left:-6.8,right:6.8,top:6.8,bottom:-6.8,near:39,far:69})
 sun.shadow.camera.updateProjectionMatrix()
 sun.intensity=4.32
 sky.intensity=1.64;sky.groundColor.setHex(0xaf9990)
 fill.color.setHex(0xffeed9);fill.intensity=1.85
 const rim=new T.DirectionalLight(0xb1d3eb,1.39);rim.position.set(3,2,-4)
 scene.add(rim)
 const target=V(),dir=V()
 let lastSize='',lastTime=-1
 function draw({version='B',view='face',clay=false,width=1280,height=720,yaw=0,pitch=0,zoom=1,time=1.3,lightAngle=0,fast=false}={}){
  const [x,y,z,h,v,span,fov]=lenses[view]
  const key=width+'x'+height+'/'+fast
  if(lastSize!==key){renderer.setSize(width,height,false);finish.resize(!fast);lastSize=key}
  const dist=.5*span/Math.tan(fov*Math.PI/360)*Math.max(1,1.687*height/width)/zoom
  const tilt=clamp(v+pitch,-.52,1.42)
  camera.fov=fov;camera.aspect=width/height
  target.set(x,y,z);dir.setFromSphericalCoords(dist,Math.PI/2-tilt,h+yaw)
  camera.position.copy(target).add(dir);camera.position.y=Math.max(.065,camera.position.y)
  camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  fill.position.set(5*Math.sin(lightAngle-.43),3.75,5*Math.cos(lightAngle-.43))
  if(time!==lastTime){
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
