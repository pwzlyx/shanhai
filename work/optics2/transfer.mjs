// node work/optics2/transfer.mjs [--check]
// Reconstruct two known Form II support meshes. This tests structure
// retention only. It does not compare either mesh to a design painting.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {Vector3} from 'three'
import {generate} from '../form2/core/envelope.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {beastProfile} from '../form2/profiles/beast.mjs'
import {geometryErrors} from './geometry.mjs'
import {inputAngles,observe,training} from './observations.mjs'
import {reconstruct} from './reconstruct.mjs'
import {study} from './scene.mjs'

const modes=['mask','depth'],step=.0025,radius=.20
const cameras=study.cameras.filter(c=>c.role==='test')
const next=i=>i%3===2?i-2:i+1

// Retain even tiny detached components in the scores and disclose them.
// Check oriented edge pairing and complete single fans at each vertex.
function topology(mesh){
 const {position,normal}=mesh.attributes,f=mesh.index.array,n=position.count
 assert.equal(n,normal.count)
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 assert(f.length>0&&f.length%3===0)
 const parent=Int32Array.from({length:n},(_,i)=>i)
 function root(i){
  while(parent[i]!==i)i=parent[i]=parent[parent[i]]
  return i
 }
 const edges=new Map(),first=new Int32Array(n).fill(-1)
 for(let i=0;i<f.length;i++){
  const a=f[i],b=f[next(i)],key=a*n+b
  assert(a<n&&b<n&&a!==b&&!edges.has(key),'invalid or repeated directed edge')
  edges.set(key,i)
  first[a]=i
  parent[root(a)]=root(b)
 }
 let corners=0
 for(const start of first){
  assert(start>=0)
  let i=start
  do{
   const opposite=edges.get(f[next(i)]*n+f[i])
   assert(opposite!==undefined,'open edge')
   i=next(opposite)
   corners++
  }while(i!==start)
 }
 assert.equal(corners,f.length,'pinched vertex')
 const components=new Map()
 for(let i=0;i<f.length;i+=3){
  const id=root(f[i])
  components.set(id,(components.get(id)||0)+1)
 }
 return {vertices:n,triangles:f.length/3,componentTriangles:[...components.values()].sort((a,b)=>b-a)}
}

export function build(profile){
 const {geometry:source}=generate(profile)
 const center=source.boundingBox.getCenter(new Vector3())
 const diagonalM=source.boundingBox.getSize(new Vector3()).length()
 const scale=radius/source.boundingSphere.radius
 source.translate(-center.x,-center.y,-center.z)
 source.scale(scale,scale,scale)
 // This sphere bounds every orthographic projection at every angle,
 // independent of the held-out views. No per-pose or per-view rescaling.
 const maps=training(source,384)
 assert.equal(maps.length,16)
 assert(maps.every(m=>m.size===384&&m.span===.48))
 const binary=maps.map(m=>({...m,depth:m.depth.map(z=>Number.isFinite(z)?0:-Infinity)}))
 const shapes={source,mask:reconstruct(binary,{mode:'mask',step}),depth:reconstruct(maps,{mode:'depth',step})}
 const meshes={}
 for(const [name,g] of Object.entries(shapes)){
  const bound=g.boundingSphere
  assert(bound.center.length()+bound.radius<Math.min(.23,study.span/2,maps[0].span/2)-step,'clipped mesh')
  meshes[name]=topology(g)
 }
 return {id:profile.id,shapes,info:{centerM:center.toArray(),diagonalM,scale,originalStepMM:1000*step/scale,meshes}}
}

export function buildSubjects(){
 return {human:build(humanProfile()),zheng:build(beastProfile())}
}

function evaluate({shapes,info}){
 const views={},mean={}
 for(const {id,yaw,pitch} of cameras){
  const image=g=>observe(g,yaw,pitch,study.size,study.span,true)
  const ref=image(shapes.source)
  views[id]={yaw,pitch}
  for(const mode of modes){
   const m=geometryErrors(ref,image(shapes[mode]))
   // Restore original model units after the uniform fit to the grid.
   m.depthMeanMM/=info.scale
   m.depthP95MM/=info.scale
   m.depthMeanPctDiagonal=100*m.depthMeanMM/(1000*info.diagonalM)
   views[id][mode]=m
  }
 }
 for(const mode of modes){
  mean[mode]={}
  for(const key of ['iou','depthMeanMM','depthMeanPctDiagonal','normalMeanDeg']){
   const values=Object.values(views).map(v=>v[mode][key])
   assert(values.every(Number.isFinite))
   mean[mode][key]=values.reduce((s,x)=>s+x,0)/values.length
  }
 }
 for(const g of Object.values(shapes))g.dispose()
 return {...info,mean,views}
}

function run(){
 assert.equal(cameras.length,3)
 assert.equal(inputAngles.length,16)
 for(const c of cameras)assert(!inputAngles.some(([a,b])=>a===c.yaw&&b===c.pitch))
 const report={
  scope:'Form II neutral support meshes only. Measures structure retention, not agreement with concept art.',
  protocol:{
   training:{angles:inputAngles,size:384,span:.48},
   heldOut:{size:study.size,span:study.span,mean:'Three views weighted equally. IoU uses union. Absolute ray depth and normal angle use common hits only.'},
   normalization:'Subtract AABB centre and scale uniformly to sphere radius. Report depths in original millimetres and percent of original AABB diagonal.',
   radius,step,
   reconstruction:createHash('sha256').update(readFileSync(new URL('reconstruct.mjs',import.meta.url))).digest('hex')
  }
 }
 // Complete all reconstruction before casting any held-out rays.
 const subjects=buildSubjects()
 for(const subject of Object.values(subjects)){
  const result=evaluate(subject)
  report[subject.id]=result
  console.log(subject.id,result.mean)
 }
 const data=JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(9):v,2)+'\n'
 const output=new URL('transfer.json',import.meta.url)
 if(process.argv.includes('--check'))assert.equal(data,readFileSync(output,'utf8'))
 else writeFileSync(output,data)
}
if(process.argv[1]===fileURLToPath(import.meta.url))run()
