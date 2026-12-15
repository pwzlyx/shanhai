// Straight, level travel with the V10 IK controller. No changes to the viewer.
// Track Y of the lowest rendered wrist or paw vertex, excluding guard hairs.
// All readings use mm. The tilted sole need not track a flat, level foot.
import assert from 'node:assert/strict'
import {makePair} from './model.mjs'
function sampleMeshes(foot){
 const meshes=[]
 for(const root of [foot.paw,foot.wrist])root.traverseVisible(o=>{
  if(!o.isMesh||o.userData.groom)return
  const geom=o.geometry
  const indices=geom.index.array.subarray(0,o.userData.skinIndexCount??geom.index.count)
  meshes.push({name:o.name,matrix:o.matrixWorld.elements,vertex:geom.attributes.position.array,
    offsets:Int32Array.from(new Set(indices),i=>i*3)})
 })
 return ()=>{
  let min=Infinity,part=''
  for(const {name,matrix:m,vertex:v,offsets} of meshes){
   const rx=m[1],ry=m[5],rz=m[9],off=m[13]
   for(let i=0;i<offsets.length;i++){
    const j=offsets[i],y=rx*v[j]+ry*v[j+1]+rz*v[j+2]+off
    if(y<min){min=y;part=name}
   }
  }
  return {minimum:min*1000,part}
 }
}
const pair=makePair(),sources=pair.map(a=>a.feet.slice(0,2).map(sampleMeshes))
function march(hz){
 for(const actor of pair)actor.reset()
 const rows=sources.flat().map((_,i)=>({model:i<2?'A':'B',side:i%2?'右':'左',hz,cycles:0,low:Infinity,part:'',
  stance:0,swing:0,liftPeak:0,apexOffset:0,maxStep:0,transition:0}))
 const last=[]
 for(let frame=0;frame<=hz*3;frame++){
  const t=frame/hz
  for(const [k,actor] of pair.entries()){
   actor.update({state:'chase',time:t,dt:1/hz,x:0,z:4.64*t,a:0,speed:.815})
   actor.root.updateMatrixWorld(true)
   if(t<.7)continue
   for(let j=0;j<2;j++){
    const index=2*k+j,foot=actor.feet[j],row=rows[index]
    const {minimum:h,part}=sources[k][j]()
    const nominal=(foot.tip.y-.226)*1000
    assert(Number.isFinite(h))
    if(h<row.low){row.low=h;row.part=part}
    if(foot.planted)row.stance=Math.max(row.stance,Math.abs(h))
    else{
     if(Math.abs(h-nominal)>Math.abs(row.swing))row.swing=h-nominal
     if(nominal>row.liftPeak){row.liftPeak=nominal;row.apexOffset=h-nominal}
    }
    const prev=last[index]
    if(prev){
     const diff=Math.abs(h-prev.h)
     row.maxStep=Math.max(row.maxStep,diff)
     if(prev.planted!==foot.planted){
      if(foot.planted)row.cycles++
      row.transition=Math.max(row.transition,diff)
     }
    }
    last[index]={h,planted:foot.planted}
   }
  }
 }
 for(const row of rows){
  assert(row.cycles>=3)
  if(row.model==='B'){
   assert(row.stance<.001&&row.low>-.01)
   assert(row.maxStep*hz<5300)
  }
 }
 return rows
}
const runs=[60,120,240].map(march)
for(let i=2;i<4;i++)for(let j=1;j<3;j++){
 const a=runs[j-1][i],b=runs[j][i]
 assert(b.maxStep<.58*a.maxStep)
 assert(b.transition<a.transition)
}
console.log('mm · low = minimum Y · stance = maximum absolute grounded error · swing = biggest signed offset from level-foot height')
console.log('liftPeak = maximum level-foot height · apexOffset = offset there · maxStep = biggest Y change/frame · transition = biggest Y change across planted toggle')
console.table(runs.flat().map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(3):v]))))
console.log('ZHENG-STRIDE PASS')
