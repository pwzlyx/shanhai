// Recreate all generated outputs from the four embedded sources, without
// reading the intermediate sensor or mesh files in work/desk-test.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {pack} from '../optics2/mesh.mjs'
import {acquire,sample} from './acquire.mjs'
import {prepare,recover} from './recover.mjs'
import {unpack,glb} from './assets.mjs'
import {evaluate} from './quality.mjs'
const html=readFileSync(new URL('../../outputs/Shanhai-Research-IX.html',import.meta.url),'utf8')
const {report,assets}=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0])
const list=process.argv.length>2?process.argv.slice(2):Object.keys(assets)
for(const id of list){
 const r=report.targets[id]
 const raw=gunzipSync(Buffer.from(assets[id],'base64'))
 const source=unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),r.geometries.source)
 const shots=acquire(source)
 const prior=prepare(sample(shots,report.conditions.mask).data)
 for(const [key,opt] of Object.entries(report.conditions)){
  const {data,counts}=sample(shots,opt)
  const {mesh,before,topo}=recover(data,opt,prior)
  const record=r.records[key]
  assert.deepEqual({counts,before,topo},{counts:record.counts,before:record.before,topo:record.topo})
  assert.deepEqual(pack(key,mesh,()=>{}),r.geometries[key],id+' '+key)
  const {views,mean}=evaluate(source,mesh,report.held,r.scale)
  assert.deepEqual(views,record.views)
  assert.deepEqual(mean,record.mean)
  const asset=await new GLTFLoader().parseAsync(glb(mesh,id,key,r).buffer,'')
  const out=asset.scene.children[0].geometry
  assert.equal(out.index.count,mesh.index.count)
  assert.ok(out.index.array.every((v,i)=>v===mesh.index.array[i]))
  assert.ok(out.attributes.position.array.every((v,i)=>Math.abs(v-(mesh.attributes.position.array[i]/r.scale+r.center[i%3]))<1e-6))
  assert.deepEqual(out.attributes.normal.array,mesh.attributes.normal.array)
  out.dispose()
  if(mesh!==prior.shape.mesh)mesh.dispose()
 }
 prior.shape.mesh.dispose();source.dispose()
 console.log(id,'14 mesh hashes, 70 test projections and 14 GLB round trips verified')
}
