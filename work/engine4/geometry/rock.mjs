// Nested surface samples on an eroded, intersecting set of sloping beds.
// Coarse levels reuse the exact same vertices and shading frame as the fine
// relief. Each rock is closed across the azimuth seam and at both poles.
import * as T from 'three'
import {allocate} from './resources.mjs'

const {sin,cos,pow,abs,PI,max,min}=Math
const sat=x=>max(0,min(1,x)),TAU=2*PI
function samples(U,V){
 const list=[],p=(i,j)=>j*(U+1)+i
 for(const stride of [1,2,4]){
  const ids=[]
  for(let j=0;j<V;j+=stride)for(let i=0;i<U;i+=stride){
   const a=p(i,j),b=p(i+stride,j),c=p(i,j+stride),d=p(i+stride,j+stride)
   if(j>0)ids.push(a,c,b)
   if(j+stride<V)ids.push(b,c,d)
  }
  list.push(ids)
 }
 return list
}
const patterns=new Map()
export function outcrop(spec){
 let vertices=0,triangles=0
 const definitions=spec.map(item=>{
  const U=item[3]>.53?64:32,V=U/2
  if(!patterns.has(U))patterns.set(U,samples(U,V))
  const pattern=patterns.get(U)
  const start=vertices
  vertices+=(U+1)*(V+1);triangles+=pattern[0].length/3
  return {item,start,U,V,pattern}
 })
 const pos=new Float32Array(vertices*3),uv=new Float32Array(vertices*2),color=new Float32Array(vertices*3)
 const Indices=vertices>65534?Uint32Array:Uint16Array
 const high=new Indices(triangles*3),parts=[],point=new T.Vector3()
 let offset=0
 for(const {item,start,U,V,pattern} of definitions){
  const [cx,ground,cz,width,height,depth,angle,seed,tone]=item
  const box=new T.Box3(),C=cos(angle),S=sin(angle),c=new T.Color(tone)
  const phase=seed*TAU,ax=.16+.07*cos(phase),dip=.40*sin(phase*4.4+.68)
  const shape=4.74+1.17*cos(phase*2.3)
  for(let j=0;j<=V;j++){
   const t=j/V,sy=sin((t-.5)*PI)
   const yy=Math.sign(sy)*pow(abs(sy),.72)
   const lid=pow(max(0,sin(PI*t)),.395)
   for(let i=0;i<=U;i++){
    const a=TAU*i/U,X=cos(a),Z=sin(a)
    const r=lid/pow(pow(abs(X),shape)+pow(abs(Z),shape),1/shape)
    let x=X*r,z=Z*r
    const seam=yy*.81+x*dip-z*(.22+ax)+.113*sin(3*x+z*3+phase)
    const layers=seam*7.7+phase+sin(3*z+x*5)*.49
    const marker=cos(layers)
    const cut=pow(max(0,marker),7)
    const weather=.058*sin(3*x+phase+2*z)+.069*sin(3.1*z-yy*2+phase*6)
    const fissure=abs(sin(x*5+z*2+phase+.67*yy+.105*sin(z*10+yy*8)))
    const scar=pow(max(0,1-3.9*fissure),2)
    const grain=sin(x*24+z*20+1.4*cos(yy*12+phase))*sin(z*14-x*6+yy*15)
    const joint=Math.tanh(8*(x-.33*z+.21*yy+.38*cos(phase*2)))
    const shear=.126*joint*sin(2.7*phase)
    const ridge=.951+weather-.047*cut-.127*scar+.035*grain+.028*Math.tanh(sin(layers)*3)+shear*.52
    const surface=.5*(yy+1)-x*dip*.56+z*ax*.73+.33*weather+.026*grain-.083*scar-.022*cut+shear
    const h=surface*height
    const bx=(x*ridge+yy*ax+.076*sin(2*yy+phase)+.108*z)*width
    const bz=(z*ridge+yy*.079+.028*sin(4.7*yy+phase+.8*x))*depth
    const id=start+j*(U+1)+i
    point.set(cx+bx*C-bz*S,ground+h,cz+bx*S+bz*C)
    point.toArray(pos,id*3);box.expandByPoint(point)
    uv[id*2]=i/U*PI*(width+depth)
    uv[id*2+1]=h+(.13*z+.24*x)*width
    const light=(.31+.467*sat(surface*2.37))*(1+.113*sin(layers)+.182*grain-.37*cut-.62*scar+weather)
    const quartz=.049*pow(max(0,cos(layers*.64+phase)),17)
    const moss=sat((surface+.37*sin(x*6+phase+z)+.21*grain-.75)*2.6)*.37
    color[id*3]=max(.004,c.r*light*(1-.48*moss)+quartz*.52)
    color[id*3+1]=max(.005,c.g*light*(1-.035*moss)+quartz*.45)
    color[id*3+2]=max(.003,c.b*light*(1-.82*moss)+quartz*.35)
   }
  }
  const levels=pattern.map(ids=>Indices.from(ids,i=>start+i))
  high.set(levels[0],offset);offset+=levels[0].length
  parts.push({box:box.expandByScalar(.002),levels})
 }
 const geometry=allocate(T.BufferGeometry)
 geometry.setAttribute('position',new T.BufferAttribute(pos,3))
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
 geometry.setAttribute('color',new T.BufferAttribute(color,3))
 geometry.setIndex(new T.BufferAttribute(high,1))
 geometry.computeVertexNormals()
 const normals=geometry.attributes.normal,v=new T.Vector3(),a=new T.Vector3()
 for(const {start,U,V} of definitions)for(let j=0;j<=V;j++){
  const first=start+j*(U+1)
  if(!j||j===V){
   a.set(0,0,0)
   for(let k=first;k<=first+U;k++)a.add(v.fromBufferAttribute(normals,k))
   a.normalize()
   for(let k=first;k<=first+U;k++)normals.setXYZ(k,a.x,a.y,a.z)
  }else{
   a.fromBufferAttribute(normals,first).add(v.fromBufferAttribute(normals,first+U)).normalize()
   normals.setXYZ(first,a.x,a.y,a.z);normals.setXYZ(first+U,a.x,a.y,a.z)
  }
 }
 const material=allocate(T.MeshStandardMaterial,{vertexColors:true,roughness:.76,metalness:0,name:'层岩 · 湿石'})
 material.userData.shSurface='rock'
 const mesh=allocate(T.Mesh,geometry,material)
 mesh.name='层岩 · 冲蚀与节理';mesh.receiveShadow=true;mesh.castShadow=true
 return {mesh,parts}
}
