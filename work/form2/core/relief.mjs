import * as T from 'three'

// A tile spans 20 cm. Albedo and data maps are linear. Normals are the
// centred metric derivatives of the SAME relief used to seat dye and wear.
const {floor,min,max,cos,sin,sqrt,exp,abs,PI}=Math,tau=2*PI
const unit=x=>min(1,max(0,x)),byte=x=>Math.round(255*unit(x))
function hash(x,y){
 let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)
 n=Math.imul(n^(n>>>16),0x7feb352d)
 n=Math.imul(n^(n>>>15),0x846ca68b)
 return ((n^(n>>>16))>>>0)/4294967296
}
export function noise(u,v,n,m=n){
 const x=u*n,y=v*m,i=floor(x),j=floor(y)
 const a=x-i,b=y-j,t=a*a*(3-2*a),s=b*b*(3-2*b)
 const X=(i%n+n)%n,Y=(j%m+m)%m,U=(X+1)%n,V=(Y+1)%m
 return (hash(X,Y)*(1-t)+hash(U,Y)*t)*(1-s)+(hash(X,V)*(1-t)+hash(U,V)*t)*s-.5
}
function grain(u,v,n){
 const x=u*n,y=v*n,i=floor(x),j=floor(y)
 let a=10,b=10
 for(let J=j-1;J<=j+1;J++)for(let I=i-1;I<=i+1;I++){
  const X=(I+n)%n,Y=(J+n)%n
  const dx=I+.12+.76*hash(X+23,Y)-x,dy=J+.12+.76*hash(X,Y+83)-y
  const t=dx*dx+dy*dy
  if(t<a){b=a;a=t}else if(t<b)b=t
 }
 return min(1,(sqrt(b)-sqrt(a))*3.4)
}
const cache=new Map()
function texture(bytes,N,label){
 const t=new T.DataTexture(bytes,N,N,T.RGBAFormat)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.name=label;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 return t
}
export function relief(kind){
 if(cache.has(kind))return cache.get(kind)
 const N=512,count=N*N,h=new Float32Array(count)
 const rgb=new Uint8Array(4*count),orm=new Uint8Array(4*count),nm=new Uint8Array(4*count)
 const hide=kind==='hide',metal=kind==='metal',wool=kind==='wool'
 for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k++){
  const u=x/N,v=y/N
  const pulp=noise(u,v,4)+.58*noise(u,v,13)+.34*noise(u,v,36)+.213*noise(u,v,83)
  const pore=hash(x+306,y+427)-.5
  let dye,r,g,b,rough,alloy=0
  if(hide){
   // Two scales of pebbled grain and an interrupted network of creases.
   const a=u+.011*noise(u,v,16),b0=v+.012*noise(u,v,12)
   const pebble=grain(a,b0,63),wrinkle=(1-grain(a,b0,11))**4
   const scar=unit((noise(a,b0,18,156)-.31)*11)*unit((pulp+.13)*3)
   const pit=unit(-pore*20-9.11)
   h[k]=.00016*pebble+.00021*pulp-.00019*wrinkle-.000056*pit+.000041*pore-.000048*scar
   dye=.69+.24*pulp+.183*pebble-.154*wrinkle+.119*pore-.1*pit+.22*scar
   rough=.55-.129*pebble+.114*wrinkle+.149*pulp+.083*pore
   r=dye;g=dye+.04*scar;b=dye+.13*scar
  }else if(metal){
   const line=noise(u,v,3,218),pat=unit((pulp+.37*noise(u,v,46)-.19)*6.5)
   h[k]=.000024*line+.000041*pore-.000081*pat
   rough=.31+.147*line+.145*pore+.45*pat
   r=.926-.824*pat+.074*pore;g=.906-.462*pat;b=.867+.105*pat
   alloy=1-.875*pat
  }else{
   // A 2/2 twill. Stagger the pick one warp per row. Slubs alter yarn
   // direction slowly while their pinch points retain a regular repeat.
   const n=wool?80:100,m=wool?72:88
   const a=n*u+.245*noise(u,v,20,9)+.095*noise(u,v,79,12)
   const b0=m*v+.275*noise(u,v,7,24)+.15*noise(u,v,15,64)
   const over=(floor(a)-floor(b0)+400)%4<2
   const ax=.5-.5*cos(tau*a),by=.5-.5*cos(tau*b0)
   const yarn=over?ax*(.80+.20*by):by*(.8+.20*ax)
   const fibre=over?noise(u,v,238,7):noise(u,v,9,221)
   const slub=noise(u,v,n,4)+.76*noise(u,v,4,m)
   h[k]=(.00017*yarn+.000038*fibre+.000051*pore+.000048*slub)*(wool?1.47:1)+.00024*pulp
   const lint=unit((fibre+.43*pore-.388)*5)
   dye=.603+.25*yarn+.083*fibre+.1*slub+.15*pore+.19*pulp+.199*lint
   rough=(wool?.847:.745)+.071*pulp+.088*pore+.093*(1-yarn)
   r=dye+.077*lint;g=dye;b=dye-.061*pulp
  }
  rgb.set([byte(r),byte(g),byte(b),255],4*k)
  orm.set([255,byte(rough),byte(alloy),255],4*k)
 }
 for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k++){
  const u=(h[y*N+(x+N-1)%N]-h[y*N+(x+1)%N])*N/.4
  const v=(h[(y+N-1)%N*N+x]-h[(y+1)%N*N+x])*N/.4
  const w=.5/sqrt(1+u*u+v*v)
  nm.set([byte(.5+u*w),byte(.5+v*w),byte(.5+w),255],4*k)
 }
 const pack={map:texture(rgb,N,kind+'.albedo'),normalMap:texture(nm,N,kind+'.normal'),roughnessMap:texture(orm,N,kind+'.orm')}
 if(metal)pack.metalnessMap=pack.roughnessMap
 cache.set(kind,pack)
 return pack
}
