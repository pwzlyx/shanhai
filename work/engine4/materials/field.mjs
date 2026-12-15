// Generate tileable material data once. RG stores signed height slopes, B
// relative pigment, A pore/varnish coverage. GPU filtering integrates the
// same features across distances, without per-fragment random numbers.
import * as T from 'three'
const {abs,floor,min,max,cos,sqrt}=Math
const unit=x=>min(1,max(0,x)),blend=(x,y,a)=>x+(y-x)*a
const ease=x=>x*x*(3-2*x),ramp=(a,b,x)=>ease(unit((x-a)/(b-a)))
const byte=x=>Math.round(255*unit(x))
const TAU=Math.PI*2
export function makeField(kind){
 const size=512,N=size*size,mask=size-1
 let seed=0x73a7c904
 const lattice=Float32Array.from({length:65536},()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)
 function value(x,y,w,h=w){
  x*=w;y*=h
  const i=floor(x),j=floor(y),a=ease(x-i),b=ease(y-j)
  const l=i&(w-1),r=(i+1)&(w-1),p=(j&(h-1))*256,q=((j+1)&(h-1))*256
  return blend(blend(lattice[p+l],lattice[p+r],a),blend(lattice[q+l],lattice[q+r],a),b)
 }
 const h=new Float32Array(N),data=new Uint8Array(4*N)
 function put(i,height,pigment,pore){
  h[i]=height
  data[4*i+2]=byte(.5+pigment)
  data[4*i+3]=byte(pore)
 }
 for(let i=0;i<N;i++){
  const u=(i&mask)/size,v=(i>>9)/size
  const a=value(u,v,4),b=value(v+.17,u,8),c=value(u,v,16)
  const sand=value(u,v,128),grain=value(u,v,256)
  if(kind==='wood'){
   // Fibre length runs along U. The annual bands bend around an elliptical
   // knot, opening occasional checks along the sapwood rather than across it.
   const radius=1-cos(TAU*(u-.64))+.43*(1-cos(TAU*(v-.52)))
   const knot=1-ramp(.004,.18,radius)
   const y=v+.056*a+.017*b+.005*c+.078*knot+.002*sand
   const fibre=value(u,y,8,128),curl=value(u,y,4,32),streak=value(u,y,32,256)
   const ring=.5*cos(TAU*(y*29+.44*curl+.23*fibre))
   const check=ramp(.195,.398,fibre+.2*streak)*ramp(-.27,.21,b+.41*curl)
   const peel=ramp(.11,.28,curl+.36*a+.21*sand+.062*grain)
   const core=knot*(.4+.6*cos(TAU*radius*29))
   put(i,.37*fibre+.19*ring-.67*check-.17*core-.29*peel+.18*curl+.08*streak,
    .26*fibre+.085*ring-.4*check+.21*curl+.075*streak-.13*core+.145*peel,
    .26+.17*a+.21*b+.48*peel+.35*check+.17*grain)
  }else if(kind==='earth'){
   // Aggregate rises out of a softer bed. Dark recessed lips and a pale
   // crown follow the same rounded fleck in all four channels.
   const z=value(u+.036*a+.014*c,v+.043*b,32)
   const edge=z+.18*sand+.065*grain
   const grit=ramp(.052,.31,edge),rim=ramp(.025,.101,edge)*(1-ramp(.105,.204,edge))
   const soil=value(u,v,64),pit=ramp(.19,.43,sand-.38*soil+.22*grain)
   put(i,.86*a+.59*c+.42*soil+.78*grit-.23*pit+.27*sand+.119*grain,
    .17*b+.137*c+.21*soil+.26*grit-.21*rim-.15*pit+.17*sand+.15*grain,
    .52+.34*a+.47*b+.23*c+.31*grit-.13*rim+.16*soil)
  }else{
   const x=u+.055*a+.023*b+.011*c+.002*sand
   const y=v-.034*b+.02*c+.006*value(v,u,32)+.0015*grain
   const lam=value(x,y,8,32),slate=value(x,y,32,64)
   const f=value(x+.17,y+.58,4,8)+.18*lam+.034*slate+.018*sand
   const seam=(1-ramp(.002,.024,abs(f)))*ramp(-.23,.27,c-.29*b)
   const quartz=(1-ramp(.004,.035,abs(f+.15)))*ramp(-.105,.24,b+.33*c)
   const fleck=ramp(.14,.37,sand+.34*grain+.37*slate)
   const pit=ramp(.21,.47,grain-.35*sand+.42*slate)
   const cavity=ramp(.19,.425,slate-.34*lam+.23*sand)
   put(i,.79*b+.62*lam+.41*slate+.27*sand+.13*grain-.75*seam+.14*quartz-.32*cavity-.24*pit,
    .144*b+.18*lam+.24*slate+.11*grain+.113*fleck+.22*quartz-.4*seam-.21*cavity-.22*pit,
    .5+.51*a+.39*b+.24*lam+.26*cavity+.26*pit-.23*quartz-.18*fleck)
  }
 }
 for(let i=0;i<N;i++){
  const x=i&mask,y=i-x
  const dx=h[y+((x-1)&mask)]-h[y+((x+1)&mask)],dy=h[(i-size)&(N-1)]-h[(i+size)&(N-1)]
  const k=.66/sqrt(1+dx*dx+dy*dy)
  data[4*i]=byte(.5+dx*k);data[4*i+1]=byte(.5+dy*k)
 }
 const map=new T.DataTexture(data,size,size,T.RGBAFormat)
 map.name='Shanhai material · '+kind
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true;map.anisotropy=4
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
