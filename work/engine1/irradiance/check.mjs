// Regression with synthetic geometry only. Run in Node without a WebGL context.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {makeIrradiance} from './index.mjs'

function bake(color,shift){
 const scene=new T.Scene()
 const floor=new T.Mesh(new T.PlaneGeometry(24,24),new T.MeshStandardMaterial({color}))
 floor.rotation.x=-Math.PI/2
 const roof=new T.Mesh(new T.BoxGeometry(8,.15,8),new T.MeshLambertMaterial({color:0x444444}))
 roof.position.set(-5,2,0)
 const shape=new T.Group()
 shape.add(floor,roof)
 shape.position.copy(shift)
 scene.add(shape)
 const dome=new T.Mesh(new T.SphereGeometry(500),new T.MeshStandardMaterial({side:T.BackSide}))
 scene.add(dome)
 const engine=makeIrradiance(scene)
 assert.equal(engine.stats.meshes,2)
 assert.equal(engine.stats.triangles,14)
 // Dynamic meshes may receive ambient light without changing the bake.
 const actor=new T.Mesh(new T.SphereGeometry(2),new T.MeshLambertMaterial())
 scene.add(actor)
 assert.equal(makeIrradiance(scene),engine)
 let calls=0
 actor.material.onBeforeCompile=s=>{calls++;s.uniforms.previous={value:true}}
 engine.install([floor.material,actor.material])
 engine.install(actor.material)
 const shader={...T.ShaderLib.lambert,uniforms:{}}
 actor.material.onBeforeCompile(shader)
 assert.equal(calls,1)
 assert(shader.fragmentShader.includes('reflectedLight.indirectDiffuse*=giDiffuse('))
 const std={...T.ShaderLib.standard,uniforms:{}}
 floor.material.onBeforeCompile(std)
 assert.equal(shader.uniforms.giProbeAtlas.value,std.uniforms.giProbeAtlas.value)
 const enabled=shader.uniforms.giProbeMix
 engine.setEnabled(false);assert.equal(enabled.value,0)
 engine.setEnabled(true);assert.equal(enabled.value,1)
 const {width,height,data}=shader.uniforms.giProbeAtlas.value.image
 const base=shader.uniforms.giProbeBase.value,n=engine.stats.resolution[0],tiles=width/n
 assert(tiles===Math.sqrt(engine.stats.resolution[1])&&height===width*2)
 function at(x,y,z){
  const a=Math.floor((x+shift.x-base.x)*base.w)
  const h=Math.floor((y+shift.y-base.y)*base.w)
  const b=Math.floor((z+shift.z-base.z)*base.w)
  const i=4*(a+h%tiles*n+(b+Math.floor(h/tiles)*n)*width)
  return Array.from(data.subarray(i,i+4))
 }
 return {open:at(5,.6,0),below:at(-5,.6,0),above:at(-5,2.8,0)}
}

const red=bake(0xe31111,new T.Vector3()),blue=bake(0x1111e3,new T.Vector3(37,-9,11))
for(const sample of [red,blue]){
 assert(sample.below[3]<sample.open[3]-.3*255,'Roof must shield the sky')
 assert(sample.above[3]>sample.below[3]+.3*255,'Sky should be visible above the roof')
}
assert(red.open[0]>red.open[2]+24,'Red ground should bounce red')
assert(blue.open[2]>blue.open[0]+24,'Blue ground should bounce blue')
assert.equal(red.open[3],blue.open[3])
console.log('World transport OK', {red,blue})
