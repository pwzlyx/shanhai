import assert from 'node:assert/strict'
import * as T from 'three'
import {relief} from './relief.mjs'
import {material,validateMaterial} from './material.mjs'

const bad=[null,[],{},'hide',{stock:'linen'},{stock:'constructor'},...[
 {color:'#abdef1'},{color:NaN},{color:-1},{color:0x1000000},{color:3.4},
 {scale:0},{scale:Infinity},{scale:-1},{scale:'1'},{wet:-.1},{wet:null},
 {roughness:Infinity},{roughness:2.1},{wear:1.1},{wear:false},{repeat:2}
].map(e=>({stock:'hide',...e}))]
for(const spec of bad){
 assert.throws(()=>validateMaterial(spec),/material/)
 assert.throws(()=>material(spec),/material/)
}

function shaderOf(m){
 const shader={...T.ShaderLib.physical,uniforms:{}}
 m.onBeforeCompile(shader)
 const s=shader.fragmentShader
 assert(!s.includes('#include <color_fragment>'),'mask applied as an RGB dye')
 assert(s.includes('shMask=clamp(vColor.rgb,0.,1.)'))
 for(const pair of [
  ['#include <map_fragment>','sampledDiffuseColor.r'],
  ['#include <metalnessmap_fragment>','float shOxide'],
  ['#include <normal_fragment_maps>','mix(nonPerturbedNormal,normal'],
  ['#include <lights_physical_fragment>','material.sheenColor*='],
  ['reflectedLight.indirectDiffuse*=shMask.r','#include <opaque_fragment>']
 ]){
  const [a,b]=pair.map(t=>s.indexOf(t))
  assert(a>=0&&b>a,pair.join(' before '))
 }
 return shader
}

const counts={}
for(const stock of ['hide','metal','wool','twill']){
 const source=relief(stock)
 const options=Object.freeze({stock,scale:2.5,wet:1,wear:.8,roughness:1.2,color:0x652115})
 const dry=material({stock}),wet=material(options),copy=wet.clone()
 const metal=stock==='metal',cloth=stock==='wool'||stock==='twill'
 assert(wet instanceof T.MeshPhysicalMaterial&&wet.vertexColors)
 assert.equal(wet.color.getHex(),options.color)
 assert.equal(wet.metalness,+metal)
 assert.equal(wet.sheen>0,cloth)
 assert(wet.normalScale.x<dry.normalScale.x&&wet.clearcoat>dry.clearcoat)
 assert.deepEqual(wet.defaultAttributeValues.color,[1,0,1])
 assert.deepEqual(shaderOf(wet).uniforms.shFinish.value.toArray().slice(0,2),[.8,1])
 assert.deepEqual(shaderOf(dry).uniforms.shFinish.value.toArray().slice(0,2),[0,0])
 assert.equal(shaderOf(copy).fragmentShader,shaderOf(wet).fragmentShader)
 assert.equal(shaderOf(copy).uniforms.shFinish.value.w,1.2)
 assert.equal(copy.customProgramCacheKey(),wet.customProgramCacheKey())
 let released=0
 for(const k of ['map','roughnessMap','normalMap']){
  assert.equal(wet[k].source,source[k].source)
  assert.equal(wet[k].colorSpace,T.NoColorSpace)
  assert.notEqual(wet[k],dry[k])
  assert.notEqual(wet[k],copy[k])
  copy[k].repeat.setScalar(.39)
  assert.deepEqual(wet[k].repeat.toArray(),[2.5,2.5])
  assert.deepEqual(source[k].repeat.toArray(),[1,1])
  assert.deepEqual(dry[k].repeat.toArray(),[1,1])
  source[k].addEventListener('dispose',()=>assert.fail('shared sampler disposed'))
  wet[k].addEventListener('dispose',()=>released++)
 }
 assert.equal(wet.metalnessMap,metal?wet.roughnessMap:null)
 assert.equal(copy.metalnessMap,metal?copy.roughnessMap:null)
 // Independently check the generated channels. On metal, worn oxide has a
 // lower metallic fraction and higher roughness than the surrounding alloy.
 const {data}=source.roughnessMap.image
 let oxidized=0,oxideSum=0,clean=0,alloySum=0,rough=0
 for(let i=0;i<data.length;i+=4){
  const g=data[i+1],b=data[i+2]
  rough+=g
  if(!metal){assert.equal(b,0);continue}
  if(b<50){oxidized++;oxideSum+=g}
  if(b>248){clean++;alloySum+=g}
 }
 if(metal)assert(oxidized&&clean&&oxideSum/oxidized>alloySum/clean)
 counts[stock]={meanRoughness:+(4*rough/(255*data.length)).toFixed(3),oxidized,clean}
 wet.dispose();copy.dispose();dry.dispose()
 assert.equal(released,3)
}
assert(counts.wool.meanRoughness>counts.twill.meanRoughness)
console.log({rejected:bad.length,stock:counts})
