import assert from 'node:assert/strict'
import * as T from 'three'
import {restModel} from '../form2/profiles/beast.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
// Build and verify the model-space material controls. Only scalar masks,
// regional structure tensors and pigment swatches enter the game bundle.
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
const art=async name=>{
 const img=await loadImage(fileURLToPath(new URL('../../design/vol2/art/zheng-'+name+'.png',import.meta.url)))
 assert.equal(img.width,1536);assert.equal(img.height,1024)
 const ctx=createCanvas(img.width,img.height).getContext('2d')
 ctx.drawImage(img,0,0)
 const {data}=ctx.getImageData(0,0,img.width,img.height)
 return (x,y,c=0)=>data[4*(Math.floor(x)+img.width*Math.floor(y))+c]
}
const form=await art('form'),detail=await art('detail')
const clamp=x=>Math.min(1,Math.max(0,x))
const fix=x=>+x.toFixed(4)
function swatch(get,x,y,w,h,select){
 const rgb=[0,0,0]
 let count=0
 for(let u=x;u<x+w;u++)for(let v=y;v<y+h;v++){
  const r=get(u,v),g=get(u,v,1),b=get(u,v,2)
  if(select(r,g,b)){rgb[0]+=r;rgb[1]+=g;rgb[2]+=b;count++}
 }
 assert(count>120)
 return rgb.map(t=>Math.round(t/count))
}
const palette={
 ink:swatch(form,492,115,181,82,(r,g,b)=>r<65&&r-b<36),
 red:swatch(form,492,115,181,82,(r,g,b)=>r-g>75&&r<183&&g<78),
 copper:swatch(detail,339,364,131,132,(r,g,b)=>r-g>47&&g>86&&r<200),
 ruff:swatch(detail,161,606,182,173,(r,g,b)=>r>154&&r<219&&g/b<1.56),
 ivory:swatch(detail,1348,764,101,129,(r,g,b)=>r>200&&g>175)
}
// Integrate gradient outer products, not gradient vectors (opposite
// highlights along one shaft have opposite gradients). The smaller
// eigenvalue identifies the long axis. Resolve its sign anatomically.
function strokeAxis(get,x,y,w,h,dx,dy){
 let xx=0,xy=0,yy=0
 const val=(i,j)=>.32*get(i,j)+.50*get(i,j,1)+.18*get(i,j,2)
 for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
  const a=val(i+1,j)-val(i-1,j),b=val(i,j+1)-val(i,j-1)
  const cap=1/Math.max(2400,a*a+b*b)
  xx+=a*a*cap;yy+=b*b*cap;xy+=a*b*cap
 }
 const ang=Math.atan2(-2*xy,yy-xx)*.5
 const sign=Math.sign(dx*Math.cos(ang)+dy*Math.sin(ang))
 return [sign*Math.cos(ang),sign*Math.sin(ang),Math.hypot(2*xy,xx-yy)/(xx+yy)].map(fix)
}
const axes={
 neck:strokeAxis(form,254,148,70,65,1,-1),ridge:strokeAxis(form,326,70,121,26,1,-1),
 shoulder:strokeAxis(form,336,131,76,86,0,1),ribs:strokeAxis(form,488,122,165,84,1,1),
 hip:strokeAxis(form,717,119,122,102,1,1),flank:strokeAxis(form,759,229,101,55,1,1),
 fore:strokeAxis(form,262,305,73,48,-1,1),hind:strokeAxis(form,950,345,49,48,1,1),
 belly:strokeAxis(form,470,251,98,35,0,1),chest:strokeAxis(detail,192,650,162,157,0,1),
 cheek:strokeAxis(detail,192,366,144,108,-1,1),brow:strokeAxis(detail,486,211,73,86,-1,-1),
 tail:strokeAxis(detail,1104,825,151,72,1,0),tip:strokeAxis(detail,1367,783,107,102,1,1)
}
const width=160,height=96
// Distinguish neutral-dark ink from saturated oxide and pale fibres.
// Thin glints are suppressed by a compact optical prefilter. A separate
// microstructure channel retains directional high frequencies only.
function sample(i,j){
 const x=i+493,y=j+111
 const f=(get,u,v)=>.52*get(u,v)+.12*(get(u+1,v)+get(u-1,v)+get(u,v+1)+get(u,v-1))
 const r=f(form,x,y),g=form(x,y,1),b=form(x,y,2)
 const ink=clamp((116-r+.23*(b-37))/41)
 const red=clamp((r-1.66*g+.26*(61-b)+10)/52)
 const cheek=clamp((119-f(detail,278+i,349+j))/53)
 const X=752+i,Y=843+j
 const band=f(detail,X,Y)-.25*(f(detail,X+3,Y)+f(detail,X-3,Y)+f(detail,X,Y+3)+f(detail,X,Y-3))
 return [ink,red,cheek,clamp(.5+band/113)]
}
const packed=new Uint8Array(width*height*2)
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const blend=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t)
 const row=y=>blend(sample(i,y),sample(i-width,y),clamp((i-width+12)/12))
 const [a,b,c,d]=blend(row(j),row(j-height),clamp((j-height+9)/9)).map(v=>Math.round(15*v))
 const k=2*(j*width+i)
 packed[k]=(a<<4)|b;packed[k+1]=(c<<4)|d
}
const source=[
 '// Generated from zheng-form and zheng-detail by bindings-check.mjs --sample.',
 '// RGBA4: side ink, oxide, face ink, high-pass shaft relief. No source RGB pixels.',
 'export const palette='+JSON.stringify(palette),
 'export const axes='+JSON.stringify(axes),
 'export const width='+width+',height='+height,
 "const data='"+Buffer.from(packed).toString('base64')+"'",
 'export function pixels(){',
 ' const src=atob(data),out=new Uint8Array(src.length*2)',
 ' for(let i=0;i<src.length;i++){',
 '  const a=src.charCodeAt(i)',
 '  out[i*2]=(a>>4)*17;out[i*2+1]=(a&15)*17',
 ' }',
 ' return out',
 '}',''
].join('\n')
const url=new URL('./pigment.mjs',import.meta.url)
if(process.argv.includes('--sample')){
 writeFileSync(url,source)
 console.log({palette,axes})
 process.exit(0)
}
assert.equal(readFileSync(url,'utf8'),source,'stale or different pigment controls')

