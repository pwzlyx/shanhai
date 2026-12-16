import * as T from 'three'
export const V=(...a)=>new T.Vector3(...a),C=c=>new T.Color(c)
export const {sin,cos,pow,sqrt,PI,exp,abs}=Math,TAU=PI*2
export const lerp=(a,b,t)=>a+(b-a)*t,sat=t=>Math.min(1,Math.max(0,t)),smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function add(root,name,g,m){
 const o=new T.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;root.add(o);return o
}
export const metal=(color,metalness=.72,roughness=.34)=>new T.MeshStandardMaterial({color,metalness,roughness})
export const matte=(color,roughness=.8)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide})
export function grid(w,h,point,paint,uv){
 const pos=[],colors=[],faces=[],tex=[]
 for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
  const u=i/w,v=j/h,p=point(u,v)
  pos.push(p.x,p.y,p.z)
  if(paint){const c=paint(u,v,p);colors.push(c.r,c.g,c.b)}
  tex.push(...(uv?uv(u,v,p):[u,v]))
  if(i&&j){const k=j*(w+1)+i;faces.push(k-w-2,k-w-1,k,k,k-1,k-w-2)}
 }
 return geometry(pos,faces,colors,tex)
}
export function geometry(pos,faces,colors,tex){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(colors?.length)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 if(tex?.length)g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
 g.setIndex(faces);g.computeVertexNormals();return g
}
export function fibers(){
 const pos=[],colors=[],faces=[]
 // Tapered ribbons with a curved ridge. Supports both cloth piping and fine strands.
 function curve(pts,w,c,count=9,facing=V(0,0,1),taper=true){
  const k0=pos.length/3
  const path=new T.CatmullRomCurve3(pts,false,'catmullrom',.5)
  let a=path.getPoint(0),b=path.getPoint(1/count),prior=a
  for(let j=0;j<=count;j++){
   let t=j/count,width=typeof w==='function'?w(t):w*(taper?(.075+.925*pow(1-t,.55)):1)
   const across=b.clone().sub(prior).normalize().cross(typeof facing==='function'?facing(a,t):facing).normalize().multiplyScalar(width)
   const color=typeof c==='function'?c(t):c
   pos.push(a.x-across.x,a.y-across.y,a.z-across.z,a.x+across.x,a.y+across.y,a.z+across.z)
   colors.push(color.r,color.g,color.b,color.r,color.g,color.b)
   if(j){const k=k0+j*2;faces.push(k-2,k-1,k,k,k-1,k+1)}
   prior=a;a=b;if(j<count)b=path.getPoint(Math.min(1,(j+2)/count))
  }
 }
 return {curve,mesh:(root,name,roughness=.6)=>{
  if(!faces.length)return
  const m=matte(0xffffff,roughness);m.vertexColors=true
  return add(root,name,geometry(pos,faces,colors),m)
 }}
}
export function cord(root,name,pts,r,mat,n=40,sides=7){
 return add(root,name,new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,r,sides,false),mat)
}
