import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {makeMaterials,validateSurface,surfaceChannels} from './index.mjs'
import {identify} from './host.mjs'
import {planGeometry} from '../geometry/host.mjs'

const material=options=>new T.MeshStandardMaterial(options)
const preset={kind:'rock',wetness:.45,tileMeters:1.3}
function bind(m){
 const s={...T.ShaderLib.standard,uniforms:{}}
 m.onBeforeCompile(s)
 return s
}

test('Reject nonphysical ranges, misspellings, invalid projections and flags',()=>{
 const m=material()
 for(const patch of [{kind:'default'},{wetness:-1},{wetness:1.1},{detail:NaN},{normalStrength:Infinity},
   {projection:'uvv'},{uvMeters:2},{swapUV:1},{protectGloss:'no'},{tileMeters:0},{wetnes:.3}]){
  assert.throws(()=>validateSurface(m,{...preset,...patch}))
 }
 for(const invalid of [{roughness:1.01},{metalness:-.01},{transparent:true},{depthWrite:false}]){
  assert.throws(()=>validateSurface(material(invalid),preset))
 }
 assert.throws(()=>validateSurface(new T.MeshLambertMaterial(),preset))
 assert.throws(()=>makeMaterials(new T.Scene(),{surfaces:[m]}))
 assert.throws(()=>makeMaterials({},{}))
 assert(Object.isFrozen(validateSurface(m,preset)))
})

test('Three r180 base color and data layout, including packed ORM and uv1',()=>{
 assert.deepEqual(surfaceChannels,{map:'rgb',normalMap:'xyz',roughnessMap:'g',metalnessMap:'b',aoMap:'r'})
 const map=new T.Texture(),orm=new T.Texture(),normal=new T.Texture()
 const m=material({map,normalMap:normal,roughnessMap:orm,metalnessMap:orm,aoMap:orm})
 assert.throws(()=>validateSurface(m,preset),/color space/)
 validateSurface(m,{...preset,mapSpace:'linear'})
 map.colorSpace=T.SRGBColorSpace
 validateSurface(m,preset)
 orm.colorSpace=T.SRGBColorSpace
 assert.throws(()=>validateSurface(m,preset),/NoColorSpace/)
 orm.colorSpace=T.NoColorSpace;orm.format=T.RGFormat
 assert.throws(()=>validateSurface(m,preset),/channel/)
 orm.format=T.RGBAFormat
 normal.colorSpace=T.SRGBColorSpace
 assert.throws(()=>validateSurface(m,preset),/NoColorSpace/)
 normal.colorSpace=T.NoColorSpace;m.normalScale.y=-1
 assert.throws(()=>validateSurface(m,preset),/normalScale.y/)
 m.normalScale.y=1;orm.channel=4
 assert.throws(()=>validateSurface(m,preset),/UV channel/)
 orm.channel=1
 const mesh=new T.Mesh(new T.PlaneGeometry(),m)
 const scene=new T.Scene().add(mesh),surfaces=new Map([[m,preset]])
 assert.throws(()=>makeMaterials(scene,{surfaces}),/uv1/)
 mesh.geometry.setAttribute('uv1',mesh.geometry.attributes.uv.clone())
 makeMaterials(scene,{surfaces}).dispose()
})

test('Original callback, cache separation, shared textures, reversible enable and lifetime',()=>{
 const scene=new T.Scene(),a=material(),b=material(),ignored=material()
 scene.add(new T.Mesh(new T.BoxGeometry(),a),new T.Mesh(new T.BoxGeometry(),b))
 const surfaces=new Map([[a,preset],[b,{...preset,projection:'uv',swapUV:true}]])
 const before=a.onBeforeCompile=function(shader){shader.uniforms.existing={value:1}}
 const baseKey=a.customProgramCacheKey
 const layer=makeMaterials(scene,{surfaces})
 const untouched=ignored.onBeforeCompile
 for(const m of [a,a,b,ignored])layer.install(m)
 assert.equal(ignored.onBeforeCompile,untouched)
 assert.equal(layer.stats.materials,2)
 assert.equal(layer.stats.textures,1)
 assert.notEqual(a.customProgramCacheKey(),b.customProgramCacheKey())
 const x=bind(a),y=bind(b)
 assert.equal(x.uniforms.existing.value,1)
 assert.equal(x.uniforms.sh4Field.value,y.uniforms.sh4Field.value)
 assert.match(y.vertexShader,/sh4UV=uv/)
 assert.equal(x.fragmentShader.split('if(sh4Physical)').length,2)
 assert(x.fragmentShader.indexOf('if(sh4Physical)')<x.fragmentShader.indexOf('#include <lights_physical_fragment>'))
 const texture=x.uniforms.sh4Field.value
 let disposed=0;texture.addEventListener('dispose',()=>disposed++)
 layer.setEnabled(false)
 assert(!x.uniforms.sh4Physical.value&&!y.uniforms.sh4Physical.value)
 assert.throws(()=>layer.setEnabled('true'))
 layer.setEnabled(true)
 assert(x.uniforms.sh4Physical.value)
 layer.dispose();layer.dispose()
 assert.equal(disposed,1);assert.equal(a.onBeforeCompile,before);assert.equal(a.customProgramCacheKey,baseKey)
 assert.throws(()=>layer.install(a),/disposed/)
})

test('Both demo worlds including outcrops are registered without remapping water or foliage',async()=>{
 globalThis.document={createElement:()=>createCanvas(32,32)}
 globalThis.window={devicePixelRatio:1}
 const renderer={shadowMap:{},extensions:{has:()=>false},setPixelRatio(){},setSize(){},render(s){s.updateMatrixWorld(true)}}
 function engineFactory(renderer,scene,options){
  const {batches}=planGeometry(scene,options)
  const {mesh}=batches[0]()
  scene.add(mesh)
  const surfaces=identify(scene,options)
  const standard=options.sky?'山门 · 湿石':'碎岩'
  const original=scene.children.find(o=>o.name===standard||o.material?.name===standard)
  assert.equal(surfaces.get(mesh.material).tileMeters,surfaces.get(original.material).tileMeters)
  const system=makeMaterials(scene,{surfaces})
  for(const m of surfaces.keys()){
   system.install(m)
   const shader=bind(m)
   assert.match(shader.fragmentShader,/if\(sh4Physical\)/)
   assert(!['山门 · 浅水','山门 · 叶','山门 · 石面潮痕'].includes(m.name))
  }
  assert.equal(system.stats.materials,options.sky?8:6)
  assert.equal(system.stats.textures,3)
  assert.equal(system.stats.bytes,3*1024**2)
  console.log(options.sky?'gate':'valley',JSON.stringify(system.stats))
  system.dispose()
  return {meter:{reset(){}},track(){},resize(){},reset(){},render:s=>renderer.render(s)}
 }
 const {makeStage}=await import('../../engine2/stage.mjs')
 const api=makeStage(renderer,{metrics:false,engineFactory})
 api.select('gate');api.select('path')
})
