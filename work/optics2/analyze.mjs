import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {protocol} from './metrics.mjs'
import {summarize} from './summary.mjs'
import {png,decode} from './raster.mjs'
const dir=resolve(process.argv[2]||'work/desk-test/optics2')
const local=f=>new URL(f,import.meta.url)
const get=f=>readFileSync(resolve(dir,f))
const json=f=>JSON.parse(get(f))
const sha=b=>createHash('sha256').update(b).digest('hex')
const cfg=json('settings.json'),shape=json('shape.json')
const realtime=json('realtime/capture.json'),cpu=json('reference/trace.json')
assert.equal(sha(get('settings.json')),realtime.config)
assert.equal(cpu.config,realtime.config)
assert.equal(sha(readFileSync(local('reference.cpp'))),cpu.source)
assert.equal(sha(readFileSync(local('reconstruct.mjs'))),shape.inputs.reconstruction)
assert.equal(sha(get('rays.txt')),cpu.rays)
const images={},frames={}
mkdirSync(local('frames'),{recursive:true})
for(const [route,manifest] of [['realtime',realtime],['reference',cpu]]){
 for(const [id,hash] of Object.entries(manifest.hashes).sort()){
  assert.match(id,/^[a-z-]+$/)
  if(id.startsWith('repeat-')&&!id.endsWith('-path'))continue
  const b=get(route+'/'+id+'.rgba')
  assert.equal(sha(b),hash)
  const bytes=png(b,cfg.size)
  assert.deepEqual(decode(bytes,cfg.size),b)
  writeFileSync(local('frames/'+id+'.png'),bytes)
  frames[id]=hash
  images[id]=b
 }
}
const data=summarize(cfg,shape,images)
const report={cfg,shape,protocol,domain:'matrix 各四图并集。byView 和 average 采用每个角度九图共同的并集，三留出角等权。calibration 与 repeat 分别使用各对并集。',
 gpu:realtime.threeAndSamples,cpu:{code:cpu.source,rays:cpu.rays},...data,frames}
writeFileSync(local('results.json'),JSON.stringify(report,null,2)+'\n')
console.log(Object.keys(frames).length,'PNGs ·',realtime.threeAndSamples,'· repeat',data.repeat.mae)
console.log(data.average)
