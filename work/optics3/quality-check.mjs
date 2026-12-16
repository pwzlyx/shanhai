// node --test work/optics3/quality-check.mjs
// All fixtures and viewing directions here are synthetic. No study assets.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {topology,evaluate} from './quality.mjs'

function indexed(points,faces){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points.flat(),3))
  g.setIndex(faces.flat())
  return g
}
const tetra=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
const shell=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
const stats=(triangles,components,smallFaces,boundaryEdges,nonManifoldEdges,degenerateFaces)=>
  ({triangles,components,smallFaces,boundaryEdges,nonManifoldEdges,degenerateFaces})

test('主壳之外按三角形数计，单点接触和重复坐标不焊接',()=>{
  const points=[...tetra,[2,0,0],[2,1,0],[1,0,0],[0,1,0],[0,0,-1]]
  // A small sheet touches the tetrahedron at vertex 1. A separate sheet
  // repeats the coordinates of vertices 1 and 2, with distinct indices.
  const g=indexed(points,[[1,4,5],...shell,[6,7,8]])
  assert.deepEqual(topology(g),stats(6,3,2,6,0,0))
  assert.deepEqual(topology(indexed(tetra,shell)),stats(4,1,0,0,0,0))
  assert.deepEqual(topology(indexed([],[])),stats(0,0,0,0,0,0))
})

test('四张面共边仍只记一条非流形边，所有相邻面连通',()=>{
  const g=indexed([...tetra,[0,-1,0],[0,0,-1]],[[0,1,2],[1,0,3],[0,1,4],[1,0,5]])
  assert.deepEqual(topology(g),stats(4,1,0,8,1,0))
})

test('共线和重复索引按零面积计，短边与小面保留',()=>{
  const g=indexed([...tetra,[2,0,0],[0,1e-8,0]],[[0,1,4],[1,1,0],[0,1,5],[3,3,3]])
  assert.deepEqual(topology(g),stats(4,2,1,4,1,3))
})

function plate(offset,tilt=false){
  const g=indexed([[-.055,-.03,offset],[.055,-.03,offset],[.055,.03,offset],[-.055,.03,offset]],[[0,1,2],[2,3,0]])
  g.setAttribute('normal',new Float32BufferAttribute(Array(4).fill(tilt?[Math.sqrt(.75),0,.5]:[0,0,1]).flat(),3))
  return g
}
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)
const synthetic=[[7.6875,4.0625],[47.8125,8.4375]]
test('相同平板的轮廓、深度与轴向法线完全重合',()=>{
  const a=plate(0),b=a.clone()
  const result=evaluate(a,b,synthetic)
  assert.deepEqual(result.mean,{iou:1,depthMeanMM:0,normalMeanDeg:0,depthP95MM:0})
  assert.deepEqual(result.views.map(v=>[v.yaw,v.pitch]),synthetic)
})

test('不同斜视角看平行平板，深度按原尺寸还原，各角度等权',()=>{
  const scale=.625,delta=.006
  const a=plate(0),b=plate(scale*delta,true)
  const old=b.attributes.position.array.slice()
  const {views,mean}=evaluate(a,b,synthetic,scale)
  const rad=Math.PI/180
  // Translating a plane by dz along its normal moves a parallel ray hit
  // by dz/(N·eye), which is constant over the overlapping pixels.
  for(const v of views){
    const expected=1000*delta/(Math.cos(v.yaw*rad)*Math.cos(v.pitch*rad))
    near(v.depthMeanMM,expected)
    near(v.depthP95MM,expected)
    near(v.normalMeanDeg,60)
    assert.ok(v.iou>0&&v.iou<1)
  }
  assert.ok(views[1].iou<views[0].iou)
  for(const key of Object.keys(mean))near(mean[key],.5*(views[0][key]+views[1][key]),1e-12)
  assert.deepEqual(b.attributes.position.array,old)
})

test('无共同前景、无效尺度、缺失法线和越界索引不产出虚假均值',()=>{
  const a=plate(0)
  assert.throws(()=>evaluate(a,plate(0).translate(.15,0,0),[synthetic[0]]))
  assert.throws(()=>evaluate(a,a,synthetic,0),RangeError)
  assert.throws(()=>evaluate(a,a,[]),RangeError)
  assert.throws(()=>evaluate(a,a,new Array(1)),RangeError)
  assert.throws(()=>evaluate(a,a,[[NaN,1]]),RangeError)
  assert.throws(()=>evaluate(a,indexed(tetra,shell),synthetic),TypeError)
  assert.throws(()=>topology(indexed(tetra,[[0,1,8]])),RangeError)
  assert.throws(()=>topology(plate(0).toNonIndexed()),TypeError)
})
