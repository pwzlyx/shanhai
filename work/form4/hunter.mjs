import * as T from 'three'
import {builds} from '../form3/reference/builds.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {generate} from '../form2/core/envelope.mjs'
import {hunter} from '../form2/hunter/index.mjs'
import {binding,drive,calibrate} from '../form3/drive.mjs'
import {tailor,clothBinding} from './hunter/drape.mjs'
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
 tailor(model)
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
  if(m.isMesh)update.push(clothBinding(m,binding,layer(m.name)))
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
   for(const apply of update)apply(grounded,params.pose??0)
   head.position.copy(state.warp(pivot.clone()))
   head.quaternion.copy(rot).premultiply(new T.Quaternion().setFromEuler(new T.Euler(.034*params.pose,-.13*params.pose,-.05*params.pose)))
   frame.updateMatrixWorld(true)
   return {state}
  }
 }
}
