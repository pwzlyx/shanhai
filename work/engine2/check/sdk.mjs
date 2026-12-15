// A consumer of the public renderer interface. No app, level, assets,
// DOM or game imports. The graphics recorder runs only in sdk.py's scratch dir.
import * as T from 'three'
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
const {createEngine}=await import(process.env.SDK_ENTRY||'../core/index.mjs')

const width=480,height=270
const camera=new T.PerspectiveCamera(44,width/height,.12,32)
camera.position.set(3,2.4,4.5)
camera.lookAt(-.1,.46,0)
camera.updateMatrixWorld()
const matrix=()=>[camera.projectionMatrix,camera.projectionMatrixInverse,
 camera.matrixWorld,camera.matrixWorldInverse].map(x=>x.toArray())

export function run(renderer,save){
 renderer.setSize(width,height,false)
 renderer.info.autoReset=true
 const scene=new T.Scene()
 scene.background=new T.Color(0x457086)
 const sun=new T.DirectionalLight(0xffecd6,3.15)
 sun.position.set(2.5,4.8,3.3)
 scene.add(sun)
 const slab=new T.Mesh(new T.BoxGeometry(5,.14,4),
  new T.MeshLambertMaterial({color:0x9eb998}))
 const tower=new T.Mesh(new T.BoxGeometry(.76,1.3,.77),
  new T.MeshStandardMaterial({color:0xcb704d,roughness:.66}))
 const ball=new T.Mesh(new T.SphereGeometry(.44,24,16),
  new T.MeshStandardMaterial({color:0x567cb9,roughness:.32,metalness:.18}))
 slab.position.y=-.07;tower.position.set(-.72,.65,0);ball.position.set(.64,.44,.12)
 slab.receiveShadow=true;tower.castShadow=true;ball.castShadow=true
 scene.add(slab,tower,ball)
 const parts=[slab,tower,ball]
 const originals=parts.map(m=>[m.material,m.material.onBeforeCompile,m.material.customProgramCacheKey,m.castShadow])
 const baseline=matrix()
 let count=0
 function capture(){
  assert.equal(renderer.getRenderTarget(),null)
  assert.equal(renderer.info.autoReset,true)
  assert.deepEqual(matrix(),baseline)
  assert.equal(scene.fog,null)
  assert.equal(scene.children.some(m=>m.isHemisphereLight),false)
  assert.equal(scene.children.length,4)
  save(count++===0)
 }
 const memory=()=>({...renderer.info.memory,programs:renderer.info.programs.length})
 const cold=process.env.SDK_COLD==='1'
 if(!cold){renderer.render(scene,camera);capture()}
 const before=memory()
 const engine=createEngine(renderer,scene,{sun,metrics:false,dynamic:[ball]})
 assert.equal(engine.config.version,'B')
 const initial={...engine.config}
 assert.throws(()=>engine.set({ao:false,version:'invalid'}),RangeError)
 assert.deepEqual(engine.config,initial)
 const samples=[]
 function draw(version){
  engine.set({version})
  engine.draw(camera,{dt:1/60})
  samples.push(engine.stats.samples)
  capture()
 }
 draw('B');draw('A');draw('B');draw('B')
 engine.reset();draw('B')
 ball.position.x+=.52
 draw('B')
 ball.position.x-=.52
 draw('A')
 assert.deepEqual(samples,[1,0,1,2,1,2,0])
 // Throw after camera jitter has been applied. An interrupted draw must
 // restore the caller's target, inverse projection and statistics mode.
 const owner=new T.WebGLRenderTarget(19,13)
 renderer.setRenderTarget(owner)
 const hook=scene.onBeforeRender
 const stop=new Error('Deliberately interrupted scene')
 scene.onBeforeRender=()=>{throw stop}
 engine.set({version:'B'})
 assert.throws(()=>engine.draw(camera,{dt:1/60}),e=>e===stop)
 assert.deepEqual(matrix(),baseline)
 assert.equal(renderer.getRenderTarget(),owner)
 assert.equal(renderer.info.autoReset,true)
 scene.onBeforeRender=hook
 renderer.setRenderTarget(null);owner.dispose()
 const live=memory()
 engine.dispose()
 engine.dispose()
 const after=memory()
 for(let i=0;i<parts.length;i++){
  const obj=parts[i],ref=originals[i]
  assert.equal(obj.material,ref[0])
  assert.equal(obj.material.onBeforeCompile,ref[1])
  assert.equal(obj.material.customProgramCacheKey,ref[2])
  assert.equal(obj.castShadow,ref[3])
 }
 assert.equal(sun.intensity,3.15)
 assert.throws(()=>engine.draw(camera,{dt:0}),/disposed/)
 renderer.render(scene,camera)
 assert.deepEqual(matrix(),baseline)
 const reused=memory()
 for(const p of parts){p.geometry.dispose();p.material.dispose()}
 const cleanup=memory()
 const result={cold,before,live,after,reused,cleanup,samples,frames:count,width,height}
 if(!process.env.COLLECT)console.log(JSON.stringify(result))
 assert.equal(after.textures,before.textures,'Renderer textures leaked')
 assert.equal(after.geometries,parts.length,'Renderer geometries leaked')
 assert.equal(cleanup.textures,0)
 assert.equal(cleanup.geometries,0)
 assert.equal(cleanup.programs,0)
 return result
}

if(process.argv.includes('--record')){
 if(!process.env.SDK_SCRATCH)throw Error('Run sdk.py. The recorder needs an isolated scratch directory.')
 const {default:{gl,save}}=await import('../../lab4/check/qa-log.cjs')
 const canvas={width,height,getContext:()=>gl,addEventListener(){},removeEventListener(){},style:{}}
 gl.canvas=canvas
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 writeFileSync('sdk.json',JSON.stringify(run(renderer,save)))
}
