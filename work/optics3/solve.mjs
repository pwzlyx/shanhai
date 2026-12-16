// Multiview surface recovery. No dependency on source meshes or test cameras.
import {reconstruct} from '../optics2/reconstruct.mjs'
import {confirm} from './consensus.mjs'
import {estimate} from './photometric.mjs'
import {pitch} from './protocol.mjs'
const {floor,abs,max,min,sqrt}=Math
const ray=(v,n,i)=>v[0]*n[3*i]+v[1]*n[3*i+1]+v[2]*n[3*i+2]
// At +0.40 m the sample lies in front of the entire fixed reconstruction
// volume. It preserves the silhouette but cannot carve a cell by depth.
const missing=.40
function base(p){
 const {size,span,right,up,eye,mask}=p
 const depth=new Float32Array(mask.length)
 for(let i=0;i<mask.length;i++)depth[i]=mask[i]?missing:-Infinity
 return {size,span,right,up,eye,depth}
}
// Same foreground silhouettes at every sampling rate. Only interpolate
// complete depth cells; across a jump choose the conservative front value.
export function interpolate(p,k){
 const out=base(p),z=out.depth,{anchors:a,size:n}=p
 if(k<=1){
  for(let i=0;i<a.length;i++)if(Number.isFinite(a[i]))z[i]=a[i]
  return out
 }
 const offset=k>>1
 for(let i=0;i<a.length;i++)if(p.mask[i]){
  const x=i%n,y=floor(i/n),l=x-(x-offset+k)%k,t=y-(y-offset+k)%k
  if(l<0||t<0||l+k>=n||t+k>=n)continue
  const j=l+t*n,u=(x-l)/k,v=(y-t)/k
  const A=a[j],B=a[j+k],C=a[j+k*n],D=a[j+k*n+k]
  const h=max(A,B,C,D)
  if(!Number.isFinite(h))continue
  z[i]=h-min(A,B,C,D)>k*4*p.span/n?h:
   (A*(1-u)+B*u)*(1-v)+(C*(1-u)+D*u)*v
 }
 return out
}

export function integrate(p,prior){
 const guide=prior.depth
 const {normal:N,confidence:q}=p.images?estimate(p):{normal:prior.normal,confidence:p.mask}
 const {size:n,span,mask,anchors}=p,L=n*n,dx=span/n
 const array=()=>new Float64Array(L)
 const z=array(),gx=array(),gy=array(),c=array(),h=array(),v=array(),rhs=array(),sum=array()
 const ids=new Int32Array(L)
 let count=0
 for(let i=0;i<L;i++){
  if(!mask[i]||!Number.isFinite(guide[i]))continue
  const nz=ray(p.eye,N,i)
  if(nz<.13||q[i]<.08)continue
  // Coordinates increase to the right and downward; depth points to camera.
  gx[i]=-dx*ray(p.right,N,i)/nz
  gy[i]= dx*ray(p.up,N,i)/nz
  c[i]=nz*sqrt(q[i])
  z[i]=guide[i]
  ids[count++]=i
 }
 function edge(i,j,g,w){
  if(!c[j]||abs(guide[i]-guide[j])>5*dx)return
  const dot=N[i*3]*N[j*3]+N[i*3+1]*N[j*3+1]+N[i*3+2]*N[j*3+2]
  if(dot<.79)return
  // Reduce coupling at folds. A silhouette or missing normal severs the edge.
  const x=min(c[i],c[j])*min(1,(dot-.68)/.28)
  const d=x*.5*(g[i]+g[j])
  sum[i]+=x;sum[j]+=x;rhs[i]-=d;rhs[j]+=d;w[i]=x
 }
 for(let k=0;k<count;k++){
  const i=ids[k]
  if(i%n!==n-1)edge(i,i+1,gx,h)
  if(i<L-n)edge(i,i+n,gy,v)
 }
 // Weighted Poisson system, weak silhouette-hull screening removes the
 // unknown constant on an isolated patch. A one-sided bound prevents
 // integrating a surface in front of the silhouette hull.
 const b=array(),inv=array()
 for(let pass=0;pass<2;pass++){
  for(let k=0;k<count;k++){
   const i=ids[k],a=anchors[i],target=guide[i]
   const w=Number.isFinite(a)?(pass===0?1.2:1.2*min(1,dx/max(1e-8,abs(z[i]-a)))):0
   const prior=.00032
   inv[i]=1/(sum[i]+w+prior)
   b[i]=rhs[i]+prior*target+(w?w*a:0)
  }
  for(let sweep=0;sweep<44;sweep++){
   const first=sweep%2===0?0:count-1,step=sweep%2===0?1:-1
   for(let k=first;k>=0&&k<count;k+=step){
    const i=ids[k]
    let s=b[i]
    if(h[i-1])s+=h[i-1]*z[i-1]
    if(h[i])s+=h[i]*z[i+1]
    if(v[i-n])s+=v[i-n]*z[i-n]
    if(v[i])s+=v[i]*z[i+n]
    z[i]=min(guide[i]+dx,z[i]+1.74*(s*inv[i]-z[i]))
   }
  }
 }
 const out=base(p)
 for(let k=0;k<count;k++){
  const i=ids[k]
  if(c[i]>.30&&sum[i]>.68)out.depth[i]=z[i]
 }
 return out
}
export const silhouette=data=>reconstruct(data.map(base),{mode:'mask',step:pitch})
export function solve(data,opt,guides){
 if(opt.method==='hull')return silhouette(data)
 if(!['integrate','sample'].includes(opt.method))throw Error('unknown reconstruction method')
 const views=data.map((p,i)=>opt.method==='sample'?interpolate(p,opt.stride):integrate(p,guides[i]))
 const checked=opt.method==='integrate'?confirm(views,guides):views
 return reconstruct(checked,{mode:'depth',step:pitch})
}
