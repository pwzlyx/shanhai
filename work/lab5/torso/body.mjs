// Zheng V · One envelope for the rib cage, shoulder blades and both leg chains.
// Field primitives, surface nets and anterior reference masses adapted from
// v10/Shanhai-X-src/beast.js. Keep its front grid for an exact shoulder rebind.
import * as T from 'three'
const {abs,sqrt,sin,cos,min,max,exp}=Math
const V=(x,y,z)=>new T.Vector3(x,y,z),mix=(a,b,t)=>a+(b-a)*t
const s=t=>{t=max(0,min(1,t));return t*t*(3-2*t)}
const g=(x,w)=>exp(-x*x/(w*w))
const complete=new WeakSet()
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
function net(field,xs,ys,zs){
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
 return {pos,faces}
}
function range(from,to,step){
 const n=Math.ceil((to-from)/step)
 return Array.from({length:n+1},(_,i)=>mix(from,to,i/n))
}
function skin(){
 const {add,field}=muscleField()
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
 // Each leg is continuous from the sacrum to the hock. The long axis of
 // each volume is tilted to follow its bone in the V10 reference stance.
 add(.465,.154,-1.457,.399,.545,.573,-.38,.22)
 add(.569,-.214,-1.327,.425,.743,.558,-.39,.216)
 add(.696,-.269,-1.207,.301,.656,.402,-.51,.125)
 add(.681,-.375,-1.551,.263,.469,.286,-.39,.144)
 add(.592,-.496,-1.241,.337,.434,.385,-.404,.15)
 add(.656,-.649,-1.052,.252,.325,.294,-.38,.127)
 add(.657,-.793,-1.323,.247,.552,.248,1.195,.146)
 add(.643,-.899,-1.577,.192,.49,.193,1.117,.121)
 // Raised calcaneus, heel cord, metatarsal shaft and a widening pad.
 add(.617,-.991,-1.795,.173,.241,.182,.36,.099)
 add(.61,-1.267,-1.652,.159,.451,.165,-.523,.102)
 add(.603,-1.492,-1.511,.19,.272,.194,-.64,.098)
 const xs=range(-1.26,1.26,.048),ys=range(-1.84,1.15,.047)
 const base=range(-2.42,.09,.08)
 const zs=base.slice(0,-1).flatMap((z,i)=>z<-.68?[z,(z+base[i+1])*.5]:[z]).concat(range(.09,2.52,.046))
 return net(field,xs,ys,zs)
}

