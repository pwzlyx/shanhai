// node work/form3/stance-check.mjs [--bed]
// --bed also measures paw residuals on the local displaced riverbed (Node
// canvas JPEG decoding). No browser, rendering context or file writes.
import assert from 'node:assert/strict'
import {Group,Mesh,PlaneGeometry,Raycaster,Texture,Vector3} from 'three'
import {stance,terrainSampler} from './stance.mjs'
import {animal} from './actors.mjs'
import {intersections,audit} from './qa.mjs'

const close=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<=e,a+' vs '+b)
const labels=['hindToeL','hindToeR','foreToeL','foreToeR']
const point=()=>new Vector3()
function encounter(frame){
 frame.rotation.y=-.18
 frame.position.set(.02,0,.38)
}

// Irregular spacing, non-planar cells. Intersect the actual indexed faces
// independently instead of reusing the sampler's diagonal/interpolation.
function triangles(){
 const xs=[-3,-1,.25,1,5],zs=[-5,-1.5,0,2],w=xs.length-1,h=zs.length-1
 const bed=new Mesh(new PlaneGeometry(1,1,w,h))
 const p=bed.geometry.attributes.position
 for(const [j,z] of zs.entries())for(const [i,x] of xs.entries())
  p.setXYZ(i+j*(w+1),x,(i-2*j+3*i*j)*.0625,z)
 const sample=terrainSampler(bed),ray=new Raycaster()
 const probe=(x,z)=>{
  ray.set(new Vector3(x,10,z),new Vector3(0,-1,0))
  const [hit]=ray.intersectObject(bed,false)
  assert.ok(hit)
  close(sample(x,z),hit.point.y)
  return hit.faceIndex
 }
 for(const x of xs)for(const z of zs)probe(x,z)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const cell=(u,v)=>probe(xs[i]+u*(xs[i+1]-xs[i]),zs[j]+v*(zs[j+1]-zs[j]))
  assert.equal(cell(.125,.375),2*(j*w+i))
  assert.equal(cell(.75,.625),2*(j*w+i)+1)
  cell(.25,.75);cell(0,.25);cell(1,.75);cell(.25,0);cell(.75,1)
 }
 for(const [x,z] of [[-3.01,0],[5.01,0],[0,-5.01],[0,2.01]])assert.throws(()=>sample(x,z),RangeError)
 console.log('12 cells: both triangles, diagonals, seams, edges and bounds OK')
}

function orientation(){
 const joints={hindToeL:[-.6,.07,-1.2],hindToeR:[.7,.08,-1.4],foreToeL:[-.8,.06,1.2],foreToeR:[.9,.09,1.5]}
 const offset=new Vector3(.13,.035,-.2)
 const state={joints,warp:v=>v.add(offset)}
 const frame=new Group()
 frame.position.set(-.17,.032,.41)
 const plane=(x,z)=>.04+.073*x-.12*z
 for(const yaw of [0,-.285,Math.PI/2,-Math.PI/2,Math.PI]){
  frame.rotation.y=yaw
  const {supports,warp}=stance(state,frame,plane)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  // Three's positive yaw takes local +Z to world +X.
  const local=(x,z)=>plane(-.17+c*x+s*z,.41-s*x+c*z)-.032
  assert.equal(supports.length,4)
  for(const [i,key] of labels.entries()){
   const [x,,z]=joints[key],d=supports[i]
   close(d.x,x);close(d.z,z);close(d.y,local(x,z)-.009)
   close(d.u,.073*c+.12*s);close(d.v,.073*s-.12*c)
   for(const [y,weight] of [[.009,1],[.15,1],[.495,.5],[.84,0],[1,0]]){
    const v=new Vector3(x-.07,y,z+.13).sub(offset)
    assert.equal(warp(v),v)
    close(v.x,x-.07);close(v.z,z+.13)
    close(v.y,y+weight*(local(v.x,v.z)-.009))
   }
  }
 }
 // A single raised centre sample affects only the front-right support.
 frame.position.set(0,0,0);frame.rotation.y=0
 const step=stance(state,frame,(x,z)=>x===.9&&z===1.5?.09:0)
 for(const [i,key] of labels.entries()){
  const [x,,z]=joints[key]
  close(step.supports[i].y+.009,i===3?.01:0)
  // 10 mm support + 44 mm capped local compliance. Off-centre,
  // the pad follows the flat ground despite the raised centre sample.
  close(step.warp(new Vector3(x,.009,z).sub(offset)).y,i===3?.054:0)
  close(step.warp(new Vector3(x+.075,.009,z).sub(offset)).y,0)
 }
 const steep=stance(state,frame,(x,z)=>.75*x-.5*z)
 for(const d of steep.supports){
  close(d.u,.21);close(d.v,-.21)
  for(const [dx,dz,extra] of [[.12,0,.044],[-.12,0,-.044],[0,.2,-.044],[0,-.2,.044],[.03,0,.0162]]){
   const at=y=>steep.warp(new Vector3(d.x+dx,y,d.z+dz).sub(offset)).y
   const plane=d.y+dx*.21-dz*.21
   close(at(.009),.009+plane+extra)
   // At ankle height the same steep spot only sees the clipped main plane.
   close(at(.495),.495+.5*plane)
  }
 }
 console.log('5 yaws, independent paws, centre averaging, slope limits and ankle fade OK')
}

