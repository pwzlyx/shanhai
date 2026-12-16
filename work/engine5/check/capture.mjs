// Run via render.py in an isolated command-log directory.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import record from '../../lab4/check/qa-log.cjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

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
const counters=[]
renderer.info.autoReset=false
const fields=['terrain','botany','skin','hair','economy']
const simple=obj=>Object.fromEntries(Object.entries(obj??{}).filter(([,v])=>['number','boolean','string'].includes(typeof v)))
const render=renderer.render.bind(renderer)
let mirrors=[]
renderer.render=(scene,camera,...rest)=>{
  // Count actual secondary perspective submissions to an offscreen target.
  // Never force a pass on or change the render target to observe it.
  const t=renderer.getRenderTarget()
  if(!t||!api.name||!camera.isPerspectiveCamera||camera===api.camera)return render(scene,camera,...rest)
  const {calls,triangles}=renderer.info.render
  const result=render(scene,camera,...rest)
  mirrors.push({width:t.width,height:t.height,calls:renderer.info.render.calls-calls,
    triangles:renderer.info.render.triangles-triangles})
  return result
}
for(const {shot,name} of JSON.parse(fs.readFileSync('shots.json','utf8'))){
  const group=atGate(shot.view)
  if(!seen.has(group)){seed=beforeScene;seen.add(group)}
  renderer.info.reset()
  mirrors=[]
  await api.draw(shot)
  const {camera,engine}=api
  const capture={world:camera.matrixWorld.toArray(),projection:camera.projectionMatrix.toArray(),p:api.game?.simulation.p.state??'static'}
  const {calls,triangles}=renderer.info.render
  assert(calls&&triangles&&renderer.getRenderTarget()===null&&canvas.width===1280&&canvas.height===720,name)
  const history=engine.stats.samples
  assert.equal(history,shot.samples,name+' temporal samples')
  const config=Object.fromEntries(fields.map(k=>[k,engine.config[k]]))
  const inspectDetail=Object.hasOwn(shot.switches,'detail')
  if(inspectDetail)config.detail=engine.config.detail
  for(const [k,v] of Object.entries(shot.switches))assert.equal(config[k],v,name+' switch '+k)
  const light=engine.sun
  assert(light?.isDirectionalLight,name+' light')
  const bones=Object.entries(api.game?.view?.hero?.rig?.bones??{}).map(([key,o])=>[key,o.matrixWorld.toArray()])
  const poseHash=bones.length?createHash('sha256').update(JSON.stringify(bones)).digest('hex'):null
  save(!counters.length)
  counters.push({shot,capture,poseHash,bones:bones.length,motion:{...api.stats.motion},history,calls,triangles,textures:renderer.info.memory.textures,
    sun:{position:light.position.toArray(),target:light.target.position.toArray(),power:light.intensity},
    config,mirrors,sunStats:simple(api.stats.sun),bounce:simple(api.stats.lighting?.bounce),
    mirror:simple(api.stats.mirror),terrain:simple(api.stats.terrain),botany:simple(api.stats.botany),
    skin:simple(api.stats.skin),hair:simple(api.stats.hair),
    ...(inspectDetail?{detail:simple(api.stats.detail)}:{}),
    geometry:simple(api.stats.geometry),materials:simple(api.stats.materials),png:name+'.png'})
}
fs.writeFileSync('counters.json',JSON.stringify(counters,(k,v)=>{
  if(typeof v==='number')assert(Number.isFinite(v),k)
  return v
}))
