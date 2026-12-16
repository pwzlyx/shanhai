import {test} from 'node:test'
import assert from 'node:assert/strict'
import {frame} from '../optics2/observations.mjs'
import {cameraAngles,held,conditions,hasDepth} from './protocol.mjs'
import {prepare,recover} from './recover.mjs'
import {interpolate} from './solve.mjs'
import {sample} from './acquire.mjs'
import {confirm} from './consensus.mjs'
import {SphereGeometry} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {glb} from './assets.mjs'

test('Reserved views and camera schedules',()=>{
 assert.equal(new Set([...cameraAngles,...held].map(String)).size,21)
 for(const n of [4,8,16])assert.equal(cameraAngles.filter((_,i)=>hasDepth(i,n)).length,n)
})
function fake(n){
 const mask=new Uint8Array(n*n).fill(1)
 return cameraAngles.map(([a,b])=>({photo:{...frame(a,b),mask,size:n,span:.48,images:Array.from({length:8},()=>new Uint8Array(n*n).fill(75)),lights:Array(8).fill([0,0,1])},sensor:new Float32Array(n*n).fill(.01)}))
}
test('Changing forbidden depth samples cannot change the sparse packets',()=>{
 const shots=fake(32)
 const baseline=sample(shots,conditions.fusion)
 for(const {sensor} of shots)for(let i=0;i<sensor.length;i++)
  if(i%16!==8||Math.floor(i/32)%16!==8)sensor[i]=.098
 assert.deepEqual(baseline,sample(shots,conditions.fusion))
 assert.equal(baseline.counts.readings,64)
 const minimal=sample(shots,conditions.compact)
 assert.equal(minimal.counts.readings,16)
 assert.equal(minimal.counts.images,32)
 assert.equal(sample(shots,conditions.lights).counts.readings,0)
 for(const p of baseline.data)assert.ok(!('normal' in p||'sensor' in p||'depth' in p))
 const control=sample(shots,conditions.guided)
 assert.ok(control.data.every(p=>!('images' in p)))
 baseline.data.forEach((p,i)=>assert.deepEqual(p.anchors,control.data[i].anchors))
})
test('Interpolation preserves a ramp and skips incomplete cells',()=>{
 const p=sample(fake(32),conditions.fusion).data[0]
 for(const i of [264,280,776,792])p.anchors[i]=(i%32)/1000
 const z=interpolate(p,16).depth
 assert.ok(Math.abs(z[16*32+16]-.016)<1e-7)
 assert.ok(z[0]>.30)
 p.anchors[264]=NaN
 assert.ok(interpolate(p,16).depth[16*32+16]>.30)
})
test('Unsupported large cuts are rejected, a two-camera confirmation is retained',()=>{
 const make=()=>({...frame(0,0),size:3,span:.03,depth:new Float32Array(9).fill(.01)})
 const views=[make(),make(),make()],guides=views.map(make)
 guides[0].depth[4]=.12
 assert.equal(confirm(views,guides)[0].depth[4],views[0].depth[4])
 views[2].depth[4]=.25
 assert.ok(confirm(views,guides)[0].depth[4]>.30)
 assert.ok(views[0].depth[4]<.02)
})
test('No dense source attributes or stale guidance can enter recovery',()=>{
 const data=sample(fake(16),conditions.lights).data
 data[0].depth=new Float32Array(256)
 assert.throws(()=>prepare(data),/reference/)
 delete data[0].depth
 const prior={angles:cameraAngles,guides:data,masks:data.map(p=>p.mask.slice())}
 data[0].mask[20]=0
 assert.throws(()=>recover(data,conditions.lights,prior),/mismatch/)
 data[0].eye=[1,0,0]
 assert.throws(()=>prepare(data),/calibration/)
})
test('Static GLB round-trip restores positions, index, normals and attribution',async()=>{
 const g=new SphereGeometry(.2,20,12)
 const bytes=glb(g,'head','fusion',{scale:.2,center:[1,2,3]})
 const parsed=await new GLTFLoader().parseAsync(bytes.buffer,'')
 assert.match(parsed.asset.copyright,/Lee Perry-Smith/)
 const got=parsed.scene.children[0].geometry
 assert.deepEqual(got.index.array,Uint32Array.from(g.index.array))
 assert.deepEqual(got.attributes.normal.array,g.attributes.normal.array)
 assert.ok(got.attributes.position.array.every((x,i)=>Math.abs(x-(g.attributes.position.array[i]/.2+1+i%3))<1e-6))
})
