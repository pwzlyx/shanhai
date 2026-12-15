// A low pad carries the load while fur descends almost to ground level.
// Reuse the existing two material slots and the weight response of each paw.
import * as T from 'three'
const {sin,cos,PI,abs}=Math
function shell(mesh,y0){
 const pos=[],rgb=[],uv=[],idx=[],layer=[],width=[],guards=[]
 let skinCount=0
 const colour=new T.Color()
 const push=(x,y,z,c,u,v,l=-1,w=0,gain=1)=>{
  const n=pos.length/3
  pos.push(x,y+y0,z);colour.setHex(c)
  rgb.push(colour.r*gain,colour.g*gain,colour.b*gain)
  uv.push(u,v);layer.push(l);width.push(w)
  return n
 }
 function ring(rows,n=18){
  const start=pos.length/3
  for(const [r,[x,y,z,w,d,c]] of rows.entries()){
   for(let j=0;j<n;j++){
    const a=2*PI*j/n,a1=x+w*cos(a),a2=z-d*sin(a)
    const k=push(a1,y,a2,c,.72*a1+.19*a2,.75*y+.33*a2)
    if(r){
     const next=start+r*n+(j+1)%n
     idx.push(k-n,next-n,k,next-n,next,k)
    }
   }
  }
  for(let j=1;j<n-1;j++){
   const end=start+(rows.length-1)*n
   idx.push(start,start+j+1,start+j,end,end+j,end+j+1)
  }
 }
 function fur(x,y,z,dx,dy,dz,r,c){
  if(!skinCount)skinCount=idx.length
  const norm=new T.Vector3(dx*.65,.029,dz*.8).normalize()
  const tangent=new T.Vector3(norm.z,0,-norm.x).normalize()
  const start=pos.length/3
  for(const [t,a] of [[0,-1],[0,1],[.54,-.61],[.54,.61],[1,0]]){
   const i=push(x+t*dx+a*tangent.x*r,y+t*dy,z+t*dz+a*tangent.z*r,c,x*.7+t*.019,y*.6+t*.03,t,Math.round(a*127),.78+.22*t)
   guards.push([i,norm])
  }
  idx.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4)
 }
 function finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(guards.length){
   mesh.userData.skinIndexCount=skinCount
   g.setAttribute('hairLayer',new T.Float32BufferAttribute(layer,1))
   g.setAttribute('hairWidth',new T.Int8BufferAttribute(width,1,true))
   g.setAttribute('coatRegion',new T.Uint8BufferAttribute(new Uint8Array(layer.length),1))
  }
  g.setIndex(idx);g.computeVertexNormals()
  for(const [i,v] of guards)g.attributes.normal.setXYZ(i,v.x,v.y,v.z)
  g.computeBoundingSphere();mesh.geometry=g
 }
 return {ring,fur,finish}
}
export function reshapePaws(actor){
 for(const {paw,wrist,front,side,height} of actor.feet){
  // The original wrist overlap protrudes beyond a narrower metacarpal.
  // Keep its pivot and rig length, only tuck the cuff under both skins.
  if(front)for(const m of wrist.children)if(m.isMesh)m.geometry.scale(.616,.717,.611)
  const node=front?paw.children[0]:paw
  const [coat,sole]=node.children.filter(m=>m.isMesh)
  const shift=front?0:-height
  const a=shell(coat,shift),b=shell(sole,shift)
  const warm=0xc89762,pale=0xe0bd8f,shade=0x927044,earth=0x91562c
  const chocolate=0x382921,dark=0x1d1612
  const k=front?1:.9
  let seed=1343+(side>0?931:0)
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  // Broad metacarpal arch, pulled back under the wrist at the top.
  a.ring([[0,.009,-.034,.192*k,.167,shade],[0,.026,-.027,.254*k,.212,warm],
   [0,.071,-.024,.291*k,.247,pale],[0,.147,.011,.321*k,.274,pale],
   [0,.243,.035,.333*k,.282,warm],[0,.307,.023,.318*k,.27,warm],
   [0,.365,-.004,.287*k,.242,earth],[0,.404,-.028,.233*k,.208,earth],
   [0,.441,-.056,.183*k,.168,earth],[0,.481,-.079,.119*k,.112,earth],
   [0,.516,-.098,.054*k,.052,earth]],32)
  b.ring([[0,0,-.042,.156*k,.149,dark],[0,.006,-.043,.193*k,.174,chocolate],
   [0,.023,-.039,.21*k,.18,chocolate],[0,.05,-.029,.15*k,.146,dark]],22)
  const buds=[]
  for(const i of [-1.5,-.5,.5,1.5]){
   const middle=abs(i)<1
   const x=i*.17*k,z=(middle?.327:.237)*k+.011*side*i
   const w=(middle?.096:.09)*k,h=middle?1:.883,d=(middle?.171:.158)*k
   const row=(t,y,off,r,l,c)=>[x*t,y*h,z+off*d,r*w,l*d,c]
   a.ring([row(1,.008,0,.62,.666,shade),row(1,.024,.032,.79,.84,pale),
    row(1,.065,.061,.918,.943,pale),row(1,.115,.063,.975,.983,pale),
    row(.991,.175,.014,1,.979,pale),row(.977,.23,-.088,.99,.949,pale),
    row(.952,.278,-.224,.946,.929,warm),row(.912,.321,-.431,.884,.94,warm),
    row(.86,.354,-.636,.781,.918,warm),row(.77,.383,-.894,.663,.836,warm),
    row(.673,.4,-1.13,.456,.611,earth),row(.58,.392,-1.435,.252,.372,earth)],22)
   b.ring([row(1,0,0,.507,.549,dark),row(1,.006,.01,.58,.618,chocolate),
    row(1,.018,0,.612,.643,chocolate),row(1,.038,0,.479,.523,dark)],14)
   // The hooked tip emerges through a short slit near the bottom of the digit.
   b.ring([row(1,.023,1.001,.012,.007,0x8d6d4e),row(1,.04,1.013,.077,.036,0x815c39),
    row(1,.064,1.017,.137,.062,chocolate),row(1,.097,.984,.175,.084,chocolate),
    row(1,.126,.911,.202,.094,dark),row(1,.154,.802,.203,.103,dark)],10)
   buds.push({x,z,w,h,d})
  }
  for(const {x,z,w,h,d} of buds)for(let i=0;i<158;i++){
   const theta=(rand()-.5)*3.36,t=rand()
   const sx=sin(theta),sz=cos(theta)
   const y=(.103+.221*t)*h
   const xx=x*(1-.077*t)+sx*w*(.914-.031*t)
   const zz=z+d*(sz*(.959-.063*t)+.059-.444*t*t)
   a.fur(xx,y,zz,sx*(.012+.009*rand()),-(.039+.026*rand())*h,sz*.026+.009*t,.003+rand()*.005,i%5?pale:warm)
  }
  a.finish();b.finish()
 }
}
