// Called inside a private recording directory by render.py.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import record from '../../lab4/check/qa-log.cjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
let seed=192938
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const {gl,save}=record
const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const beforeScene=seed,seen=new Set(),sunStarts=new Map()
const {makeStage,atGate}=await import(process.argv[2])
const api=makeStage(renderer,{metrics:false})
const counters=[]
renderer.info.autoReset=false
const fields=['physical','geometry','liveLight','fastHistory','fastFilm']
const simple=obj=>Object.fromEntries(Object.entries(obj??{}).filter(([,v])=>['number','boolean','string'].includes(typeof v)))
for(const {shot,name,turn=0,probe=false} of JSON.parse(fs.readFileSync('shots.json','utf8'))){
  const group=atGate(shot.view)
  if(!seen.has(group)){seed=beforeScene;seen.add(group)}
  renderer.info.reset()
  if(probe){
    api.select(shot.view)
    api.size(shot.width,shot.height,true)
    api.engine.set({version:shot.version,debug:shot.debug,...shot.switches})
    const light=api.engine.sun
    assert(light?.isDirectionalLight,'engine.sun should expose its directional light')
    if(!sunStarts.has(group))sunStarts.set(group,light.position.clone())
    // Rotate the same sun around its existing target, preserving elevation and distance.
    const p=light.target.position
    light.position.copy(sunStarts.get(group)).sub(p).applyAxisAngle(new T.Vector3(0,1,0),turn*Math.PI/180).add(p)
    light.updateMatrixWorld()
    // The UI restores its default sun when live lighting is off. Rotate
    // after configuring to test the SDK on the same physical input vector.
    for(let n=0;n<shot.samples;n++)api.frame(0)
  }else await api.draw(shot)
  const {camera,engine}=api
  const capture={world:camera.matrixWorld.toArray(),projection:camera.projectionMatrix.toArray(),p:api.game?.simulation.p.state??'static'}
  const {calls,triangles}=renderer.info.render
  assert(calls&&triangles&&renderer.getRenderTarget()===null&&canvas.width===1280&&canvas.height===720,name)
  const history=engine.stats.samples
  if(!shot.debug)assert.equal(history,shot.samples,name+' temporal samples')
  const config=Object.fromEntries(fields.map(k=>[k,engine.config[k]]))
  for(const [k,v] of Object.entries(shot.switches))assert.equal(config[k],v,name+' switch '+k)
  const light=engine.sun
  save(!counters.length)
  counters.push({shot,capture,motion:{...api.stats.motion},history,calls,triangles,textures:renderer.info.memory.textures,
    sun:light&&{position:light.position.toArray(),target:light.target.position.toArray(),power:light.intensity},
    config,turn,sunStats:simple(api.stats.sun),bounce:simple(api.stats.lighting?.bounce),
    geometry:simple(api.stats.geometry),materials:simple(api.stats.materials),png:name+'.png'})
}
fs.writeFileSync('counters.json',JSON.stringify(counters,(k,v)=>{
  if(typeof v==='number')assert(Number.isFinite(v),k)
  return v
}))