function checkFibres(body){
 const g=body.children.find(c=>c.geometry?.userData.binding).geometry
 const {triangles,barycentric}=g.userData.binding
 const p=body.geometry.attributes.position,root=g.attributes.root
 const v=point(),a=point(),b=point()
 let worst=0
 for(let i=0,k=0;i<g.instanceCount;i++,k+=3){
  v.fromBufferAttribute(p,triangles[k]).multiplyScalar(barycentric[k])
   .addScaledVector(a.fromBufferAttribute(p,triangles[k+1]),barycentric[k+1])
   .addScaledVector(a.fromBufferAttribute(p,triangles[k+2]),barycentric[k+2])
  worst=Math.max(worst,v.distanceTo(b.fromBufferAttribute(root,i)))
 }
 assert.ok(worst<5e-7)
 return worst
}

function actorCheck(actor){
 const {frame,body}=actor
 frame.updateMatrixWorld(true)
 const meshes=[body]
 frame.traverseVisible(m=>{
  if(m.material?.name==='horn'&&m.geometry.attributes.position.count===552)meshes.push(m)
 })
 assert.equal(meshes.length,5)
 const bind=meshes.map(m=>({m,matrix:m.matrixWorld.clone(),p:m.geometry.attributes.position.clone()}))
 const floor=(x,z)=>.037*x-.025*z
 const flat=()=>0
 const v=point(),observed=point(),first=[]
 let maxError=0,maxRoot=0
 for(const [shape,pose,bed] of [[1,1,floor],[0,0,flat],[1,.5,floor],[1,1,floor]]){
  if(bed===flat){frame.rotation.y=0;frame.position.set(0,0,0)}
  else encounter(frame)
  const {roots,state,supports}=actor.adjust({shape,pose},bed)
  assert.equal(supports.length,4)
  assert.ok(roots.fibres>0&&roots.degenerate===0)
  frame.updateMatrixWorld(true)
  const minima=labels.map(()=>Infinity)
  for(const [index,{m,matrix,p}] of bind.entries()){
   const current=m.geometry.attributes.position
   for(let i=0;i<p.count;i++){
    state.warp(v.fromBufferAttribute(p,i).applyMatrix4(matrix))
    const paw=+(v.x>0)+2*(v.z>0),t=Math.max(0,Math.min(1,(v.y-.15)/.69))
    v.applyMatrix4(frame.matrixWorld)
    v.y+=(bed(v.x,v.z)-.009)*(1-t*t*(3-2*t))
    observed.fromBufferAttribute(current,i).applyMatrix4(m.matrixWorld)
    maxError=Math.max(maxError,v.distanceTo(observed))
    if(!index)minima[paw]=Math.min(minima[paw],observed.y-bed(observed.x,observed.z))
   }
   if(pose===1){
    if(first[index])assert.deepEqual(current.array,first[index])
    else first[index]=current.array.slice()
   }
  }
  // The extracted sole has sub-millimetre smoothing around its 9 mm datum.
  for(const min of minima)close(min,0,.001)
  maxRoot=Math.max(maxRoot,checkFibres(body))
 }
 assert.ok(maxError<1e-6,'vertex transfer error '+maxError)
 console.log('Body, four claw meshes, follicles and return to pose OK',{maxError,maxRoot})
}

