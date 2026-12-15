import {p,tau} from './build.mjs'
import {height} from './path.mjs'
// Fresh shoots, stained mortar and small bronze hardware break up repeats.
export function weather(B){
 const {rr,tri,quad,tint,beam,rod,box,pillar,rng}=B
 for(const side of [-1,1]){
  // Masonry joints collect irregular mats of moss and sprouting grass.
  for(let i=0;i<192;i++){
   const step=Math.floor(rr(0,8)),x=side*rr(2.208,2.629),z=7.522-step*.55+rr(-.066,.384)
   const h=(1+step)*1.25/8
   for(let j=0;j<5;j++){
    const l=rr(.041,.186),w=rr(.004,.018)
    const d=rr(-.079,.079),col=tint(rng()<.2?0xb38f3c:0x73823c,rr(.56,1.11))
    const a=p(x+d,h-.011,z+d),b=p(a.x+w,h-.01,a.z-w)
    const mid=a.clone().add(p(d*.63,.73*l,d*.56)),end=a.clone().add(p(d*1.72,l,d*1.84))
    quad('leaf',col,a,b,mid.clone().add(p(w*.62,0,-w*.62)),mid)
    tri('leaf',col,mid,mid.clone().add(p(w*.62,0,-w*.62)),end)
   }
  }
  // Creeping ivy stays against the outer plaster and the coping.
  for(let i=0;i<23;i++){
   const x=side*rr(5.25,9.288),len=7+Math.floor(16*rng()**2)
   let anchor=p(x,3.954,rr(.28,.34))
   for(let k=0;k<len;k++){
    const b=anchor.clone().add(p(rr(-.082,.072),rr(-.124,-.052),rr(-.016,.021)))
    b.z=Math.max(.269,b.z)
    beam('wood',0x53472b,anchor,b,.014)
    for(let q=0;q<2;q++){
     const dx=rr(-.161,.171),end=b.clone().add(p(dx,rr(-.126,-.043),rr(.006,.069)))
     const u=b.clone().lerp(end,.37),w=rr(.022,.049)
     const color=tint(rng()<.24?0xa57129:0x5b6828,rr(.36,1.14))
     quad('leaf',color,b,u.clone().add(p(w,-w,.01)),end,u.clone().add(p(-w,w,.02)))
    }
    anchor=b
   }
  }
  // A narrow inlaid band and lotus studs on the two closed timber bays.
  const x=side*3.474
  for(const y of [2.034,2.87,3.34]){
   box('metal',0x563a2c,x,y,.145,2.077,.063,.032)
   for(let k=-4;k<=4;k++)rod('bronze',0xd1a161,p(x+.21*k,y,.16),p(x+.21*k,y,.194),.039,.022,8)
  }
  for(const u of [2.15,4.8]){
   const x=side*u
   for(const y of [1.907,2.069,2.244,4.64])
    pillar('bronze',0x966338,x,y,1.46,y>4?.248:.274,y>4?.248:.274,.015,18)
   for(let k=-5;k<=5;k++){
    const v=k*.245,dx=.266*Math.sin(v),dz=.266*Math.cos(v)
    rod('bronze',0x996434,p(x+dx,2.284,1.46+dz),p(x+dx*1.04,2.284,1.46+dz*1.04),.022,.016,6)
   }
  }
  // Fallen chips in the soil along the front threshold.
  for(let k=0;k<162;k++){
   const x=side*rr(4.19,7.477),z=rr(7.64,11.82)
   const w=.023+.19*rng()**2,a=height(x,z)-w*.16
   const c=tint(0x7b725f,rr(.42,1.19))
   const v=rr(.1,.54)*w
   const peak=p(x+rr(-w*.33,w*.33),a+v+w*.27,z)
   for(let l=0;l<6;l++){
    const ring=i=>p(x+w*Math.cos(i*tau/6),a,z+w*.634*Math.sin(i*tau/6))
    tri('stone',c,ring(l),ring(l+1),peak)
   }
  }
 }
}
