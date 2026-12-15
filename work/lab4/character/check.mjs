import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from './sculpt.mjs'
import assert from 'node:assert/strict'
const a=makeBeast(),b=makeBeast()
function count(actor){
 let meshes=0,triangles=0
 actor.root.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry
  for(const attr of Object.values(g.attributes)){
   assert.equal(attr.count,g.attributes.position.count,o.name)
   assert(attr.array.every(Number.isFinite),o.name)
  }
  assert(g.index.array.every(i=>i<g.attributes.position.count))
  meshes++;triangles+=g.index.count/3
 })
 return {meshes,triangles}
}
const before=count(a)
console.time('sculpt')
assert.equal(sculptZheng(b),b)
console.timeEnd('sculpt')
const after=count(b)
assert.equal(before.meshes,after.meshes)
assert.deepEqual(count(sculptZheng(b)),after)
console.log({before,after})
for(let i=0;i<70;i++){
 const t=i/60
 for(const actor of [a,b]){
  actor.update({time:t,state:'chase',x:0,z:4.64*t,dt:1/60,speed:.815,broken:i>50})
  actor.root.updateMatrixWorld()
 }
 for(let j=0;j<4;j++)assert.deepEqual(a.feet[j].paw.matrixWorld.elements,b.feet[j].paw.matrixWorld.elements)
 for(const name of ['独角','颔'])assert.deepEqual(a.root.getObjectByName(name).matrixWorld.elements,b.root.getObjectByName(name).matrixWorld.elements)
}
console.log('ZHENG SCULPT PASS')
