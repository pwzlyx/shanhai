import * as T from 'three'

// A single stone span. Local x follows the path, +z faces downstream.
export function bridge(){
 const root=new T.Group()
 root.name='涧口 · 旧石桥';root.position.set(2.05,0,-12.6)
 const {sin,cos,abs,sqrt,min,max,PI}=Math
 let seed=731
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const xyz=[],rgb=[],ids=[]
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
 const gray=[.205,.213,.187],lichen=[.095,.123,.045],verm=[.254,.039,.024]
 function vertex(p,tone,cloth){
  const [x,y,z]=p
  const patch=sin(3.16*x+2*y+z)+.65*sin(5.2*y-9.4*x+8*z)+.41*sin(27*x+22*z+17*y)
  const moss=cloth?0:min(.95,max(0,patch*.54+.12+.42*(y<.48)))
  const hue=cloth?verm:mix(gray,lichen,moss)
  const damp=cloth?1:.52+.48*T.MathUtils.smoothstep(y,-.16,.46)
  const gain=tone*damp*(.85+.23*rnd()+.062*sin(15*y-18*x))
  xyz.push(x,y,z);rgb.push(...hue.map(v=>gain*v))
 }
 function quad(a,b,c,d,tone=1,cloth=false){
  const n=xyz.length/3
  for(const v of [a,b,c,d])vertex(v,tone,cloth)
  ids.push(n,n+1,n+2,n,n+2,n+3)
 }
 // Front and rear inset faces with chipped bevels. Polygons are CCW in XY.
 function stone(poly,half,tone,z=0,bevel=.014){
  const center=poly.reduce(([x,y],v)=>[x+v[0]*.25,y+v[1]*.25],[0,0])
  const inner=poly.map(p=>mix(p,center,.045+.064*rnd()))
  const layer=(a,t)=>a.map(([x,y])=>[x,y,z+t])
  const f=layer(inner,half),b=layer(inner,-half),u=layer(poly,half-bevel),v=layer(poly,-half+bevel)
  quad(...f,tone);quad(...b.reverse(),tone*.93);b.reverse()
  for(let i=0;i<4;i++){
   const j=(i+1)%4,k=i===0?.69:i===2?1.03:.79
   quad(u[i],u[j],f[j],f[i],tone*k)
   quad(v[j],v[i],b[i],b[j],tone*k)
   quad(u[j],u[i],v[i],v[j],tone*k)
  }
 }
 const deck=x=>1.70-(x<0?.060:.081)*x*x
 const vault=(a,t)=>[(2.12+t*.329)*sin(a),-.12+(1.33+t*.328)*cos(a)]
 // The dark liner closes the joints between individually cut voussoirs.
 for(let i=0;i<29;i++){
  const a=(i/29-.5)*PI,b=((i+1)/29-.5)*PI
  const key=i===14
  stone([vault(a,.04),vault(b,.04),vault(b,.98),vault(a,.98)],.842,.22)
  const t=.0039
  stone([vault(a+t,key?-.065:0),vault(b-t,key?-.065:0),vault(b-t,1),vault(a+t,1)],
   .894+.019*rnd()+(key?.04:0),(.71+rnd()*.42)*(key?1.15:1),0,.024)
 }
 // Spandrels and abutments. Stagger the bed joints and bury the foundations.
 const spring=y=>y<-.12?2.135:2.411*sqrt(max(0,1-((y+.12)/1.605)**2))
 for(const s of [-1,1]){
  const end=s<0?4.55:4.45
  const reach=y=>min(end,sqrt(max(0,(1.574-y)/(s<0?.06:.081))))
  function course(a,b,lo,hi,half,tone){
   const p=[[s*a[0],lo],[s*b[0],lo],[s*b[1],hi],[s*a[1],hi]]
   stone(s<0?p.reverse():p,half,tone)
  }
  for(let i=0;i<13;i++){
   const lo=-.94+.19*i,hi=lo+.19
   const L=[spring(lo),spring(hi)],R=[reach(lo),reach(hi)]
   if(R[0]<=L[0])continue
   course(L,R,lo,hi,.757,.32)
   const count=max(1,Math.round((R[0]-L[0])/.48))
   let last=L
   for(let j=1;j<=count;j++){
    const u=j===count?1:(j+.53*(rnd()-.5))/count
    const next=mix(L,R,u)
    course(last.map(x=>x+.006),next.map(x=>x-.006),lo+.006,hi-.006,.804+.027*rnd(),.61+.42*rnd())
    last=next
   }
  }
  // Sloping paving on the crown, shallow treads down to the dirt paths.
  for(let i=0;i<16;i++){
   const a=s*i*end/16,b=s*(i+1)*end/16
   const top=i<6?deck(b):deck(.58*a+.42*b)
   const p=[[a,deck(a)-.226],[b,deck(b)-.224],[b,top],[a,i<6?deck(a):top]]
   stone(s<0?p.reverse():p,.93+.012*rnd(),.86+.27*rnd(),0,.018)
  }
 }
 // Eight-sided shafts, stepped bases and softly flared lotus-bud finials.
 function pillar(x,y,z){
  let ring
  const lean=.019*(rnd()-.5)
  for(const [h,r] of [[-.11,.132],[.104,.132],[.132,.1],[.155,.097],[.17,.085],[.532,.075],[.548,.099],[.585,.099],[.605,.065],[.635,.085],[.69,.067],[.737,.009]]){
   const row=Array.from({length:8},(_,i)=>{
    const a=PI*(i+.5)/4
    return [x+r*cos(a)+lean*h,y+h,z+r*sin(a)]
   })
   if(ring)for(let i=0;i<8;i++){
    const j=(i+1)%8
    quad(ring[i],row[i],row[j],ring[j],h>.59?1.04:.87)
   }
   ring=row
  }
 }
 const posts=[-3.61,-2.54,-1.31,0,1.31,2.54,3.61]
 for(const z of [-.772,.772]){
  for(let i=0;i<posts.length;i++){
   const x=posts[i],u=posts[i+1]
   pillar(x,deck(x),z)
   if(u==null)continue
   for(const [h,r,w] of [[.068,.086,.096],[.456,.057,.066]]){
    const y=deck(x)+h,v=deck(u)+h
    stone([[x,y-r],[u,v-r],[u,v+r],[x,y+r]],w,.83+.13*rnd(),z,.012)
   }
  }
 }
 // Two worn strips tied around just one downstream post.
 for(let side of [-1,1]){
  let last
  for(let j=0;j<=23;j++){
   const t=j/23,k=1.31+.11*sin(t*4.9)+side*(.027+.065*t)
   const y=deck(1.31)+.57-t*(side<0?.72:.54)
   const z=.857+.08*t+.038*sin(7*t)
   const row=[-1,0,1].map(q=>[k+.037*q*(1-.3*t),y+.018*q*sin(t*6),z+.016*cos(8*t+q)])
   if(last)for(let i=0;i<2;i++)quad(last[i],row[i],row[i+1],last[i+1],.81+.13*sin(i+9*t),true)
   last=row
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geometry.setIndex(ids);geometry.computeVertexNormals();geometry.computeBoundingSphere()
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide})
 const m=new T.Mesh(geometry,mat)
 m.name='青石 · 券拱与栏柱';m.receiveShadow=m.castShadow=true
 root.add(m)
 return root
}
