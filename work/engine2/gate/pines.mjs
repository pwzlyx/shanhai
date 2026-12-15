// 林线和古松。Tree positions share a deterministic stream independent of masonry.
import {p,tau} from './build.mjs'

export function grove(B,ground){
 const {tint,rod,tri,quad}=B
 let seed=0x7cc926d7
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const r=(a,b)=>a+(b-a)*rnd(),{sin,cos,sqrt}=Math
 // Place roots on the actual two triangles of each ground metre.
 function height(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j
  return ground(i,j)*(1-Math.max(u,v))+ground(i+1,j+1)*Math.min(u,v)
    +(u<v?ground(i,j+1):ground(i+1,j))*Math.abs(u-v)
 }
 const move=(o,a,d,up)=>p(o.x+d*cos(a),o.y+up,o.z+d*sin(a))
 const limb=(a,b,w,s=0,n=4)=>rod('wood',tint(0x49332a,r(.63,1.23)),a,b,w,s,n,false)
 const pine=[0x263f37,0x31483a,0x41583f,0x5b7044]
 const maple=[0x762c1a,0xa53d15,0xbf461a,0xca601e,0xe58729]
 const shrub=[0x415b26,0x505f2a,0x667733,0x899141]
 // Foliage grows in fans along small radiating lateral shoots. Every fan
 // has a common tip direction and a darker underside, not a solid shell.
 function spray(o,a,size,count,palette,near=false){
  const broad=palette===maple,low=palette===shrub
  const w=size*(broad?.68:low?.56:.89)
  const tone=r(.8,1.2)
  const nearBush=low&&o.z>1.65&&Math.abs(o.x)<8.3
  const rear=!broad&&!low&&o.z< -8.5&&Math.abs(o.x)<6
  // Grow blades from nodes on actual narrow twigs. Their size varies
  // across the fan, without advancing the seed of the remaining trees.
  const shoots=(nearBush||rear)?Array.from({length:7},(_,j)=>{
   const angle=a+.82*(j-3),v=sin(3.28*o.x+.92*o.z+j*2.397)
   const end=move(o,angle,w*(.78+.12*v),w*((nearBush?.18:-.07)+.27*v))
   const lateral=move(o,angle+1.57,w*(nearBush?.013:.009),.006)
   tri('wood',nearBush?0x5b472a:0x493629,o,lateral,end)
   return end
  }):null
  for(let i=0;i<count;i++){
   const s=i%7,angle=a+.82*(s-3),reach=r(.06,.81)*w
   const rise=(broad?.57:low?.35:.31)*w*(r(-.6,.75)-.4*reach/w)
   const center=shoots?o.clone().lerp(shoots[s],nearBush?(.13+.846*(Math.floor(i/7)+.26*reach/w)/Math.ceil(count/7)):reach/w):move(o,angle,reach,rise)
   const t=angle+r(-1.23,1.23),d=w*r(.23,.61),side=d*r(.14,broad?.55:.41)
   const tip=move(center,t,d,r(-.22,.22)*w)
   const v=move(center,t+1.57,side,r(-.09,.09)*w)
   const u=move(center,t-1.57,side*.71,r(-.05,.06)*w)
   const lum=Math.min(.995,Math.max(0,.47+rise/w+r(-.37,.38)))
   const toneLeaf=tint(palette[Math.floor(lum*palette.length)],tone*r(.68,1.38))
   if(nearBush){
    const f=.64+reach/w*.42,bearing=angle+((i&1)?1:-1)*(.71+.38*sin(i*4))+.28*(t-angle)
    const len=(.172+.188*d)*f,half=len*(.22+.073*sin(2*i+o.y))
    const point=move(center,bearing,len,.42*(tip.y-center.y)-.094*len)
    const middle=center.clone().lerp(point,.44)
    middle.y+=len*.189
    for(const sign of [-1,1]){
     const edge=move(middle,bearing+sign*1.57,half,-len*(.091+.078*sign*sin(i)))
     const pigment=tint(toneLeaf,1+sign*.11)
     tri('leaf',pigment,center,edge,middle)
     tri('leaf',pigment,middle,edge,point)
    }
    if(i%2===0){
     const t2=2*angle-bearing-.13
     const opposite=move(center,t2,len*.83,.11*len)
     const arch=move(center,t2,len*.35,.27*len)
     quad('leaf',tint(toneLeaf,.86),center,move(arch,t2+1.57,half*.9,0),
      opposite,move(arch,t2-1.57,half*.75,-len*.14))
    }
   }else if(broad){
    // Six triangles form the three lobes and two deep sinuses of a
    // single leaf. A displaced tip gives the central vein a slight fold.
    if(i%2)continue
    const stem=tip.clone().sub(center).multiplyScalar(.78)
    const across=p(-sin(t),.63*sin(i*1.41),cos(t)).multiplyScalar(stem.length())
    const lobe=(x,y)=>center.clone().addScaledVector(stem,x).addScaledVector(across,y)
    const peak=lobe(1,0);peak.y-=d*.11
    for(const sign of [-1,1]){
     const l=lobe(.12,.28*sign),corner=lobe(.46,.68*sign),notch=lobe(.39,.17*sign)
     tri('leaf',toneLeaf,center,l,corner)
     tri('leaf',toneLeaf,center,corner,notch)
     tri('leaf',toneLeaf,center,notch,peak)
    }
   }else if(near){
    // Paired lance-shaped strips point outwards from each pine shoot.
    const needle=move(center,t+1.57,.125*d,d*.037)
    const shadow=move(center,t-1.57,.087*d,-.022*d)
    tri('leaf',toneLeaf,needle,shadow,tip)
    const flank=move(tip,t+(i%2?1.82:-1.82),.4*d,.13*d)
    tri('leaf',toneLeaf,needle,center,flank)
   }else if(low||rear||i%4!==2)tri('leaf',toneLeaf,u,v,tip)
  }
 }
 function spine(nodes,rad,detail){
  const n=detail?13:6,br=0x493932
  const fall=Array.from({length:n},()=>r(.81,1.18)),stain=fall.map(()=>tint(br,r(.65,1.34)))
  let last,along=0
  for(let i=0;i<nodes.length;i++){
   const t=i/(nodes.length-1),o=nodes[i],R=rad*((1-t)*.96+.04)*(i?1:1.53)
   const next=fall.map((v,k)=>move(o,tau*k/n+.12*t,R*v*r(.90,1.08),0))
   if(i){
    const len=nodes[i-1].distanceTo(o)
    for(let k=0;k<n;k++){
     const j=(k+1)%n,m=along+len,q=rad*tau/n
     quad('wood',stain[k],last[k],next[k],next[j],last[j],[along,q*k,m,q*k,m,q*(k+1),along,q*(k+1)])
    }
    along+=len
   }
   last=next
  }
 }
 function rooted(x,z,h,hero=0){
  const base=p(x,height(x,z)-.17,z),old=hero===1,broad=hero===2
  const n=hero?12:7,rad=h*(old?.062:broad?.038:r(.016,.028))
  const nodes=[base],wind=r(0,tau)
  if(hero)for(let i=0;i<9;i++){
   const a=i*tau/9+r(-.21,.21),foot=move(base,a,r(.62,1.32),0),end=move(foot,a+r(-.6,.6),r(.37,1.12),0)
   foot.y=height(foot.x,foot.z)+.06;end.y=height(end.x,end.z)-.04
   limb(move(base,a,.18,.43),foot,rad*.67,rad*.21,7);limb(foot,end,rad*.21,.012,5)
  }
  for(let i=1;i<=n;i++){
   const t=i/n
   let dx=cos(wind)*h*.11*t+.16*sin(t*8),dz=sin(wind)*h*.08*t
   if(old){dx=t*1.47-.43*sin(6*t)+.36*sin(13*t);dz=.42*sin(7*t)}
   if(broad){dx=.29*sin(9*t)+.36*t;dz=-.31*t}
   nodes.push(p(x+dx+r(-.11,.11),base.y+h*t,z+dz+r(-.11,.11)))
  }
  spine(nodes,rad,hero)
  const limbs=hero?19:9,phase=r(0,tau)
  for(let k=0;k<limbs;k++){
   const t=k/limbs
   const level=Math.floor(n*((broad?.31:.43)+(broad?.65:.55)*t))
   const start=nodes[level]
   const a=old&&k===1?.16:phase+k*2.39996+r(-.32,.32)
   const len=old&&k===1?3.38:h*(broad?.39:old?.38:.218)*r(.73,1.22)*(1-.41*t)
   const reach=broad?1.13:old?.13:.21
   const knee=move(start,a-.21,len*.39,len*(reach*.25+r(-.17,.08)))
   const tip=move(knee,a+.15,len*.54,len*(reach*.61+r(-.12,.14)))
   const w=rad*(.18+.17*(1-t))
   limb(start,knee,w,.52*w,hero?7:4)
   limb(knee,tip,w*.56,.016,hero?6:4)
   const sprays=hero?6:3
   for(let j=0;j<sprays;j++){
    const v=j/(sprays-1),pos=knee.clone().lerp(tip,v)
    const t2=a+(j%2?-1:1)*r(.61,1.68)*(1-.55*v)
    const size=hero?r(.65,.97):r(.74,1.12)
    const end=move(pos,t2,size*r(.47,1.23),size*r(.24,.81))
    limb(pos,end,w*.31,.006,3)
    spray(end,t2,size,hero?92:43,broad?maple:pine,old)
   }
  }
  spray(nodes[n],wind,hero?1.05:.89,hero?168:65,broad?maple:pine,old)
 }
 rooted(-7.6,5.8,8.25,1)
 rooted(7.9,3,7.23,2)
 for(const side of [-1,1]){
  for(let i=0;i<13;i++){
   const z=-17.5+i*1.78+r(-.64,.64),x=side*r(z< -9?7.6:10.15,18.9)
   rooted(x,z,r(5.8,12.1))
  }
  for(let j=0;j<32;j++){
   const x=side*r(4.2,14.9),z=r(-12,10)
   if(Math.abs(z)<1.8&&Math.abs(x)<9.1)continue
   const root=p(x,height(x,z)-.065,z),scale=r(.36,.91)
   for(let k=0;k<4;k++){
    const a=k*2.4
    const tip=move(root,a,r(.17,.53)*scale,r(.26,.8)*scale)
    limb(root,tip,.018,.003,3)
    spray(tip,a,scale,26,shrub)
   }
  }
 }
 // Rain-heavy fronds form low irregular clumps at the path margins.
 // Paired leaflets taper towards the tip of each arching rachis.
 function fern(x,z,scale){
  const root=p(x,height(x,z)-.062,z)
  const dry=rnd()<.18
  for(let i=0;i<7;i++){
   const a=i*2.4+r(-.4,.4),reach=r(.35,.92)*scale,lift=r(.44,.91)*scale
   const c=tint(dry?0x997536:rnd()<.58?0x536a25:0x78852f,r(.6,1.25))
   let last=root
   for(let j=1;j<=8;j++){
    const t=j/8,point=move(root,a,reach*t*t,lift*(2.8*t-2.13*t*t))
    const left=move(point,a-1.57,.008*scale,.002)
    quad('leaf',c,last,move(last,a-1.57,.008*scale,.002),left,point)
    if(j>=2)for(const side of [-1,1]){
     const w=scale*(.053+.165*sin(t*2.86))
     const mid=last.clone().lerp(point,r(.03,.29))
     const tip=move(mid,a+side*r(.62,1.13),w,r(-.07,.04)*scale)
     const pigment=tint(c,r(.78,1.18))
     const arc=mid.clone().lerp(tip,.51)
     arc.y+=w*.124
     const rim=arc.clone().addScaledVector(point.clone().sub(mid),.38)
     quad('leaf',pigment,mid,arc,rim,mid.clone().lerp(point,.48))
     tri('leaf',pigment,arc,tip,rim)
    }
    last=point
   }
  }
 }
 for(const side of [-1,1]){
  for(let i=0;i<20;i++){
   const z=r(3.78,9.46),x=side*r(z>7.7?4.64:3.66,7.55)
   fern(x,z,r(.54,1.23))
  }
  for(let i=0;i<10;i++){
   const z=r(4.21,7.92),x=side*r(3.82,6.45)
   const root=p(x,height(x,z)-.027,z),s=r(.56,1.03)
   for(let j=0;j<4;j++){
    const tip=move(root,j*2.4,s*r(.1,.54),s*r(.37,.92))
    limb(root,tip,.019,.005,3);spray(tip,j*2.4,s,42,shrub)
   }
  }
 }
 // Stagger short and tall pines along the far bend of the path. The
 // narrow gap between their crowns frames the distant tower.
 rooted(-4.36,-10.72,4.81)
 rooted(1.14,-13.31,6.95)
 rooted(-5.41,-16.7,8.39)
 rooted(.37,-17.95,4.39)
 for(const [x,z,s] of [[-3.59,-8.11,1.04],[-3.41,-8.87,.62],[-3.94,-9.75,1.32],
    [-2.91,-10.62,.74],[.91,-10.59,.87],[1.54,-11.27,1.07],[.58,-11.41,.61]]){
  fern(x,z,s)
  const root=p(x,height(x,z)-.092,z)
  for(let j=0;j<4;j++){
   const tip=move(root,j*2.34,s*r(.15,.53),s*r(.38,1.13))
   limb(root,tip,.025,.007,3);spray(tip,j*2.34,s,32,shrub)
  }
 }
 rooted(-4.79,-14.2,5.95)
 rooted(-5.94,-18.66,6.63)
}
