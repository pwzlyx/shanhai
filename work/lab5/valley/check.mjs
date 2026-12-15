// Contract tests for the V10 material, daylight, grounding, and wet footfall.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {makeGround} from '../../v10/Shanhai-X-src/ground.js'
import {bindDaylight} from '../../v10/Shanhai-X-src/daylight.js'
import {refineShore} from './shore.mjs'

const scene=new T.Scene(),land=makeGround(scene)
const {field,water}=land,{material,geometry}=field
const describe=()=>scene.children.map(o=>[o.uuid,o.geometry.uuid,o.material.uuid])
const waterline=()=>Array.from({length:65*65},(_,i)=>water.submerged((i%65-32)/2,((i/65|0)-32)/2))
const original=describe(),wet=waterline()
assert(wet.includes(true)&&wet.includes(false))
const shore=refineShore(scene,land)
assert.equal(refineShore(scene,land),shore)
assert.deepEqual(original,describe())
assert.equal(field.material,material)
assert.equal(field.geometry,geometry)
assert(field.receiveShadow)
assert.deepEqual(waterline(),wet)

const paw=new T.Group()
paw.position.set(1,0,1)
const light=bindDaylight(scene,{root:new T.Group()},{root:new T.Group(),feet:[{paw}]},field)
const shader={...T.ShaderLib.standard,uniforms:{}}
material.onBeforeCompile(shader,{})
const {uniforms:u,fragmentShader:f}=shader
const tex=u.shoreStone.value
assert(tex.isDataTexture)
assert.equal(tex.colorSpace,T.NoColorSpace)
assert.equal(tex.image.width,512)
assert.equal(tex.image.height,512)
assert.equal(createHash('sha256').update(tex.image.data).digest('hex'),'7dc8970b54db5c245c965ebdd61f3b33073e6a49e155d4102073502ad32ecbb0')
assert(f.includes('stepWave(')&&f.includes('overcast')&&f.includes('soleShade')&&f.includes('cloudField'))
assert(f.lastIndexOf('soleShade')>f.lastIndexOf('overcast'))
light(1.5)
assert.equal(u.valleyFeet.value[2].w,1)
assert.equal(u.valleyFeet.value[2].x,1)
assert.equal(u.wake,water.wake)
land.update(1.5)
water.disturb(1,1)
assert.equal(u.wake.value[0].w,1)
assert(shore.active)
shore.setActive(false)
assert.equal(u.shoreMix.value,0)
land.update(2.5)
assert.equal(u.wake.value[0].w,0)
shore.setActive(true)
assert.equal(u.shoreMix.value,1)
console.log('Shore ✓',original.length,'meshes,',wet.length,'waterline probes, contacts and wet footfall preserved')
