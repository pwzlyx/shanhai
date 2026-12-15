// Ribbons attached to analytic swept tail rings, in tail-local space. Use
// the same pigment coordinates, tips and transported frames as the base skin.
import * as T from 'three'
export function feather(mesh,material,id){
 const source=mesh.geometry.attributes,ring=17,rows=44
 if(source.position.count!==ring*(rows+1))throw Error('Tail topology mismatch')
 let seed=15341+5307*id
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const count=2250,n=count*5,geom=new T.BufferGeometry()
 const p=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 const normals=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 geom.setAttribute('position',p);geom.setAttribute('normal',normals)
 const uvs=[],col=[],idx=[],width=[],layer=[],anchors=[]
 for(let i=0;i<count;i++){
  const u=(.05+.926*random()),v=.02+.931*random()
  const rise=.013+.036*random()+.019*Math.sin(v*Math.PI)
  const length=.018+random()*.032,fan=.007+.015*random(),tilt=.019*(random()-.5)
  const w=i*5
  idx.push(w,w+2,w+1,w+1,w+2,w+3,w+2,w+4,w+3)
  const value=.72+.5*random()
  for(let j=0;j<5;j++){
   const t=[0,0,.47,.47,1][j],b=[-1,1,-.63,.63,0][j]
   const a=(u+tilt*t+fan*b)*16,r=Math.min(43.9999,(v+length*t)*rows)
   const k=Math.floor(a),l=Math.floor(r),off=l*ring+k,du=a-k,dv=r-l
   const x=(1-du)*(1-dv),y=du*(1-dv),z=(1-du)*dv,q=du*dv
   anchors.push([off,x,y,z,q,t===0?-.006:rise*(t===1?1:.69)])
   layer.push(t);width.push(b)
   uvs.push(.32*a/16,v+length*t*.51)
   const c=source.color.array
   for(let h=0;h<3;h++){
    const j=3*off+h
    col.push((x*c[j]+y*c[j+3]+z*c[j+51]+q*c[j+54])*value)
   }
  }
 }
 geom.setIndex(idx)
 for(const [key,arr,size] of [['color',col,3],['uv',uvs,2],['hairLayer',layer,1],['hairWidth',width,1]])geom.setAttribute(key,new T.Float32BufferAttribute(arr,size))
 for(const [key,num] of [['coatRegion',0],['coatPart',8+id]])geom.setAttribute(key,new T.Uint8BufferAttribute(new Uint8Array(n).fill(num),1))
 const hair=new T.Mesh(geom,material)
 hair.name='尾背披毛 · '+(id+1);hair.frustumCulled=false;hair.receiveShadow=true
 hair.userData.groom=true
 mesh.add(hair)
 const src=source.position.array,nm=source.normal.array
 return ()=>{
  for(let i=0;i<n;i++){
   const [k,x,y,z,w,height]=anchors[i]
   for(let h=0;h<3;h++){
    const a=3*k+h
    const N=nm[a]*x+nm[a+3]*y+nm[a+51]*z+nm[a+54]*w
    normals.array[3*i+h]=N
    p.array[3*i+h]=src[a]*x+src[a+3]*y+src[a+51]*z+src[a+54]*w+height*N
   }
  }
  p.needsUpdate=normals.needsUpdate=true
 }
}
