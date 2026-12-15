// Poly Haven • Rock Boulder Dry (CC0), Dimitrios Savva / Rico Cilliers.
// https://polyhaven.com/a/rock_boulder_dry
// Bake a material data tile once. Source .jpgs remain unchanged.
// Run: node work/lab5/valley/pack.mjs (requires @napi-rs/canvas).
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
const src=new URL('../../../research/library/rock_boulder_dry/',import.meta.url)
const digest=readFileSync(new URL('../SHA256SUMS',src),'utf8')
const input=1024,n=input/2
const ctx=createCanvas(input,input).getContext('2d')
async function channel(kind){
 const name='rock_boulder_dry_'+kind+'_1k.jpg'
 const bytes=readFileSync(new URL(name,src))
 const hash=createHash('sha256').update(bytes).digest('hex')
 if(!digest.split(/\r?\n/).some(line=>line.startsWith(hash)&&line.endsWith('/'+name)))throw Error('Unexpected source '+name)
 const image=await loadImage(bytes)
 if(image.width!==input||image.height!==input)throw Error('Expected 1K maps')
 ctx.drawImage(image,0,0)
 return ctx.getImageData(0,0,input,input).data
}
const diff=await channel('diff'),normal=await channel('nor_gl'),rough=await channel('rough')
const rgba=Buffer.alloc(n*n*4),byte=x=>Math.round(Math.max(0,Math.min(255,x)))
const decode=Float32Array.from({length:256},(_,k)=>k<=10?k/(255*12.92):((k/255+.055)/1.055)**2.4)
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const out=(y*n+x)*4
 let nx=0,ny=0,nz=0,r=0,Y=0
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  // UV follows the source's top-to-bottom rows; OpenGL tangent Y is opposite.
  const b=4*((y*2+j)*input+x*2+i)
  nx+=normal[b]/127.5-1;ny+=1-normal[b+1]/127.5;nz+=normal[b+2]/127.5-1
  Y+=.2126*decode[diff[b]]+.7152*decode[diff[b+1]]+.0722*decode[diff[b+2]]
  r+=(rough[b]/255)**2
 }
 const len=Math.hypot(nx,ny,nz)||1
 rgba[out]=byte(127.5+127.5*nx/len)
 rgba[out+1]=byte(127.5+127.5*ny/len)
 rgba[out+2]=byte(255*Y/4)
 rgba[out+3]=byte(255*Math.sqrt(r/4))
}
const head='// Derived Rock Boulder Dry data. Poly Haven CC0, see pack.mjs and research/library/README.md.\n'
writeFileSync(new URL('tile.mjs',import.meta.url),head+"export const tile='"+rgba.toString('base64')+"'\n")
console.log(n+' × '+n,'RGBA8',rgba.length,'bytes',createHash('sha256').update(rgba).digest('hex'))
