import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {subjects,conditions,cameraAngles,held,standardSeed,span,resolution} from './protocol.mjs'
import {sha} from '../optics2/mesh.mjs'
const dir=resolve('work/desk-test/optics3'),local=f=>new URL(f,import.meta.url)
const read=f=>readFileSync(resolve(dir,f))
const report={cameraAngles,held,standardSeed,span,resolution,conditions,targets:{}}
for(const id of subjects){
 const doc=JSON.parse(read(id+'.json')),r=doc.result
 for(const k of ['cameraAngles','held','standardSeed','span','resolution','conditions'])assert.deepEqual(doc[k],report[k])
 if(report.hashes)assert.deepEqual(doc.hashes,report.hashes)
 else report.hashes=doc.hashes
 for(const [k,h] of Object.entries(doc.hashes))assert.equal(sha(readFileSync(local(k+'.mjs'))),h)
 assert.equal(r.id,id)
 for(const [k,g] of Object.entries(r.geometries))assert.equal(sha(read(id+'-'+k+'.bin')),g.hash)
 r.repeat=JSON.parse(read(id+'-repeat.json'))
 report.targets[id]=r
}
const text=JSON.stringify(report,null,2)+'\n'
if(process.argv.includes('--check'))assert.equal(text,readFileSync(local('results.json'),'utf8'))
else writeFileSync(local('results.json'),text)
for(const [id,r] of Object.entries(report.targets)){
 console.log(id,'mm over four seeds',...['guided','lights','fusion','few'].map(k=>{
  const a=[r.records[k].mean.depthMeanMM,...Object.values(r.repeat).map(t=>t[k].depthMeanMM)]
  return k+' '+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2)+' ('+Math.min(...a).toFixed(2)+'-'+Math.max(...a).toFixed(2)+')'
 }))
}
