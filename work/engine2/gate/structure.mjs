import {p} from './build.mjs'
const umber=0x753823,iron=0x39302a,ash=0x482b21,lacquer=0x8a4127,bronze=0xb68948
const stone=0x827e72,slate=0x484c4a
export function architecture(B){
 const {box,quad,beam,rod,pillar,tint,rr}=B
 const W='wood',M='bronze',S='stone',T='tile'
 const posts=[-4.8,-2.15,2.15,4.8]
 for(const x of posts)for(const z of [-1.46,1.46]){
  box(S,stone,x,1.33,z,.92,.17,.92)
  for(const [h,r,s,l] of [[1.41,.45,.41,.105],[1.515,.36,.32,.14],[1.655,.32,.372,.08],[1.735,.38,.34,.10],[1.835,.314,.297,.065]])pillar(S,tint(stone,rr(.72,1.06)),x,h,z,r,s,l,12)
  pillar(W,tint(umber,rr(.86,1.18)),x,1.90,z,.267,.218,3.46,20)
  for(const y of [1.96,2.25,4.56,4.95])pillar('metal',iron,x,y,z,y<3?.273:.237,y<3?.273:.237,.077,20)
  for(let l=0;l<3;l++){
   const y=5.18+l*.232,w=.59+.43*l
   box(W,umber,x,y,z,w,.148,.41)
   box(W,ash,x,y+.109,z,.38,.12,w+.32)
   for(const sign of [-1,1]){
    box(W,lacquer,x+sign*(w*.5-.073),y+.105,z,.18,.107,.315)
    box(W,0x4c564b,x,y+.175,z+sign*(w*.5+.055),.31,.15,.28)
    beam(W,umber,p(x+sign*w*.32,y-.12,z),p(x+sign*w*.56,y+.08,z),.298,.117)
   }
  }
 }
 for(const sign of [-1,1]){
  const z=sign*1.46
  for(const [y,w,h,d,c] of [[4.77,10.6,.226,.23,umber],[5.02,11.22,.23,.385,ash],[5.17,11.11,.085,.445,lacquer],[5.78,11.92,.194,.29,ash]])
   box(W,c,0,y,z,w,h,d)
  for(const x of posts)for(const dx of [-1,1]){
   const r=Math.abs(x)>4&&dx*x>0?.58:.99
   beam(W,umber,p(x,4.01,z),p(x+dx*r,4.86,z),.228,.20)
   beam(W,ash,p(x+dx*.09,4.28,z),p(x+dx*r*.85,4.75,z),.245,.085)
   const q=p(x+dx*r*.6,4.54,z+.121*sign)
   rod(M,bronze,q,q.clone().add(p(0,0,.021*sign)),.05,.059,7)
  }
  for(let x=-5.25;x<5.36;x+=.48){
   box(W,0x45312a,x,5.54,z,.154,.238,.74)
   box(W,0x645039,x,5.65,z+.36*sign,.212,.076,.09)
  }
  // Recessed timber lattice between paired external posts.
  const cx=sign*3.475
  for(let j=0;j<11;j++)box(W,tint(umber,rr(.6,.92)),cx-1+j*.2,2.64,.04,.19,1.95,.176)
  for(const y of [1.77,1.91,3.46,3.61,4.54])box(W,ash,cx,y,.06,2.34,.106,.276)
  for(let j=-6;j<=6;j++){
   const x=cx+j*.169
   box(W,ash,x,4.04,.047,.048,.95,.09)
   if(j<6)for(const d of [-1,1])beam(W,lacquer,p(x,4.02,.105),p(x+.169,4.02+d*.265,.105),.048)
  }
  for(let i=0;i<3;i++)box(W,ash,cx,3.78+i*.26,.094,2.16,.038,.11)
  box(S,stone,cx,1.5,0,2.38,.51,.64)
  // Low return walls with a broken tiled coping.
  for(let j=0;j<7;j++){
   const x=sign*(5.415+j*.72)
   for(let l=0;l<4;l++)
    box(S,tint(stone,rr(.62,1.1)),x,1.33+l*.208,0,.709,.204,.768)
   box(S,tint(0xc5b898,rr(.88,1.09)),x,3.00,0,.722,1.93,.515)
   for(let r=0;r<4;r++)for(const dir of [-1,1]){
    const v=x-.27+r*.18
    rod(T,slate,p(v,4.19,0),p(v,3.89,dir*.547),.098,.102,7)
   }
  }
  box(W,ash,sign*7.53,3.842,0,5.19,.146,.836)
 }
 for(const x of posts){
  for(const y of [4.91,5.64,6.18])box(W,ash,x,y,0,.254,.225,y>6?2.33:4.5)
  for(const s of [-1,1])beam(W,umber,p(x,4.13,s*1.46),p(x,4.88,s*.58),.214,.2)
  box(W,ash,x,6.4,0,.21,1.41,.21)
 }
 box(W,ash,0,7.215,0,10.4,.26,.26)
 // The hipped roof sweeps from a short straight ridge into four lifted corners.
 function roof(u,t,sign,extra=0){
  const lift=Math.pow(Math.abs(u),4)
  return p(u*(4.914+1.61*t),7.54-2.94*t+1.03*t*t+lift*(.18+.732*t*t)+extra,sign*t*(3.06+.44*lift))
 }
 for(const s of [-1,1]){
  for(let k=0;k<75;k++){
   const u=(k-37.5)/37.5,v=u+1/37.5
   for(let l=0;l<8;l++){
    const t=l/8,T1=(l+1)/8,a=roof(u,t,s),b=roof(u,T1,s),c=roof(v,T1,s),d=roof(v,t,s)
    quad(T,tint(slate,rr(.71,1.16)),a,b,c,d)
    rod(T,tint(0x505959,rr(.76,1.1)),a,b,.048,.051,6,l===7)
    if(k%2===1)beam(W,ash,roof(u,t,s,-.125),roof(u,T1,s,-.125),.119,.151)
    if(k%3===0)quad(W,0x492d20,roof(u,t,s,-.045),roof(u,T1,s,-.045),roof(u+.08,T1,s,-.045),roof(u+.08,t,s,-.045))
   }
   const edge=roof(u,1,s),end=edge.clone().add(p(0,-.012,s*.052))
   rod(T,0x5d625d,edge,end,.072,.073,9)
   rod('metal',0x5b4c36,end,end.clone().add(p(0,0,.009*s)),.033,.027,7)
   for(const [y,h,c] of [[-.136,.168,ash],[-.239,.071,umber],[-.304,.076,ash]])
    beam(W,c,roof(u,1,s,y),roof(v,1,s,y),.135,h)
   if(k%2===1)box(W,0x987655,edge.x,edge.y-.221,edge.z+s*.104,.1,.122,.136)
  }
  for(const side of [-1,1]){
   for(let l=0;l<8;l++){
    const a=roof(side,l/8,s),b=roof(side,(l+1)/8,s)
    rod(T,0x414748,a,b,.112,.118,9)
    beam(W,umber,a.clone().add(p(0,-.18,0)),b.clone().add(p(0,-.18,0)),.245,.211)
    const x=side*4.78
    quad(W,ash,p(x,5.81,a.z*.78),p(x,5.81,b.z*.78),p(x,b.y-.07,b.z*.78),p(x,a.y-.07,a.z*.78))
   }
   const end=roof(side,1,s)
   const tip=end.clone().add(p(side*.246,.299,s*.223))
   rod(T,slate,end,tip,.154,.033,8)
   // Suspended bronze wind bells, with an open gap to the metal sail.
   const x=end.x-side*.107,z=end.z-s*.081,y=end.y-.34
   pillar(M,iron,x,y-.23,z,.015,.015,.26,6)
   pillar(M,bronze,x,y-.38,z,.126,.046,.174)
   pillar(M,0x6e522e,x,y-.428,z,.151,.115,.056)
   pillar(M,iron,x,y-.68,z,.012,.015,.28,5)
   beam(M,bronze,p(x,y-.57,z),p(x+.043,y-.79,z),.021,.123)
  }
 }
 for(let i=0;i<28;i++){
  const a=roof((i-14)/14,0,1,.124),b=roof((i-13)/14,0,1,.124)
  beam(T,tint(slate,rr(.9,1.21)),a,b,.317,.398)
  rod(T,0x66716b,a.add(p(0,.204,0)),b.add(p(0,.204,0)),.084,.084,8)
 }
 for(const s of [-1,1]){
  const q=p(s*4.82,7.84,0),j=p(s*5.198,8.282,0),k=p(s*5.072,8.709,0)
  rod(T,slate,q,j,.34,.19,9);rod(T,slate,j,k,.19,.022,8)
  rod(T,0x5e6864,q.clone().add(p(-s*.45,.047,0)),j,.112,.13,8)
 }
 // Carved plaque. Three raised seal-like glyphs for 雲山門.
 box(W,ash,0,5.152,2.13,2.486,.98,.174)
 box(W,0x302b25,0,5.152,2.228,2.281,.809,.069)
 for(const s of [-1,1]){
  box(M,0xa67842,0,5.152+s*.383,2.27,2.31,.027,.033)
  box(M,0xa67842,s*1.136,5.152,2.27,.027,.767,.033)
 }
 const glyphs=[
  ['0050','0161','3133','0103','6163','1222','4252','1323','4353','1454','0565','2516','1656','4556'],
  ['3036','0206','0666','2666','6266'],
  ['0006','0020','2023','0121','0323','4043','4060','4161','4363','6066','6656']
 ]
 glyphs.forEach((strokes,i)=>strokes.forEach(t=>{
  const v=k=>p((1-i)*.671+(+t[k]-3)*.081,5.15+(3-t[k+1])*.086,2.286)
  beam(M,0xe1b46c,v(0),v(2),.036,.038)
 }))
}
