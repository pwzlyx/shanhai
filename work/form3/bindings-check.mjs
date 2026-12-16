import assert from 'node:assert/strict'
import * as T from 'three'
import {restModel} from '../form2/profiles/beast.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
import {coat} from './coat.mjs'
import {updateFibres} from './fibres.mjs'
const {root}=restModel(),mesh=musculature(root)
coat(root)
const hairs=mesh.children.find(m=>m.geometry?.userData.binding)

assert(hairs&&hairs.geometry.instanceCount>0)
const skin=mesh.geometry,geo=hairs.geometry
const {position:p,normal:n,coatBindPosition:rest,coatBindNormal:original}=skin.attributes
const {root:base,spine,normal,sourcePoint,sourcePigment,sourceNormal,uv}=geo.attributes
const {triangles,barycentric}=geo.userData.binding
const fixed=['sourcePoint','sourcePigment','sourceNormal','grouping','uv']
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
