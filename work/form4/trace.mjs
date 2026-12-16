// Form sheet in its native pixels. Only the lateral view and the small
// frontal study are observed. The rear view is excluded at read time.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
const art=await loadImage(fileURLToPath(new URL('../../design/vol2/art/zheng-form.png',import.meta.url)))
if(art.width!==1536||art.height!==1024)throw Error('Expected original contact sheet')
const ctx=createCanvas(1536,1024).getContext('2d')
ctx.drawImage(art,0,0)
const side=ctx.getImageData(0,0,1536,485).data,front=ctx.getImageData(0,485,500,539).data
function ink(x,y){
 if(y>=485&&x>=500)throw RangeError('reserved view')
 const i=4*(y<485?y*1536+x:(y-485)*500+x)
 const a=y<485?side:front
 return a[i+1]<177&&(a[i+2]<136||a[i+1]<116)
}
function spans(s,from,to,cross=false){
 const runs=[]
 let prev=from-9
 for(let k=from;k<=to;k++){
  let count=0
  for(let j=s-3;j<=s+3;j++)count+=+(cross?ink(k,j):ink(j,k))
  if(count<4)continue
  if(k>prev+4)runs.push([k,k])
  prev=runs.at(-1)[1]=k
 }
 return runs.filter(([a,b])=>b-a>5)
}
function sample(a,b,step,fn){return Array.from({length:1+Math.floor((b-a)/step)},(_,i)=>[a+step*i,...fn(a+step*i)])}
const tracings={
 spine:sample(216,840,6,x=>spans(x,20,470).flat()),
 front:sample(505,973,4,y=>spans(y,90,476,true).flat()),
 stride:sample(240,471,5,y=>spans(y,68,1100,true).flat())
}
writeFileSync(new URL('traces.json',import.meta.url),JSON.stringify(tracings)+'\n')
