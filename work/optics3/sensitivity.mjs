// Repeat under other sensor noise draws. Cameras, geometry, sparse lattice
// and solver stay fixed. This is not an independent set of new objects.
import {subject} from './subjects.mjs'
import {acquire,sample} from './acquire.mjs'
import {conditions,held,subjects} from './protocol.mjs'
import {prepare,recover} from './recover.mjs'
import {evaluate} from './quality.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
const id=process.argv[2]
if(!subjects.includes(id))throw Error('Expected a subject')
const {mesh:target,scale}=subject(id)
const result={}
let state
for(const seed of [1199,19879,45317]){
 const shots=acquire(target,seed,false)
 if(!state)state=prepare(sample(shots,conditions.mask,seed).data)
 result[seed]={}
 for(const name of ['guided','lights','fusion','few']){
  const opt=conditions[name]
  const {data,counts}=sample(shots,opt,seed)
  const {mesh,before,topo}=recover(data,opt,state)
  const {mean}=evaluate(target,mesh,held,scale)
  result[seed][name]={...mean,spikes:counts.spikes,triangles:topo.triangles,removed:before.smallFaces}
  console.log(id,seed,name,mean.depthMeanMM.toFixed(4))
  mesh.dispose()
 }
}
mkdirSync('work/desk-test/optics3',{recursive:true})
writeFileSync('work/desk-test/optics3/'+id+'-repeat.json',JSON.stringify(result))
