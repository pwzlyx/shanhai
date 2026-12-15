// Invoked by movement.py inside a fresh ANGLE replay directory per take.
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const W=1280,H=720
const [stage,version,count,mode]=process.argv.slice(2)
if(stage==='--pixels') measure()
else await capture()

async function capture(){
  const {default:{gl,save}}=await import('../../lab4/check/qa-log.cjs')
  globalThis.document={createElement:()=>createCanvas(32,32)}
  globalThis.window={devicePixelRatio:1}
  let seed=192938
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const canvas={width:W,height:H,getContext:()=>gl,addEventListener(){},style:{}}
  gl.canvas=canvas
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  const {makeStage}=await import(stage)
  const api=makeStage(renderer,{metrics:false})
  renderer.info.autoReset=false
  api.select('path')
  api.size(W,H,true)
  const engine=api.engine
  engine.set({version,debug:'',auto:false})
  api.frame(0,.65)
  const frames=[], resets=[]
  function reset(step){
    const before=engine.stats.samples
    engine.reset(step)
    resets.push({step,before,after:engine.stats.samples})
    assert.equal(engine.stats.samples,0,'reset did not clear history')
  }
  reset(0)
  const d=api.game.simulation,root=api.game.view.hero.root
  for(let step=0;step<Number(count);step++){
    d.keys.x=1; d.keys.y=0; d.keys.yaw=api.game.view.yaw
    for(let k=0;k<4;k++)d.tick(1/120)
    if(mode==='cold'&&step)reset(step)
    renderer.info.reset()
    api.frame(1/30)
    const camera=api.camera,bones={}
    const {calls,triangles}=renderer.info.render
    assert(calls&&triangles&&renderer.getRenderTarget()===null&&canvas.width===W&&canvas.height===H)
    assert.equal(d.p.state,'run')
    const history=engine.stats.samples
    assert.equal(history,mode==='cold'?1:step+1,'unexpected sample count at step '+step)
    root.traverse(node=>{
      if(!node.isBone)return
      const p=new T.Vector3().setFromMatrixPosition(node.matrixWorld).project(camera)
      bones[node.name]={local:node.matrix.toArray(),screen:[(p.x+1)*W/2,(1-p.y)*H/2]}
    })
    assert(bones.pelvis&&bones.head&&bones['left.foot']&&bones['right.foot'])
    const pose={state:d.p.state,root:root.matrixWorld.toArray(),bones}
    const view={world:camera.matrixWorld.toArray(),projection:camera.projectionMatrix.toArray(),
                inverse:camera.projectionMatrixInverse.toArray()}
    const prev=frames.at(-1)
    if(prev){
      assert.notDeepEqual(prev.pose.root.slice(12,15),pose.root.slice(12,15),'stationary runner')
      assert.notDeepEqual(prev.pose.bones['left.thigh'].local,bones['left.thigh'].local,'pose stalled')
      assert.notDeepEqual(prev.view.world,view.world,'camera stalled')
    }
    frames.push({step,ticks:4*(step+1),pose,view,history,motion:{...engine.stats.motion},
                 calls,triangles,textures:renderer.info.memory.textures})
    save(!step)
  }
  reset(0)
  fs.writeFileSync('counters.json',JSON.stringify({version,mode,config:engine.config,resets,frames},
    (key,value)=>{if(typeof value==='number')assert(Number.isFinite(value),key); return value}))
}

// Full raster, display code values. No motion compensation. Local differences
// include real perspective changes, water, shadows, foliage and moving limbs.
function measure(){
  const report=JSON.parse(fs.readFileSync('counters.json'))
  const N=W*H,cols=W/80
  let a,b,lastTorso
  const mean=sum=>+(sum/N).toFixed(4)
  for(const f of report.frames){
    const raw=fs.readFileSync(f.file+'.rgba')
    assert.equal(raw.length,N*4)
    const c=new Uint8Array(N),diff=new Uint32Array(256),tiles=new Uint32Array(cols*H/80)
    let sum=0,sq=0,mad=0,large=0,second=0
    for(let i=0;i<N;i++){
      const j=i*4,y=c[i]=(54*raw[j]+183*raw[j+1]+19*raw[j+2]+128)>>8
      sum+=y; sq+=y*y
      if(!b)continue
      const delta=Math.abs(y-b[i])
      mad+=delta; diff[delta]++
      if(delta>32)large++
      tiles[Math.floor((H-1-Math.floor(i/W))/80)*cols+Math.floor((i%W)/80)]+=delta
      if(a)second+=Math.abs(y-2*b[i]+a[i])
    }
    f.pixels={mean:mean(sum),sd:+Math.sqrt(Math.max(0,sq/N-(sum/N)**2)).toFixed(4)}
    // Follow the midpoint between pelvis and head in the *restored* camera.
    // Both versions see exactly the same integer window, including any
    // background visible around the shoulders. No image is resampled.
    const {pelvis,head}=f.pose.bones, size=96
    const [x,y]=head.screen.map((value,i)=>Math.round((value+pelvis.screen[i]-size)/2))
    assert(x>=0&&y>=0&&x+size<=W&&y+size<=H,'torso crop left the screen')
    f.torso={x,y,size}
    const torso=new Uint8Array(size*size)
    let torsoDelta=0
    for(let j=0;j<size;j++){
      const start=(H-1-y-j)*W+x
      torso.set(c.subarray(start,start+size),j*size)
    }
    if(lastTorso){
      for(let j=0;j<torso.length;j++)torsoDelta+=Math.abs(torso[j]-lastTorso[j])
      f.torso.mad=+(torsoDelta/torso.length).toFixed(4)
    }
    lastTorso=torso
    if(b){
      let p95=0,n=diff[0]
      while(n<.95*N)n+=diff[++p95]
      const max=Math.max(...tiles),k=tiles.indexOf(max)
      f.change={mad:mean(mad),p95,over32:mean(large),
        maxTile:{x:k%cols*80,y:Math.floor(k/cols)*80,mad:+(max/6400).toFixed(4)}}
      if(a)f.change.second=mean(second)
    }
    a=b; b=c
  }
  fs.writeFileSync('counters.json',JSON.stringify(report))
}
