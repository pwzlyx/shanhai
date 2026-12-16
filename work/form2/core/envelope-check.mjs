// node --test work/form2/core/envelope-check.mjs
// Inspect the extracted surfaces themselves. Vertex indices are not stable
// after re-meshing, so compare two fixed physical sections in model space.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {generate} from './envelope.mjs'
import {humanProfile} from '../profiles/human.mjs'
import {beastProfile} from '../profiles/beast.mjs'

const next=i=>i%3===2?i-2:i+1
function closed(g){
 const p=g.attributes.position,f=g.index.array
 assert.ok(p.count>3&&p.array.every(Number.isFinite)&&f.length>0&&f.length%3===0)
 assert.ok(f.every(i=>Number.isInteger(i)&&i>=0&&i<p.count))
 const edge=new Map(),twin=new Int32Array(f.length).fill(-1)
 const first=new Int32Array(p.count).fill(-1)
 const a=new Vector3(),b=new Vector3(),c=new Vector3()
 let volume=0
 for(let i=0;i<f.length;i+=3){
  a.fromBufferAttribute(p,f[i])
  b.fromBufferAttribute(p,f[i+1]).sub(a)
  c.fromBufferAttribute(p,f[i+2]).sub(a)
  b.cross(c)
  assert.ok(b.lengthSq()>0,'退化三角形 '+i/3)
  volume+=a.dot(b)/6
  for(let j=i;j<i+3;j++){
   const x=f[j],y=f[next(j)],key=Math.min(x,y)*p.count+Math.max(x,y)
   const h=edge.get(key)
   first[x]=j
   if(h===undefined){edge.set(key,j);continue}
   assert.ok(twin[h]===-1,'共边超过两面 '+x+'–'+y)
   assert.ok(f[h]===y&&f[next(h)]===x,'共边方向相同 '+x+'–'+y)
   twin[h]=j;twin[j]=h
  }
 }
 assert.ok(Number.isFinite(volume)&&volume>0,'外壳绕序或体积异常')
 assert.ok(twin.every(i=>i>=0),'存在单侧开边')
 assert.ok(first.every(i=>i>=0),'存在未用顶点')
 // Check one fan at each vertex. Two pieces touching at one point would
 // otherwise escape a test based only on edge incidence.
 const seen=new Uint8Array(f.length)
 for(const start of first){
  let h=start
  do{
   assert.ok(!seen[h],'面扇绕回错误')
   seen[h]=1;h=next(twin[h])
  }while(h!==start)
 }
 assert.ok(seen.every(Boolean),'某顶点有多个独立面扇')
 const visited=new Uint8Array(f.length/3),stack=[0]
 visited[0]=1
 while(stack.length){
  const i=stack.pop()
  for(let h=i;h<i+3;h++){
   const face=Math.floor(twin[h]/3)
   if(!visited[face]){visited[face]=1;stack.push(3*face)}
  }
 }
 assert.ok(visited.every(Boolean),'多片独立曲面')
 assert.equal(p.count-edge.size+f.length/3,2,'本姿态的体表存在非预期贯通孔')
 return f.length/3
}

// Z front at a vertical plane through the resting wrist, clipped one
// sampling interval below the elbow. Use the same X and Y for both poses.
// This is a contour displacement, distinct from the wrist landmark travel.
function leadingZ(g,profile,side){
 const x=profile.joints['wrist'+side][0]
 const high=profile.joints['elbow'+side][1]-profile.step
 const p=g.attributes.position,f=g.index.array
 let far=-Infinity
 for(let i=0;i<f.length;i+=3){
  const xs=[p.getX(f[i]),p.getX(f[i+1]),p.getX(f[i+2])]
  if(Math.min(...xs)>x||Math.max(...xs)<x)continue
  const hits=[]
  for(let h=i;h<i+3;h++){
   const a=f[h],b=f[next(h)],xa=p.getX(a),xb=p.getX(b)
   if((xa<x)===(xb<x))continue
   const t=(x-xa)/(xb-xa)
   hits.push([p.getY(a)*(1-t)+p.getY(b)*t,p.getZ(a)*(1-t)+p.getZ(b)*t])
  }
  if(!hits.length)continue
  const [[u,z],[v,w]]=hits
  if(u<=high)far=Math.max(far,z)
  if(v<=high)far=Math.max(far,w)
  if((u<=high)!==(v<=high))far=Math.max(far,z+(w-z)*(high-u)/(v-u))
 }
 assert.ok(Number.isFinite(far),side+' 腕部截面未命中')
 return far
}
function sample(profile,angle){
 const {geometry}=generate(profile,{mass:1,rotations:{forearmR:[angle,0,0]}})
 try{
  return {faces:closed(geometry),R:leadingZ(geometry,profile,'R'),L:leadingZ(geometry,profile,'L')}
 }finally{geometry.dispose()}
}
for(const [name,make] of [['行山者',humanProfile],['狰',beastProfile]]){
 test(name+' · 中性与右前臂弯曲的闭合性及曲面实移',t=>{
  const p=make(),a=sample(p,0),b=sample(p,-.35)
  const mm=x=>(x*1000).toFixed(3)
  t.diagnostic('两姿态单壳、无开边，χ=2。三角形 '+a.faces+'→'+b.faces+
    '，右腕纵切面前沿 Z '+mm(a.R)+'→'+mm(b.R)+' mm，右/左变化 '+mm(b.R-a.R)+'/'+mm(b.L-a.L)+' mm')
  assert.ok(b.R-a.R>p.step,'活动侧曲面未向前移动超过一个采样格')
  assert.ok(Math.abs(b.L-a.L)<1e-6,'未驱动侧前沿偏移')
 })
}

for(const [name,make] of [['行山者',humanProfile],['狰',beastProfile]]){
 test(name+' · 脊柱长度带动躯干末端截面及表皮',t=>{
  const p=make(),axis=p.axis==='y'?1:2
  const bone=p.bones.find(b=>b.id==='spine')
  const delta=(p.joints[bone.to][axis]-p.joints[bone.from][axis])*.04
  const neutral=generate(p),sizes=[]
  try{
   for(const sign of [-1,1]){
    const {rig,geometry:g}=generate(p,{length:{spine:1+sign*.04}})
    try{
     assert.ok(Math.abs(rig.sections.at(-1)[0]-p.sections.at(-1)[0]-sign*delta)<1e-7)
     assert.equal(rig.sections[0][0],p.sections[0][0])
     const shift=g.boundingBox.max.getComponent(axis)-neutral.geometry.boundingBox.max.getComponent(axis)
     assert.ok(Math.abs(shift-sign*delta)<p.step,'躯干末端偏离控制截面')
     assert.ok(sign*shift>0)
     sizes.push([sign,closed(g),+(shift*1000).toFixed(2)])
    }finally{g.dispose()}
   }
   t.diagnostic('脊柱首段 ±4% 的方向、三角面及末端位移毫米 '+JSON.stringify(sizes))
  }finally{neutral.geometry.dispose()}
 })
}
