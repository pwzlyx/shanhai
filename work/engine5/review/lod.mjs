// Compare both directions of the viewer's economy test. Use the production
// host, layer switches, camera jitter, movement, water and scene callbacks.
// Replace GPU submissions only. Retain hashes, never complete draw streams.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createCanvas} from '@napi-rs/canvas'
import {Color} from 'three'
import {makeRiver} from '../../engine3/river/route.mjs'
import {cameraAt} from '../../engine2/route.mjs'
import {warmup,count} from '../../engine4/meter/index.mjs'

const digest=data=>createHash('sha256').update(data).digest('hex')
const summarize=value=>digest(JSON.stringify(value))
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}

let stage,sample
const color=new Color(),domElement={width:1,height:1}
const renderer={
 isWebGLRenderer:true,autoClear:true,domElement,info:{autoReset:false,render:{calls:0,triangles:0}},
 shadowMap:{autoUpdate:true},extensions:{has:()=>false},
 alpha:0,target:null,ratio:1,
 setPixelRatio(k){this.ratio=k},
 setSize(w,h){domElement.width=Math.floor(w*this.ratio);domElement.height=Math.floor(h*this.ratio)},
 getDrawingBufferSize:v=>v.set(domElement.width,domElement.height),
 getRenderTarget(){return this.target},setRenderTarget(t){this.target=t},
 getActiveCubeFace(){return 0},getActiveMipmapLevel(){return 0},
 getClearColor(out){return out.copy(color)},getClearAlpha(){return this.alpha},
 setClearColor(c,a=1){color.set(c);this.alpha=a},clear(){},
 render(scene,camera){
  if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld()
  if(!camera.parent&&camera.matrixWorldAutoUpdate)camera.updateMatrixWorld()
  scene.onBeforeRender(this,scene,camera,this.target)
  try{
   if(!sample||!camera.isPerspectiveCamera)return
   const rock=scene.children.find(o=>o.visible&&o.layers.test(camera.layers)&&o.material?.userData.shSurface==='rock')
   if(!rock)return // velocity and screen-space post passes own separate scenes
   const name=camera===stage.camera?'main':'mirror'
   assert(!sample[name],'multiple geometry selections in '+name)
   const g=rock.geometry,{start,count:n}=g.drawRange
   assert(Number.isInteger(n)&&n%3===0&&n<=g.index.count)
   const view=stage.stats.terrain??stage.stats.geometry
   const {near,medium,far,visible,culled,rockTriangles}=view[name]
   assert.equal(n,3*rockTriangles)
   const indices=digest(g.index.array.subarray(start,start+n))
   sample[name]={near,medium,far,visible,culled,rockTriangles,indices}
   if(name==='main'){
    sample.camera=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements]
    sample.beds=scene.children.filter(o=>o.material?.userData.thinLeaf).map(o=>o.geometry.drawRange.count)
   }
  }finally{scene.onAfterRender(this,scene,camera)}
 }
}

function take(view,width,height,economy,detail=false){
 stage.select(view)
 stage.size(width,height,true)
 const {engine,camera}=stage
 engine.resetLOD()
 const river=view==='path'?makeRiver(stage.game):null
 if(river){seed=953478;river.reset();river.step(0)}
 const main=[],mirror=[]
 for(let frame=-warmup;frame<=count;frame++){
  if(!river)cameraAt(camera,Math.max(0,frame)/count)
  else if(frame>0)river.step(frame)
  engine.set({version:'B',economy,detail})
  engine.rotateSun(0)
  const dt=frame>0?1/30:0
  sample=frame>0?{}:null
  stage.frame(dt,river&&frame===-warmup?.65:dt)
  if(!sample)continue
  assert.equal(domElement.width,width);assert.equal(domElement.height,height)
  assert.equal(engine.config.economy,economy)
  assert(sample.main,'missing primary view')
  assert.equal(!!sample.mirror,stage.stats.mirror.active)
  if(river){
   assert(stage.stats.terrain.enabled&&stage.stats.terrain.replaced&&stage.stats.botany.enabled)
   const {p}=stage.game.simulation
   const body=[p.x,p.z,p.a,stage.game.view.hero.footfall]
   stage.game.view.hero.root.traverse(o=>{if(o.isBone)body.push(...o.matrixWorld.elements)})
   sample.actor=summarize(body)
   sample.hair=stage.stats.hair.level
   const face=stage.stats.detail
   assert.equal(face.enabled,detail)
   assert.equal(face.level,detail?0:-1)
   assert.equal(face.triangles,detail?10972:42856)
   assert.equal(sample.beds.reduce((n,x)=>n+x/3,0),stage.stats.botany.selectedTriangles)
  }
  const {mirror:reflection,...direct}=sample
  main.push(summarize(direct))
  mirror.push(reflection?summarize(reflection):null)
  sample=null
 }
 assert.equal(main.length,count)
 assert(mirror.some(Boolean),'reflection path not exercised')
 return {main,mirror}
}

