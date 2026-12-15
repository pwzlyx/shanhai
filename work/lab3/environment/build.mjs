// Rebuild the standalone study from the published V10 comparison page and
// the V10 scene. No screenshots, private render harness or remote requests.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {measure} from './shore.mjs'

const here=path=>new URL(path,import.meta.url)
const study=readFileSync(here('../../../outputs/Shanhai-X-study.html'),'utf8')
const frames=JSON.parse(study.match(/const shots=(\[.*\])\r?\n/)[1])
const {width,height,degrees,shots,map}=measure()

// Store foreground runs as little-endian pairs (first pixel, run length).
// One row may be entirely filled, so runs can straddle scanlines.
function encode(mask){
  const values=[]
  for(let i=0;i<mask.length;){
    if(!mask[i]){i++;continue}
    const start=i++
    while(i<mask.length&&mask[i])i++
    values.push(start,i-start)
  }
  const data=Buffer.alloc(values.length*4)
  values.forEach((value,k)=>data.writeUInt32LE(value,k*4))
  return data.toString('base64')
}
function compressed({A,B,...other}){
  return {...other,A:encode(A),B:encode(B)}
}
const views=['lock','side','bank','stone'].map(id=>{
  const frame=frames.find(row=>row[5]===id)?.[3]
  assert.ok(frame?.startsWith('data:image/jpeg;base64,'),'Missing V10 image '+id)
  return {id,frame,...compressed(shots[id])}
})
const data={width,height,degrees,views,map:compressed(map)}
const template=readFileSync(here('lab.html'),'utf8')
assert.equal(template.split('__SHORE_MEASUREMENTS__').length,2)
const html=template.replace('__SHORE_MEASUREMENTS__',()=>JSON.stringify(data))
writeFileSync(here('../../../outputs/Shanhai-Shore-Lab.html'),html)
console.log('Shanhai-Shore-Lab.html',Buffer.byteLength(html),'bytes')
