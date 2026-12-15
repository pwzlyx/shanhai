// 雨后山门。UVs are in metres. All texture data is generated on the CPU.
// Vertex colours supply the local hue, texture RGB multiplies it in linear light.
import * as T from 'three'
const {floor,cos,sin,sqrt,abs,min,max}=Math,TAU=Math.PI*2
const sat=x=>max(0,min(1,x)),byte=x=>Math.round(255*sat(x))
const smooth=x=>x*x*(3-2*x)
const ramp=(a,b,x)=>smooth(sat((x-a)/(b-a)))

function lattice(seed){
 const values=new Float32Array(65536)
 for(let i=0;i<values.length;i++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  values[i]=seed/4294967296-.5
 }
 // Integer numbers of cells in both directions keep derivatives continuous
 // across tile boundaries, also when the sampling domain is warped.
 return (u,v,n,m=n)=>{
  const x=u*n,y=v*m,i=floor(x),j=floor(y)
  const a=smooth(x-i),b=smooth(y-j)
  const lo=(j&(m-1))<<8,hi=((j+1)&(m-1))<<8,l=i&(n-1),r=(i+1)&(n-1)
  const p=values[lo+l],q=values[hi+l]
  return (p+a*(values[lo+r]-p))*(1-b)+(q+a*(values[hi+r]-q))*b
 }
}

function texture(name,data,w,h,dx,dz){
 const t=new T.DataTexture(data,w,h,T.RGBAFormat)
 t.name=name
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.repeat.set(1/dx,1/dz)
 t.generateMipmaps=true;t.anisotropy=4
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.needsUpdate=true
 return t
}

function bake(name,w,h,dx,dz,paint){
 const albedo=new Uint8Array(4*w*h),normal=new Uint8Array(4*w*h),rough=new Uint8Array(4*w*h)
 const height=new Float32Array(w*h)
 let i=0
 function put(y,base,r,tint=0,green=0){
  const o=i*4
  height[i]=y
  albedo[o]=byte(base+tint);albedo[o+1]=byte(base+green);albedo[o+2]=byte(base-tint);albedo[o+3]=255
  rough[o]=rough[o+1]=rough[o+2]=byte(r);rough[o+3]=255
 }
 for(let j=0;j<h;j++)for(let k=0;k<w;k++,i++)paint(k/w,j/h,put)
 // Heights in millimetres, differentiated in physical space. Positive
 // green points to +V (the first row of DataTexture is V=0).
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=4*(x+y*w)
  const u=(height[y*w+((x-1)&(w-1))]-height[y*w+((x+1)&(w-1))])*w/(2000*dx)
  const v=(height[x+((y-1)&(h-1))*w]-height[x+((y+1)&(h-1))*w])*h/(2000*dz)
  const scale=.5/sqrt(1+u*u+v*v)
  normal[p]=byte(.5+u*scale);normal[p+1]=byte(.5+v*scale)
  normal[p+2]=byte(.5+scale);normal[p+3]=255
 }
 return {
  map:texture(name+' · 色',albedo,w,h,dx,dz),
  normalMap:texture(name+' · 法线',normal,w,h,dx,dz),
  roughnessMap:texture(name+' · 粗糙度',rough,w,h,dx,dz)
 }
}

