// CPU-only mesh audit for the V10 rig and the in-progress lab4 proposal.
// Run with --update to refresh only the measurement block in this folder.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'

const work=new URL('../../../work/',import.meta.url)
const base='v10/Shanhai-X-src/', study='lab4/character/'
const files=['beast.js','zheng-surfaces.js','quadruped.js','zheng-actions.js'].map(x=>base+x)
const src=p=>new URL(p,work)
const visited=new Set()
function register(p){
  if(visited.has(p.href))return
  visited.add(p.href)
  const text=readFileSync(p,'utf8')
  for(const hit of text.matchAll(/\bfrom\s*['"](\.\.?\/[^'"]+)['"]/g))register(new URL(hit[1],p))
}
for(const file of [...files,study+'sculpt.mjs'])register(src(file))
const digest=()=>[...visited].sort().map(href=>{
  const data=readFileSync(new URL(href))
  return [href.slice(work.href.length),createHash('sha256').update(data).digest('hex').slice(0,12)]
})
const hashes=digest()
const {makeBeast}=await import(src(base+'beast.js'))
const {sculptZheng}=await import(src(study+'sculpt.mjs'))
const sourceRequire=createRequire(src(base+'beast.js'))
const addon=p=>import(pathToFileURL(sourceRequire.resolve('three/addons/'+p)))
const {computeMikkTSpaceTangents}=await addon('utils/BufferGeometryUtils.js')
const mikk=await addon('libs/mikktspace.module.js')
await mikk.ready
const three=await import(pathToFileURL(sourceRequire.resolve('three')))
const mm=v=>(v*1000).toFixed(1)
const span=v=>mm(Math.max(...v)-Math.min(...v))
function geometry(node){
  let triangles=0,tufts=0,meshes=0
  const maps=new Set()
  node.traverseVisible(m=>{
    if(!m.isMesh)return
    const {index,attributes:{hairLayer:h,position}}=m.geometry
    assert(index && index.count%3===0 && position.array.every(Number.isFinite),m.name)
    if(m.material.map)maps.add(m.material.map)
    meshes++
    triangles+=index.count/3
    if(h)for(let i=0;i<index.count;i+=3){
      const tagged=h.getX(index.getX(i))>=0
      assert.equal(h.getX(index.getX(i+1))>=0,tagged)
      assert.equal(h.getX(index.getX(i+2))>=0,tagged)
      if(tagged)tufts++
    }
  })
  const sizes=[...maps].map(t=>t.image.width+'×'+t.image.height).sort().join('、')
  return {triangles,tufts,meshes,sizes}
}
function audit(actor){
  actor.reset()
  actor.update({state:'idle',time:0,dt:1/60,x:0,z:0,a:0})
  actor.root.updateMatrixWorld(true)
  const head=actor.root.getObjectByName('独角')
  const body=geometry(actor.root),skull=geometry(head)
  let all=0
  actor.root.traverse(m=>{if(m.isMesh)all+=m.geometry.index.count/3})
  const part=kind=>head.children.find(m=>m.material?.name===kind).geometry.attributes.position
  const eye=part('iris'),wet=part('wet')
  // V10 orbit() builds 9 rings of 54 intervals per side, plus 4 moist rim rings.
  // Stop on changed topology rather than reporting the wrong region.
  assert.equal(eye.count,2*9*55)
  assert.equal(wet.count,2*4*55+37*65)
  const samples=(p,axis,start,n)=>Array.from({length:n},(_,i)=>p['get'+axis](start+i))
  const center=i=>samples(eye,'X',i,54).reduce((a,b)=>a+b,0)/54
  const box=['X','Y'].map(axis=>span(samples(eye,axis,440,54))).join(' × ')
  return {
    '含备用断角的全部三角形':all,
    '全身可见网格数':body.meshes,'仅当前可见节点三角形':body.triangles,
    '全身毛束标记三角形':body.tufts,'头部节点下三角形':skull.triangles,
    '其中毛束标记三角形':skull.tufts,'其中其余三角形':skull.triangles-skull.tufts,
    '两侧角膜最内圈中心横距（毫米）':span([center(0),center(495)]),
    '首只角膜最外圈宽 × 高（毫米）':box,
    '鼻镜面片最大宽度（毫米）':span(samples(wet,'X',440,37*65)),
    '前掌节点原点横距（毫米）':span(actor.feet.slice(0,2).map(f=>f.paw.matrixWorld.elements[12])),
    '去重的材质 map 尺寸':body.sizes
  }
}
const actors=[makeBeast(),sculptZheng(makeBeast())]
const [a,b]=actors.map(audit)
const face=actors[1].root.getObjectByName('狰 · 颧弓、眼眶、吻部').geometry
const memory=g=>[...Object.values(g.attributes),g.index].reduce((sum,attr)=>sum+(attr?.array.byteLength??0),0)
const expanded=computeMikkTSpaceTangents(face.clone(),mikk)
assert.equal(expanded.index,null)
assert.equal(expanded.attributes.position.count,face.index.count)
assert(expanded.attributes.tangent.array.every(Number.isFinite))
const output=['| 项目 | A · V10 | B · 角色组样件 |','| --- | ---: | ---: |']
for(const key of Object.keys(a))output.push('| '+[key,a[key],b[key]].join(' | ')+' |')
output.push('')
for(const label of ['颧弓、眼眶、吻部','肩胛、胸廓与前肢']){
  const [ga,gb]=actors.map(a=>a.root.getObjectByName('狰 · '+label).geometry)
  assert.deepEqual(ga.index.array,gb.index.array,label)
  const [p,q]=[ga,gb].map(g=>g.attributes.position)
  assert.equal(p.count,q.count)
  let count=0
  for(let i=0;i<p.count;i++){
    const d=Math.hypot(p.getX(i)-q.getX(i),p.getY(i)-q.getY(i),p.getZ(i)-q.getZ(i))
    if(d>.01)count++
  }
  output.push('“'+label+'”网格中，'+p.count+' 个对应顶点有 '+count+' 个局部位移超过 10 毫米。')
  output.push('')
}
assert.deepEqual(digest(),hashes,'源文件在采样期间改变，请复测')
output.push('B 的脸部网格副本经过 MikkTSpace 切线计算，顶点记录从 '+face.attributes.position.count+' 个增至 '+expanded.attributes.position.count+' 个。属性与索引数组合计从 '+memory(face)+' 字节增至 '+memory(expanded)+' 字节，约为原来的 '+(memory(expanded)/memory(face)).toFixed(2)+' 倍。')
output.push('')
output.push('Three.js r'+three.REVISION+'。源文件 SHA-256 前 12 位为 '+hashes.map(([file,h])=>'\u0060'+file.split('/').at(-1)+' '+h+'\u0060').join('、')+'。')
const data=output.join('\n')
console.log(data)
if(process.argv.includes('--update')){
  const file=new URL('README.md',import.meta.url)
  const text=readFileSync(file,'utf8')
  const begin='<!-- geometry-audit:start -->',end='<!-- geometry-audit:end -->'
  assert(text.split(begin).length===2&&text.split(end).length===2&&text.indexOf(begin)<text.indexOf(end))
  const next=text.slice(0,text.indexOf(begin)+begin.length)+'\n\n'+data+'\n\n'+text.slice(text.indexOf(end))
  if(next!==text)writeFileSync(file,next)
}
