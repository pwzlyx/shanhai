// Evaluate the indexed torso and four limbs at identical shape settings.
// Crossings here are non-adjacent triangle pairs on this single shell.
import {animal} from './actors.mjs'
import {audit,intersections} from '../form3/qa.mjs'
import {terrainSampler} from '../form3/stance.mjs'
import {implicit,inferred} from './field.mjs'
import {Texture,Vector3} from 'three'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

async function riverbed(){
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const {valley}=await import('../visual1/ground.mjs')
 const data=Buffer.from(new Float32Array([0,0,0,1,0,0,0,0,1]).buffer).toString('base64')
 const io={
  async texture(k){
   if(!k.includes('disp'))return new Texture()
   const {fileURLToPath}=await import('node:url')
   return new Texture(await loadImage(fileURLToPath(new URL('../visual1/'+k,import.meta.url))))
  },
  async bytes(){
   return JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    buffers:[{byteLength:36,uri:'data:application/octet-stream;base64,'+data}],
    bufferViews:[{buffer:0,byteLength:36}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,0,1]}]})
  }
 }
 const previous=globalThis.document,progress=globalThis.ProgressEvent
 let bed
 try{
  globalThis.document={createElement:()=>createCanvas(1,1)}
  globalThis.ProgressEvent??=class{}
  bed=terrainSampler((await valley(io)).getObjectByName('溪谷河床'))
 }finally{
  if(previous===undefined)delete globalThis.document
  else globalThis.document=previous
  if(progress===undefined)delete globalThis.ProgressEvent
 }
 return bed
}
for(let j=0;j<108;j++){
 const z=-2.14+.04*j,[top,low,r,...chords]=inferred(z)
 assert(Math.abs(implicit(0,top,z))<2e-6&&Math.abs(implicit(0,low,z))<2e-6)
 for(let k=1;k<20;k++){
  const y=low+(top-low)*(k/20)
  assert(implicit(0,y,z)<0&&implicit(r+.01,y,z)>0)
  assert(Math.abs(implicit(chords[k],y,z))<1e-6)
 }
}
const e=animal(),rows=[],point=new Vector3()
const bed=await riverbed()
const world=()=>e.body.geometry.clone().applyMatrix4(e.body.matrixWorld)
let bind
for(const shape of [1,.5,0]){
 for(const site of shape===1?['flat','river','noField']:['river','noField']){
  const water=site!=='flat'
  e.frame.rotation.y=water?-.18:0
  e.frame.position.set(water?.02:0,0,water?.38:0)
  const run=pose=>e.adjust({pose,shape,applyField:site!=='noField'},water?bed:undefined)
  run(0)
  const g0=world()
  const raw=e.body.geometry.attributes.position.array.slice()
  bind??=g0
  const reference=audit(bind,g0)
  assert(reference.sameIndex&&reference.sameUV)
  for(const pose of shape===1?[0,.25,.5,.75,1]:[0,.5,1]){
   const {roots}=run(pose),g=world(),a=audit(g0,g)
   const {nonFinite,degenerateFaces,reversedNormals,zeroNormals}=a.posed
   const crossings=intersections(g).pairs
   const pawMinMM=[Infinity,Infinity,Infinity,Infinity]
   const pos=e.body.geometry.attributes.position
   for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i).applyMatrix4(e.body.matrixWorld)
    const d=point.y-(water?bed(point.x,point.z):0)
    if(d>.36)continue
    e.frame.worldToLocal(point)
    const k=+(point.x>0)+2*(point.z>0)
    pawMinMM[k]=Math.min(pawMinMM[k],Math.round(1000*d))
   }
   const row={site,shape,pose,pawMinMM,crossings,nonFinite,degenerateFaces,reversedNormals,zeroNormals,
    turn90:a.flippedFaces,volumePct:a.volumeChangePct,area:a.areaRatio,
    sameUV:a.sameUV,sameIndex:a.sameIndex,fibres:roots.fibres,collapsedRoots:roots.degenerate}
   console.log(site,shape,pose,pawMinMM,crossings,reversedNormals,a.flippedFaces,row.volumePct.toFixed(3),row.area.min.toFixed(3),row.area.max.toFixed(3))
   rows.push(row)
   g.dispose()
  }
  run(0)
  assert.deepEqual(raw,e.body.geometry.attributes.position.array)
  if(g0!==bind)g0.dispose()
 }
}
for(const m of rows){
 assert(m.sameIndex&&m.sameUV&&m.fibres>0)
 assert.equal(m.crossings+m.degenerateFaces+m.reversedNormals+m.nonFinite+m.zeroNormals+m.collapsedRoots,0)
 assert(m.turn90===0&&Math.abs(m.volumePct)<2&&m.area.min>.10&&m.area.max<2.2)
 if(m.site!=='flat'){
  assert(m.pawMinMM.every((v,i)=>Math.abs(v)<=2||i===2&&m.pose>0&&v>0&&v<60))
  if(m.pose>0)assert(m.pawMinMM[2]>0)
 }
}
if(process.argv.includes('--save'))writeFileSync(new URL('geometry.json',import.meta.url),JSON.stringify(rows,null,2)+'\n')
