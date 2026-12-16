// Only the virtual capture bench and scorer are permitted to load these targets.
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,Vector3} from 'three'
import assert from 'node:assert/strict'
import {original} from '../optics2/observations.mjs'
import {generate} from '../form2/core/envelope.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {beastProfile} from '../form2/profiles/beast.mjs'

function boulder(){
 const raw=readFileSync(new URL('../visual1/resources/scans/boulder_01.glb',import.meta.url))
 assert.equal(raw.toString('ascii',0,4),'glTF')
 const end=20+raw.readUInt32LE(12)
 const json=JSON.parse(raw.toString('utf8',20,end))
 const p=json.meshes[0].primitives[0]
 function attr(i){
  const a=json.accessors[i],v=json.bufferViews[a.bufferView]
  assert(!v.byteStride&&[5125,5126].includes(a.componentType))
  const offset=raw.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0)
  const n=a.type==='VEC3'?3:1,T=a.componentType===5125?Uint32Array:Float32Array
  return new BufferAttribute(new T(raw.buffer,offset,n*a.count).slice(),n)
 }
 return new BufferGeometry().setIndex(attr(p.indices)).setAttribute('position',attr(p.attributes.POSITION)).setAttribute('normal',attr(p.attributes.NORMAL))
}
export function subject(id){
 const mesh=id==='head'?original():id==='rock'?boulder():
  id==='human'?generate(humanProfile()).geometry:id==='zheng'?generate(beastProfile()).geometry:null
 if(!mesh)throw Error('unknown target')
 mesh.computeBoundingBox()
 mesh.computeBoundingSphere()
 const diagonal=mesh.boundingBox.getSize(new Vector3()).length()
 const scale=id==='head'?1:.20/mesh.boundingSphere.radius
 const center=id==='head'?new Vector3():mesh.boundingBox.getCenter(new Vector3())
 mesh.translate(-center.x,-center.y,-center.z)
 mesh.scale(scale,scale,scale)
 mesh.computeBoundingSphere()
 assert(mesh.boundingSphere.radius+mesh.boundingSphere.center.length()<.214||id==='head')
 return {mesh,scale,diagonal,center:center.toArray()}
}
