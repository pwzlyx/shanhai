import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Ray,SphereGeometry,Vector3} from 'three'
import {audit,intersections} from './qa.mjs'

function make(points,ids=points.map((_,i)=>i)){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points.flat(),3))
  g.setAttribute('uv',new Float32BufferAttribute(points.flatMap(([x,y])=>[x,y]),2))
  g.setIndex(ids)
  g.computeVertexNormals()
  return g
}
const tetra=()=>make([[0,0,0],[1,0,0],[0,1,0],[0,0,1]],[0,2,1,0,1,3,0,3,2,1,2,3])
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5*Math.max(1,Math.abs(b)),a+' != '+b)
const A=[[0,0,0],[2,0,0],[0,2,0]],B=[[.5,.2,-1],[.5,.2,1],[.5,1,0]]

test('known closed tetrahedron, uniform scale, rotation and translation',()=>{
  const a=tetra(),saved=a.clone(),b=a.clone().scale(2,2,2).rotateY(.2).translate(2,3,4)
  const r=audit(a,b)
  assert.ok(r.sameIndex&&r.sameUV)
  near(r.base.volume,1/6);near(r.posed.volume,8/6);near(r.volumeChangePct,700)
  assert.equal(r.areaRatio.count,4)
  for(const k of ['min','p01','p05','p50','p95','p99','max'])near(r.areaRatio[k],4)
  assert.equal(r.flippedFaces,0)
  for(const side of [r.base,r.posed])for(const k of ['nonFinite','degenerateFaces','zeroNormals','reversedNormals'])
    assert.equal(side[k],0)
  assert.deepEqual(a.index.array,saved.index.array)
  for(const k in a.attributes)assert.deepEqual(a.attributes[k].array,saved.attributes[k].array)
})

test('rest-relative turns distinguishable from face vs normal disagreements',()=>{
  const a=tetra(),mirror=audit(a,a.clone().scale(-1,1,1)),rotate=audit(a,a.clone().rotateX(Math.PI))
  assert.equal(mirror.posed.reversedNormals,4)
  near(mirror.posed.volume,-1/6)
  assert.ok(mirror.flippedFaces>0&&rotate.flippedFaces>0)
  assert.equal(rotate.posed.reversedNormals,0)
  const b=a.clone()
  b.attributes.uv.setX(0,.5)
  assert.equal(audit(a,b).sameUV,false)
  b.index.array.reverse()
  const r=audit(a,b)
  assert.equal(r.sameIndex,false);assert.equal(r.areaRatio,null);assert.equal(r.flippedFaces,null)
})

test('invalid coordinates, degenerate faces, missing data, JSON-safe',()=>{
  const a=make(A),b=a.clone()
  b.attributes.position.setXYZ(2,1,0,0)
  const r=audit(a,b)
  assert.equal(r.posed.degenerateFaces,1);assert.equal(r.areaRatio.min,0)
  assert.equal(r.volumeChangePct,null);assert.equal(audit(b,a).areaRatio,null)
  assert.equal(intersections(b).pairs,0)
  b.attributes.position.setX(0,NaN)
  b.attributes.normal.setZ(1,Infinity)
  b.attributes.uv.setY(2,-Infinity)
  const s=audit(a,b)
  assert.equal(s.posed.nonFinite,3);assert.equal(s.posed.volume,null);assert.equal(s.areaRatio,null)
  assert.deepEqual(JSON.parse(JSON.stringify(s)),s)
  assert.throws(()=>intersections(b),RangeError)
  assert.throws(()=>audit(a,a.toNonIndexed()),TypeError)
  assert.throws(()=>audit(a,a.clone().setIndex([0,1,3])),RangeError)
})

test('proper piercing, overlapping boxes without collision, contact and shared index',()=>{
  assert.deepEqual(intersections(make([...A,...B])),{pairs:1,faces:2,coplanar:0,examples:[[0,1]]})
  const miss=[[1.5,1.5,-1],[1.5,1.5,1],[1.5,1.8,0]]
  const touch=[[.5,.5,0],[.5,.5,1],[.5,1,1]]
  for(const t of [miss,touch])assert.equal(intersections(make([...A,...t])).pairs,0)
  assert.equal(intersections(make([...A,[.5,.5,-1],[.5,.5,1]],[0,1,2,0,3,4])).pairs,0)
})

test('coplanar overlap requires positive area, split UV seams ignored',()=>{
  for(const t of [A,[[.2,.2,0],[.8,.2,0],[.2,.8,0]]]){
    const r=intersections(make([...A,...t]))
    assert.equal(r.pairs,1);assert.equal(r.coplanar,1)
  }
  assert.equal(intersections(make([...A,[2,0,0],[2,2,0],[0,2,0]])).pairs,0)
  assert.equal(intersections(new SphereGeometry(1,64,32)).pairs,0)
})

test('hierarchy counts each pair once and does not permute input',()=>{
  const points=[]
  for(let i=0;i<48;i++)for(const [x,y,z] of [...A,...B])points.push([x+i*4,y,z])
  const g=make(points.reverse()),saved=g.clone(),r=intersections(g)
  assert.equal(r.pairs,48);assert.equal(r.faces,96);assert.equal(r.coplanar,0)
  assert.equal(r.examples.length,8)
  assert.deepEqual(g.index.array,saved.index.array)
  assert.deepEqual(g.attributes.position.array,saved.attributes.position.array)
})

test('dense noncoplanar sample agrees with exhaustive independent segment tests',()=>{
  let state=88
  const sample=()=>Math.fround(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)-.5)
  const points=Array.from({length:140},()=>Array.from({length:3},()=>new Vector3(sample(),sample(),sample())))
  const ray=new Ray(),hit=new Vector3()
  function crosses(a,b){
    for(let k=0;k<3;k++){
      const p=a[k],q=a[(k+1)%3]
      ray.origin.copy(p);ray.direction.subVectors(q,p).normalize()
      if(ray.intersectTriangle(...b,false,hit)&&hit.distanceToSquared(p)<q.distanceToSquared(p))return true
    }
    return false
  }
  let expected=0
  for(let i=0;i<points.length;i++)for(let j=0;j<i;j++)
    if(crosses(points[i],points[j])||crosses(points[j],points[i]))expected++
  assert.equal(expected,2443)
  assert.equal(intersections(make(points.flat().map(v=>v.toArray()))).pairs,expected)
})
