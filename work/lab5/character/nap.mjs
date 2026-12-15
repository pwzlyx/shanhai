// Recomb the original card budget onto actual facial landmarks.
// Sample the sculpt per strand, avoiding the old horizontal bands of roots.
import * as T from 'three'
const {PI,sin,cos,floor,abs,max}=Math
const V=(...v)=>new T.Vector3(...v)
export function groomFace(actor,skin){
 let state=31165
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 const skinPosition=skin.geometry.attributes.position
 const sample=i=>V().fromBufferAttribute(skinPosition,i)
 function interpolate(r,c,start=0,stride=145){
  let i=start+floor(r)*stride+floor(c)
  const s=c-floor(c),t=r-floor(r)
  return sample(i).lerp(sample(i+1),s).lerp(sample(i+stride).lerp(sample(i+stride+1),s),t)
 }
 const col=new T.Color()
 // Cluster strands around scattered follicles. Keep each cluster aligned
 // with a local flow, then break up its tip with independent fine hairs.
 const locks=Array.from({length:294},()=>{
  const f=rand()
  return {row:9+33*f,col:36+17*rand(),fall:.24+.75*rand(),len:.14+.21*rand(),splay:.017+.121*rand()}
 })
 for(const n of ['狰 · 颊毛与眉弓底毛','狰 · 颊毛大束']){
  const mesh=actor.root.getObjectByName(n),g=mesh.geometry
  const {position:p,color,normal,hairLayer,hairWidth,uv}=g.attributes
  const idx=[]
  function strand(i,root,dir,n,radius,hex,bow,region=1){
   n.normalize()
   const w=V().crossVectors(n,dir).normalize(),l=dir.length()
   col.setHex(hex).multiplyScalar(.79+.34*rand())
   const a=rand(),b=rand()
   for(const [k,t,h] of [[0,0,1],[1,0,-1],[2,.48,.57],[3,.48,-.57],[4,1,0]]){
    const r=root.clone().addScaledVector(w,radius*h).addScaledVector(dir,t).addScaledVector(n,4*bow*t*(1-t)-.002*(1-t))
    const no=n.clone().addScaledVector(w,.081*h).normalize()
    p.setXYZ(i+k,r.x,r.y,r.z);normal.setXYZ(i+k,no.x,no.y,no.z)
    color.setXYZ(i+k,col.r,col.g,col.b)
    g.attributes.coatRegion.setX(i+k,region);hairLayer.setX(i+k,t);hairWidth.setX(i+k,h);uv.setXY(i+k,a+h*radius,b+t*l*.5)
   }
   idx.push(i,i+1,i+2,i+2,i+1,i+3,i+2,i+3,i+4)
  }
  for(let i=0;i<p.count;i+=5){
   const d=i%10?1:-1,t=rand(),k=rand(),l=rand(),q=rand()
   if(n==='狰 · 颊毛大束'){
    const a=locks[floor(t*locks.length)],row=a.row+(k-.5)*3.7,x=a.col+(l-.5)*2.2
    const r=interpolate(row,72+d*x),cool=r.y<-.107
    const dir=V(d*(a.splay+.029*q),-(.018+.23*a.fall)*(cool?1.:.4),-a.len).multiplyScalar(.73+.48*q)
    const h=V(.87*d,cool?-.48:-.13,.38)
    strand(i,r,dir,h,.003+.009*rand(),cool?0xe3c79d:0x994123,.026)
   }else if(t<.164){
    // Fine inner ear fans bend upward along the rim and vary in length.
    const base=d>0?13128:12505,ang=k*2*PI
    const r=interpolate(2.18+2.65*q,k*28,base,29)
    const dir=V(d*(-.045*cos(ang)-.047+.073*q),.065-.047*sin(ang)+.053*(k-.5),.059+.032*sin(ang)).multiplyScalar(.235+1.346*l)
    strand(i,r,dir,V(d*.18,.17,1),.0012+.0025*q,rand()<.52?0x604226:0xc59e6c,.025,4)
   }else if(t<.269){
    const base=d>0?13128:12505,ang=k*2*PI
    const r=interpolate(4.385+2.068*q,k*28,base,29)
    const dir=V(d*(.016+.028*cos(ang)),.012+.047*l,-.041-.026*q)
    strand(i,r,dir,V(.74*d*cos(ang),sin(ang),.46),.0014+.0034*q,0xc89d6f,.006,4)
   }else if(t<.462){
    // The crown locks follow the skin under the keratin socket. Randomize
    // both their roots and rake to break the continuous crown seam.
    const r=interpolate(53.2+8.54*q,72+d*(3+31*l))
    const n=V(.36*d,.766,.47)
    const dir=V(d*(.02+.061*k),.03+.086*l,-.086-.117*q)
    strand(i,r,dir,n,.0028+.0049*rand(),k>.42?0x9b462a:0x542818,.01)
   }else if(t<.588){
    // Long copper guard hairs around the base of the auricle.
    const r=interpolate(29+22*l,72+d*(41+14*k))
    const dir=V(d*(.044+.053*q),-.053+.14*l,-.12-.132*q)
    strand(i,r,dir,V(d*.78,.26,.48),.003+.006*rand(),rand()<.28?0x452218:0xa64524,.014)
   }else if(t<.67){
    const angle=.269+2.196*k,u=cos(angle),v=sin(angle)
    const base=d>0?13476:12853,r=interpolate(1.28+2.25*q,angle/(2*PI)*54,base,55)
    const dir=V(d*(.012+.025*l),.016+.017*k,-.029-.032*q)
    strand(i,r,dir,V(d*.52,.21,.827),.001+.0021*q,u>.12?0x9e5426:0x925937,.004)
   }else if(t<.849){
    const r=interpolate(45+8*k,72+d*(13+21*l))
    const dir=V(d*(.032+.044*q),.013+.016*l,-.027-.055*k)
    strand(i,r,dir,V(.41*d,.32,.82),.0013+.0023*q,0xc78953,.003)
   }else {
    const r=interpolate(10+16*k,72+d*(26+20*l))
    const dir=V(.048*d,-.035-.042*l,-.086-.114*q)
    strand(i,r,dir,V(d*.771,-.41,.39),.002+.004*rand(),0xe5c597,.005)
   }
  }
  g.setIndex(idx)
  for(const a of Object.values(g.attributes))a.needsUpdate=true
  g.computeBoundingSphere();g.computeBoundingBox()
 }
}
