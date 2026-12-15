import {p,tau} from './build.mjs'
import {height} from './path.mjs'
const {sin,cos,pow,abs,max}=Math
export function peaks(B){
 const {rr,rng,tint,tri,quad,rod}=B
 function crag(x,y,z,w,h,d,far,base){
  const close=!far&&z>3.8&&w>.48
  const n=far?18:close?17:8,levels=far?12:close?8:4
  const rough=Array.from({length:n},()=>rr(.68,1.21))
  let previous
  const tilt=rr(-.34,.34),phi=rr(0,tau)
  for(let j=0;j<=levels;j++){
   const t=j/levels,ring=[]
   const slice=.113*sin(j*2.41+phi)+.093*cos(j*3.17+phi)
   for(let i=0;i<n;i++){
    const a=tau*i/n
    const r=(1-pow(t,far?3.72:2.6)*.89)*(rough[i]+slice)*rr(.836,1.14)
    const ny=t+(sin(a*3+phi)*.053+rr(-.034,.034))*(1.-pow(t,9))
    ring.push(p(x+w*(cos(a)*r+tilt*t),y+ny*h,z+sin(a)*r*d))
   }
   if(previous)for(let i=0;i<n;i++){
    const k=(i+1)%n
    let c=tint(base,rough[i]*rr(.78,1.07))
    let mat=far?'far':'stone'
    if(t>(far?.59:.58)&&rng()<.56){c=tint(far?0x394542:0x586037,rr(.74,1.16));if(!far)mat='moss'}
    if(far||close){
     const m=ring[i].clone().lerp(previous[k],.5)
     const scale=far?1:.171*w
     m.y+=rr(-.22,.18)*scale
     m.x+=rr(-.15,.17)*scale;m.z+=rr(-.16,.19)*scale
     tri(mat,c,previous[i],previous[k],m);tri(mat,c,m,previous[k],ring[k])
     tri(mat,c,ring[k],ring[i],m);tri(mat,c,m,ring[i],previous[i])
    }else quad(mat,c,previous[i],previous[k],ring[k],ring[i])
   }
   previous=ring
  }
  for(let i=0;i<n;i++)tri(far?'far':'stone',base,previous[i],previous[(i+1)%n],p(x+tilt*w,y+h,z))
 }
 // Receding contour ridges. The centre opens under the sun, while
 // successive spurs slide past one another in the low stone camera.
 for(let band=0;band<4;band++){
  let prev
  for(let i=0;i<=126;i++){
   const x=(i-63)*.7,z=-21-band*10.41+3*sin(x*.132+band*3.02)
   const rise=1.18+band*1.64+max(0,abs(x+4)-5.1)*.32
   const h=rise*(1.06+.31*sin(.324*x+band*2.08)+.176*cos(.91*x-band)+.12*sin(1.77*x+band)+rr(-.061,.061))
   const q=Array.from({length:7},(_,j)=>p(x+rr(-.12,.12),-3+(h+3)*j/6,z+4.92*(1-j/6)+rr(-.24,.26)))
   if(prev)for(let j=0;j<6;j++)quad('far',tint(j>3?0x3b5043:0x4d594e,rr(.75,1.06)),q[j],prev[j],prev[j+1],q[j+1])
   prev=q
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<12;i++){
   const x=s*rr(18,38),z=rr(-54,-30)
   crag(x,-6,z,rr(4,10),rr(16,32),rr(3,8),true,0x59605a)
  }
  for(let i=0;i<13;i++){
   const x=s*rr(10.5,22.2),z=rr(-28,-11)
   crag(x,-2,z,rr(2.5,5.66),rr(6.6,14.34),rr(3.1,5.4),true,0x4b514b)
  }
  for(let j=0;j<155;j++){
   const z=rr(-11,13.3),x=s*rr(z<3.9?6.48:z<7.8?3.586:4.18,13.75)
   const w=.149+pow(rng(),4)*1.577
   crag(x,height(x,z)-w*.252,z,w,w*rr(.47,1.27),w*rr(.6,1.26),false,tint(0x686759,rr(.69,1.086)))
  }
 }
 // A small octagonal reliquary on a separate knoll, seen through the opening.
 const x=-3.48,z=-24.6
 crag(x,-2.5,z,4.24,4.81,3.28,true,0x5c674e)
 for(let i=0;i<5;i++){
  const y=2.15+i*.86,r=1.14-i*.135
  rod('far',0x8c7257,p(x,y,z),p(x,y+.695,z),r*.603,r*.556,8)
  rod('far',0x383630,p(x,y+.605,z),p(x,y+.756,z),r,r*.86,8)
  rod('far',0x47463e,p(x,y+.741,z),p(x,y+1.06,z),r*.935,r*.32,8)
  for(let k=0;k<8;k++){
   const a=k*tau/8
   rod('far',0x32332e,p(x+r*.71*sin(a),y+.668,z+r*.71*cos(a)),p(x+r*1.1*sin(a),y+.83,z+r*1.1*cos(a)),.078,.015,4)
  }
 }
 rod('far',0x4c4133,p(x,6.4,z),p(x,7.47,z),.185,.016,8)
}