const {coat}=await import('./coat.mjs')
const {updateFibres}=await import('./fibres.mjs')
const {root}=restModel(),mesh=musculature(root)
coat(root)
const hairs=mesh.children.find(m=>m.geometry?.userData.binding)

assert(hairs&&hairs.geometry.instanceCount>0)
const skin=mesh.geometry,geo=hairs.geometry
const {position:p,normal:n,coatBindPosition:rest,coatBindNormal:original}=skin.attributes
const {root:base,spine,normal,sourcePoint,sourcePigment,sourceNormal,uv}=geo.attributes
const {triangles,barycentric}=geo.userData.binding
const fixed=['sourcePoint','sourcePigment','sourceNormal','grouping','uv','lock']
const before=fixed.map(k=>geo.attributes[k].array.slice())
const initial=spine.clone(),initialRoot=base.clone()
assert.notEqual(rest.array,p.array)
assert.notEqual(original.array,n.array)
const faces=new Set()
const ids=skin.index.array
for(let k=0;k<ids.length;k+=3)faces.add(ids[k]+','+ids[k+1]+','+ids[k+2])
const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,-.24,.71).normalize(),1.43)
const v=new T.Vector3(),a=v.clone(),b=v.clone(),c=v.clone(),axis=v.clone()
function measure(label){
 const stats=updateFibres(mesh)
 assert.equal(stats.fibres,geo.instanceCount)
 assert.equal(stats.groups,1)
 assert.equal(stats.degenerate,0)
 let maxRoot=0,maxNormal=0,maxLength=0,maxFlow=0
 for(let i=0,k=0;i<stats.fibres;i++,k+=3){
  const x=triangles[k],y=triangles[k+1],z=triangles[k+2]
  const t=barycentric[k],s=barycentric[k+1],r=barycentric[k+2]
  if(label==='bind'){
   assert(faces.has(x+','+y+','+z))
   assert(t>=0&&s>=0&&r>=0&&Math.abs(t+s+r-1)<1e-7)
   for(const [source,attached,n] of [[rest,sourcePoint,3],[skin.attributes.uv,uv,2],[skin.attributes.color,sourcePigment,3]]){
    for(let j=0;j<n;j++){
     const value=t*source.getComponent(x,j)+s*source.getComponent(y,j)+r*source.getComponent(z,j)
     assert.equal(attached.getComponent(i,j),Math.fround(value))
    }
   }
  }
  a.fromBufferAttribute(p,x).multiplyScalar(t)
   .addScaledVector(b.fromBufferAttribute(p,y),s).addScaledVector(c.fromBufferAttribute(p,z),r)
  maxRoot=Math.max(maxRoot,a.distanceTo(v.fromBufferAttribute(base,i)))
  a.fromBufferAttribute(n,x).multiplyScalar(t)
   .addScaledVector(b.fromBufferAttribute(n,y),s).addScaledVector(c.fromBufferAttribute(n,z),r).normalize()
  maxNormal=Math.max(maxNormal,a.distanceTo(v.fromBufferAttribute(normal,i)))
  axis.fromBufferAttribute(spine,i)
  assert(Math.abs(axis.dot(a))<1e-7)
  const reference=v.fromBufferAttribute(initial,i)
  maxLength=Math.max(maxLength,Math.abs(reference.length()-axis.length()))
  if(label==='rigid')reference.applyQuaternion(q)
  if(label!=='bend')maxFlow=Math.max(maxFlow,reference.normalize().distanceTo(axis.normalize()))
  assert.equal(spine.getW(i),initial.getW(i))
  assert.equal(base.getW(i),initialRoot.getW(i))
 }
 console.log(label,{...stats,maxRoot,maxNormal,maxLength,maxFlow})
 assert(maxRoot<5e-7&&maxNormal<2e-7&&maxLength<5e-8)
 assert(maxFlow<.002)
 for(let j=0;j<fixed.length;j++)assert.deepEqual(geo.attributes[fixed[j]].array,before[j])
}
measure('bind')
assert.deepEqual(base.array,initialRoot.array)
assert.deepEqual(normal.array,sourceNormal.array)
const reset=[base,normal,spine].map(a=>a.array.slice())
for(let i=0;i<p.count;i++){
 a.fromBufferAttribute(rest,i).applyQuaternion(q)
 p.setXYZ(i,a.x+.32,a.y-.16,a.z+.25)
 b.fromBufferAttribute(original,i).applyQuaternion(q)
 n.setXYZ(i,b.x,b.y,b.z)
}
measure('rigid')
for(let i=0;i<p.count;i++){
 const {x,y,z}=a.fromBufferAttribute(rest,i)
 p.setXYZ(i,x+.13*Math.sin(2.3*z),y+.08*Math.sin(x*4+z),z+.16*Math.sin(1.67*y))
}
skin.computeVertexNormals()
measure('bend')
p.array.set(rest.array)
n.array.set(original.array)
measure('restore')
for(const [i,attr] of [base,normal,spine].entries())assert.deepEqual(attr.array,reset[i])

