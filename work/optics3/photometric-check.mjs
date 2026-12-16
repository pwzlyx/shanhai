// Synthetic fixtures only. No character geometry, photographs or held-out
// camera poses are used in calibration or in these checks.
import test from 'node:test'
import assert from 'node:assert/strict'
import {capture,estimate} from './photometric.mjs'

const eye=[.48,-.60,.64],right=[.8,0,-.6],up=[.36,.8,.48]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function fixture(sphere,size){
 const span=.48,radius=.19,n=size*size
 const depth=new Float32Array(n).fill(-Infinity),normal=new Float32Array(n*3)
 for(let i=0;i<n;i++){
  const x=((i%size+.5)/size-.5)*span/radius,y=(.5-(Math.floor(i/size)+.5)/size)*span/radius
  if(sphere&&x*x+y*y>=1)continue
  const z=sphere?Math.sqrt(1-x*x-y*y):1
  depth[i]=sphere?radius*z:0
  for(let j=0;j<3;j++)normal[i*3+j]=sphere?right[j]*x+up[j]*y+eye[j]*z:eye[j]
 }
 return {size,span,eye,right,up,depth,normal}
}

function measure(ref,{normal,confidence}){
 assert(normal instanceof Float32Array&&normal.length===ref.normal.length)
 assert(confidence instanceof Float32Array&&confidence.length===ref.depth.length)
 let visible=0,sum=0,weight=0
 const degrees=[]
 for(let i=0;i<confidence.length;i++){
  const known=Number.isFinite(ref.depth[i]),c=confidence[i]
  if(known)visible++
  assert(c>=0&&c<=1)
  const a=normal.subarray(i*3,i*3+3)
  if(!known||!c){
   assert.equal(c,0)
   assert.equal(dot(a,a),0)
   continue
  }
  const b=ref.normal.subarray(3*i,3*i+3)
  assert(Math.abs(dot(a,a)-1)<1e-6)
  const cos=dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b))
  const angle=Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI
  degrees.push(angle)
  sum+=angle
  weight+=c
 }
 degrees.sort((a,b)=>a-b)
 return {coverage:degrees.length/visible,meanDeg:sum/degrees.length,
  p95Deg:degrees[Math.floor(.95*degrees.length)],meanConfidence:weight/visible}
}

test('rotated sphere • clipped Lambertian images, quantization and seeded noise',t=>{
 const sphere=fixture(true,160),packet=capture(sphere)
 assert.deepEqual(Object.keys(packet).sort(),['eye','images','lights','mask','right','size','span','up'])
 assert.deepEqual(capture(sphere,1),packet)
 assert.notDeepEqual(capture(sphere,2).images,packet.images)
 assert(packet.mask instanceof Uint8Array)
 assert.equal(packet.lights.length,8)
 assert.equal(packet.images.length,8)
 assert(packet.images.every(a=>a instanceof Uint8Array&&a.length===sphere.depth.length))
 for(const l of packet.lights)assert(Math.abs(dot(l,l)-1)<1e-6)
 let dark=0,lit=0
 for(let i=0;i<packet.mask.length;i++){
  assert.equal(packet.mask[i],Number(Number.isFinite(sphere.depth[i])))
  const n=sphere.normal.subarray(3*i,3*i+3)
  for(let j=0;j<8;j++){
   const x=packet.images[j][i]
   if(!packet.mask[i])assert.equal(x,0)
   else if(dot(n,packet.lights[j])<=0){assert(x<=2);dark++}
   else lit++
  }
 }
 assert(dark>0&&lit>dark)
 const metrics=measure(sphere,estimate(structuredClone(packet)))
 t.diagnostic(JSON.stringify({dark,lit,...metrics}))
 assert(metrics.coverage>.995&&metrics.meanDeg<1&&metrics.p95Deg<2)
})

test('plane • mixed albedo, missing light and an unsaturated bright outlier',t=>{
 const plane=fixture(false,32),packet=capture(plane,603)
 const clean=measure(plane,estimate(packet))
 assert(Math.max(...packet.images[0])-Math.min(...packet.images[0])>30)
 for(let i=0;i<packet.mask.length;i++){
  packet.images[i%8][i]=0
  packet.images[(i+3)%8][i]=230
 }
 const corrupt=measure(plane,estimate(packet))
 t.diagnostic(JSON.stringify({clean,corrupt}))
 assert(clean.coverage===1&&clean.meanDeg<.6)
 assert(corrupt.coverage===1&&corrupt.p95Deg<1.5)
 assert(corrupt.meanConfidence<clean.meanConfidence)
})

test('zero estimates for missing, saturated or rank-deficient observations',()=>{
 const packet=capture(fixture(false,8))
 const zero=p=>{
  const {normal,confidence}=estimate(p)
  assert(normal.every(x=>x===0)&&confidence.every(x=>x===0))
 }
 zero({...packet,mask:new Uint8Array(packet.mask.length)})
 zero({...packet,lights:packet.lights.map(()=>eye)})
 for(const constant of [0,255]){
  const images=packet.images.map((img,j)=>j<2?img:new Uint8Array(img.length).fill(constant))
  zero({...packet,images})
 }
})

test('independent six-lamp plane • linear images with unknown per-pixel gain',()=>{
 // Integer Pythagorean directions allow exact 8-bit data without capture().
 const size=8,n=size*size
 const lights=[[3,0,4],[-3,0,4],[0,3,4],[0,-3,4],[4,0,3],[0,-4,3]].map(l=>l.map(x=>x/5))
 const direction=[0,.6,.8]
 const images=lights.map(l=>Uint8Array.from({length:n},(_,i)=>
  Math.round((50+25*(i%7))*Math.max(0,dot(direction,l)))))
 const packet={size,span:.5,eye:[0,0,1],right:[1,0,0],up:[0,1,0],
  mask:new Uint8Array(n).fill(1),lights,images}
 const {normal,confidence}=estimate(packet)
 assert(confidence.every(c=>c>0))
 assert(normal.every((x,i)=>Math.abs(x-direction[i%3])<1e-6))
})
