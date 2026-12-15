// Read-only integration checks for the surface pass. No browser or GPU required.
import * as T from 'three'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from '../character/sculpt.mjs'
import {refineFur} from './fur.mjs'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const list=actor=>{const meshes=[];actor.root.traverse(m=>{if(m.isMesh)meshes.push(m)});return meshes}
const a=sculptZheng(makeBeast()),b=sculptZheng(makeBeast()),prior=list(a),work=list(b)
const reads=m=>[m.material,m.geometry,m.geometry.index.count,m.geometry.attributes.position,m.geometry.attributes.uv,m.geometry.attributes.skinWeight]
const before=work.map(reads)
const fur=ms=>ms.find(m=>m.material.name==='pelt').material.map
const pigment=ms=>fur(ms).image.data
const baseline=hash(pigment(prior))
assert.equal(hash(pigment(work)),baseline)
assert.notEqual(fur(prior),fur(work))
const t=performance.now()
assert.equal(refineFur(b),b)
const elapsed=performance.now()-t
assert.equal(hash(pigment(prior)),baseline)
assert.notEqual(hash(pigment(work)),baseline)
let changed=0
const from=pigment(prior),to=pigment(work)
for(let k=0;k<from.length;k++){
 if(k%4!==2)assert.equal(from[k],to[k])
 else if(from[k]!==to[k])changed++
}
assert(changed>0)
const mats=new Set(work.map(o=>o.material))
const tails=work.filter(o=>o.material.name==='tail')
assert.equal(tails.length,5)
assert.equal(new Set(tails.map(m=>m.geometry.attributes.coatPart.getX(0))).size,5)
let bytes=0
const mversion=[...mats].map(m=>m.version)
assert.equal(refineFur(b),b)
assert.deepEqual(mversion,[...mats].map(m=>m.version))
assert.equal(list(b).length,work.length)
for(let i=0;i<work.length;i++){
 const m=work[i],g=m.geometry
 before[i].forEach((value,j)=>assert.equal(reads(m)[j],value))
 if(['pelt','mane','tail'].includes(m.material.name)){
  const attr=g.attributes.coatPart
  assert.equal(attr.count,g.attributes.position.count)
  bytes+=attr.array.byteLength
  if(m.material.name!=='tail')for(const key of ['hairLayer','hairWidth','coatRegion'])assert.equal(g.attributes[key].count,attr.count)
 }
}
const keys=new Set()
for(const m of mats){
 const s={...T.ShaderLib.standard}
 m.onBeforeCompile(s)
 assert(!s.fragmentShader.includes('undefined'))
 assert.equal(s.fragmentShader.split('#include <opaque_fragment>').length,2)
 if(['pelt','mane','tail'].includes(m.name)){
  assert(s.vertexShader.includes('coatPart'))
  assert(s.fragmentShader.includes('zSweep'))
  assert(!s.fragmentShader.includes('roughnessmap_fragment'))
 }else if(m.name==='iris'){
  assert(s.fragmentShader.includes('zWorldR'))
  assert(!s.fragmentShader.includes('vec2 reflected=eye'))
 }else assert(s.fragmentShader.includes('surfaceRoughness=clamp'))
 keys.add(m.customProgramCacheKey())
}
assert.equal(keys.size,8)
const track=actor=>{
 const x=[]
 actor.root.traverse(m=>{
  if(m.isBone||m.name.endsWith('.paw'))x.push(...m.matrixWorld.elements)
  if(m.material?.name==='tail')x.push(hash(m.geometry.attributes.position.array),hash(m.geometry.attributes.normal.array))
 })
 return x
}
let frames=0
for(const state of ['idle','chase','wind','attack','recover','dead']){
 for(let j=0;j<30;j++){
  const pose={time:frames/60,dt:1/60,t:j/29,move:'claw',state,x:0,z:frames*.02,a:frames/140,speed:state==='chase'?.81:0,broken:frames>=120}
  for(const actor of [a,b]){actor.update(pose);actor.root.updateMatrixWorld(true)}
  assert.deepEqual(track(a),track(b))
  frames++
 }
}
refineFur(a)
assert.equal(hash(pigment(prior)),hash(pigment(work)))
console.log('SURFACE_OK',mats.size,'materials,',work.length,'meshes,',frames,'poses,',tails.length,'independent tail phases')
console.log('Changed B-channel texels',changed,'part tags',bytes,'bytes, initial setup',elapsed.toFixed(1),'ms on this CPU')
