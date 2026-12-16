import {fileURLToPath} from 'node:url'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {subject} from './subjects.mjs'
import {acquire,sample} from './acquire.mjs'
import {solve} from './solve.mjs'
import {conditions,cameraAngles,development,held,resolution,span,standardSeed,subjects} from './protocol.mjs'
import {mainSurface} from './isolated.mjs'
import {evaluate,topology} from './quality.mjs'
import {observe} from '../optics2/observations.mjs'
import {pack,sha} from '../optics2/mesh.mjs'
import assert from 'node:assert/strict'

const dir=resolve('work/desk-test/optics3')
mkdirSync(dir,{recursive:true})
const output=(file,bytes)=>writeFileSync(resolve(dir,file),bytes)
const local=file=>new URL(file,import.meta.url)
export function experiment(id,dev=false){
 if(dev&&id!=='head')throw Error('development uses head only')
 const {mesh:source,scale,diagonal,center}=subject(id)
 const shots=acquire(source),records={},geometries={}
 const save=(name,g)=>{if(!dev)geometries[name]=pack(id+'-'+name,g,output)}
 save('source',source)
 let guides
 const pending=[]
 for(const [name,opt] of Object.entries(conditions)){
  const start=performance.now()
  const {data,counts}=sample(shots,opt)
  const raw=solve(data,opt,guides)
  const before=topology(raw)
  const g=before.components===1?raw:mainSurface(raw)
  if(g!==raw)raw.dispose()
  if(name==='mask')guides=cameraAngles.map(([a,b])=>observe(g,a,b,resolution,span,true))
  const topo=g===raw?before:topology(g)
  if(!dev)save(name,g)
  pending.push({name,g,counts,topo,before})
  console.log(id,name,Math.round(performance.now()-start),'ms',counts.readings,topo.triangles,'faces',topo.components,'components')
 }
 // Scoring starts after all meshes are fixed. Held-out views never enter a solver.
 for(const {name,g,counts,topo,before} of pending){
  const {views,mean}=evaluate(source,g,dev?development:held,scale)
  records[name]={counts,before,topo,views,mean}
  console.log(id,'score',name,...['iou','depthMeanMM','normalMeanDeg','depthP95MM'].map(k=>mean[k].toFixed(4)))
  g.dispose()
 }
 source.dispose()
 return {id,scale,center,diagonal,records,geometries}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const arg=process.argv[2]
 if(arg==='--dev')experiment('head',true)
 else{
  assert.ok(subjects.includes(arg))
  const hashes=Object.fromEntries(['solve','isolated','shadows','consensus','photometric','acquire','protocol','subjects','run','quality'].map(k=>[k,sha(readFileSync(local(k+'.mjs')))]))
  const result=experiment(arg)
  output(arg+'.json',JSON.stringify({hashes,cameraAngles,held,resolution,span,standardSeed,conditions,result},null,2)+'\n')
 }
}
