// Resample the original portrait grids in head-local coordinates. Cubic
// interpolation passes through every original control point, preserving
// eyelash, hair and cheek attachments. All distances below are millimetres.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'
const {abs,min,max,exp,sin,PI}=Math
const fall=(x,w)=>exp(-x*x/(w*w))
const sat=x=>max(0,min(1,x))
function cubic(t){
 const a=t*t,b=a*t
 return [-.5*t+a-.5*b,1-2.5*a+1.5*b,.5*t+2*a-1.5*b,.5*b-.5*a]
}

export function refinePortrait(source,eye=false){
 const p=source.attributes.position
 if(p.count!==(eye?682:5288))throw Error('Unexpected V10 portrait topology')
 const xyz=[],rgb=[],uv=[],ids=[],weld=[],regions=[]
 let start=0,offset=0
 function add(x,y,z,r,g,b,u,v){
  xyz.push(.001*x,.001*y,.001*z)
  rgb.push(max(0,r),max(0,g),max(0,b));uv.push(u,v)
 }
 const arrays=[p.array,source.attributes.color.array,source.attributes.uv.array]
 function grid(n,m,part,loop=false,f=2){
  const M=m*f,N=n*f,base=xyz.length/3
  regions.push([base,part])
  const reverse=source.index.getX(offset+1)===start+n+1
  const value=new Float64Array(8)
  const wx=Array.from({length:f},(_,i)=>cubic(i/f))
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
   const ix=Math.floor(i/f),iy=Math.floor(j/f)
   const ax=wx[i%f],ay=wx[j%f]
   value.fill(0)
   for(let b=0;b<4;b++)for(let a=0;a<4;a++){
    const w=ax[a]*ay[b]
    if(!w)continue
    const xx=ix+a-1,y=max(0,min(m,iy+b-1))
    const x=loop?(xx+n)%n:max(0,min(n,xx))
    const k=start+y*(n+1)+x
    for(let h=0;h<3;h++){
     value[h]+=w*arrays[0][3*k+h]*1000
     value[3+h]+=w*arrays[1][3*k+h]
    }
    value[6]+=w*arrays[2][2*k]
    value[7]+=w*arrays[2][2*k+1]
   }
   let [x,y,z,r,g,b,u,v]=value
   const X=abs(x),s=i/N,t=j/M
   if(part===0){
    u=s
    // The pliable cheek falls below the zygoma. The nasolabial crease
    // turns away from the mouth and tapers below the corner.
    const front=sat((z-25)/35)
    const ridge=fall(X-19+.36*(y+48),4.8)*fall(y+56,15)
    const cheek=fall(X-41,16)*fall(y+29,15)
    const upperLip=fall(X-4,2.1)*fall(y+58,5)
    const nostril=fall(X-10.2,4)*fall(y+47.25,1.75)
    const chin=fall(x,18)*fall(y+89,6)
    const wing=fall(X-14.9,4.8)*fall(y+42,5.7)
    const root=fall(x,12.6)*fall(y+39,6.3)
    z+=front*(.82*cheek-.87*ridge+.66*upperLip-1.75*nostril-.72*chin+1.94*wing-2.96*root)
    x*=1+.023*fall(y+51,14)*sat((X-23)/28)
    x*=1+front*.034*fall(y+78,22)
   }else if(part===2||part===3){
    // The rigid old lower eyelid ended in two square corners.
    const arc=Math.pow(Math.max(0,sin(PI*s)),.53)
    y+=(part===2?-1:1)*t*4.6*(1-arc)
    z-=t*(.66+1.86*(1-arc))+(part===3?.73:.35)*sin(PI*t)
   }else if(part===5){
    const arch=sin(PI*s)
    y+=.79*arch*(2*t-1)
    z+=.91*s-1.06*arch-.64
   }else if(part===6||part===7){
    const margin=fall(x,20)
    z-=t*t*.67+(1-margin)*.46
    y+=.42*sin(x*.117+.32)*margin
   }else if(part===8){
    // The cornea rises smoothly under the lids. Do not move either rim.
    z+=.57*fall(X-31.9,6.1)*sin(PI*t)
   }
   add(x,y,z,r,g,b,u,v)
   const id=base+j*(N+1)+i
   if(loop&&i===N)weld.push([id-N,id])
   if(j<M&&i<N){
    const a=id,b=a+1,c=a+N+1,d=c+1
    if(reverse)ids.push(a,c,b,b,c,d)
    else ids.push(a,b,c,b,d,c)
   }
  }
  start+=(n+1)*(m+1);offset+=n*m*6
 }
 if(eye){
  for(const _ of [-1,1])grid(30,10,8)
 }else{
  grid(84,44,0,true)
  const pole=xyz.length/3
  add(0,-115.3,68,...arrays[1].subarray(start*3,start*3+3),.5,0)
  for(let j=0;j<168;j++)ids.push(j+1,j,pole)
  start++;offset+=252
  for(const _ of [-1,1]){
   grid(22,7,1,true)
   grid(24,4,2);grid(24,4,3);grid(18,4,4,false,1);grid(12,3,5)
  }
  grid(24,5,6);grid(24,5,7)
 }
 if(start!==p.count||offset!==source.index.count)throw Error('Incomplete portrait grid')
 // The skull's original sparse horizontal slices included discontinuities
 // in curvature. Diffuse these across the cheek and jaw only, preserving
 // the eye, mouth and hairline anchors. Wrap across the nose seam.
 const stride=169
 for(let k=0;!eye&&k<14;k++){
  const source=xyz.slice(0,stride*89*3)
  for(let j=1;j<88;j++)for(let i=0;i<stride;i++){
   const start=3*(j*stride+i),x=abs(source[start])*1000,y=source[start+1]*1000
   const w=sat((x-22)/22)*sat((-y-9)/12)*sat((y+105)/15)
   if(!w)continue
   const left=i===0?start+501:start-3,right=i===168?start-501:start+3
   for(let t=0;t<3;t++){
    const q=start+t
    const across=source[left+t]+source[right+t]-2*source[q]
    const vertical=source[q-3*stride]+source[q+3*stride]-2*source[q]
    xyz[q]+=w*(.08*across+.31*vertical)
   }
  }
 }
 const geo=allocate(T.BufferGeometry)
 for(const [k,v,n] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]])geo.setAttribute(k,new T.Float32BufferAttribute(v,n))
 geo.setIndex(ids);geo.computeVertexNormals()
 const normal=geo.attributes.normal,x=new T.Vector3(),y=new T.Vector3()
 for(const [a,b] of weld){
  x.fromBufferAttribute(normal,a).add(y.fromBufferAttribute(normal,b)).normalize()
  normal.setXYZ(a,x.x,x.y,x.z);normal.setXYZ(b,x.x,x.y,x.z)
 }
 geo.computeBoundingSphere()
 const partCode=regions.slice(1).map(([i,r])=>'if(gl_VertexID>='+i+') sh5Zone='+r+'.;').join('\n')
 return {geo,partCode}
}