// Medium-scale landmarks. Displace the guard hairs in the same coordinate
// field as their follicles. The carpus and the hock stay at the IK endpoints.
function anatomy(p){
 const {x,y,z}=p,w=abs(x),d=Math.sign(x)
 const high=s((y+.25)*1.43)
 const crest=g(z-.835,.653)
 const blade=g(z-.83+.535*y,.283)*g(y-.256,.723)*s((w-.32)*2.1)
 const arm=s((w-.39)*1.84)*g(z-.928,.724)*s((y+1.48)*1.45)
 const ribs=g(z-.071,.569),waist=g(z+.584,.458),loin=g(z+1.18,.706)
 const flank=s((w-.12)*2.6)*g(y-.091,.639)
 const neck=g(z-1.765,.378)*s((y-.032)*1.71)
 const ridge=g(x,.237)*high
 p.y+=high*(.112+.152*crest+.085*loin)*s((2.013-z)*1.85)*s((z+2.34)*1.6)
 p.y+=ridge*(.058*crest+.036*loin)-.059*neck
 p.y+=s((-y-.093)*1.89)*s((.81-w)*2.23)*(.102*ribs+.141*waist+.097*loin)
 p.y+=.063*blade
 // Tuck the blade under, rather than above, the narrow axial crest.
 p.y-=.226*s((w-.253)*1.87)*g(z-.647,.673)*s((y-.197)*1.72)
 p.y-=.147*g(z-1.505,.563)*s((y-.111)*1.41)
 p.x+=d*(-.118*arm-.033*blade+flank*(.029*ribs-.079*waist+.028*loin))
 p.x-=d*.043*g(z-1.745,.414)*s((w-.23)*2.48)
 p.x+=d*flank*(.029*g(z+.034-.46*y,.147)-.019*g(z+.253-.46*y,.108))
 p.z+=arm*(.089*g(y-.025,.438)-.022*g(y+.817,.251))
 return p
}
function bindHind(actor,mesh){
 const old=mesh.skeleton,bones=old.bones.slice(),inverses=old.boneInverses.slice()
 const start=bones.length
 for(const f of actor.feet.filter(f=>!f.front)){
  for(const [parent,part] of [[f.upper,'股'],[f.lower,'胫'],[f.wrist,'跖']]){
   const b=new T.Bone()
   b.name='狰 · '+(f.side>0?'右':'左')+part
   parent.add(b)
   b.updateWorldMatrix(true,false)
   bones.push(b);inverses.push(b.matrixWorld.clone().invert())
   // Keep the solver nodes, never render the old overlapping tubes.
   for(const m of parent.children)if(m.isMesh)m.visible=false
  }
 }
 mesh.skeleton=new T.Skeleton(bones,inverses)
 return start
}
function weights(attrs,i,p,start){
 const {x,y,z}=p
 const side=x<0?start:start+3
 const outer=s((abs(x)-.063)*2.96)
 const leg=outer*s((-z-.346)*2.78)*s((.619-y)*.976)
 const shin=s((-y-.534-(z+1.014)*.651)*1.36)*s((-y-.35)*2.46)
 const wrist=s((-y-.845)*1.83)
 attrs.skinIndex.setXYZW(i,0,side,side+1,side+2)
 attrs.skinWeight.setXYZW(i,1-leg,leg*(1-shin)*(1-wrist),leg*shin*(1-wrist),leg*wrist)
}
// Solve on connected vertices. A Euclidean field alone drags the inside of
// each thigh across the belly in a long stride. Hold the dorsal midline and
// both pads fixed, letting the groin spread its deformation up the flank.
function softenHips(attrs,faces,start){
 const weight=attrs.skinWeight.array,position=attrs.position.array
 const ids=attrs.skinIndex.array,initial=weight.slice(),links=[],free=[]
 for(let i=0;i<position.length;i+=3){
  const x=position[i],y=position[i+1],z=position[i+2],u=i/3
  if(z>-.27||y>.59||y< -1.4||abs(x)<.032||ids[4*u+1]<start)continue
  links[u]=[]
  free.push(u)
 }
 for(let i=0;i<faces.length;i+=3){
  for(let k=0;k<3;k++){
   const a=faces[i+k],b=faces[i+(k+1)%3]
   if(!links[a])continue
   let dd=0
   for(let q=0;q<3;q++)dd+=(position[3*a+q]-position[3*b+q])**2
   links[a].push(4*b,1/(.00009+dd))
  }
 }
 for(const u of free){
  const ns=links[u]
  let sum=0
  for(let i=1;i<ns.length;i+=2)sum+=ns[i]
  for(let i=1;i<ns.length;i+=2)ns[i]/=sum
 }
 for(let it=0;it<94;it++){
  for(let i=0;i<free.length;i++){
   const u=free[i],j=u*4,n=links[u]
   const pin=.006+.107*s((-position[3*u+1]-.71)*1.58)
   for(let k=0;k<4;k++){
    let total=0
    for(let m=0;m<n.length;m+=2)total+=weight[n[m]+k]*n[m+1]
    weight[j+k]=mix(total,initial[j+k],pin)
   }
  }
 }
}
// Bend each five-vertex lock around a common follicle. The ruff is raised at
// the midline, then rolls down the shoulder blade and tapers into the flank.
function combRuff(attrs){
 const p=attrs.position
 for(let i=0;i<p.count;i+=5){
  const x=(p.getX(i)+p.getX(i+1))*.5,y=(p.getY(i)+p.getY(i+1))*.5,z=(p.getZ(i)+p.getZ(i+1))*.5
  const h=s((y-.54)*1.75)*(1-s((abs(x)-.31)*1.48))
  const length=(.77+.23*sin(i*.147))*(.55+.45*s((z+.07)*1.62))
  for(let j=2;j<5;j++){
   const k=i+j,t=j===4?1:.51
   const dx=p.getX(k)-x,dy=p.getY(k)-y,dz=p.getZ(k)-z
   const away=(.068-.021*h)*Math.sign(x)*s(abs(x)*4.1)
   p.setXYZ(k,x+.54*dx+t*length*away,
    y+.29*dy+t*length*mix(-.196,.067,h),
    z+.47*dz-t*length*(.036+.088*h))
  }
 }
}
// Reuse part of the raised mane budget for the cheek / neck overlap.
// The lower locks angle down and back, following the trapezius, with a
// little lift off the skin to keep their tips clear as the head turns.
function neckLocks(a,skin){
 const pick=[],p=a.position
 for(let i=0;i<skin.position.count;i++){
  const z=skin.position.getZ(i),y=skin.position.getY(i),x=abs(skin.position.getX(i))
  if(z>1.545&&z<1.951&&y>-.321&&y<.651&&x>.44)pick.push(i)
 }
 const n=V(),d=V(),origin=V(),w=V(),q=V()
 let seed=271
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<p.count;i+=5){
  if(p.getY(i)<.405||abs(p.getX(i))<.235||p.getZ(i)>1.475||random()>.55)continue
  const v=pick[Math.floor(random()*pick.length)]
  n.fromBufferAttribute(skin.normal,v)
  origin.fromBufferAttribute(skin.position,v).addScaledVector(n,-.014)
  const flare=.109+.104*s((origin.z-1.506)*4.19)
  const scale=.72+.52*random()
  d.set(Math.sign(origin.x)*flare,-.079-.147*random(),-.107-.112*random()).multiplyScalar(scale)
  d.addScaledVector(n,max(0,.042-d.dot(n)))
  w.crossVectors(d,n).normalize().multiplyScalar(.009+.013*random())
  for(let j=0;j<5;j++){
   const k=i+j,t=a.hairLayer.getX(k)
   q.copy(origin).addScaledVector(d,t).addScaledVector(w,a.hairWidth.getX(k))
   p.setXYZ(k,q.x,q.y,q.z)
   a.normal.copyAt(k,skin.normal,v)
   a.skinIndex.copyAt(k,skin.skinIndex,v)
   a.skinWeight.copyAt(k,skin.skinWeight,v)
   a.color.copyAt(k,skin.color,v)
  }
 }
}
// The posterior mesh is new. Replant the old guard-card budget on it,
// including the outsides of the thighs. Keep all five vertices on the same
// bone envelope as their follicle, even during a folded stride.
function rearGuards(cards,skin){
 const candidates=[],p=cards.position
 for(let i=0;i<skin.position.count;i++){
  if(skin.position.getZ(i)<-.248&&skin.position.getY(i)>-1.41)candidates.push(i)
 }
 let seed=87321
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const root=V(),n=V(),dir=V(),tan=V(),q=V()
 for(let i=0;i<p.count;i+=5){
  if((p.getZ(i)+p.getZ(i+1))*.5>-.26)continue
  const pick=Math.floor(random()*candidates.length),v=candidates[pick]
  candidates[pick]=candidates[candidates.length-1];candidates.pop()
  n.fromBufferAttribute(skin.normal,v)
  root.fromBufferAttribute(skin.position,v).addScaledVector(n,-.008)
  const low=s((.137-root.y)*1.6)
  dir.set(.02*root.x,-.059-.079*low,-.125+.072*low).multiplyScalar(.67+.48*random())
  dir.addScaledVector(n,.037-dir.dot(n))
  tan.crossVectors(dir,n).normalize().multiplyScalar(.005+.007*random())
  for(let j=0;j<5;j++){
   const k=i+j,t=cards.hairLayer.getX(k)
   q.copy(root).addScaledVector(dir,t).addScaledVector(tan,cards.hairWidth.getX(k))
   p.setXYZ(k,q.x,q.y,q.z)
   cards.normal.copyAt(k,skin.normal,v)
   cards.skinIndex.copyAt(k,skin.skinIndex,v)
   cards.skinWeight.copyAt(k,skin.skinWeight,v)
   cards.uv.setXY(k,skin.uv.getX(v),skin.uv.getY(v)+.041*t)
   cards.color.copyAt(k,skin.color,v)
  }
 }
}
// Blend the pad's upper arch into the carpus / metatarsus. Preserve the
// existing toe rings, floor contact, sole and moving paw transforms.
function easePads(actor,skin){
 const n=V(),axis=V()
 for(const {front,paw,height} of actor.feet){
  const m=(front?paw.children[0]:paw).children.find(c=>c.isMesh&&c.material.name==='mane')
  if(!m)continue
  const a=m.geometry.attributes
  const p=a.position
  for(let i=32*5;i<32*11;i++){
   const x=p.getX(i),y=p.getY(i)+(front?0:height),z=p.getZ(i)
   const t=s((y-.285)*4.86),f=s((y-.305)*6.8)
   const back=front?.019:.054
   p.setXYZ(i,x*(1+.155*t),p.getY(i)+.069*t,z*(1+.101*t)-back*t)
   n.fromBufferAttribute(a.normal,i)
   axis.set(x,.51*(z+.056),z+.056).normalize()
   n.lerp(axis,.78*f).normalize()
   a.normal.setXYZ(i,n.x,n.y,n.z)
  }
  p.needsUpdate=a.normal.needsUpdate=true
  m.geometry.computeBoundingSphere()
 }
 for(let i=0;i<skin.position.count;i++){
  const x=skin.position.getX(i),y=skin.position.getY(i),z=skin.position.getZ(i)
  if(y> -1.27)continue
  const z0=(z>0?1.25:-1.54)-.58*(y+1.44)
  n.fromBufferAttribute(skin.normal,i)
  axis.set(x-Math.sign(x)*(z>0?.672:.605),.56*(z-z0),z-z0).normalize()
  n.lerp(axis,.75*s((-y-1.27)*4.83)).normalize()
  skin.normal.setXYZ(i,n.x,n.y,n.z)
 }
}
export function refineTorso(actor){
 if(complete.has(actor))return actor
 const body=actor.root.getObjectByName('豹躯')
 const [m,guard,ruff]=['肩胛、胸廓与前肢','肩背底毛','鬃与胸饰毛'].map(key=>body.getObjectByName('狰 · '+key))
 const old=m.geometry.attributes
 const {pos,faces}=skin(),length=pos.length
 const geometry=new T.BufferGeometry(),attrs=geometry.attributes
 const offset=old.position.count-length
 for(const [key,a] of Object.entries(old)){
  const buffer=new a.array.constructor(length*a.itemSize)
  geometry.setAttribute(key,new T.BufferAttribute(buffer,a.itemSize,a.normalized))
 }
 const hind=bindHind(actor,m)
 const color=new T.Color(0xba6b3a),cream=new T.Color(0xe3cfa9),tone=new T.Color()
 for(let i=0;i<length;i++){
  const p=pos[i],j=i+offset
  if(p.z>-.25){
   if(j<0||abs(old.position.getZ(j)-p.z)>.18)throw Error('V10 shoulder grid mismatch')
   for(const key in attrs)attrs[key].copyAt(i,old[key],j)
   p.fromBufferAttribute(old.position,j)
  }else{
   const {x,y,z}=p
   const k=s((.584-abs(x))*3.48)*s((-y-.21)*3.21)
   tone.copy(color).lerp(cream,k).multiplyScalar(.93+.067*cos(z*4+y*2))
   attrs.color.setXYZ(i,tone.r,tone.g,tone.b)
   attrs.coatRegion.setX(i,2)
   attrs.hairLayer.setX(i,-1)
   attrs.uv.setXY(i,x*.53-.19*y*Math.sign(x),z*.294+.046*y+.063*x)
   weights(attrs,i,p,hind)
   p.x*=1-.081*g(z+.652,.611)*g(y-.047,.631)*s((z+.98)*2.13)
  }
  anatomy(p)
  attrs.position.setXYZ(i,p.x,p.y,p.z)
 }
 softenHips(attrs,faces,hind)
 geometry.setIndex(faces)
 geometry.computeVertexNormals()
 easePads(actor,attrs)
 geometry.computeBoundingSphere()
 geometry.computeBoundingBox()
 m.geometry.dispose()
 m.geometry=geometry
 const p=V()
 for(const layer of [guard,ruff]){
  const a=layer.geometry.attributes
  layer.skeleton=m.skeleton
  for(let i=0;i<a.position.count;i++){
   p.fromBufferAttribute(a.position,i)
   anatomy(p)
   a.position.setXYZ(i,p.x,p.y,p.z)
  }
  if(layer===ruff){combRuff(a);neckLocks(a,attrs)}
  else rearGuards(a,attrs)
  a.position.needsUpdate=true
  layer.geometry.computeBoundingSphere()
  layer.geometry.computeBoundingBox()
 }
 complete.add(actor)
 return actor
}
