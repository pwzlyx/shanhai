import * as T from 'three'
import {zhengProfile} from './zheng-actions.js'
import {makeZhengSurfaces} from './zheng-surfaces.js'
import {makeQuadruped} from './quadruped.js'
const {sin,cos,PI,sqrt,abs,max,min,exp,floor}=Math,tau=PI*2
const mix=(a,b,s)=>a+(b-a)*s,clip=x=>max(0,min(1,x)),smooth=x=>clip(x)**2*(3-2*clip(x))
const V=(x,y,z)=>new T.Vector3(x,y,z),cache=new Map()
const ink=0x211c18,edge=0x100e0e,black=0x171312,seam=0x392a20,earth=0x60412b,bronze=0x976238,red=0xbc7038,pale=0xd89c58,cream=0xe3cfa9,ivory=0xf3e4c8,white=0xfaf0d9,lip=0x3d2421
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
let rand=rng(9814)
function rgb(n){if(n?.isColor)return n; if(!cache.has(n))cache.set(n,new T.Color(n));return cache.get(n)}
function tint(n,r){return rgb(n).clone().multiplyScalar(r)}
function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function mesh(p,g,m){const a=new T.Mesh(g,m);a.castShadow=a.receiveShadow=true;p.add(a);return a}
class Brush{
 constructor(parent,material){this.p=parent;this.m=material;this.P=[];this.C=[];this.I=[];this.U=[];this.layers=[];this.groom=[];this.seams=[]}
 vertex(v,c,s,t){const i=this.P.length/3;this.P.push(v.x,v.y,v.z);c=rgb(c);this.C.push(c.r,c.g,c.b);this.U.push(s,t);this.layers.push(-1);return i}
 // Broad curved locks split into groomed, softly cupped tips. Give separate
 // locks a different patch of the directional field, keeping the roots dark.
 tuft(p,d,n,w,c,l=4){
  const a=V().crossVectors(d,n).normalize(),h=d.length(),out=n.clone().normalize()
  const fine=this.p.name==='独角'||this.p.name==='豹躯'
  const dir=d.clone().multiplyScalar(fine?(h>.26?.54:.58):.65)
  dir.addScaledVector(out,-.39*max(0,dir.dot(out)))
  const normal=out.addScaledVector(dir,-.57*dir.dot(out)/(dir.lengthSq()+.00001)).normalize()
  const seed=rand(),rise=rand()
  for(let j=0;j<l;j++){
   const offset=rand()-.5,r=w*(fine?.109:.167)+w*rand()*(fine?.228:.293),x=seed+offset*.065,y=rise+.019*j
   const tone=.91+.17*rand()
   let v=p.clone().addScaledVector(a,offset*w).addScaledVector(out,-.014*rand())
   const root=this.vertex(v.clone().addScaledVector(a,r),tint(c,tone*.784),x,y)
   this.vertex(v.clone().addScaledVector(a,-r),tint(c,tone*.784),x+r*1.38,y)
   v.addScaledVector(dir,.47).addScaledVector(a,.28*offset*w).addScaledVector(out,h*(.031+rand()*.048))
   this.vertex(v.clone().addScaledVector(a,r*.62),tint(c,tone*.9),x+r*.1,y+h*.21)
   this.vertex(v.clone().addScaledVector(a,-r*.62),tint(c,tone*.9),x+r*1.28,y+h*.21)
   v.addScaledVector(dir,.24+.45*rand()).addScaledVector(a,offset*w*.71).addScaledVector(out,(rand()-.69)*h*.096)
   this.vertex(v,tint(c,tone*1.031),x+r*.69,y+h*.48)
   this.I.push(root,root+2,root+1,root+2,root+3,root+1,root+2,root+4,root+3)
   for(let i=0;i<5;i++){
    const t=i===4?0:i%2?-.21:.21
    this.layers[root+i]=i<2?0:i<4?.48:1
    this.groom.push(root+i,normal.x+a.x*t,normal.y+a.y*t,normal.z+a.z*t)
   }
  }
 }
 tube(rows,palette,n=14,axis=[1,0,0],settings={}){
  const m=rows.length-1, count=m*(settings.sub||1)
  let u=V(...axis),prev
  const pts=rows.map(r=>V(...r))
  const normals=pts.map((p,i)=>pts[min(m,i+1)].clone().sub(pts[max(0,i-1)]).normalize())
  const mid=rows.map(r=>[r[0],r[1],r[2],r[3],r[4]??r[3]])
  const cw=settings.tile||(this.m.name==='mane'?.61:1),vh=settings.vh||(this.m.name==='mane'?.56:1)
  let start=this.P.length/3;this.surface={start,n,count}
  for(let i=0;i<=count;i++){
   const s=i/count, t=s*m, a=min(m-1,floor(t)),w=t-a
   const path=mid[a].map((q,j)=>{
    let k=mid[a+1][j]
    if(!settings.sub)return mix(q,k,w)
    const h=mid[max(0,a-1)][j],z=mid[min(m,a+2)][j]
    return .5*(2*q+(-h+k)*w+(2*h-5*q+4*k-z)*w*w+(-h+3*q-3*k+z)*w*w*w)
   })
   const v=V(...path),normal=normals[a].clone().lerp(normals[a+1],w).normalize()
   if(abs(u.dot(normal))>.986)u=abs(normal.y)<.91?V(0,1,0):V(0,0,1)
   u.addScaledVector(normal,-u.dot(normal)).normalize()
   const b=normal.clone().cross(u)
   for(let j=0;j<=n;j++){
    const th=tau*j/n
    const r=(settings.ripple?settings.ripple(t,th):1)
    const offset=u.clone().multiplyScalar(cos(th)*max(.0001,path[3])*r).addScaledVector(b,sin(th)*max(.0001,path[4])*r)
    const p=v.clone().add(offset)
    let c=palette
    if(typeof c==='function')c=palette(t,th,p)
    else if(Array.isArray(c))c=rgb(c[min(a,c.length-1)]).clone().lerp(rgb(c[min(a+1,c.length-1)]),w)
    const index=this.vertex(p,c,j/n*cw+(settings.phase||0),(s*vh+(settings.offset||0)))
    if(j===n)this.seams.push([index-n,index])
    if(i&&j)this.I.push(index-n-2,index-n-1,index,index-n-2,index,index-1)
   }
  }
  for(let i=1;i<n-1;i++){
   this.I.push(start,start+i+1,start+i)
   const end=start+count*(n+1)
   this.I.push(end,end+i,end+i+1)
  }
 }
 orb(x,y,z,w,h,d,c,n=12,m=8){this.tube(Array.from({length:m+1},(_,i)=>[x,y-h*cos(PI*i/m),z,w*sin(i*PI/m),d*sin(i*PI/m)]),c,n)}

