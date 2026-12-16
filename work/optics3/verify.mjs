import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
const read=p=>readFileSync(new URL(p,import.meta.url))
const sha=b=>createHash('sha256').update(b).digest('hex')
const html=read('../../outputs/Shanhai-Research-IX.html').toString()
const data=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0])
new Script(html.split('<script id="worker" type="text/plain">')[1].split('</script>')[0])
new Script(html.split('<script>')[1].split('</script>')[0])
assert.ok(!/<script[^>]* src=/.test(html))
const r=JSON.parse(read('results.json'))
assert.deepEqual(data.report,r)
assert.deepEqual(data.sections,JSON.parse(read('sections.json')))
for(const [name,hash] of Object.entries(r.hashes))assert.equal(sha(read(name+'.mjs')),hash,name)
assert.equal(Object.keys(r.conditions).length,14)
assert.equal(new Set([...r.held,...r.cameraAngles].map(String)).size,21)
let count=0
for(const [id,t] of Object.entries(r.targets)){
 const raw=gunzipSync(Buffer.from(data.assets[id],'base64'))
 assert.equal(sha(raw),t.geometries.source.hash)
 for(const [k,v] of Object.entries(t.records)){
  assert.equal(v.topo.triangles,t.geometries[k].triangles)
  assert.equal(v.before.triangles-v.before.smallFaces,v.topo.triangles)
  assert.equal(v.topo.components,1)
  assert.equal(v.topo.boundaryEdges+v.topo.nonManifoldEdges+v.topo.degenerateFaces,0)
  assert.deepEqual(v.views.map(a=>[a.yaw,a.pitch]),r.held)
  for(const key of Object.keys(v.mean)){
   const m=v.views.reduce((s,row)=>s+row[key],0)/v.views.length
   assert.ok(Number.isFinite(m)&&Math.abs(m-v.mean[key])<1e-8)
  }
  count++
 }
 assert.equal(t.records.lights.counts.readings,0)
 assert.equal(t.records.fusion.counts.readings,t.records.guided.counts.readings)
 assert.equal(t.records.fusion.counts.images,128)
 assert.equal(Object.keys(t.repeat).length,3)
}
assert.equal(count,56)
console.log('Verified four embedded sources, 56 meshes and scores at 280 held-out projections.')
