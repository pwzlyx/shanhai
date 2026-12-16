// node --test work/optics3/isolated-check.mjs
// Synthetic meshes only. No project assets or camera data.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Int16BufferAttribute,InterleavedBuffer,InterleavedBufferAttribute} from 'three'
import {mainSurface} from './isolated.mjs'
import {topology} from './quality.mjs'

function fixture(faces,n=Math.max(...faces.flat())+1){
  const g=new BufferGeometry(),p=[],normals=[]
  for(let i=0;i<n;i++){
    p.push(.125*i,i*i,-.5*i)
    normals.push(i+1,-2*i,32767-i)
  }
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('normal',new Int16BufferAttribute(normals,3,true))
  g.setIndex(faces.flat())
  return g
}
function verify(g,out,faces){
  const ids=[...new Set(faces.flat())].sort((a,b)=>a-b)
  assert.equal(out.attributes.position.count,ids.length)
  assert.deepEqual(Array.from(out.index.array),faces.flat().map(i=>ids.indexOf(i)))
  for(const name of ['position','normal']){
    const src=g.attributes[name],dst=out.attributes[name]
    assert.equal(dst.normalized,src.normalized)
    assert.equal(dst.array.constructor,src.array.constructor)
    assert.deepEqual([...dst.array],ids.flatMap(i=>[...src.array.slice(i*3,i*3+3)]))
  }
  const original=topology(g)
  assert.equal(out.index.count/3,original.triangles-original.smallFaces)
  assert.equal(topology(out).components,1)
}

test('只碰一点的小片剔除，保留最大壳的坐标、原始法线、面序与绕序',()=>{
  const faces=[[7,5,2],[2,5,9],[9,5,6]]
  const g=fixture([[2,1,0],faces[0],[3,4,8],faces[1],faces[2]])
  const copy=g.clone(),out=mainSurface(g)
  assert.equal(topology(g).components,3)
  verify(g,out,faces)
  assert.notEqual(out,g)
  out.attributes.position.setX(0,99)
  out.attributes.normal.setY(1,-1)
  out.index.setX(0,0)
  assert.deepEqual(g.index.array,copy.index.array)
  for(const name of ['position','normal'])assert.deepEqual(g.attributes[name].array,copy.attributes[name].array)
})

test('同面数选最早出现的分量，即使其代表索引较晚且顶点编号更大',()=>{
  const a=[[7,4,5],[6,7,5]],b=[[0,1,2],[1,3,2]]
  for(const [early,late] of [[a,b],[b,a]]){
    const g=fixture([early[0],...late,early[1]])
    verify(g,mainSurface(g),early)
  }
})

test('连通网格保留全部三角形，非流形共边也连接所有相邻面',()=>{
  for(const faces of [[[0,1,2],[1,0,3]],[[0,1,2],[1,0,3],[0,1,4]]]){
    const g=fixture(faces)
    verify(g,mainSurface(g),faces)
  }
})

test('未使用的顶点不进入紧凑输出，交错存储按实际步长读取',()=>{
  const g=fixture([[3,2,0]],5)
  const src=g.attributes.position.array
  const data=new Float32Array(5*5)
  for(let i=0;i<5;i++)data.set(src.slice(i*3,i*3+3),5*i+1)
  g.setAttribute('position',new InterleavedBufferAttribute(new InterleavedBuffer(data,5),3,1))
  const out=mainSurface(g)
  assert.deepEqual([...out.index.array],[2,1,0])
  assert.deepEqual([...out.attributes.position.array],[...src.slice(0,3),...src.slice(6,12)])
  assert.equal(g.attributes.position.count,5)
})

test('拒绝空表面、无索引和越界索引',()=>{
  assert.throws(()=>mainSurface(fixture([],3)),RangeError)
  assert.throws(()=>mainSurface(fixture([[0,1,2]]).toNonIndexed()),TypeError)
  assert.throws(()=>mainSurface(fixture([[0,1,3]],3)),RangeError)
})
