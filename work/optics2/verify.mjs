// Verify the published evidence without a browser, renderer or npm install.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {decode} from './raster.mjs'
import {summarize} from './summary.mjs'
import {study} from './scene.mjs'
import {Script} from 'node:vm'
const read=f=>readFileSync(new URL(f,import.meta.url))
const json=f=>JSON.parse(read(f))
const sha=b=>createHash('sha256').update(b).digest('hex')
const r=json('results.json'),t=json('transfer.json'),index=json('atlas.json'),n=study.size
assert.equal(r.shape.inputs.source,sha(read('../visual1/hunter/LeePerrySmith.glb')))
assert.equal(sha(read('reconstruct.mjs')),r.shape.inputs.reconstruction)
assert.equal(r.shape.inputs.reconstruction,t.protocol.reconstruction)
assert.equal(sha(read('reference.cpp')),r.cpu.code)
assert.equal(r.cfg.size,n)
assert.equal(r.shape.inputs.views.length,16)
assert.deepEqual(t.protocol.training.angles,r.shape.inputs.views)
assert.deepEqual(r.held,study.cameras.filter(c=>c.role==='test').map(c=>c.id))
for(const {id,role,yaw,pitch} of study.cameras){
 const stored=r.cfg.cameras.find(c=>c.id===id)
 assert.deepEqual([stored.yaw,stored.pitch,stored.role],[yaw,pitch,role])
 assert.equal(r.shape.inputs.views.some(([a,b])=>a===yaw&&b===pitch),role==='train')
}
const html=read('../../outputs/Shanhai-Research-VIII.html').toString()
const payload=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0])
const script=html.split('<script>')[1].split('</script>')[0]
new Script(script)
assert.equal(script,read('review.js').toString())
const {matrix,frames,...slim}=r
assert.deepEqual(payload.r,slim)
assert.deepEqual(payload.t,t)
assert.ok(!html.includes('__LOGIC__')&&!html.includes('__DATA__')&&!/<script[^>]* src=/.test(html))
const images={}
let count=0
for(const [dir,hashes] of [['frames',frames],['atlas',index]]){
 for(const [k,hash] of Object.entries(hashes)){
  const encoded=read(dir+'/'+k+'.png')
  const raw=decode(encoded,n)
  assert.equal(sha(raw),hash,k)
  if(dir==='frames')images[k]=raw
  const included=dir==='atlas'||/^(scan|mask|depth)-\w+-(real|vis|path)$/.test(k)
  if(included){
   assert.ok(payload.imgs[k]==='data:image/png;base64,'+encoded.toString('base64'),k)
   count++
  }
 }
}
assert.equal(count,66)
assert.equal(Object.keys(payload.imgs).length,count)
assert.equal(Object.keys(frames).length,66)
assert.equal(Object.keys(index).length,30)
for(const [key,value] of Object.entries(summarize(r.cfg,r.shape,images)))assert.deepEqual(value,r[key],key)
for(const id of ['human','zheng']){
 for(const k of ['mask','depth']){
  const target=t[id].mean[k]
  for(const metric of Object.keys(target)){
   const mean=r.held.reduce((sum,c)=>sum+t[id].views[c][k][metric],0)/r.held.length
   assert.ok(Math.abs(mean-target[metric])<2e-9)
  }
  for(const c of r.held)for(const suffix of [k+'-'+c+'-error',k+'-'+c+'-path','source-'+c+'-path'])
    assert.ok(index[id+'-'+suffix])
 }
}
function near(x,y){assert.ok(Math.abs(x-y)<1e-9)}
const {average:a,calibration,repeat}=r
assert.ok(repeat.mae<1,'CPU repeat variance')
assert.ok(calibration['sphere-oblique'].baseToPath.iou>.998,'sphere registration')
assert.ok(calibration['sphere-oblique'].visToPath.mae<1.5,'sphere self-shadow error')
for(const key of r.held){
 const c=calibration['scan-'+key],v=r.byView[key]
 assert.ok(c.baseToOpen.mae<2&&c.baseToPath.iou>.998)
 assert.ok(r.shape.errors[key].depth.depthMeanMM<r.shape.errors[key].mask.depthMeanMM)
 for(const e of ['real','vis'])near(v.depth[e].AB,v.mask[e].AB)
 for(const m of ['mask','depth'])near(v[m].real.BD,v[m].vis.BD)
 assert.ok(v.depth.vis.BC<Math.min(v.mask.vis.BC,v.depth.real.BC,v.mask.real.BC))
}
console.log('Verified 96 PNG files, 66 embedded frames, 16 input views, 3 held-out views, 2 transfer subjects.')
console.log('Held-out Y′ MAE versus scan/path',a.mask.real.BC,a.mask.vis.BC,a.depth.real.BC,a.depth.vis.BC)
