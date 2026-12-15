// V10 review/frames.mjs adapter. The current directory is a scratch directory.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import record from '../../lab4/check/qa-log.cjs'
import fs from 'node:fs'
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
let seed=192938
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const {gl,save}=record
const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const beforeScene=seed,seen=new Set()
const {makeStage,atGate}=await import(process.argv[2])
const api=makeStage(renderer,{metrics:false})
const stats=[]
renderer.info.autoReset=false
for (const shot of JSON.parse(fs.readFileSync('shots.json','utf8'))){
  const group=atGate(shot.view)
  if(!seen.has(group)){seed=beforeScene;seen.add(group)}
  renderer.info.reset()
  if(shot.step===undefined)await api.draw(shot)
  else {
    if(!shot.step){
      api.select('path');api.size(1280,720);api.engine.set({debug:shot.debug,auto:false})
      api.frame(0,.65)
      api.engine.reset()
    }
    const d=api.game.simulation
    d.keys.x=1;d.keys.y=0;d.keys.yaw=api.game.view.yaw
    for(let i=0;i<4;i++)d.tick(1/120)
    if(!shot.history)api.engine.reset(shot.step)
    api.frame(1/30)
  }
  const camera=api.camera
  const capture={world:camera.matrixWorld.toArray(),projection:camera.projectionMatrix.toArray(),p:api.game?.simulation.p.state??'static'}
  const {calls,triangles}=renderer.info.render
  if (!calls||renderer.getRenderTarget()!==null||canvas.width!==1280||canvas.height!==720)
    throw Error('Missing frame, incorrect size or render target not resolved')
  save(!stats.length)
  stats.push({shot,capture,pos:shot.step===undefined?undefined:[api.game.simulation.p.x,api.game.simulation.p.z],motion:{...api.stats.motion},history:shot.version==='B'?api.engine.stats.samples:0,calls,triangles,textures:renderer.info.memory.textures})
}
if(!process.env.COLLECT)console.log('Capture',JSON.stringify(api.stats.motion))
fs.writeFileSync('counters.json',JSON.stringify(stats))
