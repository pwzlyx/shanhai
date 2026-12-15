// Run through exposure.py. Record only the two physical metering passes.
// Their 1x1 ping-pong attachment stays bound for the ANGLE readback.
import * as T from 'three'
import {makeOptics} from '../core/optics.mjs'
import record from '../../lab4/check/qa-log.cjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const {gl,save}=record
const canvas={width:32,height:32,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:false})
const input=new T.WebGLRenderTarget(32,32,{type:T.HalfFloatType,depthBuffer:false})
const optics=makeOptics(renderer,true,(label,draw)=>{
  if(label==='测光与适应')draw()
})
const frames=[], settings={auto:true,ev:0,clarity:0}
function illuminate(luminance){
  renderer.setRenderTarget(input)
  renderer.setClearColor(new T.Color(luminance,luminance,luminance),1)
  renderer.clear(true,false,false)
}
const levels=[.05,.16]
for(const hz of [30,120]){
  for(const [start,end] of [levels,[...levels].reverse()]){
    optics.reset()
    illuminate(start)
    let last
    for(let index=0;index<=hz*4;index++){
      if(index===1)illuminate(end)
      optics.render(input.texture,32,32,settings,index?1/hz:0,false)
      const target=renderer.getRenderTarget()
      assert(target?.width===1&&target.height===1&&target.texture.type===T.UnsignedByteType)
      assert.notEqual(last,target)
      last=target
      save(!frames.length)
      frames.push({hz,start,end,index})
    }
  }
}
fs.writeFileSync('inputs.json',JSON.stringify(frames))
