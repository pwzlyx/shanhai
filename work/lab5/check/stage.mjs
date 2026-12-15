import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {makePair,checkPose,lenses} from '../stage.mjs'
const {A:a,B:b,comb:updateBrush}=makePair()
const mesh=b.root.getObjectByName('狰 · 肩胛、胸廓与前肢')
function topology(m){
 const edges=new Map(),g=m.geometry,I=g.index.array,N=g.attributes.position.count
 for(let k=0;k<I.length;k++){
  const q=I[k],r=I[k%3===2?k-2:k+1]
  assert(q<N&&q!==r)
  const id=Math.min(q,r)*N+Math.max(q,r)
  const w=edges.get(id)??[0,0]
  w[0]++;w[1]+=q<r?1:-1;edges.set(id,w)
 }
 assert.equal(N-edges.size+I.length/3,2)
 for(const [n,d] of edges.values()){assert.equal(n,2);assert.equal(d,0)}
 for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite))
 const {skinWeight:w,skinIndex:j}=g.attributes
 for(let k=0;k<N;k++){
  let sum=0
  for(let c=0;c<4;c++){
   const weight=w.getComponent(k,c)
   sum+=weight
   assert(weight>=0&&j.getComponent(k,c)<m.skeleton.bones.length)
  }
  assert(Math.abs(sum-1)<1e-5)
 }
 console.log({vertices:N,edges:edges.size,triangles:I.length/3,bones:m.skeleton.bones.length})
}
topology(mesh)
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
assert.equal(base.visible,224930)
const archive=new Map()
for(const dir of ['','clay/']){
 const read=f=>readFileSync(new URL('../frames/'+dir+f,import.meta.url))
 const frames=JSON.parse(read('stats.json')).frames
 assert.equal(frames.length,2*Object.keys(lenses).length)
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
assert.equal(archive.size,36)
const point=new Vector3()
function confirmPose(){
 a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true)
 for(let i=0;i<4;i++)for(const key of ['upper','lower','wrist','paw']){
  assert.deepEqual(a.feet[i][key].matrixWorld.elements,b.feet[i][key].matrixWorld.elements,key)
 }
 for(const name of ['豹躯','独角','颔'])assert.deepEqual(a.root.getObjectByName(name).matrixWorld.elements,b.root.getObjectByName(name).matrixWorld.elements)
}
for(const pose of ['stride','lift']){
 for(const sample of (pose==='stride'?[0,12,33,54,78]:[0,23,47,72,100])){
  checkPose(a,pose,sample);checkPose(b,pose,sample)
  updateBrush();confirmPose()
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
   mesh.getVertexPosition(i,point)
   assert(Number.isFinite(point.lengthSq()))
  }
 }
}
let minY=Infinity
for(let frame=0;frame<360;frame++){
 const input={state:'idle',time:1.3+frame/30,dt:frame?1/30:0,x:0,z:0,a:0}
 if(!frame){a.reset();b.reset()}
 a.update(input);b.update(input);updateBrush()
 confirmPose()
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
console.log('36 matched captures, 10 pose samples, 360 idle poses, 72 tail groom samples',base,body,{minY})
