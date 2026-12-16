import {builds} from './reference/builds.mjs'
import {stance} from './stance.mjs'
import * as T from 'three'
import {restModel} from '../form2/profiles/beast.mjs'
import {zhengProfile} from '../form2/profiles/zheng.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {generate} from '../form2/core/envelope.mjs'
import {hunter} from '../form2/hunter/index.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
import {sculpt,optics} from '../form1/zheng/face.mjs'
import {fitSkull} from './skull.mjs'
import {binding,drive,calibrate} from './drive.mjs'
import {coat} from './coat.mjs'
import {updateFibres} from './fibres.mjs'

export function animal(){
 const {root}=restModel()
 const profile=zhengProfile(root)
 const body=musculature(root)
 sculpt(root);optics(root);coat(root);fitSkull(root)
 root.updateMatrixWorld(true)
 const world=body.matrixWorld.clone()
 const shell=body.geometry.clone().applyMatrix4(world)
 const fit=calibrate(profile,shell)
 shell.dispose()
 const update=[binding(body.geometry,world)]
 const head=root.getObjectByName('独角')
 const whiskers=head.getObjectByName('狰 · 触须')
 whiskers.material.color.setRGB(.35,.31,.245)
 whiskers.material.roughness=.82
 const pos=head.position.clone(),rot=head.quaternion.clone(),scale=head.scale.clone()
 // Each chain and its end brush rotate together about the measured root.
 const tailNodes=[]
 const arcs=[[.36,.39],[.57,.54],[.134,-.52],[.154,-.76],[.053,-.968]]
 const nodes=root.getObjectByName('豹躯').children
 nodes.forEach((m,i)=>{
  if(m.material?.name==='tail'){
   const center=new T.Vector3(),p=m.geometry.attributes.position
   for(let k=0;k<16;k++)center.add(new T.Vector3().fromBufferAttribute(p,k))
   center.multiplyScalar(1/16).applyMatrix4(m.matrix)
   const parts=[m,nodes[i+1]].map(a=>({m:a,v:a.position.clone().sub(center),r:a.quaternion.clone()}))
   tailNodes.push({center,parts})
  }
 })
 root.traverseVisible(m=>{
  if(m.material?.name==='horn'&&m.geometry.attributes.position.count===552)
   update.push(binding(m.geometry,m.matrixWorld.clone()))
 })
 if(tailNodes.length!==arcs.length)throw Error('Missing tail')
 const frame=new T.Group()
 frame.add(root)
 const hide=[],clay=new T.MeshStandardMaterial({color:0xb7afa0,roughness:.84})
 root.traverseVisible(m=>{
  if(m.isMesh)hide.push([m,m.material,!!m.userData.fibres||m.name==='狰 · 触须'])
 })
 return {frame,body,fit,profile,
  surface(grey){for(const [m,material,trim] of hide){m.visible=!grey||!trim;m.material=grey&&!trim?clay:material}},
  adjust(params,height){
   const {shape:t,pose:q}=params
   const state=drive(profile,fit,params)
   const contact=height?stance(state,frame,height):state
   for(const apply of update)apply(contact)
   const roots=updateFibres(body)
   head.position.copy(pos).add(new T.Vector3(.06*q,-.165*t-.145*q,.295*t+.061*q))
   head.scale.copy(scale).multiplyScalar(1-.145*t)
   head.quaternion.copy(rot).premultiply(new T.Quaternion().setFromEuler(new T.Euler(.058*q,.036*q+(params.turn??0),-.058*q,'YXZ')))
   const shift=new T.Vector3(0,-.165*t,-.31*t)
   tailNodes.forEach(({center,parts},i)=>{
    const [rise,fan]=arcs[i]
    const s=q*(params.fan??.25)
    const turn=new T.Quaternion().setFromEuler(new T.Euler(s*rise,s*fan,0,'YXZ'))
    for(const {m,v,r} of parts){
     m.position.copy(v).applyQuaternion(turn).add(center).add(shift)
     m.quaternion.copy(turn).multiply(r)
    }
   })
   root.updateMatrixWorld(true)
   return {roots,state,supports:contact.supports}
  }
 }
}
// Garments spanning both legs must never inherit a nearby hand. The
// continuous shoulder garment still uses the base flesh weights.
export function layer(name){
 if(/^(连掌手套|束袖|臂缚)/u.test(name))return 'cuff'
 if(name!=='连肩衣身')return 'cloth'
}
export async function walker(io){
 const model=await hunter(io),profile=humanProfile()
 const {geometry:g}=generate(profile)
 const fit=calibrate(profile,g),update=[binding(g)]
 const targets={mid:fit}
 for(const [key,t] of Object.entries(builds))targets[key]=calibrate(profile,g,t)
 model.updateMatrixWorld(true)
 const head=model.getObjectByName('面部与发髻')
 // The scan ends in a cut shoulder cap. Taper it into the cervical
 // station before rotating the head, keeping face and UV indices intact.
 const scan=head.getObjectByName('猎人 · 扫描皮肤').geometry
 const skin=scan.attributes.position
 for(let i=0;i<skin.count;i++){
  const y=skin.getY(i)
  if(y>=-.74)continue
  const w=T.MathUtils.smoothstep(-y,.74,2.37)
  skin.setXYZ(i,skin.getX(i)*(1-.54*w),y,skin.getZ(i)*(1-.59*w)-w*.48)
 }
 skin.needsUpdate=true
 scan.computeVertexNormals()
 const pivot=head.position.clone(),rot=head.quaternion.clone()
 for(const m of model.children){
  if(m.isMesh)update.push(binding(m.geometry,m.matrixWorld.clone(),null,layer(m.name)))
 }
 const frame=new T.Group(),shell=new T.Mesh(g,new T.MeshStandardMaterial({color:0x9fa0a0,roughness:.85}))
 shell.castShadow=shell.receiveShadow=true
 // The closed measurement shell stops at the cervical station. Keep the
 // registered scan on that joint when the clothing is removed for inspection.
 const headParts=[]
 head.traverse(m=>{if(m.isMesh)headParts.push([m,m.material])})
 const garments=model.children.filter(m=>m.isMesh)
 frame.add(model,shell)
 shell.visible=false
 return {frame,body:shell,fit,profile,
  surface(grey){
   for(const m of garments)m.visible=!grey
   for(const [m,mat] of headParts)m.material=grey?shell.material:mat
   shell.visible=grey
  },
  adjust(params,height){
   const state=drive(profile,targets[params.build]??fit,params)
   frame.updateMatrix()
   const probe=new T.Vector3()
   const grounded=height?{warp(v,part){
    state.warp(v,part)
    if(v.y<.44){
     probe.copy(v).applyMatrix4(frame.matrix)
     const h=height(probe.x,probe.z)-frame.position.y-.006
     v.y+=h*(1-T.MathUtils.smoothstep(v.y,.06,.44))
    }
    return v
   }}:state
   for(const apply of update)apply(grounded)
   head.position.copy(state.warp(pivot.clone()))
   head.quaternion.copy(rot).premultiply(new T.Quaternion().setFromEuler(new T.Euler(.034*params.pose,-.13*params.pose,-.05*params.pose)))
   frame.updateMatrixWorld(true)
   return {state}
  }
 }
}
