// This lab consumes the unmodified V10 rig. Only the second instance is sculpted.
import {makePalm} from './palm.mjs'
import * as T from 'three'
import { makeBeast } from '../../v10/Shanhai-X-src/beast.js'
const clay=new T.MeshBasicMaterial()
const surfaces=()=>Object.fromEntries('coat spotted tail skin wet eyes keratin enamel'.split(' ').map(n=>[n,clay]))
const {sin,cos,PI,abs,exp}=Math
export const poses=[
 {name:'站定',state:'idle'},
 {name:'抬掌',state:'wind',move:'claw',t:.72},
 {name:'跨步',state:'chase'}
]
export const bodyName='狰 · 肩胛、胸廓与前肢'
function reshape(mesh){
 const p=mesh.geometry.attributes.position
 // Sculpt either side of the scapular spine and olecranon in bind space.
 // The midline, posterior body and skin attachment weights stay intact.
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),u=abs(x),y=p.getY(i),z=p.getZ(i)
  if(z<0||z>1.98||u<.18)continue
  const gauss=(a,b,c,d,e,f)=>exp(-(((u-a)/d)**2+((y-b)/e)**2+((z-c)/f)**2))
  const ridge=gauss(.843,.327,.93-.53*y,.215,.6,.15)
  const valley=gauss(.89,.251,.69-.53*y,.26,.52,.155)
  const triceps=gauss(.96,-.293,.735-.25*y,.276,.369,.236)
  const axilla=gauss(.416,-.552,.973,.207,.42,.251)
  const elbow=gauss(.734,-.832,.414,.245,.192,.232)
  const cut=gauss(.997,-.661,.843,.193,.22,.19)
  const extensor=gauss(.872,-1.04,.984,.188,.332,.274)
  const wrist=gauss(.69,-1.436,1.274,.523,.278,.331)
  p.setXYZ(i,x+Math.sign(x)*(.099*ridge-.062*valley+.078*triceps+.078*axilla-.075*cut+.053*extensor-.225*wrist*(u-.68)),
   y+.086*ridge+.077*axilla-.043*elbow,z-.144*elbow-.051*axilla+.038*extensor-.18*wrist*(z-1.247))
 }
 mesh.geometry.computeVertexNormals()
}
// Closed section loft. Control rows give center XYZ and two radii.
// Vertical sections sweep up the palm. Transverse sections run along each digit.
function loft(parent,name,rows,vertical=false,n=20,sub=3){
 const pos=[],idx=[],end=(rows.length-1)*sub
 for(let r=0;r<=end;r++){
  const k=Math.min(rows.length-2,Math.floor(r/sub)), t=r/sub-k
  const [x,y,z,rx,ry]=rows[k].map((b,j)=>{
   const a=rows[Math.max(0,k-1)][j],c=rows[k+1][j],d=rows[Math.min(rows.length-1,k+2)][j]
   return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
  })
  for(let i=0;i<n;i++){
   const a=i*PI*2/n,u=Math.max(.0001,rx)*cos(a),v=Math.max(.0001,ry)*sin(a)
   pos.push(x+u,y+(vertical?0:v),z+(vertical?-v:0))
   if(r){
    const j=n*(r-1)+i,l=n*(r-1)+(i+1)%n
    idx.push(j,l,j+n,l,l+n,j+n)
   }
  }
 }
 for(let i=1;i<n-1;i++)idx.push(0,i+1,i,end*n,end*n+i,end*n+i+1)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setIndex(idx);g.computeVertexNormals()
 const m=new T.Mesh(g,clay)
 parent.add(m);m.name=name
 return m
}
function replacePaw(foot){
 const d=foot.side
 foot.paw.clear();foot.wrist.clear()
 const bed=new T.Group();bed.position.y=-.226;foot.paw.add(bed)
 loft(foot.wrist,'腕骨',[[0,-1.33,.04,.112,.094],[0,-.92,.033,.198,.177],[0,-.31,-.019,.183,.193],
   [.016*d,-.04,-.022,.189,.208],[0,.32,-.016,.149,.171],[0,.71,-.026,.083,.075]],true,26)
 const palm=makePalm(bed,clay)
 const heel=loft(bed,'掌垫',[[0,0,-.042,.205,.152],[0,.015,-.034,.257,.179],[0,.082,-.013,.277,.221],[0,.151,.005,.204,.175]],true)
 const dew=loft(bed,'悬趾',[[-.23*d,.233,-.021,.002,.002],[-.233*d,.271,.006,.032,.029],[-.199*d,.346,.001,.052,.057],[-.103*d,.39,.007,.037,.041]],true,14)
 const toes=[]
 for(const i of [-1.5,-.5,.5,1.5]){
  const middle=abs(i)<1,w=middle?.125:.112,f=middle?.474:.341
  const digit=new T.Group()
  bed.add(digit)
  const pad=loft(digit,'趾垫',[[0,0,f-.047,w*.61,.081],[0,.019,f-.044,w*.74,.101],[0,.072,f-.041,w*.85,.123],[0,.138,f-.021,w*.57,.102]],true,18)
  const claw=loft(digit,'硬爪',[[0,.212,f+.036,.062,.066],[0,.228,f+.1,.073,.074],[0,.215,f+.143,.065,.068],
   [.006*i,.183,f+.2,.048,.052],[.012*i,.128,f+.237,.033,.038],[.016*i,.064,f+.254,.014,.022],[.018*i,.023,f+.252,.001,.002]],false,16)
  toes.push({digit,claw,pad,i})
 }
 foot.contact=pressure=>{
  heel.scale.set(1+.062*pressure,1-.14*pressure,1+.032*pressure)
  palm.load(pressure)
  for(const {digit,claw,pad,i} of toes){
   digit.position.x=i*(.209+.045*pressure)
   digit.rotation.y=i*(.035+.061*pressure)
   pad.scale.set(1+pressure*.137,1-.176*pressure,1+.085*pressure)
   pad.position.z=-.017*pressure
   claw.position.set(0,-.014*pressure,.01*pressure)
  }
 }
 return {bed,toes,heel,palm,dew}
}
export function makePair(){
 const a=makeBeast({surfaces}),b=makeBeast({surfaces})
 reshape(b.root.getObjectByName(bodyName))
 b.study=b.feet.slice(0,2).map(replacePaw)
 return [a,b]
}
export function pose(actor,id){
 actor.reset()
 if(id===2)for(let i=0;i<=33;i++)actor.update({state:'chase',time:i/60,dt:1/60,x:0,z:4.64*i/60,a:0,speed:.815})
 else actor.update({...poses[id],time:1.23,dt:1/60,x:0,z:0,a:0})
 actor.root.updateMatrixWorld(true)
}
// Evaluate real skinned positions. Omit the same groom-only faces as V10's clay view.
export function snapshot(actor){
 const v=new T.Vector3(),parts=[]
 actor.root.traverseVisible(m=>{
  if(!m.isMesh||m.userData.groom)return
  const g=m.geometry,idx=g.index.array.subarray(0,m.userData.skinIndexCount??g.index.count)
  const pts=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<pts.length/3;i++)m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).toArray(pts,i*3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pts,3))
  geo.setIndex(new T.BufferAttribute(idx,1));geo.computeVertexNormals()
  parts.push({pts,normals:geo.attributes.normal.array,idx,name:m.name})
 })
 return parts
}
