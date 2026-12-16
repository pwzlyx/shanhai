// Invoked by capture.py in an isolated directory. The warm-up draw is
// replayed to initialize the history but never encoded into the movie.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {makeRiver} from '../../engine3/river/route.mjs'
import record from '../../lab4/check/qa-log.cjs'

globalThis.window={devicePixelRatio:1}
globalThis.document={createElement:()=>createCanvas(32,32)}
let seed=192938
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const {gl,save}=record,canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
gl.canvas=canvas
const renderer=new T.WebGLRenderer({canvas,antialias:true})
const {makeStage}=await import('../stage.mjs')
const stage=makeStage(renderer,{metrics:false})
stage.select('path')
stage.size(1280,720,true)
stage.engine.set({version:'B'})
const river=makeRiver(stage.game)
river.reset()
const frames=[]
for(let i=0;i<=180;i++){
 renderer.info.reset()
 river.step(i)
 stage.frame(i?1/30:0,i?1/30:.65)
 const {p,clock}=stage.game.simulation
 assert(Math.abs(clock-i/30)<1e-8)
 assert(renderer.getRenderTarget()===null&&canvas.width===1280&&canvas.height===720)
 if(i)assert.equal(p.state,'run')
 const {mirror,terrain,botany,hair,skin}=stage.stats
 assert(mirror.enabled&&terrain.enabled&&botany.enabled&&hair.enabled&&skin.enabled)
 assert(terrain.replaced)
 const budget={main:mirror.mainRemovedTriangles,reflection:mirror.removedTriangles,
   shaded:mirror.shadedPixels,area:mirror.pixels,terrain:terrain.main.triangles,
   plants:botany.selectedTriangles,hair:hair.triangles}
 frames.push({i,budget,clock,x:p.x,z:p.z,steps:stage.game.view.hero.footfall,
   camera:stage.camera.matrixWorld.toArray(),samples:stage.engine.stats.samples})
 save(i===0)
}
writeFileSync('movie.json',JSON.stringify({frames,config:stage.engine.config}))
