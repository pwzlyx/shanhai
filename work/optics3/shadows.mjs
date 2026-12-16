// Optional capture stress test only. Each extra light-space depth buffer
// is discarded after producing the corresponding shadowed 8-bit exposure.
import {observe} from '../optics2/observations.mjs'
const dot=(v,x,y,z)=>v[0]*x+v[1]*y+v[2]*z
export function occlude(mesh,packet,sensor){
 const {size,span,eye:E,right:R,up:U,mask,lights,images}=packet
 const P=512
 return lights.map((l,j)=>{
  const a=Math.atan2(l[0],l[2])*180/Math.PI,b=Math.asin(l[1])*180/Math.PI
  const sh=observe(mesh,a,b,P,span)
  const out=images[j].slice()
  for(let i=0;i<out.length;i++)if(mask[i]&&out[i]>4){
   const u=((i%size+.5)/size-.5)*span,w=(.5-(Math.floor(i/size)+.5)/size)*span,d=sensor[i]
   const x=u*R[0]+w*U[0]+d*E[0],y=u*R[1]+w*U[1]+d*E[1],z=u*R[2]+w*U[2]+d*E[2]
   const col=Math.floor(P*(.5+dot(sh.right,x,y,z)/span))
   const row=Math.floor(P*(.5-dot(sh.up,x,y,z)/span))
   if(sh.depth[row*P+col]-dot(l,x,y,z)>2*span/P)out[i]=0
  }
  return out
 })
}
