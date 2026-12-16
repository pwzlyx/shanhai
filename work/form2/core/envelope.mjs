import * as T from 'three'
import {shell,fuse} from '../../form1/volume.mjs'
import {solve} from './rig.mjs'

const {sqrt,max,min,hypot,abs}=Math
const ease=T.MathUtils.smoothstep
export const lean=(rig,y,z)=>{
 const [a,b,low,high]=rig.center??[0,0,0,1]
 return (a+b*z)*ease(y,low,high)
}

// Interpolate the squared radii of the rib cage. This gives a rounded cap
// when a profile shrinks to a point without a pole or a separate end piece.
function sections(rows,offsets){
 if(!Array.isArray(rows)||rows.length<3)throw RangeError('at least three axial sections required')
 rows.forEach((r,i)=>{
  if(r.length!==4||!Array.from(r).every(Number.isFinite)||r[1]<r[2]||r[3]<0||i&&r[0]<=rows[i-1][0])
   throw RangeError('invalid section '+i)
 })
 const knots=rows.map(([s,h,l,w],i)=>[s,(h+l)*.5,(h-l)**2*.25,w*w,offsets?.[i]??0])
 const at=i=>knots[min(knots.length-1,max(0,i))]
 return s=>{
  if(s<=at(0)[0]||s>=at(knots.length-1)[0])return null
  let i=0
  while(at(i+1)[0]<s)i++
  const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2),span=c[0]-b[0],t=(s-b[0])/span,u=1-t
  const blend=k=>b[k]*u*u*(1+2*t)+c[k]*t*t*(1+2*u)
   +t*u*span*(u*(c[k]-a[k])/(c[0]-a[0])-t*(d[k]-b[k])/(d[0]-b[0]))
  const height=sqrt(max(0,blend(2))),width=sqrt(max(0,blend(3)))
  return height>1e-7&&width>1e-7?[blend(1),height,width,blend(4)]:null
 }
}

// An oblique elliptical spindle interpolates X linearly along its axis.
// Nearly horizontal fibres are evaluated in a second frame so a small
// projected length never blows up the gradient.
function spindle(m){
 const [x,y,z]=m.a,dx=m.b[0]-x,dy=m.b[1]-y,dz=m.b[2]-z
 const flip=abs(dx)>1.6*hypot(dy,dz)
 const cross=flip?dx:dy,len=hypot(cross,dz)
 return {...m,x:x+dx*.5,y:y+dy*.5,z:z+dz*.5,flip,dx:(flip?dy:dx)*.5,
  u:cross/len,v:dz/len,inv:2/len,extent:m.depth*(1+abs(m.taper))+m.blend*1.6}
}
export function ellipsoid(m,t,a){
 const f=spindle(m),scale=sqrt(max(0,1-t*t))*(1-m.taper*t)
 const w=scale*f.width*Math.cos(a),q=scale*f.depth*Math.sin(a)
 const u=f.dx*t+w,v=f.u*t/f.inv-q*f.v
 return [f.x+(f.flip?v:u),f.y+(f.flip?u:v),f.z+f.v*t/f.inv+q*f.u]
}

export function field(rig){
 const upright=rig.axis==='y'
 if(!upright&&rig.axis!=='z')throw RangeError('section axis must be y or z')
 const torso=sections(rig.sections,rig.offsets),bands=rig.muscles.map(spindle)
 const lateral=bands.filter(b=>b.flip),common=bands.filter(b=>!b.flip)
 const frame=new Map()
 let lastY,lastZ,n=0,off=0
 const row=new Float64Array(6*(common.length+1))
 function put(x,r,t,k,strain){
  row[n++]=x;row[n++]=1/(r*r);row[n++]=t
  row[n++]=r;row[n++]=k;row[n++]=strain
 }
 function interval(y,z){
  n=0;lastZ=z;lastY=y;off=lean(rig,y,z)
  const s=upright?y:z
  if(!frame.has(s)){
   if(frame.size>2048)frame.clear()
   frame.set(s,torso(s))
  }
  const section=frame.get(s)
  if(section){
   const [mid,radius,w,cx]=section,h=((upright?z:y)-mid)/radius
   const r=upright?w:w*(1+.104*h-.126*h*h)
   if(r>1e-7&&abs(h)<1+.42/r)put(cx,r,h*h,0,0)
  }
  for(const b of common){
   const dy=y-b.y,dz=z-b.z
   const t=(dy*b.u+dz*b.v)*b.inv
   if(abs(t)>1+b.blend/b.width)continue
   const scale=1-b.taper*max(-1,min(1,t)),r=b.width*scale,q=(dz*b.u-dy*b.v)/(b.depth*scale)
   const d=t*t+q*q
   if(d>(1+b.blend/r)**2)continue
   put(b.x+t*b.dx,r,d,b.blend,b.strain)
  }
 }
 return function evaluate(x,y,z,mask){
  if(z!==lastZ||y!==lastY)interval(y,z)
  let d=1,stretch=0
  const u=x-off
  for(let i=0;i<n;i+=6){
   const dx=u-row[i],k=row[i+4]
   const v=(sqrt(dx*dx*row[i+1]+row[i+2])-1)*row[i+3]
   if(mask&&v<d)stretch=row[i+5]
   d=k>0?fuse(d,v,k):v
  }
  for(const b of lateral){
   const dx=u-b.x,dz=z-b.z,t=(dx*b.u+dz*b.v)*b.inv
   if(abs(t)>1+b.blend/b.width)continue
   const scale=1-b.taper*max(-1,min(1,t)),r=b.width*scale
   const q=(dz*b.u-dx*b.v)/(b.depth*scale),h=(y-b.y-b.dx*t)/r
   const v=(sqrt(t*t+q*q+h*h)-1)*r
   if(mask&&v<d)stretch=b.strain
   d=fuse(d,v,b.blend)
  }
  if(mask)mask.strain=stretch
  return max(d,(rig.floor??-Infinity)-y)
 }
}

