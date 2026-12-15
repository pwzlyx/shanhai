// Bind the two independent demo worlds to the renderer without changing V10.
import {makeStage as host} from '../engine2/stage.mjs'
import {morning} from '../v10/Shanhai-X-src/daylight.js'
import {createEngine,defaults,previous} from './core/index.mjs'
import {identify} from './materials/host.mjs'
import {planGeometry} from './geometry/host.mjs'
export {atGate,shots} from '../engine2/stage.mjs'
function compare(renderer,scene,options){
 const leaves=new Set(),sky=new Set()
 const gate=!!options.sky,base=options.sun.position.clone(),dawn=base.clone().normalize()
 scene.traverse(o=>{
  const m=o.material
  if(o.isMesh&&(m?.name==='山门 · 叶'||(m?.isMeshLambertMaterial&&m.alphaTest>0&&m.vertexColors)))leaves.add(m)
  if(!gate&&m?.isShaderMaterial&&m.uniforms.sun?.value?.isVector3)sky.add(m.uniforms.sun.value)
 })
 // The original host has two fixed morning vectors in its water and reed shaders.
 function attachSun(mat){
  if(gate)return
  const prior=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'|valley-live-sun'
  mat.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   const fixed='normalize(vec3(-.30,.32,-1.))'
   if(!s.fragmentShader.includes(fixed))return
   s.uniforms.riverLight={value:dawn}
   s.fragmentShader='uniform vec3 riverLight;\n'+s.fragmentShader.replaceAll(fixed,'riverLight')
  }
 }
 function syncSun(dir){
  dawn.copy(dir)
  if(!gate){morning.copy(dir);for(const v of sky)v.copy(dir)}
 }
 const surface={...options,leaves,identify,attachSun,syncSun,layout:planGeometry(scene,options)}
 const engine=createEngine(renderer,scene,surface)
 const configure=engine.set
 // Absolute azimuth relative to the original camera framing, in degrees.
 engine.rotateSun=degrees=>{
  const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
  engine.sun.position.set(c*base.x+s*base.z,base.y,c*base.z-s*base.x)
 }
 engine.set=({version,...rest})=>{
  if(version!==undefined){
   if(version!=='A'&&version!=='B')throw RangeError('Select A or B')
   const patch=version==='A'?previous:Object.fromEntries(Object.keys(previous).map(k=>[k,defaults[k]]))
   configure({version:'B',...patch,...rest,...(version==='A'?previous:{})})
  }else configure(rest)
  if(!engine.config.liveLight)engine.rotateSun(0)
 }
 return engine
}
export function makeStage(renderer,{metrics=true}={}){
 const api=host(renderer,{metrics,engineFactory:compare})
 api.draw=({view='gate',version='B',width=1280,height=720,samples=1,debug='',fast=false,switches={},fresh=true,angle}={})=>{
  if(fresh||api.name!==view)api.select(view)
  api.size(width,height,!fast)
  api.engine.set({...defaults,version,debug,...switches})
  if(angle!==undefined||fresh)api.engine.rotateSun(api.engine.config.liveLight?(angle??0):0)
  for(let i=0;i<(debug||!api.engine.config.taa?1:samples);i++)api.frame(0,!i&&view==='path'?.65:0)
 }
 return api
}
