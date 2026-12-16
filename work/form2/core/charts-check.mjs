// node --test work/form2/core/charts-check.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute,Vector3} from 'three'
import {generate} from './envelope.mjs'
import {chartSurface} from './charts.mjs'
import {humanProfile} from '../profiles/human.mjs'
import {beastProfile} from '../profiles/beast.mjs'

function signedArea(g,k){
 const uv=g.attributes.uv
 const i=g.index.getX(k),j=g.index.getX(k+1),l=g.index.getX(k+2)
 return (uv.getX(j)-uv.getX(i))*(uv.getY(l)-uv.getY(i))-
  (uv.getY(j)-uv.getY(i))*(uv.getX(l)-uv.getX(i))
}

function inspect(src,out,repeats){
 assert.equal(src.index.count,out.index.count)
 assert.deepEqual(out.boundingBox,src.boundingBox)
 const p=src.attributes.position
 const a=new Vector3(),b=new Vector3(),c=new Vector3()
 const before={nearCollapse:0,belowBound:0},after={min:Infinity,max:0,worstError:0}
 const keys=new Uint32Array(6*p.count)
 const corners=src.index.array,remap=out.index.array
 for(let k=0;k<corners.length;k+=3){
  a.fromBufferAttribute(p,corners[k])
  b.fromBufferAttribute(p,corners[k+1]).sub(a)
  c.fromBufferAttribute(p,corners[k+2]).sub(a)
  const n=b.cross(c),area=n.length()
  const max=Math.max(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z))
  const axis=Math.abs(n.x)===max?0:Math.abs(n.y)===max?1:2
  const side=axis*2+Number(n.getComponent(axis)<0)
  const ratio=signedArea(out,k)/(area*repeats*repeats)
  const old=Math.abs(signedArea(src,k))/(area*25)
  if(old<.1)before.nearCollapse++
  if(old<1/Math.sqrt(3))before.belowBound++
  assert(ratio>0,'mirrored or collapsed UV triangle')
  after.min=Math.min(after.min,ratio)
  after.max=Math.max(after.max,ratio)
  after.worstError=Math.max(after.worstError,Math.abs(ratio-max/area))
  for(let h=k;h<k+3;h++){
   const i=corners[h],j=remap[h],key=i*6+side
   if(keys[key]){
    assert.equal(keys[key],j+1,'excessive splitting')
    continue
   }
   keys[key]=j+1
   for(const name of ['position','normal','color']){
    const from=src.attributes[name],to=out.attributes[name]
    for(let d=0;d<from.itemSize;d++)assert.equal(to.getComponent(j,d),from.getComponent(i,d))
   }
  }
 }
 assert.equal(keys.reduce((s,k)=>s+Number(k!==0),0),out.attributes.position.count)
 // Allow for quantisation of absolute UVs to Float32 before subtraction.
 assert(after.min>1/Math.sqrt(3)-.001)
 assert(after.max<1.001)
 assert(after.worstError<.001)
 return {triangles:corners.length/3,vertices:[p.count,out.attributes.position.count],before,after}
}

for(const make of [humanProfile,beastProfile]){
 test(make.name+' · 逐面投影、轮廓、法线和遮罩',t=>{
  const {geometry:g}=generate(make())
  const snapshot=g.clone(),out=chartSurface(g)
  const stats=inspect(g,out,5)
  t.diagnostic(JSON.stringify(stats))
  assert.deepEqual(out.boundingSphere,g.boundingSphere)
  for(const key of ['position','normal','color','uv']){
   assert.notEqual(out.attributes[key].array.buffer,g.attributes[key].array.buffer)
   out.attributes[key].array.fill(0)
   assert.deepEqual(g.attributes[key].array,snapshot.attributes[key].array)
  }
  out.index.array.fill(0)
  assert.deepEqual(g.index.array,snapshot.index.array)
 })
}

test('立方体共顶点按六向拆分，同平面两三角形继续共享，保持归一化掩码',()=>{
 const g=new BufferGeometry()
 g.setAttribute('position',new Float32BufferAttribute([
  0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1
 ],3))
 // Deliberately unrelated shading normals: only geometry may drive the chart.
 g.setAttribute('normal',new Float32BufferAttribute(Array(8).fill([0,0,1]).flat(),3))
 g.setAttribute('color',new Uint8BufferAttribute(Array.from({length:24},(_,i)=>i*9),3,true))
 g.setIndex([0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4,
             3,7,6,3,6,2, 0,4,7,0,7,3, 1,2,6,1,6,5])
 const out=chartSurface(g,2)
 assert.equal(out.attributes.position.count,24)
 assert(out.attributes.color.normalized)
 for(let i=0;i<36;i++){
  if(i%3===0)assert.equal(signedArea(out,i),4)
  assert.equal(out.attributes.color.getX(out.index.getX(i)),g.attributes.color.getX(g.index.getX(i)))
 }
 g.deleteAttribute('color')
 const raw=chartSurface(g.toNonIndexed())
 assert(!raw.attributes.color)
 assert.equal(raw.index.count,36)
 for(const v of [0,-1,NaN,Infinity,'1'])assert.throws(()=>chartSurface(g,v),/repeats/)
 g.setIndex([0,1,8]);assert.throws(()=>chartSurface(g),/index/)
 g.setIndex([0,0,1]);assert.throws(()=>chartSurface(g),/triangle/)
})
