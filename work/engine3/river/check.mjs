// Host-level replay checks. Use the regular scene, controls, body, water and
// camera; replace only the GPU submissions with world-matrix updates.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {makeRiver} from './route.mjs'

const nativeRandom=Math.random
let seed=192938
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
globalThis.document={createElement:()=>createCanvas(32,32)}
globalThis.window={devicePixelRatio:1}
const renderer={
 shadowMap:{autoUpdate:true},extensions:{has:()=>false},
 setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(1280,720),
 setRenderTarget(){},render(scene){scene.updateMatrixWorld(true)}
}
let staticRoots
function engineFactory(r,scene,options){
 staticRoots=options.staticRoots
 return {meter:{reset(){}},track(){},resize(){},reset(){},render:s=>r.render(s)}
}
// The game captures its random function at module initialization. Seed
// this Node check alone, and leave application globals untouched.
let stage
try{
 Math.random=random
 const {makeStage}=await import('../../engine2/stage.mjs')
 stage=makeStage(renderer,{metrics:false,engineFactory})
 stage.select('path')
 stage.size(1280,720)
}finally{Math.random=nativeRandom}
const river=makeRiver(stage.game)
const {hero,scene,camera,fx}=stage.game.view
const water=staticRoots.find(o=>o.userData.water).userData.water
const ray=new T.Raycaster(),v=new T.Vector3()
const obstacles=staticRoots.filter(o=>o.isMesh&&o.material.isMeshStandardMaterial&&!o.userData.water)
const hash=values=>createHash('sha256').update(JSON.stringify(values)).digest('hex')
function take(){
 seed=953478
 river.reset()
 let distance=0,radius=0,wet=0,steps=0,wetSteps=0,wakes=0,occlusions=0
 let minHeight=Infinity,maxHeight=-Infinity,last=null,sprint=0
 const records=[],frames=[]
 for(let i=0;i<=180;i++){
  river.step(i)
  stage.frame(i?1/30:0,i?1/30:.65)
  const d=stage.game.simulation,{p}=d
  assert(Math.abs(d.clock-i/30)<1e-9)
  assert.equal(p.y,0)
  if(i){
   const travel=Math.hypot(p.x-last[0],p.z-last[1])
   assert.equal(p.state,'run')
   assert(travel>.02&&travel<.24)
   distance+=travel
  }
  if(p.sprinting)sprint++
  last=[p.x,p.z]
  radius=Math.max(radius,Math.hypot(p.x,p.z))
  if(fx.wet(p.x,p.z))wet++
  if(hero.footfall>steps){
   steps=hero.footfall
   hero.landedFoot.getWorldPosition(v)
   minHeight=Math.min(minHeight,v.y);maxHeight=Math.max(maxHeight,v.y)
   const sole=hero.rig.profile.sole*hero.rig.profile.scale
   assert(Math.abs(v.y-sole)<1e-4,'Ankle grounding failed at '+i)
   if(fx.dampStep){
    wetSteps++
    assert(water.wake.value.some(r=>r.w>0&&Math.hypot(r.x-v.x,r.y-v.z)<1e-5),'Wave origin mismatch at '+i)
   }
   assert.equal(fx.dampStep,fx.wet(v.x,v.z))
  }
  if(water.wake.value.some(r=>r.w>0))wakes++
  for(const y of [0,.85,1.78]){
   v.set(p.x,y,p.z).project(camera)
   assert(Math.abs(v.x)<.92&&Math.abs(v.y)<.94&&v.z<1&&v.z>0,'Body escaped frame '+i)
   if(y&&i%6===0){
    v.set(p.x,y,p.z).sub(camera.position)
    ray.far=v.length()-.12
    ray.set(camera.position,v.normalize())
    if(ray.intersectObjects(obstacles,false).length)occlusions++
   }
  }
  const body=[]
  hero.root.traverse(o=>{if(o.isBone||o.isGroup)body.push(...o.matrixWorld.elements)})
  const mist=scene.children.filter(o=>o.isSprite&&o.material.fog&&o.visible).map(o=>o.position.toArray())
  const record=[...last,p.a,p.speed,p.vx,p.vz,p.sp,d.clock,...camera.matrixWorld.elements,
    ...camera.projectionMatrix.elements,...hero.pose,steps,hash(body),water.passTime.value,
    ...water.wake.value.map(r=>r.toArray()),mist]
  records.push(hash(record))
  if(i%30===0)frames.push([i,+p.x.toFixed(4),+p.z.toFixed(4),steps,wetSteps])
 }
 return {records,distance,radius,wet,steps,wetSteps,wakes,minHeight,maxHeight,sprint,occlusions,frames}
}
const a=take(),b=take()
assert.equal(a.records.findIndex((h,i)=>h!==b.records[i]),-1,'Two runs differed')
assert.equal(a.occlusions,0)
assert(a.radius<16.85&&a.distance>29&&a.wet>45&&a.wetSteps>=4&&a.wakes>=45)
console.log(JSON.stringify({...a,records:undefined,digest:hash(a.records)},null,2))
