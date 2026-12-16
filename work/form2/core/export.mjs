// A static, self-contained glTF 2.0 snapshot. No renderer, canvas or file I/O.
import {material} from './material.mjs'

const text=new TextEncoder()
const unit=x=>Math.max(0,Math.min(1,x))
const byte=x=>Math.round(255*unit(x))
const mix=(x,y,t)=>x+(y-x)*t
const smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t)}
const srgb=x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055
const pad=n=>Math.ceil(n/4)*4
function join(...chunks){
 const out=new Uint8Array(chunks.reduce((n,c)=>n+c.byteLength,0))
 let offset=0
 for(const c of chunks){out.set(c,offset);offset+=c.byteLength}
 return out
}
function word(n,le=false){
 const bytes=new Uint8Array(4)
 new DataView(bytes.buffer).setUint32(0,n,le)
 return bytes
}

const table=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
 return n
})
function chunk(name,payload){
 const data=join(text.encode(name),payload)
 let crc=0xffffffff
 for(const b of data)crc=table[(crc^b)&255]^(crc>>>8)
 return join(word(payload.length),data,word(crc^0xffffffff))
}
async function png(width,height,rgba){
 // DataTexture and glTF both use the first row for v=0. Do not flip rows.
 const stride=4*width,rows=new Uint8Array((stride+1)*height)
 for(let i=0;i<height;i++)rows.set(rgba.subarray(i*stride,(i+1)*stride),i*(stride+1)+1)
 const stream=new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
 const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
 return join(Uint8Array.of(137,80,78,71,13,10,26,10),
  chunk('IHDR',join(word(width),word(height),Uint8Array.of(8,6,0,0,0))),
  chunk('IDAT',compressed),chunk('IEND',new Uint8Array()))
}

// A repeating UV may cover several body parts, so a single tile cannot bake
// a unique mask per point. Keep cavity and local absorption in achromatic
// vertex colour. Use mean exposure and stretch for the shared abrasion tile.
function finish(m,stats){
 const {stock,wet,roughness}=m.userData.spec
 const {width,height,data}=m.map.image
 const metal=stock==='metal',cloth=m.sheen>0
 const tint=m.color.toArray(),paint=new Uint8Array(data.length)
 const orm=m.roughnessMap.image.data.slice()
 const damp=wet*(.44+.56*stats.exposure),wear=stats.wear
 const clean=[.928,.912,.867],lint=[.52,.421,.274],grain=[.104,.052,.018]
 for(let i=0;i<data.length;i+=4){
  let r=orm[i+1]/255,b=orm[i+2]/255
  const scuff=wear*(.34+.66*smooth(.51,.914,data[i]/255))
  const bare=metal?smooth(.04,.98,wear*(1.22-.31*(1-b))):0
  if(metal){
   r=mix(r,.23,bare)*(1-.245*damp)
   b=mix(b,1,bare)
  }else if(cloth)r*=1+.118*scuff-.249*damp-.071*stats.stretch
  else r*=1-.245*scuff-.376*damp-.092*stats.stretch
  orm[i+1]=byte(Math.max(.063,r*roughness))
  orm[i+2]=byte(b)
  for(let j=0;j<3;j++){
   let c=tint[j]*data[i+j]/255
   if(metal)c=mix(c,tint[j]*clean[j],bare)
   else if(cloth)c=mix(c,lint[j],.347*scuff)
   else c=mix(c,c*1.141+grain[j],scuff)
   paint[i+j]=byte(srgb(c))
  }
  paint[i+3]=255
 }
 const extensions={}
 if(m.clearcoat)extensions.KHR_materials_clearcoat={
  clearcoatFactor:unit(m.clearcoat*mix(1-.42*wear,.44+.56*stats.exposure,damp)),
  clearcoatRoughnessFactor:m.clearcoatRoughness
 }
 if(cloth)extensions.KHR_materials_sheen={
  sheenColorFactor:m.sheenColor.toArray().map(c=>unit(c*m.sheen*(1+.183*wear-.48*damp-.176*stats.stretch))),
  sheenRoughnessFactor:m.sheenRoughness
 }
 const physical={name:stock,doubleSided:true,
  pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:2},
   metallicFactor:m.metalness,roughnessFactor:1},
  normalTexture:{index:1,scale:m.normalScale.x*(1-(metal?.37:cloth?.063:.26)*wear)},
  extras:{stockSpec:m.userData.spec,maskMeans:stats}}
 if(Object.keys(extensions).length)physical.extensions=extensions
 return {physical,tiles:[paint,m.normalMap.image.data,orm].map(a=>png(width,height,a))}
}

