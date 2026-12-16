import {BufferGeometry,BufferAttribute} from 'three'
export function unpack(bytes,{vertices:n,triangles:f}){
 if(bytes.byteLength!==24*n+12*f)throw Error('mesh length')
 const g=new BufferGeometry()
 g.setAttribute('position',new BufferAttribute(new Float32Array(bytes,0,3*n),3))
 g.setAttribute('normal',new BufferAttribute(new Float32Array(bytes,12*n,3*n),3))
 g.setIndex(new BufferAttribute(new Uint32Array(bytes,24*n,3*f),1))
 return g
}
export function arrays(g){
 return {position:g.attributes.position.array,normal:g.attributes.normal.array,index:g.index.array}
}
export function geometry({position,normal,index}){
 return new BufferGeometry().setAttribute('position',new BufferAttribute(position,3))
 .setAttribute('normal',new BufferAttribute(normal,3)).setIndex(new BufferAttribute(index,1))
}
// A static geometry export, no skin, colours, UV or source texture. The
// inverse normalisation moves the generated shell back to game units.
export function glb(g,id,key,meta){
 const {position:p,normal,index}=arrays(g)
 const positions=p.map((x,i)=>x/meta.scale+meta.center[i%3])
 const indices=Uint32Array.from(index)
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 for(let i=0;i<positions.length;i++){
  min[i%3]=Math.min(min[i%3],positions[i])
  max[i%3]=Math.max(max[i%3],positions[i])
 }
 const buffers=[positions,normal,indices]
 const length=buffers.reduce((s,a)=>s+a.byteLength,0)
 const credit=id==='head'?'Derived from Infinite by Lee Perry-Smith, converted by Morgan McGuire and Guedis Cardenas, tweaked by Keijiro Takahashi. Rescaled and reconstructed. CC BY 3.0 https://creativecommons.org/licenses/by/3.0/ https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/LeePerrySmith':
 id==='rock'?'Based on Boulder 01 by Rico Cilliers, Poly Haven CC0 https://polyhaven.com/a/boulder_01':'Shanhai Xing, Form II'
 const j={asset:{version:'2.0',generator:'Shanhai research IX · '+key,copyright:credit},
  scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:id+'-'+key}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2}]}],
  buffers:[{byteLength:length}],
  bufferViews:buffers.map((a,i)=>({buffer:0,byteOffset:buffers.slice(0,i).reduce((s,b)=>s+b.byteLength,0),byteLength:a.byteLength,target:i===2?34963:34962})),
  accessors:[{bufferView:0,componentType:5126,count:p.length/3,type:'VEC3',min,max},
   {bufferView:1,componentType:5126,count:normal.length/3,type:'VEC3'},
   {bufferView:2,componentType:5125,count:index.length,type:'SCALAR'}]}
 const json=new TextEncoder().encode(JSON.stringify(j)),size=(json.length+3)&~3
 const out=new Uint8Array(28+size+length),dv=new DataView(out.buffer)
 const put=(i,x)=>dv.setUint32(i,x,true)
 put(0,0x46546c67);put(4,2);put(8,out.length);put(12,size);put(16,0x4e4f534a)
 out.fill(32,20,20+size);out.set(json,20)
 put(20+size,length);put(24+size,0x004e4942)
 let offset=28+size
 for(const a of buffers){out.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),offset);offset+=a.byteLength}
 return out
}
