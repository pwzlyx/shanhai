import * as T from 'three'
const {sin,cos,PI,max,min,floor,abs}=Math
const V=(x,y,z)=>new T.Vector3(x,y,z),TAU=PI*2
const axis=a=>V(cos(a),0,sin(a))

// A continuous transported frame avoids seams where the axis of a root
// turns from vertical to horizontal. Only the UV boundary needs a split.
function wood(r,period){
 const pos=[],uv=[],rgb=[],idx=[]
 function tube(path,radii,sides,age=0){
  // Centripetal splines pass through every fork. Blend radius separately
  // to avoid fattening the tip where the last intervals get short.
  if(sides>=5&&path.length>=3){
   const curve=new T.CatmullRomCurve3(path,false,'centripetal')
   const steps=sides>=8?4:2
   path=curve.getPoints((path.length-1)*steps)
   radii=path.map((_,i)=>{
    const a=i/steps,j=floor(a)
    return radii[j]+(radii[min(j+1,radii.length-1)]-radii[j])*(a-j)
   })
  }
  const phase=r(-PI,PI),tone=r(.83,1.17)
  const u=r(0,1),repeats=max(1,Math.round(TAU*radii[0]/period))
  let a=axis(phase),v=r(0,1),old
  for(let i=0;i<path.length;i++){
   const c=path[i],t=i/(path.length-1),d=path[min(i+1,path.length-1)].clone().sub(path[max(i-1,0)]).normalize()
   if(i)v+=c.distanceTo(path[i-1])/period
   a.addScaledVector(d,-d.dot(a)).normalize()
   const b=d.clone().cross(a),base=pos.length/3
   for(let j=0;j<=sides;j++){
    const q=TAU*j/sides,f=sin(q*5+phase+.44*sin(5*t))*.61+sin(q*8+phase+.8*t)*.38
    const g=cos(q*3+phase+t*5)
    const scale=radii[i]*(1+f*(.075+age*.18*(1-t)**7)+.071*g)
    const n=a.clone().multiplyScalar(cos(q)).addScaledVector(b,sin(q))
    const p=c.clone().addScaledVector(n,scale)
    const moss=max(0,g*.46+.68+n.y*.32)*age*(1-t)**5*.79
    const val=tone*(.96+.20*f+.09*sin(3*q+t*7))*(1-.39*age*(1-t)**9)
    pos.push(p.x,p.y,p.z)
    rgb.push(val*(1-.32*moss),val*(1+.25*moss),val*(1-.49*moss))
    uv.push(u+j/sides*repeats+.01*sin(q*5+t*7),v+.021*g)
    if(i&&j)idx.push(old+j-1,old+j,base+j,old+j-1,base+j,base+j-1)
   }
   old=base
  }
 }
 function bake(){
  const g=new T.BufferGeometry()
  for(const [key,data,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,n))
  g.setIndex(idx);g.computeVertexNormals()
  return g
 }
 return {tube,bake}
}

// Atlas boxes in the unflipped photograph. Each blade is bent at the
// midsection and attached by the petiole. No camera-facing geometry.
const leaves=[[.01,.16,.01,.516],[.156,.34,.012,.406],[.35,.488,.015,.37],
 [.51,.654,.039,.37],[.67,.826,.012,.424],[.015,.184,.611,.987],[.206,.362,.57,.988],[.405,.571,.599,.999]]
