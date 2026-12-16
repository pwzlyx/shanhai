// Read-only study of the published Form II generator. No rendering engine,
// lights, materials, shadows, additional sculpt pass or Form III code.
import {plot,savePlot} from './plot.mjs'
import {generate} from '../form2/core/envelope.mjs'
import {beastProfile} from '../form2/profiles/beast.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const clamp=x=>Math.min(1,Math.max(-1,x))
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
const round=x=>+x.toFixed(4)
const W=1024,H=576
function project(g,angle,scale){
 // Parallel rays with a z-buffer and barycentrically interpolated normals.
 const c=Math.cos(angle),s=Math.sin(angle),p=g.attributes.position,n=g.attributes.normal,f=g.index.array
 const x=new Float64Array(p.count),y=x.slice(),z=x.slice()
 const depth=new Float32Array(W*H).fill(-Infinity),normal=new Float32Array(3*W*H)
 for(let i=0;i<p.count;i++){
  x[i]=W*.5+scale*(c*p.getX(i)-s*p.getZ(i))
  y[i]=H-45-scale*p.getY(i)
  z[i]=s*p.getX(i)+c*p.getZ(i)
 }
 for(let k=0;k<f.length;k+=3){
  const a=f[k],b=f[k+1],d=f[k+2]
  const x1=x[b]-x[a],x2=x[d]-x[a],y1=y[b]-y[a],y2=y[d]-y[a]
  const det=x1*y2-x2*y1
  if(Math.abs(det)<1e-11)continue
  const lo=Math.ceil(Math.min(x[a],x[b],x[d])),hi=Math.floor(Math.max(x[a],x[b],x[d]))
  const top=Math.ceil(Math.min(y[a],y[b],y[d])),bot=Math.floor(Math.max(y[a],y[b],y[d]))
  assert(lo>0&&hi<W-1&&top>0&&bot<H-1)
  for(let v=top;v<=bot;v++)for(let u=lo;u<=hi;u++){
   const j=(y2*(u-x[a])-x2*(v-y[a]))/det,r=(x1*(v-y[a])-y1*(u-x[a]))/det,t=1-r-j
   if(j<0||r<0||t<0)continue
   const i=v*W+u,here=z[a]*t+z[b]*j+z[d]*r
   if(here<=depth[i])continue
   depth[i]=here
   const X=n.getX(a)*t+n.getX(b)*j+n.getX(d)*r,Y=n.getY(a)*t+n.getY(b)*j+n.getY(d)*r,Z=n.getZ(a)*t+n.getZ(b)*j+n.getZ(d)*r
   const m=Math.hypot(X,Y,Z)
   normal[3*i]=X/m;normal[3*i+1]=Y/m;normal[3*i+2]=Z/m
  }
 }
 return {depth,normal}
}
function compare(a,b){
 let union=0,overlap=0,sum=0,mm=0
 const angle=[]
 for(let i=0;i<W*H;i++){
  const u=a.depth[i],v=b.depth[i]
  if(u===-Infinity&&v===-Infinity)continue
  union++
  if(u===-Infinity||v===-Infinity)continue
  overlap++
  const k=3*i
  const dot=a.normal[k]*b.normal[k]+a.normal[k+1]*b.normal[k+1]+a.normal[k+2]*b.normal[k+2]
  const diff=Math.acos(clamp(dot))*180/Math.PI
  angle.push(diff);sum+=diff;mm+=Math.abs(u-v)*1000
 }
 angle.sort((a,b)=>a-b)
 return {maskIoU_percent:round(100*overlap/union),maskPixelDifference:union-overlap,coverage:union,
  meanDepthDiff_mm:round(mm/overlap),meanNormalDiff_deg:round(sum/overlap),p95NormalDiff_deg:round(angle[Math.floor(.95*overlap)])}
}
// Exact top and bottom of the whole side projection at a given Z.
// Intersect the cutting plane with triangle edges, not a single centre ray.
function extent(g,z){
 const f=g.index.array,p=g.attributes.position
 let lo=Infinity,hi=-Infinity
 for(let k=0;k<f.length;k+=3)for(let j=0;j<3;j++){
  const a=f[k+j],b=f[k+(j+1)%3],u=p.getZ(a),v=p.getZ(b)
  if((u<z)===(v<z))continue
  const y=p.getY(a)+(p.getY(b)-p.getY(a))*(z-u)/(v-u)
  if(y<lo)lo=y
  if(y>hi)hi=y
 }
 assert(hi>lo)
 return {lo,hi}
}
const art=await loadImage(fileURLToPath(new URL('../../design/vol2/art/zheng-form.png',import.meta.url)))
assert.equal(art.width,1536);assert.equal(art.height,1024)
const ctx=createCanvas(art.width,art.height).getContext('2d')
ctx.drawImage(art,0,0)
const image=ctx.getImageData(0,0,art.width,art.height).data
function painted(x,threshold){
 const ys=[]
 for(let y=30;y<=400;y++)if(image[(y*art.width+x)*4+1]<threshold)ys.push(y)
 const runs=[]
 for(const y of ys){
  if(!runs.length||y-runs.at(-1)[1]>6)runs.push([y,y])
  runs.at(-1)[1]=y
 }
 const [lo,hi]=runs.sort(([a,b],[c,d])=>(d-c)-(b-a))[0]
 return hi-lo
}
function align(profile,g){
 // Heights and abscissas are independently normalised. The illustration
 // shows the far limbs too. Only the open gap between them is measured.
 const z0=(profile.joints.shoulderR[2]+profile.joints.shoulderL[2])*.5,z1=profile.joints.pelvis[2]
 const ref=extent(g,z0).hi-profile.floor
 const rows=Array.from({length:13},(_,i)=>510+i*5)
 const memo=new Map()
 const section=(x,left=390,right=730)=>{
  const key=[x,left,right].join()
  if(memo.has(key))return memo.get(key)
  const {lo,hi}=extent(g,z0+(z1-z0)*(x-left)/(right-left))
  memo.set(key,(hi-lo)/ref)
  return (hi-lo)/ref
 }
 const neutral=rows.map(x=>({x,art:round(100*painted(x,175)/417),projected:round(100*section(x))}))
 const gaps=[],cases=[]
 for(const h of [407,417,427])for(const t of [155,175,195])
  for(const a of [380,390,400])for(const b of [720,730,740])
   {
    const gap=100*avg(rows.map(x=>painted(x,t)/h-section(x,a,b)))
    gaps.push(gap);cases.push({h,t,a,b,gap:round(gap)})
   }
 cases.sort((a,b)=>a.gap-b.gap)
 return {shoulderZ:round(z0),hipZ:round(z1),height_m:round(ref),neutral,
  meanGap_pp:round(avg(neutral.map(d=>d.art-d.projected))),
  extremes:[cases[0],cases.at(-1)],sensitivity_pp:[round(Math.min(...gaps)),round(Math.max(...gaps))]}
}
const results={}
for(const p of [humanProfile(),beastProfile()]){
 const scale=p.id==='human'?417/1.533:417/2.86
 const levels=[1.5,1,.72].map(r=>{
  const step=p.step*r,{geometry:g}=generate(p,{step})
  const views=[0,45,90].map(a=>project(g,a*Math.PI/180,scale))
  const details={step_mm:round(1000*step),faces:g.index.count/3}
  if(p.id==='zheng')details.side=align(p,g)
  g.dispose()
  return {details,views}
 })
 // An intervention on the source data, at the default grid pitch.
 // Not a fitted revision. It has no bearing on the preferred direction.
 const specimen=structuredClone(p)
 specimen.sections=p.sections.map(([s,h,l,w])=>[s,h+.05*(h-l),l-.05*(h-l),1.1*w])
 const {geometry:altered}=generate(specimen)
 const intervention=[0,45,90].map(a=>project(altered,a*Math.PI/180,scale))
 const diff=(a,b)=>a.map((v,i)=>({angle:45*i,...compare(v,b[i])}))
 results[p.id]={levels:levels.map(l=>l.details),
  coarseToDefault:diff(levels[0].views,levels[1].views),
  defaultToFine:diff(levels[1].views,levels[2].views),
  sectionSensitivity:{radiiScale:1.1,faces:altered.index.count/3,delta:diff(levels[1].views,intervention)}}
 if(process.argv.includes('--plot'))plot(p.id,levels[1].views[2],levels[2].views[2],intervention[2])
 altered.dispose()
}
if(process.argv.includes('--plot'))savePlot()
console.log(JSON.stringify(results,null,2))
