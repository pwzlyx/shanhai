import {p,tau} from './build.mjs'
const {sin,cos,abs,min,max,pow}=Math
export function height(x,z){
 const slope=max(0,min(1,(8-z)/4.4))
 const side=max(0,abs(x)-4.9)
 return -.106+slope*1.206+side*(.118+.071*sin(z*.64+x*.66)+.043*cos(x*1.34+z*2.03))+.031*sin(x*.7)*cos(z*.91)
}
export function path(B){
 const {tri,quad,face,rod,box,pillar,beam,rr,rng,tint}=B
 const stone=0x827f73,dark=0x575349,green=0x5c672d,W='wood',M='moss',S='stone'
 const ground=(x,z)=>p(x,height(x,z),z)
 for(let z=-23;z<19;z++)for(let x=-23;x<23;x++){
  const a=ground(x,z),b=ground(x,z+1),c=ground(x+1,z+1),d=ground(x+1,z)
  quad('ground',tint(0x564e36,rr(.85,1.08)),a,b,c,d,[x,z,x,z+1,x+1,z+1,x+1,z])
 }
 function slab(x,y,z,w,h,d,color=stone){
  const e=min(w*.166,d*.166,rr(.038,.081)),bevel=min(e*.55,h*.24)
  const a=w*.5,b=d*.5
  const notch=rr(-.53,.5)*a
  const wear=rr(.0,.042)
  const contour=[[-a+e,b],[notch-.12*a,b-rr(.0,.012)],[notch,b-wear],[notch+.14*a,b],[a-e,b],[a,b-e],[a,-b+e],[a-e,-b],[-a+e,-b],[-a,-b+e],[-a,b-e]]
  const loop=(yy,inset)=>contour.map(([u,v])=>p(x+u*(1-inset/a),yy,z+v*(1-inset/b)))
  const lo=loop(y-h,0),mid=loop(y-bevel,0),top=loop(y,bevel*.73)
  const c=tint(color,rr(.74,1.1))
  for(let k=1;k<=3;k++){top[k].y-=rr(.0,.013);mid[k].y-=rr(.012,.056)}
  for(let k=0;k<top.length;k++){
   const i=(k+1)%top.length
   quad(S,tint(c,rr(.71,.94)),lo[k],lo[i],mid[i],mid[k])
   quad(S,tint(c,rr(.95,1.22)),mid[k],mid[i],top[i],top[k])
  }
  const center=p(x,y,z)
  for(let k=0;k<top.length;k++){
   const row=[center,top[k],top[(k+1)%top.length]]
   face(S,c,row,row.flatMap(v=>[v.x,v.z]))
  }
 }
 function pool(x,y,z,w,d){
  const samples=34,ring=[],center=p(x,y,z)
  const phase=rr(0,tau)
  for(let i=0;i<samples;i++){
   const a=i*tau/samples,r=.775+.114*sin(3*a+phase)+.064*sin(7*a)+rr(-.092,.078)
   ring.push(p(x+cos(a)*r*w,y,z+sin(a)*r*d))
  }
  for(let i=0;i<samples;i++){
   const row=[center,ring[i],ring[(i+1)%samples]]
   face(y>.01?'wet':'water',0x3c4b47,row,row.flatMap(v=>[v.x,v.z]))
  }
 }
 function row(z,y,d,span,n,h=.245,puddles=.11){
  const widths=Array.from({length:n},()=>rr(.69,1.33)),scale=2*span/widths.reduce((a,b)=>a+b,0)
  let x=-span
  for(const s of widths){
   const w=s*scale,m=x+w/2
   const base=y+rr(-.004,.003)
   slab(m,base,z,w-.014,h,d-.012,rng()<.28?0x78796f:stone)
   if(rng()<puddles)pool(m,y===0?.009:y+.004,z,w*.467,d*.421)
   x+=w
  }
 }
 for(let j=0;j<19;j++)row(8.36+.72*j,0,.72,4.26,7,.255,.22)
 for(let j=0;j<8;j++)row(8-(j+.5)*.55,1.25*(j+1)/8,.55,2.58,j%2?4:5,.48,.11)
 for(let j=0;j<17;j++)row(3.2-.8*j,1.25,.8,j<10?6.24:3.3,j<10?9:5,.39,.085)
 for(const [x,z,w,d] of [[-.48,9.78,2.06,.524],[1.28,10.31,1.38,.371],[-2.27,9.17,.84,.282],[2.16,8.5,.71,.197],[.56,11.68,2.1,.36]])pool(x,.009,z,w,d)
 function lantern(x,y,z){
  slab(x,y+.19,z,.82,.19,.82)
  const levels=[[.19,.42,.32,.158],[.348,.32,.238,.14],[.488,.23,.174,.055],[.543,.169,.126,.62],[1.163,.128,.235,.097],[1.26,.24,.411,.137],[1.397,.41,.36,.082],[1.95,.52,.478,.083],[2.033,.48,.39,.041],[2.074,.39,.14,.252],[2.326,.151,.175,.077],[2.403,.15,.067,.117],[2.52,.065,.019,.134]]
  for(const [base,r,s,h] of levels)pillar(S,tint(dark,rr(.79,1.15)),x,y+base,z,r,s,h,8)
  box('wick',0xffcc71,x,y+1.72,z,.342,.429,.342)
  for(const s of [-1,1])for(const t of [-1,1]){
   box(S,stone,x+s*.192,y+1.72,z+t*.192,.079,.495,.079)
   box(W,0x392b24,x+s*.065,y+1.72,z+t*.198,.025,.487,.025)
   box(W,0x392b24,x+s*.198,y+1.72,z+t*.065,.025,.487,.025)
   box(S,dark,x,y+1.72+.115*s,z+t*.198,.434,.039,.035)
   box(S,dark,x+t*.198,y+1.72+.115*s,z,.035,.039,.434)
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
   slab(s*(2.6+(i+.5)*.732),.244+.339*j,3.14,.723,.333,.855,dark)
  for(let j=0;j<8;j++){
   const z=8-(j+.5)*.55,y=(j+1)*1.25/8
   slab(s*2.871,y+.145,z,.611,.53,.543,dark)
   if(j%2===0){
    const a=p(s*2.871,y+.185,z+.275),b=p(s*2.871,y+.498,z-.83)
    beam(S,tint(stone,rr(.8,1.04)),a,b,.581,.181)
    beam(M,green,a.clone().add(p(s*.225,.098,0)),b.clone().add(p(s*.236,.102,0)),.061,.026)
   }
  }
  if(s===-1)lantern(3.18*s,.02,8.28)
  else {
   slab(3.008,.241,8.264,.802,.269,.88,dark)
   slab(3.008,.382,8.264,.661,.145,.701,stone)
   pillar(S,dark,3.008,.382,8.264,.318,.225,.201,8)
   pillar(S,dark,3.008,.581,8.264,.2,.31,.156,8)
   pillar(S,dark,3.008,.737,8.264,.376,.354,.092,8)
   box('wick',0xffbf65,3.008,1.024,8.264,.336,.401,.34)
   for(const a of [-1,1])for(const b of [-1,1]){
    pillar(S,stone,3.008+a*.198,.822,8.264+b*.198,.055,.045,.402,6)
    box(W,0x52382b,3.008+a*.067,1.024,8.264+b*.19,.032,.406,.032)
    box(W,0x52382b,3.008+b*.19,1.024,8.264+a*.067,.032,.406,.032)
   }
   pillar(S,dark,3.008,1.222,8.264,.491,.467,.076,8)
   pillar(S,dark,3.008,1.298,8.264,.467,.162,.179,8)
   pillar(S,stone,3.008,1.477,8.264,.138,.084,.087,8)
   pillar(S,dark,3.008,1.564,8.264,.111,.017,.117,8)
  }
  for(const z of [3.66,5.14,6.61]){
   const y=(8-z)/4.4*1.25+.331
   slab(s*2.85,y+.586,z,.47,.783,.47)
   slab(s*2.85,y+.702,z,.534,.119,.534)
   pillar(S,dark,s*2.85,y+.703,z,.247,.128,.195,8)
   pillar(S,stone,s*2.85,y+.898,z,.139,.025,.128,8)
  }
  for(const h of [.52,.212])beam(S,stone,p(s*2.85,1.58+h,3.64),p(s*2.85,.238+h,8.32),.163,.14)
 }
 // Wind-blown leaves follow the seams, with a few loose leaves caught in water.
 for(let i=0;i<632;i++){
  const z=rr(-2,13.45),span=z<3.6?5.9:z<8?2.5:4
  const x=(rng()<.5?-1:1)*span*(1-pow(rng(),2.45))
  const y=(z<3.6?1.25:z<8?Math.ceil((8-z)/.55)*1.25/8:0)+rr(.012,.02)
  const a=rr(0,tau),d=rr(.055,.144),c=tint(rng()<.6?0xbd622b:0xcc9238,rr(.55,1.09))
  const m=p(x,y,z),u=p(d*cos(a),0,d*sin(a)),v=p(-u.z*.32,.007,u.x*.32),end=m.clone().add(u)
  for(const s of [-1,1])tri('leaf',c,m,end,m.clone().addScaledVector(u,.55).addScaledVector(v,s))
 }
 // Moss discolours exposed joints. Ragged, shallow patches never form ribbons.
 for(let i=0;i<480;i++){
  const j=Math.floor(rr(0,8)),z=8-j*.55-rr(.397,.53),x=(rng()<.5?-1:1)*rr(1.68,2.618)
  const y=(j+1)*1.25/8+.004
  const c=tint(green,rr(.59,1.25))
  for(let k=0;k<4;k++){
   const a=p(x+rr(-.08,.08),y,z+rr(-.05,.05))
   tri(M,c,a,a.clone().add(p(.054,rr(.0,.034),.044)),a.clone().add(p(.138,0,-.01)))
  }
 }
}