function sprig(r,short){
 const p=[],uv=[],rgb=[],idx=[]
 const n=short?15:23
 for(let j=0;j<n;j++){
  const t=.025+j/n
  const [u,v,tip,base]=leaves[floor(r(0,leaves.length))]
  const az=(j%2?-1:1)*r(.76,1.52)*(1-.41*t),curl=r(-.43,.45)
  const length=r(.17,.33)*(1-.28*t),w=length*(v-u)/(base-tip)*.63
  const d=axis(az).multiplyScalar(length)
  d.y=length*r(-.76,.71)
  const side=axis(az+1.57).multiplyScalar(w)
  side.y=w*r(-.74,.74)
  const o=V(.58*t,.058*sin(t*3),.023*sin(t*7))
  const hue=r(.66,1.15),k=r(.69,1.29)
  let last
  for(const a of (short?[0,1]:[0,.47,1])){
   const c=o.clone().addScaledVector(d,a)
   c.y+=curl*a*(1-a)*length
   const b=p.length/3,light=k*(.73+.45*a)
   for(const sign of [-1,1]){
    const q=c.clone().addScaledVector(side,sign)
    p.push(q.x,q.y,q.z)
    uv.push(sign<0?u:v,base+(tip-base)*a)
    rgb.push(.88*hue*light,light,light*1.14)
   }
   if(a)idx.push(last,last+1,b,last+1,b+1,b)
   last=b
  }
 }
 const g=new T.BufferGeometry()
 for(const [key,data,n] of [['position',p,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,n))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

export function trees({height,bank,r,group},{mature,cedar,leaf}){
 let seed=0x45531
 const split=(a=0,b=1)=>a+((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*(b-a)
 const trunk=wood(r,1.46),bough=wood(r,1.35),twigs=wood(split,.54)
 const clusters=Array.from({length:8},(_,i)=>({g:sprig(r,i>=5),copies:[]}))
 const sites=[],m=new T.Object3D()
 function shoot(point,angle,tilt,scale,tint,far){
  const nearby=point.z>-13&&point.y<7&&abs(point.x)<10
  if(nearby)scale*=.82
  const k=far?floor(r(5,8)):floor(r(0,5))
  m.position.copy(point);m.rotation.set(r(-1.03,1.03),-angle,tilt,'YZX')
  m.scale.set(scale,scale*r(.66,1.23),scale*r(.71,1.22));m.updateMatrix()
  const c=tint.clone().multiplyScalar(r(.57,1.29))
  // Keep a small opening in the canopy facing the light. Project the
  // shoot centre onto the ground along the sun and preserve a narrow
  // gap along the shadow of the standing figure.
  const v=V(.245,0,0).applyMatrix4(m.matrix)
  const X=v.x+v.y*2/3,Z=v.z+v.y*4/9
  const h=min(1.85,max(.1,(X*6+Z*4)*9/52))
  const opening=Math.hypot(X-h*2/3,Z-h*4/9)
  if(opening<.57)return
  clusters[k].copies.push([m.matrix.clone(),c])
  if(nearby){
   const path=[0,.19,.36,.60,.81,1].map(t=>V(.58*t,.058*sin(t*3),.023*sin(t*7)).applyMatrix4(m.matrix))
   twigs.tube(path,[.007,.0064,.005,.004,.003,.001].map(w=>w*scale),4)
  }
  // Sparse second-order shoots emerging from the fork. Break the repeated
  // terminal silhouette with smaller and drooping younger leaves.
  if((nearby||!far&&split()<.46)&&opening>.82){
   const origin=V(.14,.039,.019).applyMatrix4(m.matrix)
   const dir=angle+split(.51,1.71)*(split()>.5?1:-1)
   m.position.copy(origin);m.rotation.set(split(-1.33,1.18),-dir,tilt+split(-.69,.71),'YZX')
   m.scale.multiplyScalar(split(.56,.96));m.updateMatrix()
   clusters[floor(split(0,5))].copies.push([m.matrix.clone(),c.clone().multiplyScalar(split(.82,1.41))])
   if(nearby){
    const path=[0,.31,.64,1].map(t=>V(.58*t,.058*sin(t*3),.023*sin(t*7)).applyMatrix4(m.matrix))
    twigs.tube(path,[.004,.0032,.002,.0008].map(w=>w*scale),3)
   }
  }
 }
 const stems=group.userData.stems=[]
 function grow(x,z,h,R,lean,front,azimuth=0){
  const y=height(x,z),far=z< -19||abs(x)>14,young=h<4.8
  const rich=!far&&!young&&z> -12
  const bark=R>.22||r()>.64?trunk:bough
  const seed=r(-PI,PI),sway=r(.42,1.25)
  const hue=new T.Color().setRGB(r(.68,1.23),r(.79,1.16),r(.84,1.64))
  const at=t=>V(x+lean*t+sin(t*5.7)*sway*t*.49,y+h*t,z+front*t+sin(t*6.2+seed)*t*.32)
  const knots=[-.64*R/h,0,.034,.08,.14,.22,.31,.41,.50,.59,.67,.75,.83,.91,1]
  const path=knots.map(at),radii=knots.map(t=>R*(1.11-t)**.86*(1+.61*max(0,1-11*t)**2))
  if(!far&&R>.12){
   for(let d=0;d<Math.min(h*.62,6);d+=.8*R){
    const t=d/h,clearance=R*(1.15-t)**.86*(1+.61*max(0,1-11*t)**2)+.115
    stems.push(new T.Sphere(at(t),clearance))
   }
  }
  bark.tube(path,radii,rich?23:far?7:11,1)
  if(rich){
   for(let j=0;j<8;j++){
    const a=seed+j*2.4+r(-.28,.28),L=R*r(2.8,5.65)
    const points=[],width=[]
    for(const t of [0,.09,.22,.36,.55,.71,.84,1]){
     const q=a+.36*sin(5*t+j),X=x+cos(q)*L*(.15+.85*t),Z=z+sin(q)*L*(.15+.85*t)
     const Y=height(X,Z)+R*(1.32*(1-t)**6+.022-.18*t**3)
     points.push(V(X,Y,Z));width.push(R*(.56*(1-t)**1.47+.018))
    }
    bark.tube(points,width,10,.63)
    // Shallow lateral roots follow the bank, then disappear into the soil.
    for(const k of [2,4,5]){
     const v=points[k],dir=a+split(.46,1.32)*(k%2?-1:1),len=split(.32,.95)*L
     const rr=width[k]*split(.23,.48)
     const path=[v.clone().setY(v.y-rr*.47)],radii=[rr]
     for(const t of [.15,.34,.51,.74,.92,1]){
      const a=dir+.24*sin(j+t*6),x=v.x+cos(a)*t*len,z=v.z+sin(a)*t*len
      const y=height(x,z)+rr*(-.18+.27*sin(t*8+j))*(1-t)-.05*t-.093*t**2
      path.push(V(x,y,z));radii.push(rr*(1.02-t))
     }
     twigs.tube(path,radii,8,.57)
    }
   }
  }
  const n=young?7:far?8:12
  const start=young?.13:r(.22,.44)
  for(let i=0;i<n;i++){
   const t=start+(1-start)*(i+r(0,.45))/n
   const p=at(t),a=azimuth+seed+i*2.4+r(-.43,.46)
   const L=h*(young?.44:.27)*r(.63,1.21)*(.43+1.24*(1-t))
   const lift=r(.14,.65)+.45*t
   const side=axis(a+PI*.5),dir=axis(a)
   const off=r(-.32,.32),jitter=a*2+seed,part=l=>{
    const q=p.clone().addScaledVector(dir,L*l).addScaledVector(side,L*off*sin(l*4.1)+L*.042*sin(l*8.4+a)*l)
    q.y+=l*L*(lift+.22*sin(l*5.6+a)+.08*sin(l*9.1+jitter))
    return q
   }
   const rad=max(.013,R*(1-t)**.64*r(.31,.63))
   const line=[0,.16,.4,.67,.88,1]
   bough.tube(line.map(part),line.map(s=>rad*(1.07-s)),far?4:8)
   const leafSize=(young?.84:far?2.52:1.43)*r(.78,1.35)
   const branches=far?2:young?3:4
   for(let j=0;j<branches;j++){
    const k=.34+.59*(j+.35)/branches,from=part(k)
    const angle=a+(j%2===0?1:-1)*r(.49,1.5)
    const len=L*r(.24,.58)
    const mid=from.clone().addScaledVector(axis(angle),len*.53)
    mid.y+=r(-.11,.38)*len
    const tip=mid.clone().addScaledVector(axis(angle+r(-.49,.49)),len*.5)
    tip.y+=r(-.09,.52)*len
    bough.tube([from,mid,tip],[rad*.31,rad*.18,rad*.066],far?3:5)
    shoot(tip,angle,r(-.33,.83),leafSize,hue,far)
    shoot(mid,angle+r(-1.7,1.7),r(-.13,1.1),leafSize*.87,hue,far)
    if(!far)shoot(tip,angle+r(-1.6,1.6),r(-.47,.76),leafSize*.82,hue,false)
   }
   shoot(part(1),a,r(-.07,.84),leafSize,hue,far)
  }
  sites.push([x,z])
 }
 // Frame the water with two mature trunks. A small break between their
 // crowns follows the incoming light from the upstream left hand slope.
 for(const row of [
  [-3.37,-1.16,13.8,.52,-1.19,1.1],[-5.39,-5.21,12.3,.34,-.74,.2],
  [-2.04,-7.93,9.9,.25,.67,-1.09],[-6.64,-9.3,13.7,.36,1.34,.6],
  [-4.01,-12.18,14.2,.31,1.27,-.8],[-.98,-14.5,9.7,.27,-1.33,.16],
  [5.91,-1.64,12.53,.45,1.71,.69],[7.47,-3.51,9.87,.29,1.78,-.65],
  [5.26,-6.52,10.2,.34,-1.8,-.6],[8.76,-8.44,14.41,.46,.48,-1.73],
  [6.43,-10.86,12.4,.36,.43,-1.07],[4.62,-14.62,11.88,.31,-1.36,-.37],
  [-3.21,-3.85,2.8,.07,.86,.45],[-1.3,-5.77,1.58,.041,-.3,.25],
  [5.59,-3.81,2.62,.059,-.67,-.34],[7.31,-6.37,3.62,.1,-.61,.93],
  [-4.28,-8.4,3.41,.1,.13,.38],[5.4,-9.27,1.79,.06,.4,.3]
 ])grow(...row)
 for(let i=0;i<175;i++){
  const z=r(-54,-9),x=r(-1,1)*(7-.49*z)
  if((x>-3.7&&x<7.7&&abs(z+12.6)<1.6)||bank(x,z)<1.22||sites.some(([X,Z])=>(x-X)**2+(z-Z)**2<8.4))continue
  if(abs(x-1.7)<3&&z< -26)continue
  const h=r(6.34,15.5)
  grow(x,z,h,r(.016,.039)*h,r(-2,2),r(-1.8,1.8))
 }
 for(const [w,mat] of [[trunk,mature],[bough,cedar],[twigs,mature]]){
  const mesh=new T.Mesh(w.bake(),mat)
  mesh.name='林木 · '+mat.name;mesh.receiveShadow=mesh.castShadow=true;group.add(mesh)
 }
 for(const {g,copies} of clusters){
  const mesh=new T.InstancedMesh(g,leaf,copies.length)
  mesh.name='林木 · 常绿阔叶'
  copies.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
  mesh.receiveShadow=mesh.castShadow=true;group.add(mesh)
 }
}
