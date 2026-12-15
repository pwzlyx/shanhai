// Run with node --test. Trace the real attachments at representative sizes.
// These are logical writes, not a GPU timing or a memory-controller counter.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeOptics,makeMotion,filter} from './index.mjs'
import {makeOptics as previous} from '../../engine3/core/optics.mjs'
import {filter as previousClip} from '../../engine3/core/history.mjs'

function trace(){
 const calls=[],stages=[]
 let target=null,current=''
 const renderer={
  getRenderTarget(){return target},
  setRenderTarget(next){target=next},
  render(scene){
   const mesh=scene.children[0],mat=mesh.material
   calls.push({stage:current,target,material:mat,vertices:mesh.geometry.attributes.position.count,
    source:mat.uniforms.src?.value,prior:mat.uniforms.prior?.value})
  }
 }
 function pass(label,fn){
  assert.equal(current,'')
  current=label;stages.push(label)
  try{return fn()}finally{current=''}
 }
 return {renderer,pass,calls,stages}
}

function bytes(target){
 const {format,type}=target.texture
 let size
 if(format===T.RGBFormat){
  assert.equal(type,T.UnsignedInt101111Type)
  size=4
 }else{
  assert([T.RGBAFormat,T.RGFormat].includes(format))
  assert([T.HalfFloatType,T.UnsignedByteType].includes(type))
  size=(format===T.RGFormat?2:4)*(type===T.HalfFloatType?2:1)
 }
 return target.width*target.height*size
}
function opticalCost(make,w,h,hdr){
 const {renderer,pass,calls,stages}=trace()
 const film=make(renderer,hdr,pass)
 film.render(new T.Texture(),w,h,{auto:true,ev:0,clarity:.16},1/60,false)
 assert.deepEqual(stages,['测光与适应','高光扩散','最终合成'])
 assert.equal(calls.length,5)
 assert.equal(calls[4].target,null)
 assert.equal(calls[4].prior,calls[1].target.texture)
 const {material,vertices}=calls[4]
 const vertexGain=material.vertexShader.includes('texelFetch(prior,')
 const fsGain=!material.fragmentShader.includes('#define VERTEX_GAIN')&&material.fragmentShader.includes('automatic?priorEV()')
 assert.notEqual(vertexGain,fsGain)
 const result={
  exposureReads:vertexGain?vertices:w*h,
  meterBytes:bytes(calls[0].target)+bytes(calls[1].target),
  bloomBytes:bytes(calls[2].target)+bytes(calls[3].target),
  fullSizeWrites:calls.filter(c=>!c.target||c.target.width*c.target.height===w*h).length,
  triangles:calls.reduce((n,c)=>n+(c.vertices===3?1:2),0)
 }
 film.dispose()
 return result
}
for(const [w,h,pixels] of [[1280,720,61200],[1920,1080,137640]])for(const hdr of [true,false]){
 test('attachment budget '+w+'x'+h+' '+(hdr?'HDR':'RGBA8'),()=>{
  const a=opticalCost(previous,w,h,hdr),b=opticalCost(makeOptics,w,h,hdr)
  assert.deepEqual(a,{exposureReads:w*h,meterBytes:hdr?516:260,bloomBytes:pixels*(hdr?8:4),fullSizeWrites:1,triangles:10})
  assert.deepEqual(b,{exposureReads:w===1280?w*h:3,meterBytes:hdr?258:130,bloomBytes:pixels*4,fullSizeWrites:1,triangles:5})
 })
}
test('freeze, reset, manual exposure and diagnostics skip only the expected work',()=>{
 const {renderer,pass,calls,stages}=trace()
 const film=makeOptics(renderer,true,pass)
 const src=new T.Texture()
 function draw(dt=0,auto=true,debug=false){
  calls.length=stages.length=0
  film.render(src,321,181,{auto,ev:0,clarity:.16},dt,debug)
  return [...stages]
 }
 assert.deepEqual(draw(),['测光与适应','高光扩散','最终合成'])
 const first=calls[1].target
 assert.deepEqual(draw(),['高光扩散','最终合成'])
 assert.equal(calls.at(-1).prior,first.texture)
 assert.deepEqual(draw(1/30),['测光与适应','高光扩散','最终合成'])
 assert.notEqual(calls[1].target,first)
 assert.equal(calls[1].prior,first.texture)
 assert.deepEqual(draw(1/30,false),['高光扩散','最终合成'])
 assert.deepEqual(draw(1/30,true,true),['最终合成'])
 film.reset();draw()
 assert.equal(calls[1].material.uniforms.delta.value,-1)
 assert.equal(calls[1].prior,calls[0].target.texture)
 film.dispose()
})
test('history keeps E3 when disabled, four exact taps and prior target is restored',()=>{
 const {renderer,pass,calls,stages}=trace()
 const camera=new T.PerspectiveCamera(45,16/9,.03,220)
 const prior=new T.WebGLRenderTarget(16,16)
 renderer.setRenderTarget(prior)
 let enabled=false
 const motion=makeMotion(renderer,true,{pass,enabled:()=>enabled})
 const src=new T.Texture(),z=new T.DepthTexture(320,180)
 for(let i=0;i<3;i++){
  enabled=i===1
  motion.jitter(camera,320,180,i)
  const image=motion.resolve(src,z,camera,320,180,true)
  camera.updateProjectionMatrix()
  assert.equal(calls.at(-1).target.texture,image)
  assert.equal(renderer.getRenderTarget(),prior)
  const shader=calls.at(-1).material.fragmentShader
  if(!enabled)assert(shader.includes(previousClip))
  else{
   assert(shader.includes(filter))
   assert.equal(filter.match(/texelFetch\(currentRGB/g).length,4)
   assert(!filter.includes('for('))
  }
 }
 assert.equal(motion.stats.history,3)
 assert.deepEqual(stages,['时域重建','时域重建','时域重建'])
 assert.equal(calls[0].target,calls[2].target)
 assert.notEqual(calls[0].target,calls[1].target)
 assert(!filter.includes('dFdx('))
 assert(filter.includes('ivec2 highPixel='))
 motion.dispose();prior.dispose()
})

test('resize changes exposure stage without losing the previous exposure',()=>{
 const {renderer,pass,calls}=trace()
 const film=makeOptics(renderer,true,pass),src=new T.Texture()
 let last=null
 for(const w of [1280,1920,1280]){
  calls.length=0
  film.render(src,w,w*9/16,{auto:true,ev:0,clarity:.16},1/60,false)
  const final=calls.at(-1).material
  assert.equal(final.fragmentShader.includes('#define VERTEX_GAIN'),w===1920)
  assert.equal(final.vertexShader.includes('texelFetch(prior,'),w===1920)
  if(last)assert.equal(calls[1].prior,last)
  last=calls[1].target.texture
 }
 film.dispose()
})
