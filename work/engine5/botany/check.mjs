// Host-level replay checks. Use the regular scene, controls, body, water and
// camera; replace only the GPU submissions with world-matrix updates.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {makeBotany} from './index.mjs'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {makeRiver} from '../../engine3/river/route.mjs'

const nativeRandom=Math.random
let seed=192938
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
const renderer={
 shadowMap:{autoUpdate:true},extensions:{has:()=>false},
 setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(1280,720),
 setRenderTarget(){},render(scene){scene.updateMatrixWorld(true)}
}
let staticRoots
function engineFactory(r,scene,options){
 staticRoots=options.staticRoots
 return {meter:{reset(){}},track(){},resize(){},reset(){},render:s=>r.render(s)}
}
// The game captures its random function at module initialization. Seed
// this Node check alone, and leave application globals untouched.
let stage
try{
 Math.random=random
 const {makeStage}=await import('../../engine2/stage.mjs')
 stage=makeStage(renderer,{metrics:false,engineFactory})
 stage.select('path')
 stage.size(1280,720)
}finally{Math.random=nativeRandom}
const river=makeRiver(stage.game)
const {scene,camera}=stage.game.view
const water=staticRoots.find(o=>o.userData.water).userData.water
const ray=new T.Raycaster(),v=new T.Vector3()

const base=scene.children.slice()
function guard(callback){
 try{
  Math.random=()=>assert.fail('Host random stream was consumed')
  return callback()
 }finally{Math.random=nativeRandom}
}
function sample(){
 const layer=guard(()=>makeBotany(scene,{staticRoots}))
 const units=scene.children.slice(base.length)
 const hash=createHash('sha256')
 assert.equal(layer.stats.beds,units.length)
 assert(units.length<=6)
 assert.equal(new Set(units.map(u=>u.material)).size,1)
 assert(layer.stats.triangles<70000)
 for(const u of units){
  assert(!u.visible&&!u.material.transparent)
  const g=u.geometry,n=g.attributes.position.count
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,n)
   assert(a.array.every(Number.isFinite))
   hash.update(a.array)
  }
  assert(g.index.array.every(i=>i<n))
  hash.update(g.index.array)
  assert(g.attributes.e5Flex.array.every(t=>t>=0&&t*.106<.15))
 }
 const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader}
 units[0].material.onBeforeCompile(shader)
 assert(shader.fragmentShader.includes('float rib='))
 assert(!shader.fragmentShader.includes('\\n'))
 assert.equal(shader.uniforms.e5WindClock,water.passTime)
 assert(shader.vertexShader.includes('transformed.xz +='))
 for(const [x,z,r,k] of layer.footprints){
  assert(Math.abs(x)<28&&Math.abs(z)<28&&r>0&&k>0&&k<=1)
 }
 hash.update(JSON.stringify(layer.footprints))
 return {layer,units,digest:hash.digest('hex')}
}
const {units,layer,digest}=sample()
const tiers=new Set()
let rays=0,peak=0
const blocked=[]
const originalPositions=units.map(o=>o.geometry.attributes.position.array.slice())
function verify(name){
 camera.updateMatrixWorld(true)
 guard(()=>layer.update(true,camera,1/30))
 assert(units.every(o=>o.visible))
 const {selectedTriangles}=layer.stats
 assert.equal(selectedTriangles,units.reduce((s,o)=>s+o.geometry.drawRange.count/3,0))
 peak=Math.max(peak,selectedTriangles)
 tiers.add(units[0].geometry.drawRange.count)
 const {p}=stage.game.simulation
 // Raycaster sees the CPU rest mesh. Reconstruct the same bent positions
 // as the wind vertex shader without altering the source arrays. This
 // renderer is a test stub and has no live GPU buffers.
 const t=water.passTime.value
 units.forEach(({geometry:g},i)=>{
  const a=g.attributes.position.array,b=originalPositions[i],f=g.attributes.e5Flex.array
  for(let j=0;j<b.length;j+=3){
   const x=b[j],z=b[j+2]
   const gust=(.033*Math.sin(x*1.7+z*1.2-t*2.6)+.071*Math.sin(z*.42+x*.64-t*1.38))*f[j/3]
   a[j]=x+gust; a[j+2]=z+.17*gust
  }
 })
 const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0)
 for(const y of [.115,.85,1.7]) for(const offset of [-.19,0,.19]){
  v.set(p.x,y,p.z).sub(camera.position).addScaledVector(right,offset)
  ray.far=v.length()-.1
  ray.set(camera.position,v.normalize())
  const hit=ray.intersectObjects(units,false)[0]
  if(hit)blocked.push([name,y,offset,hit.object.name,hit.point.toArray()])
  rays++
 }
}
stage.frame(0,.65)
verify('path')
river.reset()
for(let i=0;i<=180;i++){
 river.step(i)
 stage.frame(i?1/30:0,i?1/30:.65)
 verify(i)
}
assert.equal(rays,182*9)
assert.deepEqual(blocked,[])
assert.equal(tiers.size,3)
guard(()=>layer.update(false,camera,0))
assert(units.every(o=>!o.visible))
assert.equal(layer.stats.selectedTriangles,0)
let disposed=0
for(const u of units)u.geometry.addEventListener('dispose',()=>disposed++)
units[0].material.addEventListener('dispose',()=>disposed++)
guard(()=>{layer.dispose();layer.dispose()})
assert.equal(disposed,units.length+1)
assert.deepEqual(scene.children,base)
const second=sample()
assert.equal(second.digest,digest)
second.layer.dispose()
console.log('Botany verified',JSON.stringify({digest,rays,peak,footprints:layer.footprints.length,...layer.stats}))
