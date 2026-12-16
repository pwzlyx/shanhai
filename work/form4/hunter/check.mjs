// Offline geometry regression. Intersections are within each named mesh.
// This does not certify overlaps between meshes, trim or skin clearance.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Texture} from 'three'
import {walker} from '../hunter.mjs'
import {audit,intersections} from '../../form3/qa.mjs'

const io={
 bytes:path=>new Uint8Array(readFileSync(new URL('../../visual1/'+path,import.meta.url))).buffer,
 texture:()=>new Texture()
}
const actor=await walker(io)
const names=['连肩衣身','连掌手套','袍 · 前幅','袍 · 后幅','袍 · 折边','绛帛 · 围领',
 '束袖','袴','绛色束腰','鞶带','肩带','肩带 · 背面','垂幅']
const items=actor.frame.getObjectByName('行山者').children.filter(m=>names.includes(m.name))
assert.equal(items.length,17)
const bind=items.map(m=>m.geometry.clone())
let minArea=1,maxArea=1,checks=0,largestStretch=0
const shape=1
for(const build of ['mid','lean','wide']){
 for(const pose of [0,1]){
  actor.adjust({build,shape,pose})
  for(const [i,m] of items.entries()){
   const label=[build,pose,i,m.name].join(' ')
   const result=audit(bind[i],m.geometry)
   const {posed,sameIndex,sameUV,flippedFaces,areaRatio}=result
   assert(sameIndex&&sameUV,label)
   assert.equal(posed.nonFinite,0,label)
   assert.equal(posed.degenerateFaces,0,label)
   assert.equal(posed.zeroNormals,0,label)
   assert.equal(flippedFaces,0,label)
   const overlap=intersections(m.geometry)
   assert.equal(overlap.pairs,0,label)
   minArea=Math.min(minArea,areaRatio.p01)
   maxArea=Math.max(maxArea,areaRatio.p99)
   largestStretch=Math.max(largestStretch,areaRatio.max)
   checks++
  }
  console.log({build,pose,meshes:items.length})
 }
}
// Reselecting a body after another build must reconstruct the same surface.
const snapshot=items.map(m=>m.geometry.attributes.position.array.slice())
actor.adjust({shape:.4,pose:.27})
actor.adjust({build:'wide',shape,pose:1})
for(const [i,m] of items.entries())assert.deepEqual(m.geometry.attributes.position.array,snapshot[i],m.name)
console.log({checks,minOfAreaP01:minArea,maxOfAreaP99:maxArea,largestStretch})

// Optional old/new comparison at the same pose. The widths are projected
// to local X over fixed Y bands. They are not anthropometric shoulder
// breadth or individual knee diameters.
if(process.argv.includes('--compare')){
 const {walker:previous}=await import('../../form3/actors.mjs')
 const old=await previous(io)
 const capture=human=>{
  human.adjust({pose:1,shape:1,build:'mid'})
  const model=human.frame.getObjectByName('行山者')
  function span(name,lo,hi){
   let left=Infinity,right=-Infinity
   for(const m of model.children.filter(m=>m.name===name)){
    const p=m.geometry.attributes.position
    for(let i=0;i<p.count;i++)if(lo<p.getY(i)&&p.getY(i)<hi){
     left=Math.min(left,p.getX(i))
     right=Math.max(right,p.getX(i))
    }
   }
   if(!Number.isFinite(left))throw Error(name)
   return Math.round((right-left)*1000)
  }
  const pairs=name=>intersections(model.getObjectByName(name).geometry).pairs
  return {
   shoulderBandMM:span('连肩衣身',1.33,1.39),
   elbowBandMM:span('连肩衣身',1.109,1.17),
   kneeBandMM:span('袴',.39,.45),
   collarCrossings:pairs('绛帛 · 围领'),beltCrossings:pairs('鞶带')
  }
 }
 console.log({previous:capture(old),current:capture(actor)})
 const garments=human=>human.frame.getObjectByName('行山者').children.filter(m=>m.isMesh)
 const first=garments(old),second=garments(actor)
 assert.equal(first.length,second.length)
 for(const [i,m] of first.entries()){
  const n=second[i]
  assert.equal(m.name,n.name)
  assert.deepEqual(m.geometry.index.array,n.geometry.index.array,m.name)
  assert.deepEqual(m.geometry.attributes.uv.array,n.geometry.attributes.uv.array,m.name)
 }
}
