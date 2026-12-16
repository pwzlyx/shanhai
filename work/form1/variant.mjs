import * as T from 'three'
import {hunter as oldHunter} from '../visual1/hunter/index.mjs'
import {zheng as oldZheng} from '../visual1/zheng/index.mjs'
import {hunter} from './hunter/index.mjs'
import {zheng} from './zheng/index.mjs'
const clay=new T.MeshStandardMaterial({color:0xb7b7b7,roughness:.76,side:T.DoubleSide})
const trimmed=/^(绛帛|围领|交领|领缘|肩带|麻线|佩环|佩绳|青玉环|髭|鬓边|发 · 顺向|睫毛|狰 · 触须|发簪|簪首|绑定臂带|腿缠|靴底|绑绳|铜扣|铜钉|玉石|鞶带 · 缲边)/
export async function variant(io,name,newer){
 const model=await (name==='hunter'?(newer?hunter:oldHunter):(newer?zheng:oldZheng))(io)
 const entries=[]
 model.traverseVisible(m=>{
  if(!m.isMesh)return
  entries.push({m,material:m.material,hide:!!m.userData.fibres||!!m.userData.groom||trimmed.test(m.name)})
 })
 return {model,surface(grey){
  for(const {m,material,hide} of entries){
   m.visible=!grey||!hide
   m.material=grey&&!hide?clay:material
  }
 }}
}
