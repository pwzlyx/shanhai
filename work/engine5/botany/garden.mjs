// Coordinates in metres, in the river's fixed world space. Submerged toes
// and upper ledges are intentionally separate beds with different species.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'
const {sin,cos,PI,max,min,floor}=Math
const V=(x,y,z)=>new T.Vector3(x,y,z)
const tau=2*PI
const green=[0x678345,0x667640,0x485e32,0x71813b,0x6c7837,0x748341]
const autumn=[0x936531,0x9c662d,0x92653b,0x6f6335]
const brake=[0x626b2a,0x667331,0x637943,0x616d33,0x657046]
const reed=[0x757039,0x756234,0x66703a,0x847942,0x95804a,0x686e3b]

// Plant-level mesh builder. Vertex colour carries pigment and local occlusion.
// The centre of each folded blade is brighter than the two margins.
export function nursery(salt,stats,footprints){
 let state=(salt+0x8c4521bf)>>>0
 const rnd=(a=0,b=1)=>a+((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*(b-a)
 const pick=a=>a[floor(rnd(0,a.length))]
 const dye=(list,k=1)=>new T.Color(pick(list)).multiplyScalar(k)
 const pos=[],rgb=[],flex=[],veins=[],tiers=[[],[],[]]
 let level=0
 function vert(p,c,k,w,u=0,v=-1){
  const idx=flex.length
  pos.push(p.x,p.y,p.z);rgb.push(c.r*k,c.g*k,c.b*k);flex.push(w)
  veins.push(u*32767,v*32767)
  return idx
 }
 function tri(a,b,c){tiers[level].push(a,b,c)}
 function quad(a,b,c,d){tri(a,b,c);tri(a,c,d)}
 function twig(a,b,width,col,light,wa,wb,side){
  const d=side.clone().multiplyScalar(width)
  const i=vert(a.clone().sub(d),col,.57*light,wa)
  vert(a.clone().add(d),col,.87*light,wa)
  d.multiplyScalar(.70)
  vert(b.clone().add(d),col,light,wb)
  vert(b.clone().sub(d),col,.84*light,wb)
  quad(i,i+1,i+2,i+3)
 }
 // Eight triangles per pinna. Broad leaves need more sections along the
 // curling margin and have UVs for the midrib and fine lateral veins.
 function blade(origin,axis,across,width,bend,col,shade,lo,hi,broad=false){
  const i=vert(origin,col,.53*shade,lo,0,broad?0:-1)
  const d=axis.length(),twist=rnd(-.31,.28),curl=rnd(-.32,.32)
  let prev
  for(const t of (broad?(d<.19?[.16,.36,.57,.8]:[.09,.22,.39,.56,.73,.87]):[.34,.73])){
   const p=origin.clone().addScaledVector(axis,t).addScaledVector(across,curl*t*t*width)
   p.y+=bend*t*(1-t)*d
   const w=width*(broad?sin(PI*t**.83)**.66*(1.09-.29*t):t<.5?1:.61)
   const a=p.clone().addScaledVector(across,-w),b=p.clone().addScaledVector(across,w)
   const roll=twist+(broad?.12*sin(t*11+curl*10):0)
   a.y+=(roll-.31)*w;b.y-=roll*w+.16*w
   const l=shade*(t+.48),motion=lo+(hi-lo)*t
   const v=broad?t:-1
   const j=vert(a,col,.74*l,motion,-1,v)
   vert(p,col,broad?.95*l:1.18*l,motion,0,v);vert(b,col,.87*l,motion,1,v)
   if(prev===undefined){tri(i,j,j+1);tri(i,j+1,j+2)}
   else {quad(prev,j,j+1,prev+1);quad(prev+1,j+1,j+2,prev+2)}
   prev=j
  }
  const tip=vert(origin.clone().add(axis).addScaledVector(across,curl*width),col,shade*1.29,hi,0,broad?1:-1)
  tri(prev,tip,prev+1);tri(prev+1,tip,prev+2)
 }
 function fern(x,y,z,s,az){
  stats.ferns++
  const n=6+floor(rnd(0,3)),lean=rnd(.06,.29)
  const tint=dye(green,rnd(.72,1.1))
  if(!y)footprints.push([x,z,s*.54,.70])
  for(let j=0;j<n;j++){
   level=j<4?0:j<6?1:2
   const a=j*2.4+az+rnd(-.32,.32)
   const dir=V(cos(a),0,sin(a)),side=V(-dir.z,0,dir.x)
   const old=j>3&&rnd()<.43
   const l=s*rnd(.68,1.14),w=l*rnd(.091,.14)
   const reach=l*(j===0?.26:old?.89:rnd(.53,.88))
   const h=l*(old?.34:j===0?.82:rnd(.43,.76))
   const droop=old?.77:j===0?.13:rnd(.22,.76)
   const twist=l*rnd(-.20,.20)
   const col=old?dye(autumn):tint.clone().lerp(dye(brake),rnd(.08,.61))
   const k=rnd(.78,1.27),count=10+floor(rnd(0,4)),root=V(x,y-.046,z)
   const at=t=>{
    const p=root.clone().addScaledVector(dir,reach*t*(.44+.56*t)).addScaledVector(side,twist*t*t)
    p.y+=h*t*(1.74+droop-(.74+droop*1.85)*t)
    p.x+=lean*l*t*t
    return p
   }
   const sway=t=>t*t*l*(old?.37:.73)
   let last=root
   for(let t=1;t<=7;t++){
    const p=at(t/7)
    twig(last,p,l*(.007-.00067*t),col,.22+t*.157,sway((t-1)/7),sway(t/7),side)
    last=p
   }
   const twistLeaf=rnd(-.42,.42)
   for(let i=0;i<count;i++)for(const sign of [-1,1]){
    const t=.177+(.775/count)*(i+(sign>0?.36:0)+rnd(0,.14)),origin=at(t)
    const span=w*(1.06-t)*1.39*min(1,(t-.08)*5.1)*rnd(.83,1.14)
    const axis=side.clone().multiplyScalar(span*sign).addScaledVector(dir,span*(.29+t*.87))
    const rise=(at(t+.04).y-origin.y)/.04
    axis.y=span*(twistLeaf*sign+rise/l*(.55+.41*t)+rnd(-.15,.15))
    const lat=V(-axis.z,0,axis.x).normalize()
    const width=min(span*.25,l/count*rnd(.22,.33))
    blade(origin,axis,lat,width,.24,col,k*(.45+.89*t),sway(t),sway(t)+span*.51)
    stats.pinnae++
   }
  }
 }
 // Flattened taper with a single bend; the same wind field moves the stalk
 // and its seed florets, rather than rotating a billboard toward the camera.
 function sedge(x,y,z,s,az,dry=false,tuft=1){
  stats.sedges++
  const n=floor(rnd(14,25)*tuft),shade=rnd(.64,1.12)
  const base=dye(dry?autumn:reed,shade)
  const plume=rnd()<.31&&s>.31
  if(!y&&tuft>.65)footprints.push([x,z,s*.42,.55])
  for(let j=0;j<n;j++){
   level=j<8?0:j<13?1:2
   const a=az+2.4*j+rnd(-.55,.55),dx=cos(a),dz=sin(a)
   const len=s*rnd(.64,1.27),bend=rnd(.11,.87)
   const width=min(.015,rnd(.012,.026)*len+.002),roll=rnd(-.61,.61)
   const col=base.clone().lerp(dye(rnd()<.19?autumn:reed),rnd(.28,.89))
   const offset=s*rnd(.02,.22)
   const o=V(x+offset*dx,y-.029,z+offset*dz)
   const free=.85*len
   let prev
   for(const t of [0,.39,.77,1]){
    const q=bend*t*t+.12*t
    const p=o.clone().add(V(dx*q*len+.11*len*t*t,len*t*(1.49-bend*.16-(.44+.54*bend)*t),dz*q*len))
    const l=.12+1.38*t
    if(t===1){tri(prev,prev+1,vert(p,col,l,free));break}
    const phi=a+roll*t*1.62
    const d=V(-sin(phi),roll,cos(phi)).multiplyScalar(width*(1-.6*t))
    const k=vert(p.clone().add(d),col,l*1.17,free*t*t)
    vert(p.sub(d),col,l*.66,free*t*t)
    if(prev!==undefined)quad(prev,prev+1,k+1,k)
    prev=k
   }
  }
  if(plume){
   level=1
   const n=floor(rnd(2,6))
   for(let j=0;j<n;j++){
    const phi=az+j*2.4,side=V(-sin(phi),0,cos(phi))
    const h=s*rnd(1.05,1.46),d=V(.14+cos(phi)*.29,0,sin(phi)*.29)
    const P=t=>V(x+d.x*h*t*t,y-.022+h*t,z+d.z*h*t*t)
    const c=dye([0xb2945e,0xc69857,0xba915f,0x9c7847])
    for(let i=0;i<4;i++)twig(P(i/4),P((i+1)/4),.004,c,.44+.2*i,i*i*h/16,(i+1)**2*h/16,side)
    for(let i=0;i<11;i++){
     const t=.77+i*.023,angle=i*2.4+phi,axis=V(.04*cos(angle)+d.x*.078,.082,.042*sin(angle)+d.z*.078).multiplyScalar(h)
     const p=P(t),lat=V(-sin(angle),0,cos(angle)).multiplyScalar(.009*h)
     const m=vert(p,c,.66,h*t*t)
     const q=p.clone().addScaledVector(axis,.43)
     vert(q.clone().add(lat),c,.96,h*t*t);vert(p.add(axis),c,1.71,h*t*t);vert(q.sub(lat),c,1.2,h*t*t)
     quad(m,m+1,m+2,m+3)
     stats.florets++
    }
   }
  }
 }
 function dock(x,y,z,s,a){
  stats.docks++
  if(!y)footprints.push([x,z,s*.58,.57])
  const count=floor(rnd(8,15))
  for(let i=0;i<count;i++){
   level=i<5?0:i<9?1:2
   const phi=a+i*2.4+rnd(-.22,.22),l=rnd(.61,1.17)*s
   const side=V(-sin(phi),0,cos(phi)),root=V(x,y-.016,z)
   const age=i/count,axis=V(cos(phi)*(.45+.42*age),.84-.68*age,sin(phi)*(.45+.42*age)).multiplyScalar(l)
   const color=dye(age>.72?brake:green,rnd(.58,1.16))
   const base=root.clone().addScaledVector(axis,.27)
   twig(root,base,.008,color,.57,0,.11*l,side)
   blade(base,axis.multiplyScalar(.73),side,l*rnd(.061,.122),rnd(.56,1.15),color,.74,.11*l,l*.76,true)
  }
 }
 // Tapered buried roots, from the eroded shelf back to the waterline.
 function root(points,width){
  stats.roots++
  level=0
  const c=dye([0x725939,0x635646,0x6e4b2f,0x666040]),lichen=new T.Color(0x798350)
  let last
  for(let i=0;i<points.length;i++){
   const center=V(...points[i]),next=V(...points[min(i+1,points.length-1)]),prev=V(...points[max(0,i-1)])
   const axis=next.sub(prev).normalize()
   const lat=axis.clone().cross(V(0,1,0)).normalize(),up=lat.clone().cross(axis)
   const r=width*(1-.88*i/(points.length-1))*rnd(.85,1.12)
   const start=flex.length
   for(let j=0;j<7;j++){
    const phi=j/7*tau
    const n=lat.clone().multiplyScalar(cos(phi)).addScaledVector(up,sin(phi))
    const moss=.48*max(0,n.y+.18)*(.65+.35*cos(i*3+j*.73))
    vert(center.clone().addScaledVector(n,r*rnd(.85,1.11)),c.clone().lerp(lichen,moss),rnd(.63,1.26)*(.9+n.y*.24),0)
   }
   if(last!=null)for(let j=0;j<7;j++)quad(last+j,last+(j+1)%7,start+(j+1)%7,start+j)
   last=start
  }
 }
 function patch(x,z,scale,a,count,dry=false){
  const dx=cos(a),dz=sin(a)
  for(let i=0;i<count;i++){
   const u=i===0?0:rnd(-1.84,1.49),v=i===0?0:rnd(-.64,.71)
   const h=scale*(1-.36*Math.abs(u))*rnd(.63,1.29)
   const X=x+(u*dx-v*dz)*scale,Z=z+(u*dz+v*dx)*scale
   if(i&&rnd()<.25)dock(X,0,Z,h*.74,a+i)
   else sedge(X,0,Z,h,a+i,dry,i===0?1:rnd(.48,.87))
  }
 }
 function bake(){
  const g=allocate(T.BufferGeometry)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('e5Flex',new T.Float32BufferAttribute(flex,1))
  g.setAttribute('e5Veins',new T.Int16BufferAttribute(veins,2,true))
  g.setIndex(tiers.flat())
  g.computeVertexNormals();g.computeBoundingSphere()
  g.boundingSphere.radius+=.15
  const cuts=[g.index.count,tiers[0].length+tiers[1].length,tiers[0].length]
  return {g,cuts}
 }
 return {fern,sedge,dock,patch,root,bake}
}
