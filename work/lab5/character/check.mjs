import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from '../../lab4/character/sculpt.mjs'
import {refineHead} from './head.mjs'
import assert from 'node:assert/strict'
const actor=sculptZheng(makeBeast()),root=actor.root
const face=root.getObjectByName('狰 · 颧弓、眼眶、吻部'),head=root.getObjectByName('独角')
const eye=root.getObjectByName('狰 · 角膜')
const refs=[],old=[]
root.traverse(m=>{
 if(!m.isMesh)return
 refs.push(m)
 old.push(m.geometry.attributes.position.array.slice())
})
const bounds=m=>{
 m.geometry.computeBoundingBox()
 const {min,max}=m.geometry.boundingBox
 return [max.x-min.x,max.y-min.y,max.z]
}
const horn=head.children.find(c=>c.isGroup&&c.visible&&c.children[0]?.material?.name==='horn')
const nose=head.children.find(c=>c.material?.name==='wet')
const before=[face,nose,horn.children[0]].map(bounds)
assert.equal(refineHead(actor),actor)
let changed=0
for(const [i,m] of refs.entries()){
 const g=m.geometry
 for(const attribute of Object.values(g.attributes)){
  assert.equal(attribute.count,g.attributes.position.count)
  assert(attribute.array.every(Number.isFinite),m.name)
 }
 if(!head.getObjectById(m.id)||m===eye)assert.deepEqual(old[i],g.attributes.position.array)
 const diff=old[i].reduce((n,v,j)=>n+(Math.abs(v-g.attributes.position.array[j])>.001),0)
 if(diff>0)changed++
}
assert(changed>=8)
const after=[face,nose,horn.children[0]].map(bounds)
assert(after[0][0]>before[0][0])
assert(after[1][2]<before[1][2]-.075)
const saved=refs.map(m=>m.geometry.attributes.position.array.slice())
assert.equal(refineHead(actor),actor)
for(const [i,m] of refs.entries())assert.deepEqual(saved[i],m.geometry.attributes.position.array)
for(let j=0;j<5;j++){
 actor.update({state:'idle',time:j*.1,dt:1/60,broken:j===3})
 actor.root.updateMatrixWorld(true)
 assert.equal(horn.visible,j!==3)
}
console.log({changed,headWidth:[before[0][0],after[0][0]],noseForward:[before[1][2],after[1][2]]})
console.log('ZHENG HEAD PASS')
