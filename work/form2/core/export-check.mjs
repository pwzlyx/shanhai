// node --test work/form2/core/export-check.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync,crc32} from 'node:zlib'
import {BoxGeometry} from 'three'
import {humanProfile} from '../profiles/human.mjs'
import {beastProfile} from '../profiles/beast.mjs'
import {generate} from './envelope.mjs'
import {exportGLB} from './export.mjs'
import {relief} from './relief.mjs'

function decode(bytes){
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 let p=8,data
 for(const key of ['IHDR','IDAT','IEND']){
  const size=bytes.readUInt32BE(p)
  assert.equal(bytes.toString('ascii',p+4,p+8),key)
  assert.equal(crc32(bytes.subarray(p+4,p+8+size)),bytes.readUInt32BE(p+8+size))
  const block=bytes.subarray(p+8,p+8+size)
  if(key==='IHDR'){
   assert.equal(block.readUInt32BE(0),512)
   assert.equal(block.readUInt32BE(4),512)
   assert.deepEqual([...block.subarray(8)],[8,6,0,0,0])
  }
  if(key==='IDAT')data=inflateSync(block)
  p+=size+12
 }
 assert.equal(p,bytes.length)
 assert.equal(data.length,512*2049)
 const rgba=Buffer.alloc(512*2048)
 for(let i=0;i<512;i++){
  assert.equal(data[2049*i],0)
  data.copy(rgba,2048*i,2049*i+1,2049*(i+1))
 }
 return rgba
}

function inspect(file,geometry,spec,name){
 assert(file instanceof ArrayBuffer)
 const b=Buffer.from(file)
 assert.equal(b.readUInt32LE(0),0x46546c67)
 assert.equal(b.readUInt32LE(4),2)
 assert.equal(b.readUInt32LE(8),b.length)
 assert.equal(b.readUInt32LE(16),0x4e4f534a)
 const next=20+b.readUInt32LE(12)
 const json=JSON.parse(b.toString('utf8',20,next))
 assert.equal(json.asset.version,'2.0')
 assert.equal(json.nodes[0].name,name)
 assert.equal(b.readUInt32LE(next+4),0x004e4942)
 const bin=b.subarray(next+8)
 assert.equal(bin.length,b.readUInt32LE(next))
 assert.equal(bin.length,json.buffers[0].byteLength)
 const views=json.bufferViews.map(({byteOffset:i,byteLength:n})=>{
  assert.equal(i%4,0)
  assert(n>0&&i+n<=bin.length)
  return bin.subarray(i,i+n)
 })
 const primitive=json.meshes[0].primitives[0]
 function attr(k){
  const a=json.accessors[k]
  const view=views[a.bufferView]
  const Type=a.componentType===5126?Float32Array:Uint32Array
  const out=new Type(view.buffer,view.byteOffset,view.length/4)
  assert.equal(out.length,a.count*({SCALAR:1,VEC2:2,VEC3:3})[a.type])
  return out
 }
 const {POSITION,NORMAL,TEXCOORD_0,COLOR_0}=primitive.attributes
 const {position,uv}=geometry.attributes
 assert.deepEqual(attr(POSITION),position.array)
 assert.deepEqual(attr(TEXCOORD_0),uv.array.map(x=>x*(spec.scale??1)))
 assert.deepEqual(attr(primitive.indices),new Uint32Array(geometry.index.array))
 const n=attr(NORMAL),c=attr(COLOR_0)
 for(let i=0;i<n.length;i+=3){
  assert(Math.abs(Math.hypot(n[i],n[i+1],n[i+2])-1)<1e-5)
  assert(c[i]>0&&c[i]<=1&&c[i]===c[i+1]&&c[i]===c[i+2])
 }
 const mat=json.materials[primitive.material],pbr=mat.pbrMetallicRoughness
 const [paint,normal,orm]=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture].map(t=>{
  const {source,sampler}=json.textures[t.index]
  const image=json.images[source]
  assert(!image.uri&&image.mimeType==='image/png')
  assert.equal(json.samplers[sampler].wrapS,10497)
  assert.equal(json.samplers[sampler].wrapT,10497)
  return decode(views[image.bufferView])
 })
 const src=relief(spec.stock)
 assert(normal.equals(src.normalMap.image.data))
 assert(paint.some((v,i)=>i%4===0&&v!==paint[0]))
 assert.equal(pbr.metallicFactor,+(spec.stock==='metal'))
 if(spec.stock==='metal')assert(orm.some((v,i)=>i%4===2&&v>src.roughnessMap.image.data[i]))
 else assert(!orm.some((v,i)=>i%4===2&&v!==0))
 return {paint,orm,c}
}

for(const [name,make,stock] of [['行山者',humanProfile,'twill'],['狰',beastProfile,'hide']]){
 test(name+' · 生成、导出、逐段校验',async t=>{
  const {geometry:g}=generate(make())
  const spec={stock,scale:1.7,wet:.65,wear:.45}
  const data=await exportGLB(g,spec,name)
  inspect(data,g,spec,name)
  t.diagnostic(JSON.stringify({bytes:data.byteLength,vertices:g.attributes.position.count,triangles:g.index.count/3}))
 })
}
test('无顶点色、湿毛料、氧化层与失败输入',async()=>{
 const g=new BoxGeometry()
 async function read(spec){return inspect(await exportGLB(g,spec),g,spec,'asset')}
 const dry=await read({stock:'wool'}),wet=await read({stock:'wool',wet:1})
 assert(wet.c[0]<dry.c[0]&&wet.orm[1]<dry.orm[1])
 await read({stock:'metal',wear:.8})
 await assert.rejects(exportGLB(g,{stock:'glass'}),/stock/)
 g.deleteAttribute('uv')
 await assert.rejects(exportGLB(g,{stock:'hide'}),/uv/)
})
