export {walker,layer} from './hunter.mjs'
import {register,articulate} from './field.mjs'
import {stance} from '../form3/stance.mjs'
import * as T from 'three'
import {restModel} from '../form2/profiles/beast.mjs'
import {zhengProfile} from '../form2/profiles/zheng.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
import {sculpt,optics} from '../form1/zheng/face.mjs'
import {fitSkull} from './skull.mjs'
import {binding,calibrate} from '../form3/drive.mjs'
import {tails} from './tails.mjs'
import {coat} from './coat.mjs'
import {updateFibres} from './fibres.mjs'

export function animal(){
 const {root}=restModel()
 const profile=zhengProfile(root)
 const body=musculature(root)
 tails(root);sculpt(root);optics(root);coat(root);fitSkull(root)
 root.updateMatrixWorld(true)
 const world=body.matrixWorld.clone()
 const shell=body.geometry.clone().applyMatrix4(world)
 const fit=calibrate(profile,shell)
 const stations=register(profile,shell,fit)
 shell.dispose()
 const update=[binding(body.geometry,world)]
 const head=root.getObjectByName('独角')
 const whiskers=head.getObjectByName('狰 · 触须')
 whiskers.material.color.setRGB(.35,.31,.245)
 whiskers.material.roughness=.82
 const pos=head.position.clone(),rot=head.quaternion.clone(),scale=head.scale.clone()
 // Each chain and its end brush rotate together about the measured root.
 const tailNodes=[]
 const arcs=[[.131,.19],[.203,.33],[.068,-.42],[.085,-.71],[.021,-.79]]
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
   const state=articulate(profile,fit,stations,params)
   const contact=height?stance(state,frame,height):state
   if(height){
    // Fit a slightly more compliant sole around stones at the edge of the
    // support patch. The loaded pads can follow up to 8 cm of local relief.
    const point=new T.Vector3(),smooth=T.MathUtils.smoothstep
    contact.warp=v=>{
     state.warp(v)
     if(v.y>=.84)return v
     const d=contact.supports[+(v.x>0)+2*(v.z>0)]
     const plane=d.y+(v.x-d.x)*d.u+(v.z-d.z)*d.v
     const y=v.y
     if(y<.247){
      point.set(v.x,0,v.z).applyMatrix4(frame.matrix)
      const local=height(point.x,point.z)-point.y-.009
      v.y+=T.MathUtils.clamp(local-plane,-.044,.08)*(1-smooth(y,.03,.247))
     }
     v.y+=plane*(1-smooth(y,.15,.84))
     return v
    }
   }
   for(const apply of update)apply(contact)
   const roots=updateFibres(body)
   head.position.copy(pos).add(new T.Vector3(.06*q,-.246*t-.376*q,.226*t+.025*q))
   head.scale.copy(scale).multiplyScalar(1-.292*t)
   head.quaternion.copy(rot).premultiply(new T.Quaternion().setFromEuler(new T.Euler(.216*q,.031*q+(params.turn??0),-.058*q,'YXZ')))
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
   frame.updateMatrixWorld(true)
   return {roots,state,supports:contact.supports}
  }
 }
}
