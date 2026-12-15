import * as T from 'three'
export const p=(x,y,z)=>new T.Vector3(x,y,z),tau=Math.PI*2
export function yard(scene,materials,seed){
 const cache=new Map(),batches={}
 function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const rr=(a,b)=>a+(b-a)*rng()
 function tint(c,g=1){
  if(c.isColor)return c.clone().multiplyScalar(g)
  if(!cache.has(c))cache.set(c,new T.Color(c))
  return cache.get(c).clone().multiplyScalar(g)
 }
 function face(k,color,vertices,uv){
  const batch=batches[k]??={v:[],uv:[],c:[],ids:[]},start=batch.v.length/3
  const c=color.isColor?color:tint(color)
  for(const v of vertices){batch.v.push(v.x,v.y,v.z);batch.c.push(c.r,c.g,c.b)}
  batch.uv.push(...uv)
  for(let j=1;j<vertices.length-1;j++)batch.ids.push(start,start+j,start+j+1)
 }
 function tri(k,c,a,b,d){face(k,c,[a,b,d],[0,0,a.distanceTo(b),0,0,a.distanceTo(d)])}
 function quad(k,c,a,b,d,e,uv){
  if(!uv){const w=a.distanceTo(b),h=a.distanceTo(e);uv=[0,0,w,0,w,h,0,h]}
  face(k,c,[a,b,d,e],uv)
 }
 function beam(k,c,a,b,w,h=w,roll=0){
  const axis=b.clone().sub(a).normalize()
  let x=p(0,Math.abs(axis.y)<.999?1:0,Math.abs(axis.y)<.999?0:1).cross(axis).normalize()
  if(roll)x.applyAxisAngle(axis,roll)
  const y=axis.clone().cross(x).multiplyScalar(h/2)
  x.multiplyScalar(w/2)
  const ring=o=>[-1,1,1,-1].map((v,i)=>o.clone().addScaledVector(x,v).addScaledVector(y,i<2?-1:1))
  const q=ring(a),r=ring(b)
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(k,c,q[i],r[i],r[j],q[j])}
  quad(k,c,...q);quad(k,c,...r)
 }
 function box(k,c,x,y,z,w,h,d){beam(k,c,p(x-w/2,y,z),p(x+w/2,y,z),d,h)}
 function rod(k,c,a,b,r,s=r,n=8,caps=true){
  const axis=b.clone().sub(a),l=axis.length()
  if(l<1e-5)return
  axis.normalize()
  const x=p(0,Math.abs(axis.y)<.99?1:0,Math.abs(axis.y)<.99?0:1).cross(axis).normalize(),y=axis.clone().cross(x)
  let q=[],v=[]
  for(let i=0;i<n;i++){
   const ang=tau*i/n,d=x.clone().multiplyScalar(Math.cos(ang)).addScaledVector(y,Math.sin(ang))
   q.push(a.clone().addScaledVector(d,r));v.push(b.clone().addScaledVector(d,s))
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n,u=i*tau*r/n,t=(i+1)*tau*r/n
   quad(k,c,q[i],v[i],v[j],q[j],[0,u,l,u,l,t,0,t])
   if(caps){tri(k,c,q[i],q[j],a);tri(k,c,v[j],v[i],b)}
  }
 }
 function pillar(k,c,x,y,z,r,s,h,n=12){rod(k,c,p(x,y,z),p(x,y+h,z),r,s,n)}
 function finish(){
  for(const [name,b] of Object.entries(batches)){
   const g=new T.BufferGeometry()
   for(const [key,data,n] of [['position',b.v,3],['uv',b.uv,2],['color',b.c,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,n))
   g.setIndex(b.ids);g.computeVertexNormals();g.computeBoundingSphere()
   const mesh=new T.Mesh(g,materials[name])
   mesh.name='山门 · '+name
   if(name==='water')mesh.userData.planar={height:.009}
   mesh.castShadow=!['water','wet','far','wick'].includes(name);mesh.receiveShadow=name!=='far'
   scene.add(mesh)
  }
 }
 return {rng,rr,tint,face,tri,quad,beam,box,rod,pillar,finish}
}
