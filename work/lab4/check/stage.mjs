import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from '../character/sculpt.mjs'
import {refineFur} from '../surface/fur.mjs'
import {layTails,lenses} from '../stage.mjs'
const a=makeBeast(),b=refineFur(sculptZheng(makeBeast()))
const updateBrush=layTails(b)
function count(actor){
 let total=0,visible=0,tail=0
 actor.root.traverse(n=>{if(n.isMesh)total+=n.geometry.index.count/3})
 actor.root.traverseVisible(n=>{
  if(!n.isMesh)return
  visible+=n.geometry.index.count/3
  if(n.name.includes('尾背披毛'))tail+=n.geometry.index.count/3
 })
 return {total,visible,tail}
}
const base=count(a),body=count(b)
assert.equal(body.tail,33750)
assert.equal(body.visible,224930)
const archive=new Map()
for(const dir of ['','clay/']){
 const read=f=>readFileSync(new URL('../frames/'+dir+f,import.meta.url))
 const frames=JSON.parse(read('stats.json')).frames
 assert.equal(frames.length,12)
 for(const view of Object.keys(lenses)){
  const pair=frames.filter(x=>x.shot.view===view)
  assert.equal(pair.length,2)
  const [u,v]=pair
  assert.equal(u.specimenFaces,base.total);assert.equal(v.specimenFaces,body.total)
  assert.deepEqual({...u.shot,version:'B'},v.shot)
  assert.equal(u.shot.version,'A');assert.equal(u.shot.clay,!!dir)
  for(const x of pair){
   assert.equal(createHash('sha256').update(read(x.jpeg)).digest('hex'),x.jpegHash)
   archive.set(x.jpegHash,x.jpeg)
  }
 }
}
assert.equal(archive.size,24)
let minY=Infinity
for(let frame=0;frame<360;frame++){
 const input={state:'idle',time:1.3+frame/30,dt:frame?1/30:0,x:0,z:0,a:0}
 if(!frame){a.reset();b.reset()}
 a.update(input);b.update(input);updateBrush()
 a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true)
 for(let i=0;i<4;i++)assert.deepEqual(a.feet[i].paw.matrixWorld.elements,b.feet[i].paw.matrixWorld.elements)
 for(const name of ['豹躯','独角','颔'])assert.deepEqual(a.root.getObjectByName(name).matrixWorld.elements,b.root.getObjectByName(name).matrixWorld.elements)
 if(frame%5===0)b.root.traverse(t=>{
  if(t.material?.name!=='tail')return
  assert.equal(t.children.length,1)
  const pos=t.children[0].geometry.attributes.position,mt=t.matrixWorld.elements
  for(let i=0;i<pos.count;i++){
   const y=mt[1]*pos.getX(i)+mt[5]*pos.getY(i)+mt[9]*pos.getZ(i)+mt[13]
   minY=Math.min(minY,y)
  }
 })
}
assert(minY>0,'tail groom under ground')
console.log('24 matched captures, 360 idle poses, 72 tail groom samples',base,body,{minY})
