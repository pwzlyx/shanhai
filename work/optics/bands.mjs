// Usage: node work/optics/bands.mjs path/to/a.jpg path/to/b.png ...
// Statistics only. Never modifies or writes images.
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename} from 'node:path'
import assert from 'node:assert/strict'

function scale(image,w,h){
 const iw=image.width,ih=image.height
 const ctx=createCanvas(iw,ih).getContext('2d')
 ctx.drawImage(image,0,0)
 const rgb=ctx.getImageData(0,0,iw,ih).data
 const k=Math.min(iw/w,ih/h)
 const x0=(iw-w*k)*.5,y0=(ih-h*k)*.5
 const out=new Float64Array(w*h)
 // Exact area filter in display code values. This compares delivered
 // contrast on screen, not physical radiance or scene illumination.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const a=x*k+x0,b=y*k+y0
  let Y=0
  for(let i=Math.floor(b);i<Math.min(b+k,ih);i++){
   const dy=Math.min(i+1,b+k)-Math.max(i,b)
   for(let j=Math.floor(a);j<Math.min(a+k,iw);j++){
    const dx=Math.min(j+1,a+k)-Math.max(j,a)
    const p=4*(i*iw+j)
    Y+=dx*dy*(.2126*rgb[p]+.7152*rgb[p+1]+.0722*rgb[p+2])
   }
  }
  out[y*w+x]=Y/(k*k)
 }
 return out
}
function stats(image,w=1024){
 const h=w/2,frame=scale(image,w,h)
 function variance(block){
  let sum=0,square=0,n=0
  for(let y=0;y<h;y+=block)for(let x=0;x<w;x+=block){
   let mean=0
   for(let j=y;j<y+block;j++)for(let i=x;i<x+block;i++)mean+=frame[j*w+i]
   mean/=block*block
   n++;sum+=mean;square+=mean*mean
  }
  return square/n-(sum/n)**2
 }
 const full=variance(1),middle=variance(w/128),broad=variance(w/16)
 const energy=[full-middle,middle-broad,broad]
 assert(energy.every(v=>v>=0))
 return {rms:energy.map(v=>+Math.sqrt(v).toFixed(2)),share:energy.map(v=>+(100*v/full).toFixed(2))}
}
for(const path of process.argv.slice(2)){
 const raw=readFileSync(path),image=await loadImage(raw)
 const hash=createHash('sha256').update(raw).digest('hex')
 console.log(JSON.stringify({file:basename(path),hash,width:image.width,height:image.height,
  sample:stats(image),half:stats(image,512)}))
}
