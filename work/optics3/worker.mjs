// This worker synthesises measurements and scores the results. The recovery
// module sees only its whitelisted packet, not the source mesh or test cameras.
import {unpack,arrays} from './assets.mjs'
import {acquire,sample} from './acquire.mjs'
import {occlude} from './shadows.mjs'
import {prepare,recover} from './recover.mjs'
import {evaluate} from './quality.mjs'
import {conditions,held} from './protocol.mjs'
let source,shots,state,scale
const progress=note=>self.postMessage({note})
self.onmessage=async({data:{input,meta,key,serial}})=>{
 try{
  if(input){
   progress('生成观测图')
   scale=meta.scale
   const bytes=Uint8Array.from(atob(input),c=>c.charCodeAt(0))
   const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   source=unpack(raw,meta.source)
   self.postMessage({original:arrays(source)})
   shots=acquire(source,undefined,false)
   progress('从 16 张轮廓重建外形')
   state=prepare(sample(shots,conditions.mask).data)
   self.postMessage({baseline:arrays(state.shape.mesh)})
  }
  const opt=conditions[key]
  if(opt.cast&&!shots[0].cast){
   progress('逐光源计算遮挡')
   for(const s of shots)s.cast=occlude(source,s.photo,s.sensor)
  }
  const {data,counts}=sample(shots,opt)
  progress(counts.images?'估计法线，求解多视角表面':'融合深度与轮廓')
  const {mesh,before,topo}=recover(data,opt,state)
  progress('核对五个留出视角')
  const metrics=evaluate(source,mesh,held,scale)
  self.postMessage({key,serial,result:arrays(mesh),counts,before,topo,metrics})
  if(mesh!==state.shape.mesh)mesh.dispose()
 }catch(e){self.postMessage({error:e.message})}
}