export function makeMaterials(){
 const n=lattice(0x926a7b)
 const granite=bake('斑晶花岗岩',512,512,1.92,1.92,(u,v,put)=>{
  const a=n(u,v,4),b=n(v,u,8),c=n(u,v,16),s=n(v,u,64)
  const fine=n(u,v,256),g=n(v+.238,u+.143,128)
  const warp=.061*a+.028*b+.013*c+.005*g
  const plane=n(u+warp,v-.6*warp,4,8)+.19*c+.064*g+.034*fine
  const split=(1-ramp(.001,.018,abs(plane)))*ramp(-.23,.25,b-.32*s)
  const vein=(1-ramp(.006,.041,abs(plane+.17)))*ramp(-.2,.2,c+b)
  const mica=ramp(.15,.37,g+.32*fine+.15*s)
  const pit=ramp(.23,.48,fine-.23*g+.29*s)
  const wet=1-ramp(-.26,.19,a+.48*b+.22*c+.14*s+.08*fine)
  const value=.94+.20*b+.21*c+.18*g+.19*s+.27*fine+.16*mica+.24*vein-.36*pit-.48*split-.155*wet
  put(3.8*a+2.7*b+1.9*c+.87*s+.53*g+.29*fine-.71*pit-1.52*split+.39*vein,
    value,.71-.44*wet+.17*g-.08*mica+.12*pit,.062*c-.07*wet+.04*vein,.04*b)
 })
 const timber=bake('旧漆木',512,256,1.98,.68,(u,v,put)=>{
  const coarse=n(u,v,4,8),ribbon=n(v,u,32,4)
  const knot=1-cos((u-.31)*TAU)+.27*(1-cos((v-.43)*TAU))
  const bend=(1-ramp(0,.094,knot))
  const line=v+.024*coarse+.005*ribbon+.084*bend+.009*sin(TAU*(u-v))
  const strand=n(u,line,8,64),ray=n(u,line,32,128),fine=n(v,u,256)
  const ring=.5*cos(TAU*(line*36+strand*.36))
  const streak=ramp(.15,.45,n(u,line,16,128)+.45*ray)
  const peel=ramp(.075,.39,coarse+.45*ribbon+.26*ray+.21*fine)
  const split=ramp(.19,.42,ray+.44*strand)*ramp(-.28,.25,ribbon+.4*coarse)
  const y=.91+.26*coarse+.12*ring+.23*strand+.15*ray+.11*fine-.17*streak-.31*split-.19*bend
  put(1.8*coarse+.63*strand+.14*ring+.12*ray-.79*split-.36*peel,
   y,.45+.23*peel+.13*ray+.16*split-.12*bend,-.081*peel,.034*peel)
 })
 const soil=bake('林间土',256,256,1.65,1.65,(u,v,put)=>{
  const a=n(u,v,4),b=n(v,u,16),c=n(u,v,64),d=n(v,u,128)
  const pebble=ramp(.16,.38,c-.25*d)
  const wet=1-ramp(-.23,.17,a+.72*b+.27*c)
  put(13*a+5*b+1.72*c+1.28*d+1.62*pebble,
    .89+.33*b+.34*c+.35*d+.16*pebble-.15*wet,.86-.47*wet+.13*d,.11*b,.08*c)
 })
 const lichen=bake('石隙苔',128,128,.56,.56,(u,v,put)=>{
  const a=n(u,v,8),b=n(v,u,32),c=n(u,v,128)
  put(4.5*a+1.9*b+.81*c,.83+.4*a+.42*b+.38*c,.79+.15*b,.19*b+.08*c,.13*a)
 })
 const patina=bake('金属氧化层',128,128,.72,.72,(u,v,put)=>{
  const a=n(u,v,8),b=n(u,v,64),c=n(v,u,128)
  const bloom=ramp(.085,.48,.95*a+.63*b+.21*c)
  put(.48*a+.23*b+.49*bloom,.94+.09*b+.14*c-.25*bloom,.38+.31*bloom+.21*c,-.24*bloom,.11*bloom)
 })
 const rain=bake('积水',256,256,2.45,2.45,(u,v,put)=>{
  const a=n(u,v,4,8),b=n(v,u,16,32),c=n(u,v,64)
  let ripple=0
  for(let k=0;k<3;k++){
   const x=u-.19-.31*k,z=v-.22-.23*((k*2)%3)
   const r=sqrt(x*x+z*z)
   if(r<.16)ripple+=.28*sin(TAU*(r*(34+3*k)))*ramp(.003,.042,r)*(1-ramp(.055,.16,r))
  }
  put(4.1*a+1.2*b+.33*c+ripple,.96+.06*a+.05*b,.114+.045*a+.037*b)
 })
 function surface(name,channels,roughness,metalness=0,relief=1){
  return new T.MeshStandardMaterial({
   name,side:T.DoubleSide,vertexColors:true,color:0xffffff,
   roughness,metalness,normalScale:new T.Vector2(relief,relief),...channels
  })
 }
 return {
  stone:surface('山门 · 湿石',granite,1),
  wood:surface('山门 · 柱梁',timber,1),
  tile:surface('山门 · 陶瓦',granite,.82,0,.47),
  moss:surface('山门 · 生苔',lichen,1),
  metal:surface('山门 · 旧铁',patina,1,.75),
  ground:surface('山门 · 湿土',soil,1),
  water:surface('山门 · 浅水',rain,1),
  bronze:surface('山门 · 青铜',patina,.93,.68),
  leaf:surface('山门 · 叶',{},.74)
 }
}
