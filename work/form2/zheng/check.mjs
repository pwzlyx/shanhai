import * as T from 'three'
import assert from 'node:assert/strict'
import {zheng} from './index.mjs'

const beast=await zheng()
const tips=[],soles=[]
let fibres=0,horns=0,eyes=0,canines=0,whiskers=0
beast.updateMatrixWorld(true)
const point=new T.Vector3()
const trunk=beast.getObjectByName('狰 · 肩胛、胸廓与前肢')
assert(trunk.userData.posed)
const skin=inspectSkin(trunk.geometry)
beast.traverseVisible(m=>{
 if(!m.isMesh)return
 const g=m.geometry
 if(!m.userData.fibres){
  assert(![2,3,4].includes(g.attributes.coatPart?.getX(0)), 'Overlaid legacy wrist or paw')
  assert(g.attributes.position.array.every(Number.isFinite), m.name+' positions')
  assert(g.attributes.normal.array.every(Number.isFinite), m.name+' normals')
 }
 if(m.name==='狰 · 上犬齿')canines++
 if(m.name==='狰 · 触须'){
  const points=g.attributes.position
  whiskers=points.count/(26*5)
  for(let i=0;i<points.count;i+=26*5){
   const a=new T.Vector3().fromBufferAttribute(points,i)
   const b=new T.Vector3().fromBufferAttribute(points,i+65)
   const c=new T.Vector3().fromBufferAttribute(points,i+125)
   assert(new T.Line3(a,c).closestPointToPoint(b,true,point).distanceTo(b)>.025)
  }
 }
 if(m.userData.fibres){
  assert.equal(g.instanceCount,m.userData.fibres)
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite))
  // Each shaft has its own attached root. A width or length of zero would
  // make the side vector undefined when normalising the fibre frame.
  const {root,spine,normal}=g.attributes
  const n=new T.Vector3()
  for(let i=0;i<g.instanceCount;i++){
   assert(root.getW(i)>0)
   assert(point.fromBufferAttribute(spine,i).cross(n.fromBufferAttribute(normal,i)).lengthSq()>1e-10)
  }
  fibres+=g.instanceCount
 }else if(m.material.name==='iris')eyes++
 else if(m.material.name==='horn'){
  if(m.parent.parent.name==='独角')horns++
  else{
   const bounds=new T.Box3().setFromObject(m,true)
   assert(Math.abs(bounds.min.y)<.002)
   soles.push(bounds.getCenter(new T.Vector3()))
   inspectFoot(m,trunk)
  }
 }else if(g.attributes.coatPart?.getX(0)===7){
  let far=-Infinity,tip=new T.Vector3()
  for(let i=0;i<g.attributes.position.count;i++){
   point.fromBufferAttribute(g.attributes.position,i)
   if(point.z>far){tip.copy(point);far=point.z}
  }
  tips.push(tip.applyMatrix4(m.matrixWorld))
 }
})
assert.equal(horns,1)
assert.equal(canines,2)
assert.equal(whiskers,70)
assert.equal(eyes,1)
assert.equal(soles.length,4)
assert.equal(tips.length,5)
assert(fibres>600000)
const front=soles.filter(p=>p.z>0).sort((a,b)=>a.x-b.x)
const rear=soles.filter(p=>p.z<0).sort((a,b)=>a.x-b.x)
assert.equal(front.length,2)
assert.equal(rear.length,2)
// Compare the previous ground contact coordinates, in metres. Neither
// the static stance nor the distance between the feet may mask the change.
for(const [pair,x,y,z] of [[front,.693,.07,1.472],[rear,.623,.077,-1.306]]){
 for(const [i,p] of pair.entries())assert(p.distanceTo(new T.Vector3(i?x:-x,y,z))<.001)
}
for(const a of tips){
 assert(a.y>.14)
 for(const b of tips)if(a!==b)assert(a.distanceTo(b)>.45)
}
const rounded=v=>v.toArray().map(x=>+x.toFixed(3))
console.log({skin,horns,canines,whiskers,fibres,tips:tips.map(rounded),soles:soles.map(rounded)})

// In a closed, oriented shell every edge has exactly one return edge.
// Check this independently from the index counts and camera projections.
function inspectSkin(g){
 const {position:p,normal:n,coatRegion,coatPart,hairLayer}=g.attributes
 const V=p.count,F=g.index.count/3,index=g.index.array
 assert(coatRegion.array.every(v=>v===2))
 assert(coatPart.array.every(v=>v===0))
 assert(hairLayer.array.every(v=>v===-1))
 const edges=new Set()
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),face=a.clone(),avg=a.clone()
 let volume=0,minDot=1,minArea=Infinity
 for(let i=0;i<index.length;i+=3){
  const j=index[i],k=index[i+1],l=index[i+2]
  a.fromBufferAttribute(p,j)
  b.fromBufferAttribute(p,k).sub(a)
  c.fromBufferAttribute(p,l).sub(a)
  face.crossVectors(b,c)
  volume+=face.dot(a)/6
  minArea=Math.min(minArea,face.length()/2)
  avg.fromBufferAttribute(n,j).add(b.fromBufferAttribute(n,k)).add(c.fromBufferAttribute(n,l))
  minDot=Math.min(minDot,face.normalize().dot(avg.normalize()))
  for(let t=0;t<3;t++){
   const x=index[i+t],y=index[i+(t+1)%3]
   assert(x!==y&&x<V&&y<V)
   assert(!edges.has(x*V+y),'Duplicate oriented edge')
   edges.add(x*V+y)
  }
 }
 for(const key of edges)assert(edges.has((key%V)*V+Math.floor(key/V)),'Open boundary')
 assert.equal(V-edges.size/2+F,2)
 assert(volume>0&&minArea>0&&minDot>0,'Collapsed or inverted face')
 return {vertices:V,faces:F,volumeM3:+volume.toFixed(4),minDot:+minDot.toFixed(3)}
}

// Use the top-ring centres of the unchanged load pad, four digit pads
// and four claw roots. A ray from the floor must enter the new skin
// below each anchor and exit above it. This catches a detached pad even
// when the four sole bounds and the silhouette remain unchanged.
function inspectFoot(sole,trunk){
 const p=sole.geometry.attributes.position
 const point=new T.Vector3(),center=new T.Vector3()
 const ray=new T.Raycaster()
 const side=trunk.material.side
 trunk.material.side=T.DoubleSide
 function ring(start,count){
  center.set(0,0,0)
  for(let i=start;i<start+count;i++)center.add(point.fromBufferAttribute(p,i))
  center.divideScalar(count).applyMatrix4(sole.matrixWorld)
  ray.set(point.copy(center).setY(-.01),new T.Vector3(0,1,0))
  const hits=ray.intersectObject(trunk,false)
  assert(hits.length>=2&&hits[0].point.y<center.y&&hits[1].point.y>center.y,
   'Detached pad or claw root at '+center.toArray().join(','))
 }
 try{
  // Mesh layout authored in lab4/character/paws.mjs.
  ring(3*22,22)
  for(let j=0;j<4;j++){
   const digit=4*22+j*(4*14+6*10)
   ring(digit+3*14,14)
   ring(digit+4*14+5*10,10)
  }
 }finally{trunk.material.side=side}
}
