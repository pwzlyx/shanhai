import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {training,observe,inputAngles} from './observations.mjs'
import {reconstruct} from './reconstruct.mjs'

// Regression tests of the fixed training set, not a held-out evaluation.
const next=k=>k%3===2?k-2:k+1
function topology(mesh){
 const {position:p,normal:n}=mesh.attributes,idx=mesh.index.array
 const vertices=p.count,faces=idx.length/3
 assert.ok(Number.isInteger(faces)&&faces>0&&vertices>0)
 assert.equal(n.count,vertices)
 assert.ok(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite))
 assert.deepEqual(Object.keys(mesh.attributes).sort(),['normal','position'])
 const first=new Int32Array(vertices).fill(-1),edges=new Map()
 const parent=Int32Array.from({length:vertices},(_,i)=>i)
 function root(i){
  while(i!==parent[i])i=parent[i]=parent[parent[i]]
  return i
 }
 let components=vertices
 for(let k=0;k<idx.length;k++){
  const a=idx[k],b=idx[next(k)],key=a*vertices+b
  assert.ok(a<vertices&&a!==b&&!edges.has(key),'invalid or duplicate directed edge')
  edges.set(key,k)
  first[a]=k
  const u=root(a),v=root(b)
  if(u!==v){parent[u]=v;components--}
 }
 assert.equal(components,1,'expected a single connected reconstruction')
 assert.equal(vertices-edges.size/2+faces,2,'expected a genus-zero shell')
 // Walk incident triangles in order. Edge pairing alone would miss two
 // separate sheets pinched together at one vertex.
 let corners=0
 for(const start of first){
  assert.ok(start>=0,'unused vertex')
  let k=start
  do{
   const opposite=edges.get(idx[next(k)]*vertices+idx[k])
   assert.ok(opposite!==undefined,'open edge')
   k=next(opposite)
   corners++
  }while(k!==start)
 }
 assert.equal(corners,idx.length,'disconnected triangle fans at a shared vertex')
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),avg=new Vector3()
 let volume=0
 for(let k=0;k<idx.length;k+=3){
  a.fromBufferAttribute(p,idx[k])
  b.fromBufferAttribute(p,idx[k+1]).sub(a)
  c.fromBufferAttribute(p,idx[k+2]).sub(a)
  b.cross(c)
  volume+=a.dot(b)/6
  avg.set(0,0,0)
  for(let j=k;j<k+3;j++)avg.add(c.fromBufferAttribute(n,idx[j]))
  assert.ok(b.dot(avg)>0,'degenerate triangle or reversed local winding')
 }
 assert.ok(volume>0,'inverted surface')
 return {vertices,faces,components,volumeLitres:volume*1000}
}

const round=v=>Number(v.toFixed(5))
function fit(mesh,maps){
 const errors=new Float64Array(maps.reduce((s,m)=>s+m.depth.length,0))
 let common=0,union=0,total=0
 const views=maps.map(({size,span,depth},i)=>{
  const [yaw,pitch]=inputAngles[i],out=observe(mesh,yaw,pitch,size,span).depth
  let hits=0,pixels=0,sum=0
  for(let j=0;j<depth.length;j++){
   if(depth[j]===-Infinity&&out[j]===-Infinity)continue
   pixels++
   if(depth[j]===-Infinity||out[j]===-Infinity)continue
   const mm=1000*Math.abs(depth[j]-out[j])
   errors[common++]=mm
   sum+=mm
   hits++
  }
  assert.ok(hits>0&&Number.isFinite(sum))
  union+=pixels
  total+=sum
  return [yaw,pitch,round(hits/pixels),round(sum/hits)]
 })
 const ordered=errors.subarray(0,common).sort()
 return {common,union,iou:round(common/union),maeMm:round(total/common),
  p95Mm:round(ordered[Math.ceil(.95*common)-1]),views}
}

test('16 training views • identical sampling for silhouette and first-hit reconstructions', t=>{
 const maps=training(),snapshot=structuredClone(maps)
 assert.equal(maps.length,16)
 assert.equal(maps.length,inputAngles.length)
 const results={}
 for(const mode of ['mask','depth']){
  const mesh=reconstruct(maps,{mode})
  assert.deepEqual(maps,snapshot,'observations mutated')
  const info=topology(mesh),{views,...summary}=fit(mesh,maps)
  t.diagnostic(JSON.stringify({mode,...info,...summary}))
  t.diagnostic('Training only [yaw,pitch,IoU,MAE mm on common hits] '+JSON.stringify(views))
  results[mode]=summary
  if(mode==='mask'){
   const binary=maps.map(m=>({...m,depth:m.depth.map(z=>z===-Infinity?z:0)}))
   const control=reconstruct(binary,{mode})
   assert.deepEqual(control.index.array,mesh.index.array)
   assert.deepEqual(control.attributes.position.array,mesh.attributes.position.array)
   control.dispose()
  }
  mesh.dispose()
 }
 assert.ok(results.depth.maeMm<results.mask.maeMm,'first-hit observations must improve training depth fit')
})

test('invalid observations and sampling bounds fail early',()=>{
 const view={size:2,span:.48,eye:[0,0,1],right:[1,0,0],up:[0,1,0],depth:new Float32Array(4)}
 const invalid=props=>reconstruct([{...view,...props},view])
 assert.throws(()=>invalid({up:view.eye}),/orthogonal/)
 assert.throws(()=>invalid({depth:new Float32Array(4).fill(NaN)}),/finite/)
 assert.throws(()=>invalid({depth:new Float32Array(4).fill(-Infinity)}),/empty/)
 assert.throws(()=>reconstruct([view,view],{step:0}),/pitch/)
 assert.throws(()=>reconstruct([view,view],{step:1e-5}),/excessive/)
 assert.throws(()=>reconstruct([view,view],{mode:'other'}),/expected mask or depth/)
})