function relax(g){
 // Alternate a small positive and negative Laplacian step. This removes
 // the stair-step in curved toe webs without collapsing their channels.
 const positions=g.attributes.position.array,idx=g.index.array
 const temp=new Float32Array(positions.length)
 const degree=new Uint16Array(positions.length/3)
 for(const i of idx)degree[i]++
 for(const k of [.52,-.437,.52,-.437,.52,-.437]){
  temp.fill(0)
  for(let j=0;j<idx.length;j+=3){
   for(let i=0;i<3;i++){
    const a=idx[j+i]*3,b=idx[j+(i+1)%3]*3
    temp[a]+=positions[b]
    temp[a+1]+=positions[b+1]
    temp[a+2]+=positions[b+2]
   }
  }
  for(let i=0;i<positions.length;i++){
   positions[i]+=k*(temp[i]/degree[(i/3)|0]-positions[i])
  }
 }
}

function masks(g,rig,body){
 const pos=g.attributes.position,norm=g.attributes.normal,color=g.attributes.color
 const size=rig.step*1.7
 const info={}
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
  body(x,y,z,info)
  // Surface exposure and local convexity in metres, independent of the
  // viewing direction. The same scalar that expands a muscle affects wear.
  const dx=norm.getX(i)*size,dy=norm.getY(i)*size,dz=norm.getZ(i)*size
  const d=body(x+dx,y+dy,z+dz)/size,exposed=ease(d,.14,1.14)
  color.setXYZ(i,.7+.3*exposed,min(1,abs(info.strain)*9),.16+.84*exposed)
 }
}
export function generate(profile,options={}){
 const rig=solve(profile,options),body=field(rig)
 const {surface,sculpt,step=profile.step}=options
 const [low,high]=profile.bounds.map(a=>[...a])
 if(!Number.isFinite(step)||step<=0)throw RangeError('invalid sample pitch')
 // Track the moving endpoints instead of clipping a flexed forearm to the
 // rest-pose bounding box. Preserve the original grid phase for A/B tests.
 for(let i=0;i<rig.muscles.length;i++){
  const m=rig.muscles[i],orig=profile.muscles[i]
  for(let j=0;j<3;j++)for(const key of ['a','b']){
   const pad=max(0,max(m.width-orig.width,m.depth-orig.depth))*1.4
   const diff=m[key][j]-orig[key][j]
   if(abs(diff)+pad<1e-8)continue
   const r=max(m.width,m.depth)+.055*max(m.width,m.depth)+3*step
   low[j]-=step*max(0,Math.ceil((low[j]-(m[key][j]-r))/step))
   high[j]+=step*max(0,Math.ceil((m[key][j]+r-high[j])/step))
  }
 }
 // A long spine can move the terminal ring past every limb attachment.
 for(let i=0;i<rig.sections.length;i++){
  const row=rig.sections[i],ref=profile.sections[i]
  const axial=row[0]-ref[0],radial=row[1]-ref[1]
  const diff=rig.axis==='y'?[rig.offsets?.[i]??0,axial,radial]:[rig.offsets?.[i]??0,radial,axial]
  for(let j=0;j<3;j++){
   if(Math.abs(diff[j])<1e-8)continue
   const n=step*Math.ceil(Math.abs(diff[j])/step)
   if(diff[j]<0)low[j]=min(low[j],profile.bounds[0][j]-n)
   else high[j]=max(high[j],profile.bounds[1][j]+n)
  }
 }
 const counts=low.map((v,i)=>Math.ceil((high[i]-v)/step)+1)
 if(!counts.every(a=>Number.isSafeInteger(a)&&a>=3)||counts.reduce((s,a)=>s*a,1)>18000000)
  throw RangeError('invalid or excessive sample volume')
 const g=shell(low,high,step,body,surface??((x,y,z)=>[5*(x+.61*z),5*(y-.27*z),1,0,1]))
 if(!g.index.count)throw Error('empty envelope')
 if(sculpt)sculpt(g)
 relax(g)
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
 if(!surface)masks(g,{...rig,step},body)
 return {geometry:g,rig}
}
