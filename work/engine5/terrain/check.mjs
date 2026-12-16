// CPU geometry and host-state checks. The separate E5 renderer suite checks
// shader compilation, pixel output and the complete A/B switch under ANGLE.
import * as T from 'three'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {makeGeometry} from '../../engine4/geometry/index.mjs'
import {planGeometry} from '../../engine4/geometry/host.mjs'
import {identify} from '../../engine4/materials/host.mjs'
import {makeRiver} from '../../engine3/river/route.mjs'
import {makeTerrain} from './index.mjs'

globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
const native=Math.random
let seed=192938
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const digest=data=>createHash('sha256').update(data).digest('hex')
const evidence={views:{}}
const W=1280,H=720
let checkView
const renderer={
 shadowMap:{autoUpdate:true},extensions:{has:()=>false},
 setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(W,H),
 setRenderTarget(t){this.target=t},
 render(scene,camera){
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true)
  scene.onBeforeRender(this,scene,camera,this.target)
  try{checkView?.(camera)}finally{scene.onAfterRender(this,scene,camera)}
 }
}
let old,added,geo,terrain,bed,before,after,scene,originalMask
let enabled=false,botany=false
function engineFactory(r,s,options){
 scene=s;before=s.onBeforeRender;after=s.onAfterRender
 const initial=seed
 terrain=makeTerrain(s,{...options,renderer:r,botanyFootprints:[[-8.24,-13.64,.43,.60],[2.1,6.77,.17,.44]],botanyEnabled:()=>botany})
 assert.equal(initial,seed,'terrain changed host RNG')
 geo=makeGeometry(s,{...options,layout:planGeometry(s,options)})
 old=s.getObjectByName('层岩 · 冲蚀与节理')
 added=s.getObjectByName('西涧 · 沉积断层')
 originalMask=old.layers.mask
 assert(identify(s,options).has(added.material))
 assert(!added.visible)
 bed=s.children.find(o=>o.userData.water).userData.water.bedData.value
 function prepare(camera){
  terrain.update(enabled,camera,0)
  geo.update(camera,H,true)
 }
 return {meter:{reset(){}},track(){},resize(){},reset(){},prepare,render:(world,camera)=>r.render(world,camera)}
}
// Every edge in the finest mesh must occur twice, with opposite winding.
// Verify burial on every connected component, including tiny splinters.
function topology(g){
 const p=g.attributes.position,n=g.attributes.normal,ids=g.index.array
 const count=p.count,parents=Uint32Array.from({length:count},(_,i)=>i)
 const edges=new Map()
 function root(i){
  while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
  return i
 }
 function edge(a,b){
  assert(a!==b&&a<count&&b<count)
  const key=a<b?a*count+b:b*count+a
  if(edges.has(key)){
   assert.equal(edges.get(key),a>b,'edge with inconsistent winding')
   edges.set(key,null)
  }else edges.set(key,a<b)
  parents[root(a)]=root(b)
 }
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2]
  edge(a,b);edge(b,c);edge(c,a)
 }
 for(const v of edges.values())assert.equal(v,null,'open edge')
 const pieces=new Map(),point=new T.Vector3()
 for(let j=0;j<count;j++){
  point.fromBufferAttribute(n,j)
  assert(Math.abs(point.length()-1)<1e-5,'bad normal')
  const id=root(j)
  if(!pieces.has(id))pieces.set(id,new T.Box3())
  pieces.get(id).expandByPoint(point.fromBufferAttribute(p,j))
 }
 let deepest=0,highest=0
 for(const b of pieces.values()){
  assert(b.min.y<-.005&&b.max.y>.001,'rock missing the bed')
  deepest=Math.min(deepest,b.min.y);highest=Math.max(highest,b.max.y)
 }
 assert.equal(terrain.stats.pieces,pieces.size)
 assert.equal(terrain.stats.triangles,ids.length/3)
 evidence.mesh={vertices:count,triangles:ids.length/3,pieces:pieces.size,pairedEdges:edges.size,deepest,highest}
 return [...pieces.values()]
}
function switches(stage){
 const original=bed.image.data,h=digest(original)
 const masks=new Set()
 for(const [stone,plant] of [[false,false],[true,false],[true,true],[false,true],[false,false]]){
  enabled=stone;botany=plant
  stage.frame(0)
  assert.equal(added.visible,stone)
  assert.equal(old.layers.mask,stone?0:originalMask)
  assert.equal(terrain.stats.replaced,stone)
  const buffer=bed.image.data,version=bed.version
  masks.add(digest(buffer))
  if(!stone&&!plant){assert.equal(buffer,original);assert.equal(digest(buffer),h)}
  else assert.notEqual(buffer,original)
  for(let i=0;i<buffer.length;i+=4){
   assert(original[i]===buffer[i]&&original[i+1]===buffer[i+1]&&original[i+2]===buffer[i+2])
   assert(buffer[i+3]<=original[i+3])
  }
  stage.frame(0)
  assert.equal(bed.version,version,'unchanged mask re-uploaded')
 }
 assert.equal(masks.size,4)
 evidence.maskStates=masks.size
 evidence.originalBed=h
}
function views(stage){
 enabled=true
 for(const name of ['bank','path','valley']){
  stage.select(name);stage.size(W,H)
  const {main,mirror}=terrain.stats
  const streams=new Set()
  checkView=camera=>{
   const sample=camera===stage.camera?main:mirror
   assert.equal(added.geometry.drawRange.count,3*sample.rockTriangles)
   assert.equal(sample.draws,1)
   streams.add(added.geometry.index)
   assert(!old.layers.test(camera.layers))
  }
  stage.frame(0,name==='path'?.65:0)
  checkView=null
  assert.equal(streams.size,2,'mirror and main indices must be distinct')
  evidence.views[name]=[main,mirror].map(({visible,culled,visibleFull,triangles,near,medium,far})=>
   ({visible,culled,visibleFull,triangles,near,medium,far}))
  stage.frame(0)
  assert.equal(main.uploaded+mirror.uploaded,0)
 }
}
function traverse(stage,boxes){
 stage.select('path');stage.size(W,H)
 const run=makeRiver(stage.game),ray=new T.Raycaster(),v=new T.Vector3()
 let tests=0,hits=0,clearance=Infinity,direct=0,mirror=0
 function sight(camera){
  if(camera!==stage.camera)return
  const {p}=stage.game.simulation
  for(const y of [.13,.87,1.73]){
   v.set(p.x,y,p.z).sub(camera.position)
   ray.far=v.length()-.12
   ray.set(camera.position,v.normalize())
   tests++
   if(ray.intersectObject(added,false).length)hits++
  }
 }
 run.reset()
 for(let i=0;i<=180;i++){
  checkView=i?sight:null
  run.step(i);stage.frame(i?1/30:0,i?1/30:.65)
  checkView=null
  if(!i)continue
  sight(stage.camera)
  const {p}=stage.game.simulation
  v.set(p.x,0,p.z)
  for(const box of boxes)clearance=Math.min(clearance,box.distanceToPoint(v))
  direct+=terrain.stats.main.triangles
  mirror+=terrain.stats.mirror.triangles
 }
 evidence.route={tests,hits,clearance,meanMain:Math.round(direct/180),meanMirror:Math.round(mirror/180)}
 assert.equal(tests,1080)
 assert.equal(hits,0)
 assert(clearance>.42,'movement corridor too narrow, clearance '+clearance)
}
try{
 Math.random=random
 const {makeStage}=await import('../../engine2/stage.mjs')
 const stage=makeStage(renderer,{metrics:false,engineFactory})
 stage.select('bank');stage.size(W,H)
 const boxes=topology(added.geometry)
 switches(stage);views(stage);traverse(stage,boxes)
 geo.dispose();terrain.dispose();terrain.dispose()
 assert.equal(digest(bed.image.data),evidence.originalBed)
 assert.equal(old.layers.mask,originalMask)
 assert(!scene.children.includes(added))
 assert.equal(scene.onBeforeRender,before);assert.equal(scene.onAfterRender,after)
 console.log(JSON.stringify(evidence,null,2))
}finally{Math.random=native}