const native=Math.random
let seed=192938
try{
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const {makeStage}=await import('../stage.mjs')
 stage=makeStage(renderer,{metrics:false})
 const engines=new Set()
 for(const [width,height] of [[1280,720],[1920,1080]])for(const view of ['gate','path']){
  const label=view+' '+width+'x'+height
  const [off,on,onAgain,offAgain]=[false,true,true,false].map(flag=>take(view,width,height,flag))
  engines.add(stage.engine)
  for(let i=0;i<count;i++){
   const prefix=label+' sample '+(i+1)
   // Mirror culling may intentionally remove off-window pieces. Compare
   // reflection hashes only against the same switch in the other order.
   for(const [a,b] of [[off,offAgain],[on,onAgain]]){
    assert.equal(a.main[i],b.main[i],prefix+' order changed main LOD')
    assert.equal(a.mirror[i],b.mirror[i],prefix+' order changed mirror LOD')
   }
   assert.equal(off.main[i],on.main[i],prefix+' economy changed main LOD or pose')
  }
  if(view==='path'){
   const reduced=take(view,width,height,true,true)
   assert.deepEqual(reduced,on,label+' face LOD changed camera, pose or terrain')
  }
  console.log(JSON.stringify({label,frames:count,order:'off/on/on/off',main:summarize(on.main),
   mirrorOff:summarize(off.mirror),mirrorOn:summarize(on.mirror),mirrorFrames:on.mirror.filter(Boolean).length}))
 }
 // Exercise the actual UI zoom range in both directions, including switching
 // between the two skin owners. Projection thresholds include hysteresis.
 stage.select('portrait')
 stage.size(1280,720,true)
 const settings={version:'B',detail:true}
 const portrait=stage.game.view.scene.getObjectByName('面部 · 暖肤')
 const iris=stage.game.view.scene.getObjectByName('眼 · 棕黑')
 function inspect(range,patch={}){
  stage.game.inspect.range=range
  stage.engine.set({...settings,...patch})
  stage.frame(0,0)
  const n=(portrait.geometry.index.count+iris.geometry.index.count)/3
  assert.equal(n,stage.stats.detail.triangles)
  return n
 }
 stage.engine.resetLOD()
 assert.equal(inspect(1),42856)
 const levels=[]
 for(let i=0;i<=108;i++){
  const n=inspect(1+(54-Math.abs(54-i))*.10)
  if(levels.at(-1)!==n)levels.push(n)
 }
 assert.deepEqual(levels,[42856,10972,42856])
 assert.equal(inspect(6.4,{detail:false}),42856)
 assert.equal(inspect(6.4),10972)
 assert.equal(inspect(6.4,{skin:false}),10972)
 assert.equal(inspect(1),42856)
 assert.equal(inspect(1,{version:'A'}),10972)
 assert.equal(inspect(1),42856)
 console.log('Verified two additional 180-frame LOD runs and 109 portrait zoom samples',levels)
 for(const engine of engines)engine.dispose()
}finally{Math.random=native}