// Verify material injection uses bind-space pigment directions and the
// animated surface still feeds the standard lighting path.
function shaders(m){
 const s={...T.ShaderLib.standard,uniforms:{}}
 m.material.onBeforeCompile(s)
 assert(s.fragmentShader.includes('vec3 bindP=zP.xyz;'))
 assert(s.fragmentShader.includes('vec3 axis=normalize(zN);'))
 return s.vertexShader
}
assert(shaders(mesh).includes('zP=vec4(coatBindPosition,coatRegion); zN=coatBindNormal;'))
assert(shaders(hairs).includes('zN=sourceNormal;'))
assert(sourceNormal.isInstancedBufferAttribute)
const samples={}
function account(name,count,length,projection,rise){
 const bucket=samples[name]??={count:0,length:0,projection:0,rise:0}
 bucket.count+=count
 bucket.length+=length
 bucket.projection+=projection
 bucket.rise+=rise
}
let nHairs=0,nTriangles=0,nTips=0
root.updateMatrixWorld(true)
root.traverseVisible(m=>{
 if(!m.userData.fibres)return
 const g=m.geometry,a=g.attributes
 for(const attr of Object.values(a))assert(attr.array.every(Number.isFinite))
 const part=a.sourcePigment.getW(0)
 const body=m.parent===mesh
 nHairs+=g.instanceCount
 nTriangles+=g.instanceCount*g.index.count/3
 const tip=part===7
 if(tip)nTips++
 const pt=new T.Vector3(),dir=pt.clone(),norm=pt.clone()
 const fall=new T.Vector3(0,-1,0).transformDirection(m.matrixWorld.clone().invert())
 for(let i=0;i<g.instanceCount;i++){
  pt.fromBufferAttribute(a.root,i)
  dir.fromBufferAttribute(a.spine,i)
  norm.fromBufferAttribute(a.normal,i)
  const {x,y,z}=pt,span=dir.length(),h=a.spine.getW(i)
  assert(span>0&&h>0&&a.root.getW(i)>0)
  if(body){
   if(y<-.16&&Math.abs(z)<.36&&norm.y<-.31)account('belly',1,span,dir.normalize().y,h)
   if(y<.19&&z>1.5&&Math.abs(x)<.41)account('bib',1,span,dir.normalize().y,h)
   if(y>.17&&y<.39&&Math.abs(z)<.24&&Math.abs(norm.x)>.76)account('ribs',1,span,dir.normalize().z,h)
   if(y<-.86&&y>-1.35)account(z>0?'fore':'hind',1,span,dir.normalize().y,h)
   if(y>.83&&Math.abs(x)<.18)account('ridge',1,span,dir.normalize().z,h)
  }else if(tip&&z>.27){
   const end=dir.clone().addScaledVector(norm,h)
   const sag=span*(.29+.23*a.lock.getY(i))
   end.y+=sag;end.z-=sag*.31
   account('plume',1,span,end.dot(fall),h)
  }
 }
})
for(const m of Object.values(samples)){
 for(const key of ['length','projection','rise'])m[key]=fix(m[key]/m.count)
}
console.log({nHairs,nTriangles,nTips,samples})
// The Y projection on each leg should point down. On the back, the
// anatomical caudal direction is negative Z. Tail tips use the signed
// displacement along gravity, in metres, including shader curvature.
assert.equal(nTips,5)
for(const r of Object.values(samples))assert(r.count>0&&r.rise>0)
assert(samples.ridge.projection<-.5&&samples.ribs.projection<-.4)
assert(samples.fore.projection<-.5&&samples.hind.projection<-.5)
assert(samples.plume.projection>.06)
assert(samples.bib.length>samples.ribs.length*1.6)
assert(samples.belly.length>samples.ribs.length*1.6)
assert(samples.belly.rise>samples.ribs.rise*2)
const {pixels}=await import('./pigment.mjs')
const fields=pixels()
assert.equal(fields.length,width*height*4)
for(let i=0;i<fields.length;i++){
 const packedValue=(i&1)?packed[i>>1]&15:packed[i>>1]>>4
 assert.equal(fields[i],packedValue*17)
}
for(const [x,y,signal] of Object.values(axes)){
 assert(Math.abs(Math.hypot(x,y)-1)<.001&&signal>0&&signal<=1)
}