export async function exportGLB(geometry,spec,tag='asset'){
 if(!geometry?.isBufferGeometry||geometry.isInstancedBufferGeometry)throw TypeError('expected static BufferGeometry')
 if(typeof tag!=='string'||!tag.trim())throw TypeError('expected a mesh name')
 const {position:p,normal:n,uv,color}=geometry.attributes
 const count=p?.count,idx=geometry.index
 if(!count||p.itemSize!==3||n?.count!==count||n.itemSize!==3||uv?.count!==count||uv.itemSize!==2||
  (color&&(color.count!==count||color.itemSize<3)))throw Error('invalid position, normal, uv or mask')
 if(!(idx?.count??count)||(idx?.count??count)%3)throw Error('expected triangles')
 const views=[],accessors=[],pieces=[]
 let offset=0
 function append(bytes,target){
  const id=views.push({buffer:0,byteOffset:offset,byteLength:bytes.byteLength,target})-1
  pieces.push({offset,bytes});offset+=pad(bytes.byteLength)
  return id
 }
 function attribute(data,type,componentType=5126,bounds={}){
  const index=type==='SCALAR'
  return accessors.push({bufferView:append(new Uint8Array(data.buffer),index?34963:34962),
   type,componentType,count:index?data.length:count,...bounds})-1
 }
 const m=material(spec)
 try{
  const {scale,stock,wet,wear}=m.userData.spec
  const absorb={hide:.285,metal:.035,twill:.36,wool:.44}[stock]
  const position=new Float32Array(3*count),normal=new Float32Array(3*count)
  const texcoord=new Float32Array(2*count),tint=new Float32Array(3*count)
  const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v)
  const stats={exposure:0,stretch:0,wear:0}
  for(let i=0;i<count;i++){
   const length=Math.hypot(n.getX(i),n.getY(i),n.getZ(i))
   if(!(length>0))throw Error('invalid normal')
   const present=color&&color.getX(i)>0
   const ao=present?unit(color.getX(i)):1,g=present?unit(color.getY(i)):0,b=present?unit(color.getZ(i)):1
   stats.exposure+=b/count;stats.stretch+=g/count;stats.wear+=unit(wear*b*(1+.27*g))/count
   const attenuation=(.58+.42*ao)*(1-absorb*wet*(.44+.56*b))
   for(let j=0;j<3;j++){
    const k=3*i+j
    position[k]=p.getComponent(i,j);normal[k]=n.getComponent(i,j)/length
    min[j]=Math.min(min[j],position[k]);max[j]=Math.max(max[j],position[k])
    tint[k]=attenuation
   }
   texcoord[i*2]=uv.getX(i)*scale;texcoord[i*2+1]=uv.getY(i)*scale
  }
  if(![position,normal,tint,texcoord].every(a=>a.every(Number.isFinite)))throw Error('non-finite attribute')
  const attributes={POSITION:attribute(position,'VEC3',5126,{min,max}),NORMAL:attribute(normal,'VEC3'),
   TEXCOORD_0:attribute(texcoord,'VEC2'),COLOR_0:attribute(tint,'VEC3')}
  const prim={attributes,material:0,mode:4}
  if(idx){
   const ids=new Uint32Array(idx.count)
   for(let i=0;i<ids.length;i++){
    const v=idx.getX(i)
    if(!Number.isInteger(v)||v<0||v>=count)throw RangeError('invalid index')
    ids[i]=v
   }
   prim.indices=attribute(ids,'SCALAR',5125)
  }
  const {physical,tiles}=finish(m,stats)
  const images=(await Promise.all(tiles)).map((bytes,i)=>({
   name:stock+'.'+['albedo','normal','orm'][i],mimeType:'image/png',bufferView:append(bytes)
  }))
  const gltf={asset:{version:'2.0',generator:'Shanhai / Form 2'},scene:0,
   scenes:[{nodes:[0]}],nodes:[{mesh:0,name:tag}],meshes:[{name:tag,primitives:[prim]}],
   accessors,bufferViews:views,buffers:[{byteLength:offset}],images,
   textures:images.map((_,source)=>({source,sampler:0})),
   samplers:[{wrapS:10497,wrapT:10497,magFilter:9729,minFilter:9987}],materials:[physical]}
  if(physical.extensions)gltf.extensionsUsed=Object.keys(physical.extensions)
  const json=text.encode(JSON.stringify(gltf))
  const out=new Uint8Array(28+pad(json.length)+offset)
  const header=new DataView(out.buffer)
  const u=(k,v)=>header.setUint32(k,v,true)
  u(0,0x46546c67);u(4,2);u(8,out.length);u(12,pad(json.length));u(16,0x4e4f534a)
  out.fill(32,20,20+pad(json.length));out.set(json,20)
  const start=20+pad(json.length)
  u(start,offset);u(start+4,0x004e4942)
  for(const part of pieces)out.set(part.bytes,start+8+part.offset)
  return out.buffer
 }finally{m.dispose()}
}
