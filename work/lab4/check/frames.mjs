// V10 review/frames.mjs adapter. The current directory is a scratch directory.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import record from './qa-log.cjs'
import fs from 'node:fs'
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
let seed=192938
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const {gl,save}=record
const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const {makeStage}=await import(process.argv[2])
const api=makeStage(renderer)
const stats=[]
renderer.info.autoReset=false
for (const shot of JSON.parse(fs.readFileSync('shots.json','utf8'))){
  renderer.info.reset()
  const specimenFaces=await api.draw(shot)
  const {calls,triangles}=renderer.info.render
  if (!calls||renderer.getRenderTarget()!==null||canvas.width!==1280||canvas.height!==720)
    throw Error('Missing frame, incorrect size or render target not resolved')
  save(!stats.length)
  stats.push({shot,specimenFaces,calls,triangles,textures:renderer.info.memory.textures})
}
fs.writeFileSync('counters.json',JSON.stringify(stats))
