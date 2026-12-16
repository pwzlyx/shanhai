import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'

// A single linear atlas, mipmapped on upload. Red stores pore height,
// green pigment variation, blue raised warp/weft, alpha broad dye and wear.
export function makeAtlas(){
 const n=1024,rgba=new Uint8ClampedArray(n*n*4)
 let state=1285187
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const field=Float32Array.from({length:65536},()=>random()-.5)
 const {floor,cos,sin,PI,max}=Math,tau=2*PI
 function noise(x,y,w,h=w){
  x*=w;y*=h
  const i=floor(x),j=floor(y),a=x-i,b=y-j
  const l=i&(w-1),r=(i+1)&(w-1),t=(j&(h-1))*256,z=((j+1)&(h-1))*256
  const u=a*a*(3-2*a),v=b*b*(3-2*b)
  return (field[l+t]+u*(field[r+t]-field[l+t]))*(1-v)+(field[l+z]+u*(field[r+z]-field[l+z]))*v
 }
 for(let i=0;i<n*n;i++){
  const x=(i% n)/n,y=floor(i/n)/n
  const coarse=noise(x,y,4),grain=noise(x,y,64),skin=noise(x,y,128),fine=noise(x,y,256)
  const fibre=noise(x,y,128,8),weft=noise(x,y,8,128)
  const a=cos(tau*(x*120+.19*fibre)),b=cos(tau*(y*132+.2*weft))
  const slub=.16*sin(tau*(60*x+66*y))*(a-b)
  const pore=max(0,fine+.28*skin-.16)*2.4
  const tip=random()-.5
  rgba[4*i]=132+44*skin+71*fine+24*tip-195*pore*pore
  rgba[4*i+1]=128+72*coarse+112*noise(x,y,16)+88*grain+46*skin-62*pore
  rgba[4*i+2]=125+34*a+29*b+122*slub+39*fibre+32*weft+17*tip
  rgba[4*i+3]=128+114*noise(x,y,8)+104*noise(x,y,32)+63*weft+37*grain
 }
 const t=allocate(T.DataTexture,new Uint8Array(rgba.buffer),n,n,T.RGBAFormat)
 t.name='山行 · 肤理与经纬'
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4
 t.needsUpdate=true
 return t
}
