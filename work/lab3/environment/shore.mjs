// Read-only V10 shoreline projection audit. From the repository root:
// node work/lab3/environment/shore.mjs
// Only the V10 source tree and its declared three dependency are needed.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {makeGround} from '../../v10/Shanhai-X-src/ground.js'
import {createCameraRig} from '../../v10/Shanhai-X-src/camera.js'
import {Duel} from '../../v10/Shanhai-X-src/duel.js'
import {SoloPractice} from '../../v10/Shanhai-X-src/sessions.js'
import {clampAngleStep} from '../../v10/Shanhai-X-src/motion-core.js'

const requireGame=createRequire(new URL('../../v10/Shanhai-X-src/package.json',import.meta.url))
const {Scene,PerspectiveCamera,OrthographicCamera,Vector3,Vector4,Matrix4}=requireGame('three')
const width=1280, height=720, dt=1/60
const scene=new Scene()
makeGround(scene)
scene.updateMatrixWorld(true)
const rocks=scene.children.filter(m=>m.isMesh&&m.userData.studyStone)
assert.equal(rocks.length,1,'The V10 reference has one marked bank mesh')
assert.equal(rocks[0].geometry.index.count/3,22777,'Unexpected bank geometry')

// Fixed input, timing and lens offsets from the five reviewed V10 shots.
// In the stills only the camera runs. Side and lock also advance gameplay.
function replay(name){
  const camera=new PerspectiveCamera(42,width/height,.088,340)
  const rig=createCameraRig(camera)
  const solo=name==='side', lock=name==='lock'
  const d=solo?new SoloPractice():new Duel()
  d.p.a=Math.PI-.24
  d.keys.yaw=.24
  if(solo){
    rig.study(1)
    d.keys.yaw=0
    d.keys.y=1
    d.p.a=Math.PI
    d.p.z=6
  }
  if(lock){
    Object.assign(d.b,{x:d.p.x,z:d.p.z-4.2,a:0})
    d.keys.lock=true
  }
  const inspect={
    stone:{index:4,x:-.025,y:.015,range:.65},
    bank:{index:4,x:0,y:0,range:1}
  }[name]??null
  let facing
  for(let i=0;i<(solo?84:90);i++){
    if(solo||lock){d.tick(dt/2);d.tick(dt/2)}
    facing=facing===undefined?d.p.a:clampAngleStep(facing,d.p.a,(d.p.state==='roll'?12:16)*dt)
    rig.update(dt,dt,d,name==='title'||!!inspect,inspect,solo,facing)
  }
  return camera
}

// Each point is [clip X, clip Y, positive camera depth, world Y].
// Clip before the perspective divide, including triangles crossing the water.
function clip(polygon,axis,limit,sign=1){
  const result=[]
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i], b=polygon[(i+1)%polygon.length]
    const inside=sign*(a[axis]-limit)>=0
    if(inside)result.push(a)
    if(inside!==(sign*(b[axis]-limit)>=0)){
      const t=(limit-a[axis])/(b[axis]-a[axis])
      result.push(a.map((value,j)=>value+t*(b[j]-value)))
    }
  }
  return result
}

// Rasterize both faces at pixel centres. The mask counts overlapping
// triangles once. Other objects, reflections and post effects are absent.
function rasterize(mask,a,b,c,width,height){
  const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)))
  const right=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)))
  const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)))
  const bottom=Math.min(height-1,Math.floor(Math.max(a.y,b.y,c.y)))
  const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y)
  if(det===0)return
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/det
    const v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/det
    if(u>=0&&v>=0&&1-u-v>=0)mask[y*width+x]=1
  }
}
function coverage(mesh,camera,width,height){
  const mask=new Uint8Array(width*height)
  const pos=mesh.geometry.attributes.position, idx=mesh.geometry.index.array
  const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const vertices=Array.from({length:pos.count},(_,i)=>{
    const p=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
    const q=new Vector4(p.x,p.y,p.z,1).applyMatrix4(vp)
    return [q.x,q.y,q.w,p.y]
  })
  for(let i=0;i<idx.length;i+=3){
    const tri=[vertices[idx[i]],vertices[idx[i+1]],vertices[idx[i+2]]]
    const above=clip(tri,3,0)
    // The orthographic map spans the entire height of the bank.
    const visible=camera.isOrthographicCamera?above:clip(clip(above,2,camera.near),2,camera.far,-1)
    const poly=visible.map(([x,y,w])=>({x:(1+x/w)*width/2-.5,y:(1-y/w)*height/2-.5}))
    for(let j=2;j<poly.length;j++)rasterize(mask,poly[0],poly[j-1],poly[j],width,height)
  }
  return mask
}

// Compare with the original measurement, taken separately using makeView.
const reference={stone:630420,bank:420356,title:37152,lock:42238,side:44628}
const count=mask=>mask.reduce((sum,p)=>sum+p,0)
export function measure(){
  const a=rocks[0],b=a.clone()
  // Rotate a detached copy about +Y, from north towards west. No scene edits.
  const degrees=12
  b.rotation.y=degrees*Math.PI/180
  b.updateMatrixWorld(true)
  const shots={}
  for(const name of Object.keys(reference)){
    const camera=replay(name)
    const A=coverage(a,camera,width,height), B=coverage(b,camera,width,height)
    const areaA=count(A),areaB=count(B)
    assert.equal(areaA,reference[name],name+' changed since the V10 reference')
    const dir=camera.getWorldDirection(new Vector3())
    const origin=[camera.position.x,camera.position.z]
    const heading=Math.atan2(dir.x,-dir.z)
    shots[name]={A,B,areaA,areaB,origin,heading}
  }
  const mapSize=512, span=40, center=-6
  const plan=new OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,100)
  plan.position.set(center,40,center)
  plan.up.set(0,0,-1)
  plan.lookAt(center,0,center)
  plan.updateMatrixWorld(true)
  const map={mapSize,span,center,A:coverage(a,plan,mapSize,mapSize),B:coverage(b,plan,mapSize,mapSize)}
  return {width,height,degrees,shots,map}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  for(const [name,{areaA,areaB}] of Object.entries(measure().shots)){
    console.log(name,areaA+'/'+(width*height),(100*areaA/(width*height)).toFixed(1)+'%', 'B', areaB,(100*areaB/(width*height)).toFixed(2)+'%')
  }
}