 // Compact guard hairs over the shoulders, spine and haunch. Interpolate the
 // *same* UV field onto the guards so the rosettes survive the change in depth.
 drape(total,spine){
  const {start,n,count}=this.surface,lookup=(i,x)=>start+i*(n+1)+x
  const at=i=>V().fromArray(this.P,i*3)
  const rnd=rng(1009+total)
  for(let j=0;j<total;j++){
   const y=(.041+.86*rnd())*count,x=rnd()*n,i=floor(y),q=floor(x),t=y-i,s=x-q
   const k=lookup(i,q),l=k+n+1,A=at(k),B=at(k+1),C=at(l),D=at(l+1)
   const cross=B.clone().sub(A).lerp(D.clone().sub(C),t)
   const along=C.clone().sub(A).lerp(D.clone().sub(B),s)
   const width=cross.length(),height=along.length()
   if(width<.033||height<.03)continue
   const normal=V().crossVectors(cross,along).normalize(),dir=spine?-1:1
   const p=A.lerp(B,s).lerp(C.lerp(D,s),t)
   const coord=(j,a,d)=>mix(mix(a[k*d+j],a[(k+1)*d+j],s),mix(a[l*d+j],a[(l+1)*d+j],s),t)
   const c=new T.Color(coord(0,this.C,3),coord(1,this.C,3),coord(2,this.C,3))
   const u=coord(0,this.U,2),v=coord(1,this.U,2)
   let lean=-.61*(spine?cross.y:cross.z)/width+(rnd()-.5)*.26
   const w=(.006+.011*rnd())*(spine?1.26:1),len=(.076+.09*rnd())*(spine?1.3:.96)
   const lift=(.015+rnd()*.022)*(spine?1.18:1)
   const du=(this.U[2*k+2]-this.U[2*k])/width
   const dv=(this.U[2*l+1]-this.U[2*k+1])/height
   const tone=.86+.23*rnd()
   cross.normalize();along.normalize()
   const point=(a,b,h,tinting)=>{
    const dx=a*w+lean*b*len,dy=b*len*dir
    const pos=p.clone().addScaledVector(cross,dx).addScaledVector(along,dy).addScaledVector(normal,h)
    const ix=this.vertex(pos,tint(c,tinting*tone),u+(a*w+lean*b*len*.55)*du,v+dy*dv*.69)
    const nn=normal.clone().addScaledVector(cross,.105*a).addScaledVector(along,-.14*dir)
    this.groom.push(ix,nn.x,nn.y,nn.z)
    this.layers[ix]=b
    return ix
   }
   const a=point(1,0,-.008,.71)
   point(-1,0,-.008,.71);point(.67,.47,lift*.83,.98);point(-.67,.47,lift*.83,.98);point(0,1,lift,1.14)
   if(!spine)this.I.push(a,a+2,a+1,a+2,a+3,a+1,a+2,a+4,a+3)
   else this.I.push(a,a+1,a+2,a+2,a+1,a+3,a+2,a+3,a+4)
  }
 }
 // Grow a broken pelage from the same swept surface to hide hard seams.
 pile(samples,direction,palette,radius){
  const {start,n,count}=this.surface
  const pos=i=>V().fromArray(this.P,i*3)
  for(let i=0;i<samples;i++){
   const u=rand()*.97+.015,v=rand()
   const a=start+floor(u*count)*(n+1)+floor(v*n)
   const p=pos(a),b=pos(a+1),c=pos(a+n+1),d=pos(a+n+2)
   const normal=V().crossVectors(b.clone().sub(p),c.clone().sub(p)).normalize()
   const v1=rand(),v2=rand()
   p.lerp(b,v1).lerp(c.lerp(d,v1),v2)
   const dir=direction(p,normal,u,v)
   if(!dir)continue
   const l=dir.length()
   dir.addScaledVector(normal,max(0,l*(.24+.085*rand())-dir.dot(normal)))
   this.tuft(p.addScaledVector(normal,-.003),dir,normal,radius,palette(p,normal,u,v),1)
  }
 }
 // The skin under the ruff provides its broader curvature. Blend this normal
 // into the short locks individually, leaving the fibre-scale normal intact.
 face(g,norms){
  const col=g.attributes.color,pos=g.attributes.position,a=V(),b=V(),t=V(),c=new T.Color()
  const fall=(x,width)=>exp(-x*x/(width*width))
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),d=x<0?-1:1,u=abs(x),y=pos.getY(i),z=pos.getZ(i),tuft=this.layers[i]>=0
   const nose=smooth((z-.713)*8)*smooth((.116-y)*9)
   const bridge=smooth((z-.33)*4.9)*smooth((.279-u)*6.7)*smooth((y+.067)*15)
   const brow=smooth((y-.115)*9)*smooth((.71-u)*4)*smooth((z-.043)*4.4)
   const cheeks=smooth((u-.31)*5.4)*smooth((z+.33)*4)*smooth((.35-y)*7)
   const orbit=fall(u-.323,.24)*fall(y-.141-.39*(u-.313),.112)*smooth((z-.24)*3.4)
   const pad=fall(z-.94,.139)*fall(y+.136,.131)*fall(u-.205,.273)
   const shadow=fall(u,.267)*fall(y-.537,.161)*fall(z-.331,.236)
   a.fromBufferAttribute(norms,i)
   b.set(x*1.62,y*1.5,z+.18).normalize()
   b.lerp(t.set((x-.456*d)*2.4,(y+.04)*2.26,z+.085).normalize(),cheeks*.89)
   b.lerp(t.set(x*1.54,(y-.208)*2.07,z-.046).normalize(),brow)
   b.lerp(t.set(5.01*x,.74+.62*y,.89).normalize(),bridge)
   b.lerp(t.set((x-.184*d)*4.85,(y+.151)*6.65,(z-.747)*4.3).normalize(),nose)
   a.lerp(b,tuft?.53:.05).normalize()
   norms.setXYZ(i,a.x,a.y,a.z)
   c.fromBufferAttribute(col,i)
   const rad=12.2*u+sin(21*y-6.7*u)+sin(12*z+2.8*u)+.1*d
   const line=sin(35*y-9*u+.74*cos(rad)+7*z)
   const stripe=sin(22*y-6*u+.7*sin(9*u)+.44*cos(17*z))
   const forehead=smooth((.39-u)*5)*brow
   const warmth=.67+.41*smooth(.5+.37*sin(rad+u*7))
   if(brow>0&&tuft){
    const hood=rgb(line>.36?0x34241a:0x986335)
    c.lerp(hood,.34*brow)
   }
   if(tuft&&cheeks>0){
    const ruff=rgb(y<-.133&&y>-.341?0xe6dcc9:stripe>.11?0x34291f:0x9b643b)
    c.lerp(ruff,cheeks*.39)
   }
   const whiskerFan=fall(y+.083+u*.054,.141)*fall(u-.312,.155)*smooth((z-.607)*5.48)
   const swept=fall(.244-y-.236*(.716-u),.052)*smooth((u-.36)*8)*smooth((z-.031)*3.7)
   c.lerp(rgb(0xbb905d),swept*.49)
   if(tuft&&whiskerFan>.012)c.lerp(rgb(0xe3cfb1),.47*whiskerFan)
   // Pale lower lid and the soft edge of the tear line follow the eye socket.
   const lid=fall(y-.077-.36*(u-.31),.042)*fall(u-.355,.163)*smooth((z-.29)*3.8)
   c.lerp(rgb(0xffedca),.84*lid)
   const stripeFade=smooth((line-.02)*1.26)*forehead
   const tear=smooth((z-.073)*3.1)*fall(y+.021+(u-.334)*.741,.027)*smooth((u-.218)*14)
   const spot=pad*smooth((sin(108*u+.41*sin(32*z))+cos(134*y-34*u)-1.11)*1.31)
   const ridge=fall(u,.097)*smooth((y+.069)*15)*bridge
   const furrow=fall(u-.177,.059)*bridge
   c.multiplyScalar((1-.48*orbit)*(1-.64*shadow)*(1-.72*stripeFade)*(1-.83*tear)*(1-.77*spot)*
    (1+.46*ridge-.35*furrow)*(1+.13*brow)*(1-.55*smooth((-y-.13)*7.61)*nose)*
    (1+.46*(warmth-.84)*cheeks)*(1+.29*cheeks*stripe))
   col.setXYZ(i,c.r,c.g,c.b)
  }
 }
 finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.P,3));g.setAttribute('color',new T.Float32BufferAttribute(this.C,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.U,2));g.setIndex(this.I);g.computeVertexNormals()
  const norms=g.getAttribute('normal'),a=V(),b=V()
  for(const [i,j] of this.seams){
   a.fromBufferAttribute(norms,i).add(b.fromBufferAttribute(norms,j)).normalize()
   norms.setXYZ(i,a.x,a.y,a.z);norms.setXYZ(j,a.x,a.y,a.z)
  }
  if(this.m.name==='mane'||this.m.name==='pelt'){
   const region=this.panel??(this.p.name==='独角'?1:this.p.name==='豹躯'?2:0)
   g.setAttribute('coatRegion',new T.Uint8BufferAttribute(new Uint8Array(this.layers.length).fill(region),1))
   g.setAttribute('hairLayer',new T.Float32BufferAttribute(this.layers,1))
   // Groomed locks have a five-vertex fan. One normalised byte tells the
   // fragment shader how far it is from the centre of each tapered lock.
   const across=new Int8Array(this.layers.length)
   for(let i=0;i<this.groom.length;i+=4){
    const v=this.groom[i]
    norms.setXYZ(v,this.groom[i+1],this.groom[i+2],this.groom[i+3])
    const j=(i/4)%5
    across[v]=j===4?0:(j%2?-1:1)*(j<2?127:81)
   }
   g.setAttribute('hairWidth',new T.Int8BufferAttribute(across,1,true))
  }
  if(this.m.name==='mane'&&this.p.name==='独角')this.face(g,norms)
  // Keep the grey-model inspection path free of guard hairs without
  // duplicating attributes or adding a draw call during ordinary gameplay.
  const obj=mesh(this.p,g,this.m)
  if(this.groom.length){
   const base=[],guard=[]
   for(let i=0;i<this.I.length;i+=3){
    const a=this.I[i],b=this.I[i+1],c=this.I[i+2]
    ;(this.layers[a]>=0?guard:base).push(a,b,c)
   }
   if(base.length){
    g.setIndex(base.concat(guard))
    obj.userData.skinIndexCount=base.length
   }else obj.userData.groom=true
  }
  return obj
 }
}
// Coronal landmarks measured in the local head frame. A single loft runs
// continuously from the occiput through the brow shelf, zygomatic arch,
// nasal bridge and the divided upper lip. More rings sit around the lids.
const cranial=[
 // y, half-width, temple z, occiput z, forward cheek plane
 [-.515,.018,-.247,-.31,-.192],
 [-.454,.367,-.2,-.633,.16],
 [-.366,.566,-.167,-.758,.313],
 [-.302,.628,-.117,-.822,.494],
 [-.263,.655,-.083,-.845,.578],
 [-.202,.698,-.076,-.87,.629],
 [-.136,.727,-.058,-.866,.659],
 [-.067,.734,-.048,-.859,.691],
 [.007,.724,-.054,-.841,.705],
 [.092,.7,-.064,-.832,.696],
 [.157,.681,-.068,-.824,.688],
 [.211,.666,-.077,-.801,.662],
 [.272,.65,-.079,-.784,.623],
 [.364,.625,-.104,-.746,.556],
 [.481,.548,-.144,-.688,.464],
 [.581,.431,-.182,-.607,.331],
 [.665,.272,-.241,-.494,.067],
 [.716,.031,-.255,-.343,-.192]
]
function profile(rows,t){
 const n=rows.length-1,k=min(floor(t),n-1),s=t-k
 return rows[k].map((b,j)=>{
  const a=rows[max(0,k-1)][j],c=rows[k+1][j],d=rows[min(n,k+2)][j]
  return .5*(2*b+(c-a)*s+(2*a-5*b+4*c-d)*s*s+(3*(b-c)+d-a)*s*s*s)
 })
}
const gauss=(v,w)=>exp(-v*v/(w*w))
function facialDepth(row,x){
 const [y,w,z,back,cheek]=row,u=abs(x)
 const r=sqrt(max(0,1-(u/w)**2))
 const cheekPlane=z+(cheek-z)*r
 const line=.15+.421*(u-.316)
 // Recess the orbit and fold the superior rim above a concave lower lid.
 const orbit=gauss(y-line,.073)*gauss(u-.322,.155)
 const arch=gauss(y-line-.121-.031*sin((u-.164)*8),.088)*gauss(u-.307,.242)
 const zygoma=gauss(y-line+.133,.128)*gauss(u-.531,.161)
 const frown=gauss(u-.164,.041)*gauss(y-.325,.126)
 const glabella=gauss(u,.147)*gauss(y-.303,.218)
 const bridge=.057*gauss(u,.14)*gauss(y-.104,.172)
 const mouth=smooth((y+.299)/.055)
 const nose=.191*gauss(u,.18)*gauss(y+.047,.152)-.031*gauss(u,.149)*gauss(y+.064,.089)
 const cheekbag=(.277*gauss(u-.187,.228)+.086*gauss(u-.298,.122))*gauss(y+.177,.14)
 const cleft=gauss(u,.037)*smooth((-y-.092)*11)
 const masseter=.034*gauss(u-.544,.126)*gauss(y+.124,.187)
 return cheekPlane+smooth(r*3.51)*(-.046*orbit+.139*arch+.037*zygoma-.033*frown+
    .069*glabella+bridge+mouth*(nose+cheekbag-.047*cleft)+masseter)
}
function skullSurface(f,ruff){
 const steps=(cranial.length-1)*4,n=144
 const rngFace=rng(80125)
 for(let i=0;i<=steps;i++){
  const row=profile(cranial,i/4),[y,w,z,back]=row
  for(let j=0;j<=n;j++){
   const rel=2*j/n-1
   // Three quarters of the contour samples belong to the face.
   const angle=PI*(rel*.492+.508*rel**5)
   const x=w*sin(angle),front=cos(angle),u=abs(x),d=x<0?-1:1
   const depth=front>0?facialDepth(row,x):z+(z-back)*front
   const p=V(x,y,depth)
   const line=.15+.421*(u-.316)
   const cheek=smooth((u-.346)*4.33)*smooth((.134-y)*4.01)
   const mask=smooth((depth-.06)*3.2)
   const pad=smooth((depth-.73)*6.77)*smooth((.06-y)*6.7)
   const eye=gauss(y-line,.091)*gauss(u-.317,.211)*mask
   const brow=gauss(y-line-.154,.085)*gauss(u-.315,.232)
   const spot=smooth((.73*cos(u*33-7*y)+.63*cos(y*37+6*u+2*sin(14*u))-.69)*3.1)*smooth((y+.05)*6)*mask
   const marking=smooth(.67*sin(32*y-9.8*u+1.04*cos(9*u)+3*depth)+.12)
   const maskline=gauss(y-.166-(u-.314)*.408,.047)*gauss(u-.402,.215)*mask
   const nasal=gauss(y+.031,.196)*gauss(u-.189,.041)*mask
   const c=rgb(0xb96736).clone().lerp(rgb(0xd49559),.56*brow+.26*cheek)
   c.lerp(rgb(cream),max(smooth((-y-.214)*5.7),pad))
   c.lerp(rgb(ink),min(.989,.69*spot+.89*eye+.65*marking*smooth((u-.384)*3.79)+.72*maskline))
   c.lerp(rgb(earth),.423*nasal)
   const a=f.vertex(p,c,rel*.977,.597*y+.14*depth)
   if(j===n)f.seams.push([a-n,a])
   if(i&&j)f.I.push(a-n-2,a-n-1,a,a-n-2,a,a-1)
   if(front<.07||y<-.305||eye>.068||w<.234)continue
   const side=smooth((u-.406)*5.58),crest=smooth((y-.152)*4.14)
   if(rngFace()<.58-.25*side)continue
   const normal=V(d*side,y,.97-.79*side).normalize()
   const len=.077+.117*rngFace()
   const v=V(d*(.039+.052*rngFace()+.031*side),(.061*crest-.048*side-.026)*(1+rand()),-.035-.072*crest-side*len)
   ruff.tuft(p,v,normal,.017+.012*side,tint(c,.73+.47*rngFace()),1)
  }
 }
}
// Arc-length matched scleral rims and a convex cornea. The eyelids use the
// same aperture as the visible eye and taper into the sculpted face.
function orbit(d,eye,wet,skin,fur){
 const right=d===1
 const n=54
 const shell=(brush,fans)=>{
  for(let j=0;j<fans.length;j++){
   const [r,offset,color]=fans[j]
   for(let i=0;i<=n;i++){
    const a=tau*i/n,u=r*cos(a),v=r*sin(a)*(.962-.183*abs(cos(a)))
    const x=.319+.099*u,y=.145+.037*u+v*(v<0?.049:.042)
    const z=.649-.078*u-.024*u*u+.013*v+offset
    const k=brush.vertex(V(d*x,y,z),color,(u+1)*.16,(v+1)*.14)
    if(i===n)brush.seams.push([k-n,k])
    if(j&&i){
     const A=k-n-2,B=A+1,C=k,D=k-1
     if(right)brush.I.push(A,D,C,A,C,B)
     else brush.I.push(A,C,D,A,B,C)
    }
   }
  }
 }
 shell(eye,Array.from({length:9},(_,j)=>{
  const t=.001+.999*j/8
  return [t,.037*(1-t*t),white]
 }))
 shell(wet,[[.985,.001,edge],[1.028,.006,0x382420],[1.099,.006,0x271915],[1.17,-.005,edge]])
 shell(skin,[[1.138,-.004,black],[1.263,-.018,ink],[1.336,-.037,seam],[1.38,-.06,edge]])
 shell(fur,[[1.216,-.023,ink],[1.36,-.014,earth],[1.51,-.034,bronze],[1.72,-.094,bronze],[1.87,-.156,earth]])
}
// Rounded and hollow pinna. Rim thickness and the inner bowl remain legible
// with the guard hairs switched off.
function pinna(f,ruff,d){
 const n=28
 const rows=[[.015,-.09,earth],[.4,-.086,ink],[.666,-.063,black],[.81,.014,seam],
  [.87,.032,cream],[.951,.026,earth],[1,.008,ink],[1.031,-.036,ink],
  [.964,-.098,black],[.74,-.167,bronze],[.43,-.198,red],[.012,-.219,bronze]]
 const p=V()
 for(let j=0;j<rows.length;j++){
  const [r,l,c]=rows[j]
  for(let i=0;i<=n;i++){
   const a=tau*i/n,u=cos(a)*r,v=sin(a)*r
   const x=.596+.21*u+.136*v,y=.467+.099*-u+.243*v
   const z=-.229-.173*v-.074*u+l
   p.set(x*d,y,z)
   const k=f.vertex(p,c,(u+.25)*.139,(v+.7)*.216)
   if(i===n)f.seams.push([k-n,k])
   if(j&&i){
    const A=k-n-2,B=k-n-1,C=k,D=k-1
    if(d===1)f.I.push(A,D,C,A,C,B)
    else f.I.push(A,C,D,A,B,C)
   }
   if(j>2&&j<6)ruff.tuft(p,V(d*(.017+rand()*.02-.032*u),.029+.048*rand(),-.016),V(.44*d,.24,.74),.014,i%4?0xb29775:earth,2)
  }
 }
}
function cheekRuff(f,ruff,d){
 // Broad overlapping fans whose roots follow the cheek rather than
 // straight, detached tubes. Smaller strokes break the silhouette.
 for(let k=0;k<4;k++){
  const u=k/3
  const shade=[0x9a512a,0x855134,0xd7b884,0xc59c6c][k]
  const N=16,K=11
  for(let i=0;i<=K;i++){
   const h=i/K
   for(let j=0;j<=N;j++){
    const a=j/N,t=2*a-1,edge=1-t*t
    const v=t*(1-.477*h),y=.164-.473*u+.143*v
    const x=.465+.168*h+.18*sin(h*1.83)-.085*u-.04*t*t
    const z=.398-.739*h+.07*sin(u*4)-.061*v
    const point=V(d*(x+.045*edge),y-h*(.021+.287*u),z+.14*h*h*t*t)
    const shade2=tint(shade,.68+.157*edge+.193*h+.056*cos(13*t))
    const m=f.vertex(point,shade2,a*.314,h*.466)
    if(i&&j){
     const A=m-N-2,B=m-N-1,C=m,D=m-1
     if(d>0)f.I.push(A,D,C,A,C,B)
     else f.I.push(A,C,D,A,B,C)
    }
    if(i<K&&rand()<.77){
     const dir=V(d*(.114+.026*rand()),-.044-.18*u+.033*v,-.175-.169*rand())
     ruff.tuft(point,dir,V(d,-.28*u,.24),.022+.009*rand(),shade2,3)
    }
   }
  }
 }
}
function buildSkull(head,jaw,coat,skin,glass,wet,keratin,enamel){
 const f=new Brush(head,coat),g=new Brush(head,skin),e=new Brush(head,glass),nose=new Brush(head,wet)
 const fang=new Brush(head,enamel),lowerFang=new Brush(jaw,enamel)
 const j=new Brush(jaw,coat),k=new Brush(jaw,skin),moist=new Brush(jaw,wet)
 const groom=new Brush(head,coat),locks=new Brush(head,coat),whiskers=new Brush(head,skin)
 locks.panel=3
 skullSurface(f,groom)
 // Dark gums, palate, live tongue, curled upper lips.
 g.orb(0,-.239,.406,.413,.172,.449,0x190d10,22)
 g.orb(0,-.248,.623,.437,.123,.321,0x241013,22)
 k.orb(0,.069,.416,.366,.11,.465,0x15080a,20)
 j.tube([[0,.018,-.179,.267,.181],[0,-.025,.054,.397,.206],[0,-.057,.319,.393,.192],[0,-.061,.59,.351,.162],[0,-.069,.769,.258,.109],[0,-.06,.837,.153,.103],[0,-.04,.852,.047,.042]],
 [seam,bronze,cream,ivory,ivory,cream,lip],18,[1,0,0],{sub:2})
 k.tube([[0,.042,.31,.401,.108],[0,.053,.565,.359,.079],[0,.044,.757,.307,.082],[0,.017,.845,.219,.058],[0,.009,.881,.051,.025]],
 [black,0x241215,lip,seam,black],16)
 moist.tube([[0,.067,.062,.238,.088],[0,.15,.25,.227,.075],[0,.162,.539,.224,.052],[0,.136,.688,.113,.019]],
 [0x3a1113,0x702b2b,0x8d3537,0x853936],16,[1,0,0],{sub:2})
 for(let i=0;i<110;i++){
  const d=rand()-.5
  j.tuft(V(d*.52,-.137-rand()*.038,.737-rand()*.23),V(d*.115,-.109-rand()*.14,-.071-rand()*.19),V(d,-.35,1),.017,i%4?cream:0xa28a68,3)
 }
 // Rugose central horn. Its tip and the broken face have distinct geometry.
 const point=group(head),fracture=group(head)
 const ring=t=>[0,.463+1.277*t,.29+.119*sin(t*3.3)-.45*t*t,.247*(1-t)**.831+.003,.231*(1-t)**.907+.003]
 function horn(brush,start,end,n){
  const rows=Array.from({length:n+1},(_,i)=>ring(mix(start,end,i/n)))
  brush.tube(rows,(t,a,p)=>{
    const q=mix(start,end,t/n), r=.56+.53*(.5+.5*sin(a*15+q*2))+.22*rand()
    const c=rgb(seam).clone().lerp(rgb(0x89674a),smooth((q-.04)*1.64)).lerp(rgb(0xcbb591),smooth((q-.66)*3))
    return c.multiplyScalar(r*(1-.27*smooth(sin(q*86+cos(6*a)*.23))*(1-q)))
   },48,[1,0,0],{vh:end-start,offset:start,ripple:(t,a)=>{
     const q=mix(start,end,t/n)
     return 1+.045*sin(13*a+q)+.025*sin(6*a-q*3)+.049*sin(86*q+.45*sin(9*a))*(1-q)
   }})
 }
 // Keep an uninterrupted longitudinal normal field across the entire horn.
 const tip=new Brush(point,keratin);horn(tip,0,1,78);tip.finish()
 const chipped=new Brush(fracture,keratin)
 horn(chipped,0,.326,25)
 chipped.tube([[0,.849,.357,.172],[0,.884,.352,.172],[0,.905,.35,.133]],0xc3a06c,17)
 for(let i=0;i<9;i++){
  let a=i*tau/9
  chipped.tube([[.127*sin(a),.857,.354+.118*cos(a),.053],[.151*sin(a),.941+.127*rand(),.35+.124*cos(a),.002]],[bronze,0xf6d79b],6)
 }
 chipped.finish()
 for(let i=0;i<125;i++){
  const a=rand()*tau
  f.tuft(V(.221*cos(a),.535+rand()*.087,.323+.206*sin(a)),V(.094*cos(a),.09*rand(),.104*sin(a)-.028),V(0,1,0),.014,i%4?seam:earth,4)
 }
 for(const d of [-1,1]){
  const symmetric=(brush,rows,c,n=14,axis=[1,0,0],sub=2)=>brush.tube(rows.map(([x,...args])=>[d*x,...args]),c,n,axis,{sub})
  pinna(f,groom,d)
  orbit(d,e,nose,g,f)
  cheekRuff(locks,groom,d)
  symmetric(g,[[.408,-.187,.361,.026],[.417,-.207,.54,.049],[.374,-.246,.713,.044],[.23,-.244,.856,.043],[.128,-.242,.893,.043],[0,-.221,.898,.035]],[seam,lip,0x462527,0x392123,lip,black],11)
  // Upper and lower canines and teeth.
  symmetric(fang,[[.289,-.212,.803,.083,.094],[.31,-.303,.827,.073,.079],[.318,-.408,.833,.05,.058],[.327,-.556,.791,.032,.031],[.32,-.649-.027*d,.731,.001]],
   [0x8e5d3f,0xcdb489,ivory,white,0xd4bc90],18)
  symmetric(lowerFang,[[.194,.062,.767,.061],[.219,.163,.812,.052],[.237,.238,.822,.024],[.241,.269,.791,.002]],[bronze,cream,ivory,ivory],14)
  for(let i=0;i<4;i++){
   let x=.346+.014*i,z=.667-i*.098
   symmetric(fang,[[x,-.198,z,.057],[x+.01,-.293,z,.042],[x,-.379-.021*sin(i),z-.01,0]],[earth,cream,ivory],9)
   symmetric(lowerFang,[[x-.031,.074,z,.038],[x-.033,.171,z,.012]],[bronze,cream],9)
   x=.033+.059*i
   symmetric(fang,[[x,-.22,.869-x*.28,.033],[x,-.279,.896-x*.28,.027],[x,-.301-.008*sin(i+d),.905-x*.28,.021],[x-.006,-.314-.012*cos(i*2+d),.903-x*.28,.002]],[0x3d201c,0x72472e,0xc29f72,cream],9)
   if(i<3)symmetric(lowerFang,[[x,.027,.812-.143*x,.039],[x,.113,.835-.147*x,.028],[x+.002,.14+.009*sin(i+d),.834-.156*x,.003]],[earth,0x967053,0xddc8a6],8)
  }
  for(let i=0;i<22;i++){
   const h=rand(),u=rand(),x=.183+.152*h,y=-.116-u*.085,z=facialDepth(profile(cranial,6.312-1.29*u),x)
   whiskers.orb(x*d,y,z,.008,.007,.008,seam,6,4)
   const length=.307+.549*rand(),r=.0026+rand()*.0018
   if(i<13)symmetric(whiskers,[[x,y,z,r],[x+.15,y+.019+.034*rand()-.042*u,z+.079,r*.78],[x+length*.71,y+.103-.25*u,z+.094-.278*h,r*.48],[x+length,y+.119-.5*u,z-.05-.34*h,.0004]],[earth,cream,ivory,cream],4,[1,0,0],3)
   if(i<6)symmetric(whiskers,[[.237,.257,.568,.004],[.344,.343+.062*h,.656,.003],[.454+h*.169,.512+.147*u,.596-.211*h,.0003]],cream,4)
  }
 }
 // Sculpt a single nasal plane. The raised alae and recessed nostrils
 // share normals with the nose instead of sitting as separate dark tubes.
 const rows=36,columns=64
 for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
  const u=j/columns*2-1,v=i/rows,x=abs(u)
  const y=.039-.054*x*x-v*(.225-.18*x*x)-.013*exp(-u*u*24)
  const width=.187*(1-.068*v*v),s=x*width
  const t=(s-.108)/.05,h=(y+.063-.019*t+.011*t*t)/.029
  const r=sqrt(t*t+h*h)
  const cavity=1-smooth((r-.54)*1.78)
  const rim=exp(-((r-1.19)**2)*10)
  const philtrum=exp(-u*u*386)*smooth((v-.32)*2)
  const z=.968+.108*(1-.71*x*x)*sin(.19+v*2.6)-.028*x*x-.042*cavity+.014*rim-.017*philtrum-.136*exp(-v*v*88)-.094*x**8-.06*v**10
  const c=rgb(0x503739).clone().lerp(rgb(0x261f1d),smooth(v*1.43))
   .multiplyScalar((1-.97*cavity)*(1+.25*rim)*(1-.74*philtrum))
  const idx=nose.vertex(V(u*width,y,z),c,u*.39,v*.5)
  if(i&&j)nose.I.push(idx-columns-2,idx-1,idx,idx,idx-columns-1,idx-columns-2)
 }
 g.tube([[0,-.138,.999,.009],[0,-.172,.994,.012],[0,-.199,.939,.013],[0,-.226,.822,.008]],edge,9,[1,0,0],{sub:2})
 g.finish();f.finish().name='狰 · 颧弓、眼眶、吻部'
 j.finish();k.finish();e.finish().name='狰 · 角膜';nose.finish();moist.finish();fang.finish();lowerFang.finish()
 const accents=[locks.finish(),groom.finish(),whiskers.finish()]
 for(const [i,o] of accents.entries()){
  o.userData.groom=true
  o.name=['狰 · 颊毛大束','狰 · 颊毛与眉弓底毛','狰 · 触须'][i]
 }
 return broken=>{point.visible=!broken;fracture.visible=!!broken}
}
// Soft union of muscle volumes. Distances use a scaled ellipsoid in the
// plane of the spine. The paired masses share one field across the sternum.
function muscleField(){
 const masses=[]
 function add(x,y,z,w,h,r,angle=0,falloff=.13){
  masses.push([x,y,z,1/(w*w),1/(h*h),1/(r*r),sin(angle),cos(angle),falloff,min(w,h,r),w+falloff+.12,h+r+falloff+.12])
 }
 function field(x,y,z){
  x=abs(x)
  let d=10
  for(let i=0;i<masses.length;i++){
   const m=masses[i],u=x-m[0],v=y-m[1],w=z-m[2]
   if(abs(u)>m[10]||abs(w)>m[11]||abs(v)>m[11])continue
   const j=v*m[7]+w*m[6],k=w*m[7]-v*m[6]
   const f=(sqrt(u*u*m[3]+j*j*m[4]+k*k*m[5])-1)*m[9],r=m[8]
   const t=max(0,r-abs(f-d))
   d=min(d,f)-t*t/(4*r)
  }
  return d
 }
 return {add,field}
}
// Each sign-changing cell contributes a single shared vertex. Smooth the
// parameterisation, then project back to the same isosurface. No extra
// internal rims where the shoulder, skin fold and rib cage meet.
function net(brush,field,xs,ys,zs,paint){
 const nx=xs.length,ny=ys.length,nz=zs.length,nxy=nx*ny
 const samples=new Float32Array(nxy*nz),ids=new Int32Array(nxy*nz).fill(-1)
 let cursor=0
 for(const z of zs)for(const y of ys)for(const x of xs)samples[cursor++]=field(x,y,z)
 const stride=[1,nx,nxy],offset=[0,1,nx,1+nx,nxy,nxy+1,nxy+nx,nxy+nx+1]
 const corners=[]
 for(let i=0;i<8;i++)for(let k=1;k<8;k*=2)if(!(i&k))corners.push(i,i+k)
 const pos=[],faces=[],links=[]
 for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
  const cell=z*nxy+y*nx+x
  let mask=0
  for(let i=0;i<8;i++)if(samples[cell+offset[i]]<0)mask|=1<<i
  if(!mask||mask===255)continue
  let a=0,b=0,c=0,total=0
  for(let n=0;n<corners.length;n+=2){
   const i=corners[n],j=corners[n+1]
   if(((mask>>i)^(mask>>j))&1){
    const q=samples[cell+offset[i]],t=q/(q-samples[cell+offset[j]])
    a+=mix(i&1,j&1,t);b+=mix((i>>1)&1,(j>>1)&1,t);c+=mix(i>>2,j>>2,t)
    total++
   }
  }
  const id=ids[cell]=pos.length
  pos.push(V(mix(xs[x],xs[x+1],a/total),mix(ys[y],ys[y+1],b/total),mix(zs[z],zs[z+1],c/total)))
  links.push([])
  for(let i=0;i<3;i++){
   if(((mask^(mask>>(1<<i)))&1)===0)continue
   const u=stride[(i+1)%3],v=stride[(i+2)%3],p=ids[cell-u],q=ids[cell-u-v],r=ids[cell-v]
   if(p<0||q<0||r<0)continue
   if(mask&1)faces.push(id,p,q,id,q,r)
   else faces.push(id,r,q,id,q,p)
   links[id].push(p,r);links[p].push(q,id);links[q].push(p,r);links[r].push(q,id)
  }
 }
 const staged=pos.map(()=>V()),norm=V()
 for(let it=0;it<3;it++){
  for(let j=0;j<pos.length;j++){
   const neighbours=links[j],p=staged[j].set(0,0,0)
   for(const n of neighbours)p.add(pos[n])
   p.multiplyScalar(1/max(1,neighbours.length))
  }
  for(let j=0;j<pos.length;j++){
   const p=pos[j].lerp(staged[j],.46)
   if(it<2)continue
   const {x,y,z}=p,h=.002
   norm.set(field(x+h,y,z)-field(x-h,y,z),field(x,y+h,z)-field(x,y-h,z),field(x,y,z+h)-field(x,y,z-h))
   p.addScaledVector(norm,-2*h*field(x,y,z)/max(1.e-8,norm.lengthSq()))
  }
 }
 const start=brush.P.length/3
 for(const p of pos)paint(brush,p)
 for(let i=0;i<faces.length;i+=3)brush.I.push(start+faces[i],start+faces[i+1],start+faces[i+2])
 return pos
}
function range(from,to,step){
 const n=Math.ceil((to-from)/step)
 return Array.from({length:n+1},(_,i)=>mix(from,to,i/n))
}
function buildBack(body,coat,spotted){
 const f=new Brush(body,coat),b=new Brush(body,spotted),{add,field}=muscleField()
 // Pelvis, lumbar arch, rib cage, breastbone, neck.
 add(0,.04,-1.49,.769,.73,.761)
 add(0,.133,-.606,.578,.591,.972,-.088,.182)
 add(0,.011,.351,.758,.898,1.155,-.111,.191)
 add(0,-.01,1.157,.703,.849,.694,-.213,.226)
 add(0,.196,1.568,.568,.689,.776,-.164,.213)
 add(.326,.075,1.321,.292,.661,.515,.251,.15)
 add(.192,-.264,1.372,.285,.493,.362,-.274,.17)
 // Supraspinatus, the blade's oblique ridge, deltoid, triceps and axilla.
 add(.54,.366,.755,.351,.637,.471,-.497,.142)
 add(.733,.347,.89,.24,.625,.291,-.57,.104)
 add(.674,-.039,1.057,.379,.52,.444,-.336,.156)
 add(.694,-.344,.829,.382,.58,.422,.431,.148)
 add(.702,-.368,.662,.297,.52,.291,.312,.121)
 add(.752,-.202,1.104,.27,.531,.304,.431,.114)
 add(.698,-.718,.693,.274,.362,.311,.437,.101)
 // Elbow point, forearm flexors and the narrowing radius/ulna.
 add(.725,-.829,.627,.256,.29,.26,.131,.076)
 add(.714,-1.091,.908,.249,.572,.25,-.757,.118)
 add(.74,-1.093,1.01,.201,.39,.197,-.731,.101)
 add(.681,-1.326,1.159,.195,.352,.212,-.541,.087)
 add(.673,-1.49,1.272,.194,.199,.218,-.36,.076)
 const xs=range(-1.26,1.26,.048),ys=range(-1.84,1.15,.047)
 const zs=range(-2.42,.09,.08).slice(0,-1).concat(range(.09,2.52,.046))
 function paint(br,p){
  const {x,y,z}=p,w=abs(x)
  const pale=smooth((.607-w)*3.4)*smooth((-y-.227)*4.5)
  const dorsal=smooth((y-.323)*1.92)*exp(-x*x*8.4)
  const chest=smooth((z-.714)*1.5)*smooth((.612-w)*3.7)
  const sleeve=smooth((w-.22)*3.82)*smooth((.176-y)*1.7)*smooth((z-.16)*3.5)
  const low=smooth((-y-.71)*1.64)*sleeve
  const inner=smooth((.691-w)*6.7)*sleeve
  const shade=.908+.066*cos(4*z+2*y)+.062*sin(8*z-3*y)-.176*chest-.321*low-.224*inner
  const c=rgb(0xba6b3a).clone().lerp(rgb(0xce8d49),smooth((.36-y)*2.2))
  c.lerp(rgb(cream),max(pale,.85*inner)).lerp(rgb(ink),.82*dorsal).multiplyScalar(shade)
  // continuous across the shoulders, combed down each front leg
  const u=x*(.384+.189*min(1,w))-.236*y*Math.sign(x)*smooth(w*2)+.18*sleeve*(z-.76)
  const v=z*.294+.046*y+.063*x+sleeve*(-y*.33-.134*z)
  br.vertex(p,c,u,v)
 }
 const points=net(b,field,xs,ys,zs,paint),collarRoots=[],guardRoots=[]
 const g=b.finish(),pelage=new Brush(body,spotted)
 g.name='狰 · 肩胛、胸廓与前肢'
 const norms=g.geometry.attributes.normal
 // Locks are sampled from the fitted skin. The same weight function binds
 // root and tip, while a combed rosette field flows across both surfaces.
 const n=V(),dir=V(),base=V(),sample=rng(69111)
 for(let i=0;i<points.length;i++){
  const p=points[i],{x,y,z}=p,w=abs(x)
  n.fromBufferAttribute(norms,i)
  if(y<-1.482||!n.lengthSq())continue
  const ridge=y>.245&&z>.021,dewlap=y<-.27&&z>1.316&&w<.483
  if(ridge||dewlap){
   if(sample()<.351){
    const h=dewlap?.19+sample()*.161:.101+sample()*.21
    const shade=dewlap?0xd8b683:w<.248?0x5e3726:0x99512c
    dir.set(.18*x,dewlap?-h:.108+.043*sample(),dewlap?-.088:-h)
    collarRoots.push(i,i)
    f.tuft(base.copy(p).addScaledVector(n,-.017),dir,n,.031+.036*sample(),tint(shade,.72+.66*sample()),2)
   }
   continue
  }
  if(sample()>.307)continue
  const leg=y<.094&&w>.416&&z>.231
  dir.set(.034*x,(leg?-.137:-.069)-.084*sample(),leg?-.044:-.095-.096*sample())
  dir.addScaledVector(n,.044-dir.dot(n)*.78)
  const a=pelage.P.length/3
  guardRoots.push(i)
  pelage.tuft(base.copy(p).addScaledVector(n,-.009),dir,n,.024+.023*sample(),new T.Color().fromArray(b.C,i*3),1)
  for(let k=0;k<5;k++){
   pelage.U[(a+k)*2]=b.U[i*2]+(k===4?0:k%2?-.012:.012)
   pelage.U[(a+k)*2+1]=b.U[i*2+1]+(k===4?.047:k<2?0:.026)
  }
 }
 const guard=pelage.finish(),ruff=f.finish()
 guard.name='狰 · 肩背底毛';ruff.name='狰 · 鬃与胸饰毛'
 return [[g,null],[guard,guardRoots],[ruff,collarRoots]]
}
// Bind the common muscle sheet to the existing solver. Scapulae slide
// independently over the rib cage as the elbows alternate loading; a third
// joint at the olecranon preserves volume through the deepest pounce.
function armEnvelope(geom){
 // Solve across *connected* neighbours, never across the narrow gap between
 // an elbow and the brisket. Dirichlet pins leave the sternum on the trunk
 // and the loaded wrist fully with the forearm.
 const pos=geom.attributes.position,N=pos.count,tri=geom.index.array
 const value=new Float64Array(N),free=[],links=Array.from({length:N},()=>[])
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i],b=tri[i+1],c=tri[i+2]
  links[a].push(b);links[b].push(c);links[c].push(a)
 }
 for(let i=0;i<N;i++){
  const x=abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i)
  if(x<.11||y>.483||z<-.203||z>1.886)continue
  if((y<-1.077&&x>.326)||(x>.947&&y<-.173)){value[i]=1;continue}
  value[i]=smooth((x-.18)*1.58)*smooth((.437-y)*1.16)*smooth((z+.16)*1.35)*smooth((1.861-z)*1.65)
  free.push(i)
 }
 for(let pass=0;pass<95;pass++){
  for(const i of free){
   let s=0
   for(const k of links[i])s+=value[k]
   value[i]=s/links[i].length
  }
 }
 return value
}
function shoulderSkin(body,feet,parts){
 const bones=[]
 function anchor(parent,name){
  const bone=new T.Bone();parent.add(bone);bone.name='狰 · '+name
  bones.push(bone)
  return bone
 }
 anchor(body,'胸廓')
 const inv=new T.Matrix4(),local=V(),elbow=V()
 const controllers=[]
 for(const foot of feet.slice(0,2)){
  const {side,upper,lower}=foot,L=side===1?'右':'左'
  const blade=anchor(body,L+'肩胛')
  anchor(upper,L+'前臂上段')
  const bend=anchor(body.parent,L+'肘')
  anchor(lower,L+'前臂下段')
  controllers.push(()=>{
   local.copy(foot.hip).applyMatrix4(inv)
   elbow.copy(foot.knee).applyMatrix4(inv)
   const slide=clip(.5+(local.z-1.018)*1.32+(elbow.z-.65)*.16)-.5
   const lift=local.y-.083,wing=clip(abs(elbow.x)-.732)
   const load=1-smooth((foot.tip.y-.226)*4.408)
   blade.position.set(side*(.092*wing+.031*load),.603*lift+.045*load,.473*slide)
   blade.rotation.set(-.202*slide-.02*load,0,side*(-.115*wing-.068*lift))
   bend.position.copy(foot.knee)
   bend.quaternion.slerpQuaternions(upper.quaternion,lower.quaternion,.5)
   foot.contact?.(load)
  })
 }
 function animate(){
  inv.copy(body.matrix).invert()
  for(const apply of controllers)apply()
 }
 animate()
 body.parent.updateWorldMatrix(true,true)
 const skeleton=new T.Skeleton(bones)
 const bind=body.matrixWorld.clone()
 const reference=parts[0][0].geometry,bindPositions=reference.attributes.position
 const skinArm=armEnvelope(reference)
 for(const [original,roots] of parts){
  const geom=original.geometry,pts=geom.attributes.position,N=pts.count
  const ids=new Uint16Array(N*4),weights=new Float32Array(N*4)
  for(let i=0;i<N;i++){
   // Each guard inherits all four influences from the exact vertex
   // where it grew, including the root on the other side of the armpit.
   const idx=roots?roots[floor(i/5)]:i
   const x=bindPositions.getX(idx),w=abs(x),y=bindPositions.getY(idx),z=bindPositions.getZ(idx),j=i*4,first=x>0?5:1
   const socket=smooth((w-.212)*2.01)*smooth((z+.149)*1.69)*smooth((1.914-z)*1.85)
   const grip=skinArm[idx]
   const scapula=smooth((y+.54)*2.4)*max(socket,smooth((y-.122)*2.17)*smooth((w-.101)*2.86)*smooth((z+.116)*1.69)*smooth((1.671-z)*2.1))
   const after=smooth((-.573-y+.105*(z-.65))*1.819)
   const flex=.68*sin(PI*after)**2
   const root=1-clip(grip)
   ids[j]=0;ids[j+1]=first;ids[j+2]=first+1
   weights[j]=root*(1-scapula);weights[j+1]=root*scapula;weights[j+2]=grip
   if(after>0){
    // Once the elbow bends, reserve channels for the two participating
    // bones, the joint, and the small residual body attachment.
    ids[j+1]=first+1;ids[j+2]=first+2;ids[j+3]=first+3
    weights[j]=root;weights[j+1]=grip*(1-flex)*(1-after)
    weights[j+2]=grip*flex;weights[j+3]=grip*(1-flex)*after
   }
  }
  geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  geom.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const skinned=new T.SkinnedMesh(geom,original.material)
  skinned.name=original.name;skinned.userData=original.userData
  skinned.bind(skeleton,bind)
  skinned.receiveShadow=skinned.castShadow=true
  skinned.frustumCulled=false
  body.remove(original);body.add(skinned)
 }
 return animate
}
function frontPaw(d,wrist,paw,coat,skin){
 const bed=group(paw,0,-.226,0)
 const fur=new Brush(bed,coat),pad=new Brush(bed,skin),carpus=new Brush(wrist,coat)
 const top=0xa25f35,heel=0x654332,night=0x362b23
 carpus.tube([[0,.69,0,.096,.121],[0,.444,0,.187,.213],[0,.025,.019,.219,.223],[0,-.411,.003,.227,.241],[0,-.901,.018,.26,.243],[0,-1.28,.054,.217,.207]],
   [bronze,red,top,top,heel,heel],24,[1,0,0],{sub:3,tile:.41,vh:.23})
 carpus.pile(236,(p,n)=>V(.057*n.x,-.619,.116*n.z),()=>rand()<.45?bronze:earth,.021)
 carpus.finish().name='狰 · 负重腕'
 // A flat, slightly wider heel, curved instep, bony ridges and separated
 // phalanges with pad-level roots. Vertical squash pivots at the sole.
 fur.tube([[0,.032,-.026,.234,.226],[0,.075,.049,.348,.282],[0,.168,.037,.392,.361],[0,.284,.046,.367,.347],[0,.40,.01,.283,.271],[0,.47,-.014,.197,.192],[0,.53,-.036,.054,.052]],
 [night,heel,top,top,0xa66132,earth,heel],32,[1,0,0],{sub:3,tile:.59,vh:.36})
 fur.pile(525,(v,n)=>n.y>-.027?V(n.x*.063,-.147,.097):null,
  ()=>rand()<.53?0xac723f:0x875132,.022)
 pad.tube([[0,0,.031,.219,.183],[0,.006,.022,.259,.219],[0,.058,-.013,.306,.283],[0,.142,-.026,.302,.267]],
  [night,0x281b19,0x34211e,night],22,[1,0,0],{sub:2})
 for(let i=-1.5;i<=1.5;i++){
  const x=i*.207,z=.386-.082*abs(i)+.012*d*i,w=abs(i)<1?.139:.128
  const tone=rand()*.146+.88
  fur.tube([[x*.42,.307,-.124,.087,.092],[x*.636,.278,.013,w*1.277,.167],[x*.809,.217,.132,w*1.216,.169],[x*.958,.214,z-.03,w,.197],
   [x,.199,z+.063,w*.892,.165],[x*1.02,.174,z+.143,w*.73,.101],[x*1.023,.121,z+.192,.026,.047]],
   [earth,0x844929,tint(top,tone),tint(0xb67443,tone),tint(0xbd854f,tone),0x855435,ink],19,[1,0,0],{sub:3,tile:.246,vh:.283})
  fur.pile(135,(p,n,t)=>t>.271&&n.y>.03?V(.013*d,-.028,.083):null,
   ()=>rand()<.394?0xba8857:0x945c32,.017)
  pad.tube([[x,.001,z-.01,w*.609,.098],[x,.006,z-.012,w*.866,.126],[x,.061,z+.005,w*.935,.137],[x,.144,z+.011,w*.693,.126]],
    [night,0x31211c,0x53362c,0x372520],16,[1,0,0],{sub:2})
  pad.tube([[x,.196,z+.068,.066,.071],[x*1.011,.186,z+.156,.082,.083],[x*1.03,.16,z+.208,.063,.061],[x*1.052,.096,z+.281,.039,.044],[x*1.071,.018,z+.307,.002,.003]],
   [night,0x493428,0x77634c,0xab926e,0xe0c497],16,[1,0,0],{sub:3})
 }
 pad.tube([[-.17*d,.382,-.059,.064],[-.224*d,.346,-.078,.068],[-.277*d,.252,-.101,.021],[-.266*d,.211,-.09,.004]],
 [heel,night,0x8d7a65,cream],12,[1,0,0],{sub:2})
 fur.finish().name='狰 · 掌背与趾节'
 pad.finish().name='狰 · 掌垫与爪'
 return pressure=>{
  bed.scale.set(1+.093*pressure,1-.089*pressure,1+.031*pressure)
 }
}
function makeLeg(root,d,front,coat,spotted,skin){
 const upper=group(root),lower=group(root),wrist=group(root),paw=group(root)
 let contact
 if(front)contact=frontPaw(d,wrist,paw,coat,skin)
 else{
 const a=new Brush(upper,spotted),f=new Brush(upper,coat),b=new Brush(lower,spotted),greave=new Brush(lower,coat),c=new Brush(wrist,coat),p=new Brush(paw,coat),n=new Brush(paw,skin)
 const s=front?1.018:1.066
 a.tube([[0,.577,0,.083,.132],[0,.426,0,.261*s,.405*s],[0,.193,.009,.422*s,.534*s],[0,-.148,.031,.434*s,.56*s],[0,-.491,.026,.386*s,.464*s],[0,-.784,0,.296,.362],[0,-1,0,.262,.286],[0,-1.176,0,.137,.117],[0,-1.213,0,.08,.072]],
 (t,a,p)=>rgb(0xb67842).clone().lerp(rgb(0xe3be89),smooth((-d*p.x+.145)*2))
   .multiplyScalar((1-.25*smooth((p.y-.088)*2.67)-.35*smooth((-p.y-.63)*3.14))
    *(.91+.11*cos(6.62*p.z+1.26*p.y)-.16*smooth((p.z-.25)*3.8))),
    28,[1,0,0],{sub:2,tile:1,vh:front?.721:.762,offset:d*.203+(front?.124:.484),phase:d*.23+(front?.16:.613)})
 a.drape(750,false)
 for(let i=0;i<130;i++){
  const t=rand(),v=rand(),x=d*(.221+.132*sin(v*PI)),y=.23-v
  f.tuft(V(x,y,-.238-.156*t),V(d*(.086+.125*t),-.14-.23*rand(),-.152-.154*rand()),V(d,-.27,-.13),.046,[earth,seam,red,bronze,pale][i%5],3)
 }
 b.tube([[0,.197,0,.102],[0,.128,0,.203,.214],[0,-.09,.009,.264,.282],[0,-.343,0,.252,.273],[0,-.651,.021,.193,.241],[0,-.92,-.01,.182,.224],[0,-1.09,0,.111,.145],[0,-1.16,0,.032,.02]],
 [seam,red,0xc18950,red,bronze,0x764528,earth,ink],22,[1,0,0],{sub:2,tile:.69,vh:.47,offset:d*.11+(front?.17:.5),phase:d*.13+(front?.45:.24)})
 c.tube([[0,.184,0,.076],[0,0,0,.171],[0,-.4,0,.188],[0,-.72,0,.196],[0,-1,0,.213],[0,-1.091,0,.09]],
 [earth,0x955b39,bronze,0x764629,earth,cream],19,[1,0,0],{sub:2,tile:.36,vh:.21})
 p.orb(0,.017,0,.321,.226,.346,0x875238,18,11)
 p.pile(525,(v,n,u)=>n.y>-.27?V(n.x*.094,-.143,.139):null,
  (v,n,u)=>rand()<.27?earth:rand()<.36?0xb27d48:0x8d532f,.02)
 for(let i=-1.5;i<=1.5;i++){
  const u=i*.151,z=.313-.096*abs(i)+rand()*.023
  p.tube([[u*.664,-.006,-.031,.063,.136],[u*.94,.002,z*.56,.141,.174],[u,-.065,z,.122,.157],[u,-.097,z+.151,.089,.11],[u,-.115,z+.181,.021,.029]],
  [earth,0x784226,0x97683e,0xa3815a,ink],15,[1,0,0],{sub:2,tile:.23,vh:.21})
  n.tube([[u,-.036,z+.112,.079],[u,-.048,z+.194,.063],[u,-.084,z+.256,.042],[u*.989,-.155,z+.301,.021],[u*.964,-.204,z+.332,.001]],
  [ink,seam,0x64503d,0xbca683,0xa0865b],12,[1,0,0],{sub:2})
  for(let k=0;k<43;k++){
   const a=rand()
   p.tuft(V(u+(rand()-.5)*.166,.054+.165*(1-a),z*a+.035),V(d*.026,-.116,.103+.111*rand()),V(.08,1,.19),.022,k%2?0xb07c4b:0x775031,2)
  }
 }
 for(let i=0;i<144;i++){
  const t=rand(),ang=tau*rand(),x=cos(ang),z=sin(ang)
  c.tuft(V(x*.196,-.15-.86*t,z*.175),V(x*(.052+.04*rand()),-.208-.4*rand(),z*.051-.07),V(x,0,z),.031,[seam,earth,bronze,0x96552a,pale][i%5],2)
 }
 for(let i=0;i<190;i++){
  const t=rand(),ang=tau*rand(),x=cos(ang),z=sin(ang)
  greave.tuft(V(x*(.263-.054*t),-.91*t,z*(.268-.043*t)),V(x*.071,-.15-.21*rand(),z*.069-.054),V(x,0,z),.022,[seam,earth,bronze,0x96552a,ink][i%5],2)
 }
 a.finish();b.finish();greave.finish();c.finish();p.finish();n.finish();f.finish()
 }
 const joint=(front?'fore':'hind')+(d<0?'L':'R')
 for(const [name,node] of Object.entries({upper,lower,wrist,paw}))node.name=joint+'.'+name
 return {
  upper,lower,wrist,paw,front,side:d,contact,
  socket:V((front?.661:.524)*d,.083,front?1.018:-1.384),
  homeX:(front?.671:.604)*d,homeZ:front?1.321:-1.427,
  height:.226,wristY:front?.142:.378,wristZ:front?-.04:-.344,
  upperLength:front?1.006:.986,lowerLength:front?.91:.873
 }

}
function makeTail(body,d,hide,coat){
 const n=17,N=44
 const g=new T.BufferGeometry(),col=[],idx=[],uv=[]
 const xyz=new T.BufferAttribute(new Float32Array(n*(N+1)*3),3).setUsage(T.DynamicDrawUsage)
 for(let k=0;k<=N;k++){
  for(let j=0;j<n;j++){
   const i=k*n+j,ii=i+1
   if(k!==N&&j<n-1)idx.push(i,ii,i+n,ii,ii+n,i+n)
   const az=j/(n-1)*tau
   const root=k/N+.007*cos(az*3.+d)+.004*sin(az*5.-k*.55)
   const c=rgb(0xb0753c).clone().lerp(rgb(0xe4c08e),smooth((sin(az)-.21)*1.64))
   c.lerp(rgb(ink),smooth((root-.831)*22)).lerp(rgb(cream),smooth((root-.956)*25))
   col.push(c.r,c.g,c.b);uv.push(j/(n-1)*.32,k/N)
  }
 }
 g.setAttribute('position',xyz);g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
 const m=mesh(body,g,hide);m.frustumCulled=false
 const tuft=group(body),f=new Brush(tuft,coat)
 f.tube([[0,0,-.186,.097],[0,0,.032,.121],[0,.007,.231,.118,.116],[0,.065,.419,.091,.083],[0,.139,.516,.041,.029],[0,.22,.568,0]],[seam,0xb59264,cream,ivory,white,ivory])
 for(let i=0;i<108;i++){
  let a=rand()*tau,x=cos(a),y=sin(a),t=rand()
  f.tuft(V(.102*x,.104*y+t*.069,-.059+t*.364),V(x*.107,y*.101+.055,.204+.221*rand()),V(x,y,.13),.024,i%7?[cream,white,ivory,0xd9bd99][i%4]:0xb99a6b,3)
 }
 f.finish()
 const q=Array.from({length:N+1},()=>V()),u=V(),v=V(),w=V(),rot=new T.Matrix4()
 // The transported frame already supplies analytic radial normals. A shared
 // last ring angle keeps the duplicated UV seam smooth without another pass.
 const normal=new T.BufferAttribute(new Float32Array(xyz.array.length),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('normal',normal)
 const rc=Float64Array.from({length:n},(_,j)=>cos(tau*(j%(n-1))/(n-1)))
 const rs=Float64Array.from({length:n},(_,j)=>sin(tau*(j%(n-1))/(n-1)))
 const radius=Float64Array.from({length:N+1},(_,k)=>.176-.078*k/N+.002*sin(k*.92))
 return (t,fan,sink,swipe,fury,turning,recoil)=>{
  const kx=abs(d);
  const wide=1+.15*fan+.07*fury;
  for(let k=0;k<=N;k++){
   const b=k/N,p=q[k],a=t+d*1.712-4.36*b;
   // flowing S-curves, length-conserving spread, occasional lash
   const turn=-swipe*(.08+.54*b)-.25*turning*b*b;
   let x=d*(.14+wide*(1.341*(.5-.5*cos(PI*b))+.248*sin(b*tau)))+b*(.179*sin(a)+.082*cos(a*.95));
   let y=.039+b*((2.834-.633*kx)+.59*fan-.174*sin(a))-.31*sin(b*tau)+b*b*(.239*cos(a)+.15*recoil);
   let z=-1.754-b*(2.645-.456*kx)-.35*sin(b*PI)-.151*b*sin(a);
   y=y*(1-sink)+sink*b*(-.73+.24*sin(kx+2*b)+.18*kx);
   z-=sink*b*1.024;
   p.set(x*cos(turn)+(z+1.754)*sin(turn),y,(z+1.754)*cos(turn)-x*sin(turn)-1.754);
  }
  u.set(1,0,0);
  for(let k=0;k<=N;k++){
   const p=q[k];w.subVectors(q[min(N,k+1)],q[max(0,k-1)]).normalize();
   u.addScaledVector(w,-u.dot(w)).normalize();v.crossVectors(w,u);
   const r=radius[k]
   for(let j=0;j<n;j++){
    const index=k*n+j,dx=u.x*rc[j]+v.x*rs[j],dy=u.y*rc[j]+v.y*rs[j],dz=u.z*rc[j]+v.z*rs[j]
    xyz.setXYZ(index,p.x+dx*r,p.y+dy*r,p.z+dz*r)
    normal.setXYZ(index,dx,dy,dz)
   }
  }
  xyz.needsUpdate=normal.needsUpdate=true
  tuft.position.copy(q[N]);tuft.quaternion.setFromRotationMatrix(rot.makeBasis(u,v,w));
 }
}
// Geometry and rig assembly. The profile supplies motion channels and the
// factory supplies the materials. Neither owns this instance's transforms.
export function makeBeast({profile=zhengProfile,surfaces=makeZhengSurfaces}={}){
 rand=rng(9814)
 const root=new T.Group(),rig=group(root),body=group(rig),head=group(body,0,.175,1.958),jaw=group(head,0,-.358,-.012)
 const materials=surfaces()
 const {coat,spotted,tail,skin,wet,eyes,keratin,enamel}=materials
 root.name='狰';body.name='豹躯';head.name='独角';jaw.name='颔'
 const trunk=buildBack(body,coat,spotted)
 const updateHorn=buildSkull(head,jaw,coat,skin,eyes,wet,keratin,enamel)
 const legs=[[-1,true],[1,true],[-1,false],[1,false]].map(([d,f])=>makeLeg(rig,d,f,coat,spotted,keratin))
 const tails=[-2,-1,0,1,2].map(d=>makeTail(body,d,tail,coat))
 const motor=makeQuadruped({rig,body,head,jaw,legs,tails,profile})
 motor.update({time:0,dt:0})
 const shift=shoulderSkin(body,motor.feet,trunk)
 motor.reset()
 function update(s){
  updateHorn(s.broken)
  if(!motor.update(s))return
  shift()
  materials.update?.(motor.pose)
 }
 update({})
 motor.reset()
 return {root,update,reset:motor.reset,feet:motor.feet}
}
