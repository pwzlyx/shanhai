import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Group,Mesh,OctahedronGeometry,MeshStandardMaterial} from 'three'
import {hunter,makeHunter,deriveLoadout,composeSurfaces} from './loadout.js'
import {trainingKit} from './example-moveset.js'

// A deliberately unrelated one-mesh test prop. The mount already holds marker
// bones, so a mesh pass must neither assume child indices nor replace children.
function jade(mount,{rand}){
 const knot=new Group()
 knot.rotation.y=rand()*Math.PI
 const stone=new Mesh(new OctahedronGeometry(.13),new MeshStandardMaterial({name:'Unpainted'}))
 knot.add(stone)
 mount.add(knot)
}
const sequence=[]
const finish=composeSurfaces(
 (actor,{mount,meshes})=>{
  assert.equal(actor.rig.sockets.weapon,mount)
  assert.equal(meshes.length,1)
  assert.equal(meshes[0].parent.parent,mount)
  meshes[0].material.name='Jade'
  meshes[0].material.color.setHex(0x49776a)
  sequence.push('dye')
 },
 (_,item)=>{
  const [stone]=item.meshes
  assert.equal(stone.material.name,'Jade')
  stone.material.roughness=.26
  sequence.push('polish')
 }
)
const raw=deriveLoadout(hunter,{buildWeapon:jade})
const painted=deriveLoadout(raw,{decorate:finish})
const resize={scale:.93}
const small=deriveLoadout(painted,{profile:resize})
resize.scale=1.3
assert.equal(small.profile.scale,.93)
assert.equal(painted.profile.scale,1)
assert.equal(small.weapon,hunter.weapon)
assert.equal(small.buildWeapon,jade)
assert.equal(small.decorate,finish)
assert.equal(raw.decorate,null)
assert.throws(()=>deriveLoadout(hunter,{buildWeapon:3}),TypeError)
assert.throws(()=>deriveLoadout(hunter,{decorate:42}),TypeError)
assert.throws(()=>composeSurfaces(null),TypeError)

const original=makeHunter(),plain=makeHunter(raw),glazed=makeHunter(painted)
const sample=makeHunter(trainingKit)
assert.equal(sample.weapon,trainingKit.weapon)
assert.equal(sample.root.scale.x,.92)
const materialNames=actor=>{
 const names=[]
 actor.rig.sockets.weapon.traverse(node=>{if(node.isMesh)names.push(node.material.name)})
 return names
}
assert.deepEqual(materialNames(original),['Grip','Bronze','Steel','Inlay'])
assert.deepEqual(materialNames(sample),['Grip','Bronze','Steel','Inlay'])
assert.deepEqual(materialNames(plain),['Unpainted'])
assert.deepEqual(materialNames(glazed),['Jade'])
assert.equal(glazed.rig.sockets.weapon.getObjectByProperty('isMesh',true).material.roughness,.26)
const actors=[original,plain,glazed]
for(const actor of actors){
 assert.equal(actor.weapon,hunter.weapon)
 assert.equal(actor.tip.parent,actor.rig.sockets.weapon)
 assert.equal(actor.base.parent,actor.rig.sockets.weapon)
 assert.equal(Object.keys(actor.rig.bones).length,21)
}
// Hash exact vertex buffers instead of comparing mesh counts. The item consumes
// a different number of random samples. Body geometry and dyes must not change.
function bodyDigest(actor){
 const hash=createHash('sha256')
 let count=0
 function visit(node){
  if(node===actor.rig.sockets.weapon)return
  if(node.isMesh){
   count++
   for(const attribute of ['position','color','uv']){
    const data=node.geometry.getAttribute(attribute)
    if(data)hash.update(attribute+data.count).update(data.array)
   }
  }
  for(const child of node.children)visit(child)
 }
 visit(actor.root)
 assert(count>0)
 return hash.digest('hex')
}
function checkBody(){
 const reference=bodyDigest(original)
 for(const variant of [plain,glazed])assert.equal(bodyDigest(variant),reference,'Body changed on item swap')
}
checkBody()
let frames=0
for(const [state,seconds] of [['idle',.2],['run',.5],['jump',.85],['slash',.98],['guard',.4]]){
 const steps=Math.round(seconds*60)
 for(let i=0;i<steps;i++){
  const time=frames/60,t=i/steps
  for(const actor of actors){
   const z=state==='idle'?0:Math.min(2,(time-.2)*4)
   actor.root.position.z=z
   actor.update({state,time,t,dt:1/60,combo:0,chain:0,sheathed:false,x:0,z,a:0})
   actor.root.updateMatrixWorld(true)
  }
  for(const actor of [plain,glazed]){
   for(const [name,bone] of Object.entries(original.rig.bones))
    assert.deepEqual(actor.rig.bones[name].matrixWorld.elements,bone.matrixWorld.elements,name+' at '+state+'/'+i)
  }
  frames++
 }
}
checkBody()
assert.deepEqual(sequence,['dye','polish'])
console.log('Asset checks passed: independent mesh and surface swaps, matching body vertices,',frames,'frames with 21 identical bone and attachment matrices')