// Optional diagnostic. The underlying ground generator is unmodified. Only
// displacement maps affect its vertices. Supply an in-memory triangle instead
// of loading unrelated scenery. A fitted plane cannot follow every pebble.
async function riverbed(actor){
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const {valley}=await import('../visual1/ground.mjs')
 const data=Buffer.from(new Float32Array([0,0,0,1,0,0,0,0,1]).buffer).toString('base64')
 const io={
  async texture(k){
   if(!k.includes('disp'))return new Texture()
   const {fileURLToPath}=await import('node:url')
   return new Texture(await loadImage(fileURLToPath(new URL('../visual1/'+k,import.meta.url))))
  },
  async bytes(){
   return JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    buffers:[{byteLength:36,uri:'data:application/octet-stream;base64,'+data}],
    bufferViews:[{buffer:0,byteLength:36}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,0,1]}]})
  }
 }
 const previous=globalThis.document,progress=globalThis.ProgressEvent
 let bed
 try{
  globalThis.document={createElement:()=>createCanvas(1,1)}
  globalThis.ProgressEvent??=class{}
  bed=terrainSampler((await valley(io)).getObjectByName('溪谷河床'))
 }finally{
  if(previous===undefined)delete globalThis.document
  else globalThis.document=previous
  if(progress===undefined)delete globalThis.ProgressEvent
 }
 const {frame,body}=actor,p=body.geometry.attributes.position,v=point()
 encounter(frame)
 for(const [shape,pose] of [[0,0],[1,0],[1,.5],[1,1]]){
  // Select the same vertex indices on the uncorrected mesh for each stance.
  actor.adjust({shape,pose})
  frame.updateMatrixWorld(true)
  const neutral=body.geometry.clone()
  const local=frame.matrixWorld.clone().invert().multiply(body.matrixWorld)
  const pads=labels.map(()=>[])
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(local)
   if(v.y<=.011)pads[+(v.x>0)+2*(v.z>0)].push(i)
  }
  actor.adjust({shape,pose},bed)
  frame.updateMatrixWorld(true)
  const qa=audit(neutral,body.geometry),hits=intersections(body.geometry)
  console.log('Contact-only deformation',{flips:qa.flippedFaces,reversed:qa.posed.reversedNormals,
   pairs:hits.pairs,area:[qa.areaRatio.min,qa.areaRatio.max]})
  assert.ok(qa.sameIndex&&qa.sameUV&&qa.areaRatio.min>0)
  assert.equal(qa.flippedFaces+qa.posed.nonFinite+qa.posed.degenerateFaces+qa.posed.reversedNormals+hits.pairs,0)
  console.log({shape,pose},'Sole vertex vertical residuals in mm (+ above terrain), unweighted')
  for(const [k,indices] of pads.entries()){
   const residuals=indices.map(i=>{
    v.fromBufferAttribute(p,i).applyMatrix4(body.matrixWorld)
    return 1000*(v.y-bed(v.x,v.z))
   }).sort((a,b)=>a-b)
   assert.ok(residuals.length&&residuals.every(Number.isFinite))
   const q=t=>+residuals[Math.floor(t*(residuals.length-1))].toFixed(2)
   assert.ok(q(0)>-2&&Math.abs(q(.5))<2&&q(.95)<10,'pad height regression '+labels[k])
   console.log(labels[k],{n:indices.length,min:q(0),p05:q(.05),median:q(.5),p95:q(.95),max:q(1)})
  }
 }
}

triangles()
orientation()
const actor=animal()
actorCheck(actor)
if(process.argv.includes('--bed'))await riverbed(actor)
