// Read-only CPU contract checks. Pixel quality requires a separate WebGL replay.
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeIndirect} from './index.mjs'
for(const hdr of [false,true]){
 const camera=new T.PerspectiveCamera(47,16/9,.043,340)
 const perspective=camera.projectionMatrix.clone()
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const source=new T.Texture()
 const prior=new T.WebGLCubeRenderTarget(8)
 const targets=new Set(),materials=new Set(),geometry=new Set()
 let active=prior,face=3,mip=1,draws=0,fail=false
 const renderer={
  getRenderTarget:()=>active,
  getActiveCubeFace:()=>face,
  getActiveMipmapLevel:()=>mip,
  setRenderTarget(rt,f=0,l=0){active=rt;face=f;mip=l},
  render(scene){
   const m=scene.children[0]
   if(fail)throw new Error('deliberate render failure')
   assert.equal(m.material.toneMapped,false)
   assert.equal(m.material.depthWrite,false)
   assert.equal(m.material.uniforms.radiance.value,source)
   assert.equal(m.material.uniforms.cameraZ.value,depth)
   assert.equal(active.depthBuffer,false)
   assert.equal(active.texture.colorSpace,T.NoColorSpace)
   assert.equal(active.texture.generateMipmaps,false)
   targets.add(active);materials.add(m.material);geometry.add(m.geometry);draws++
  }
 }
 const fx=makeIndirect(renderer,hdr)
 const sizes=[[1280,720],[1280,720],[901,513],[2,3],[1,1],[1280,720]]
 let ref
 for(const [i,[w,h]] of sizes.entries()){
  const result=fx.render(source,depth,camera,w,h,(i%2)===0,i===2)
  if(ref)assert.equal(ref,result)
  ref=result
  assert.equal(result.type,hdr?T.HalfFloatType:T.UnsignedByteType)
  assert.equal(result.image.width,w);assert.equal(result.image.height,h)
  assert.equal(active,prior);assert.equal(face,3);assert.equal(mip,1)
  for(const rt of [...targets].slice(0,2)){
   assert.equal(rt.width,Math.ceil(w/2));assert.equal(rt.height,Math.ceil(h/2))
  }
  assert.equal(draws,3*(i+1))
 }
 assert.equal(targets.size,3);assert.equal(materials.size,3);assert.equal(geometry.size,1)
 assert(camera.projectionMatrix.equals(perspective))
 assert.equal(source.version,0);assert.equal(depth.version,0)
 fail=true
 assert.throws(()=>fx.render(source,depth,camera,1280,720,true),/deliberate/)
 assert.equal(active,prior);assert.equal(face,3);assert.equal(mip,1)
 let disposed=0
 for(const item of [...geometry,...materials,...targets])item.addEventListener('dispose',()=>disposed++)
 fx.dispose();fx.dispose()
 assert.equal(disposed,7)
 assert.throws(()=>fx.render(source,depth,camera,1280,720,false),/disposed/)
 depth.dispose();source.dispose();prior.dispose()
}
console.log('INDIRECT_OK HDR/LDR, 3 targets reused, odd-size output, state restoration and disposal')
