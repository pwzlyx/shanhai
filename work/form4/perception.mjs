// Independent orthographic silhouette checks. No camera search or fit to a
// candidate, no texture, illumination or depth inferred from the drawing.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {Vector3} from 'three'

const artURL=new URL('../../design/vol2/art/zheng-form.png',import.meta.url)
const W=2048,H=1024,CX=660,Y0=760,U=400
// The lower right view is reserved for a fixed independent check. From
// the side camera move 70° toward -Z, looking down 3°. No pose search.
const yaw=70*Math.PI/180,pitch=3*Math.PI/180
const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
const mask=()=>new Uint8Array(W*H)
const q=(list,t=.5)=>list.length?list.sort((a,b)=>a-b)[Math.floor(t*(list.length-1))]:null
const put=(a,b)=>{for(let k=0;k<a.length;k++)a[k]|=b[k];return a}
const finite=x=>{if(!Number.isFinite(x))throw Error('Invalid projected coordinate');return x}

// Contours are independently read from the original PNG. The only manually
// marked lines separate cast shadows from feet, and tail roots from flank.
function at(line,y){
 for(let i=1;i<line.length;i++)if(y<=line[i][0]){
  const [a,x]=line[i-1],[b,z]=line[i]
  return x+(z-x)*(y-a)/(b-a)
 }
 return line.at(-1)[1]
}
const tailEdge=[[0,858],[104,858],[142,884],[204,901],[259,919],[310,984],[351,1018],[430,1062],[485,1062]]
const rearEdge=[[490,1015],[600,1015],[650,1033],[730,1042],[782,1058],[820,1085],[877,1110],[990,1120]]
function aboveShadow(x,y,view){
 if(view==='rear'){
  if(y<928)return true
  return (x>=598&&x<=685&&y<=942)||(x>=748&&x<=816&&y<=932)||
    (x>=782&&x<=at([[928,892],[942,889],[971,887]],y)&&y<=971)||
    (x>=1010&&x<=1109&&y<=971)
 }
 if(view==='front')return y<=946||y<=978&&x>=(y<954?175:184)&&x<=(y<954?387:380)
 if(y<446)return true
 return (x>=102&&x<=at([[446,244],[464,227],[476,207]],y)&&y<=476)||
   (x>=486&&x<=547&&y<=453)||(x>=582&&x<=680&&y<=458)||
   (x>=940&&x<=1054&&y<=471)
}

// Majority smoothing removes detached whiskers/paper flecks. A flood from
// outside fills pinholes but preserves open leg and tail gaps.
function clean(a){
 const b=mask(),queue=new Int32Array(a.length)
 for(let y=1;y<H-1;y++)for(let i=y*W+1,end=i+W-2;i<end;i++){
  if(a[i]+a[i-1]+a[i+1]+a[i-W-1]+a[i-W]+a[i-W+1]+a[i+W-1]+a[i+W]+a[i+W+1]>=5)b[i]=1
 }
 const flood=(seed,value,mark)=>{
  queue[0]=seed;b[seed]=mark
  let n=1
  for(let i=0;i<n;i++){
   const k=queue[i]
   for(const j of [k-1,k+1,k-W,k+W])if(b[j]===value){queue[n++]=j;b[j]=mark}
  }
  return n
 }
 flood(0,0,2)
 for(let i=0;i<b.length;i++)if(!b[i]){
  const n=flood(i,0,2)
  if(n<200)for(let j=0;j<n;j++)b[queue[j]]=1
 }
 for(let i=0;i<b.length;i++)if(b[i]===1){
  const n=flood(i,1,3)
  if(n<80)for(let j=0;j<n;j++)b[queue[j]]=0
 }
 for(let i=0;i<b.length;i++)b[i]=+(b[i]===3)
 return b
}

export async function reference(threshold=205){
 const bytes=await readFile(artURL),image=await loadImage(fileURLToPath(artURL))
 if(image.width!==1536||image.height!==1024)throw Error('Expected the 1536×1024 concept sheet')
 const ctx=createCanvas(image.width,image.height).getContext('2d')
 ctx.drawImage(image,0,0)
 const out={sha256:createHash('sha256').update(bytes).digest('hex'),threshold}
 for(const [view,x0,y0,w,h] of [['side',32,0,1490,484],['front',128,490,320,500],['rear',520,490,1000,500]]){
  const pixels=ctx.getImageData(x0,y0,w,h).data
  let full=mask()
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const x=x0+i,y=y0+j
   if(pixels[4*(j*w+i)+1]<threshold&&aboveShadow(x,y,view))full[y*W+x]=1
  }
  full=clean(full)
  const main=full.slice()
  if(view!=='front')for(let y=y0;y<y0+h;y++)
   main.fill(0,y*W+Math.ceil(at(view==='side'?tailEdge:rearEdge,y)),(y+1)*W)
  out[view]={main,full}
 }
 return out
}

// Binary rasterisation at pixel centres, no depth needed for an opaque union.
// Pixel bounds are checked so that neither a high tail nor a wide stance can
// silently disappear outside the measured canvas.
function triangle(a,x0,y0,x1,y1,x2,y2){
 if(y1<y0){[x1,x0]=[x0,x1];[y1,y0]=[y0,y1]}
 if(y2<y1){[x2,x1]=[x1,x2];[y2,y1]=[y1,y2]}
 if(y1<y0){[x1,x0]=[x0,x1];[y1,y0]=[y0,y1]}
 for(let y=Math.ceil(y0-.5);y<y2-.5;y++){
  const t=y+.5
  const p=x0+(x2-x0)*(t-y0)/(y2-y0)
  const r=t<y1?x0+(x1-x0)*(t-y0)/(y1-y0):x1+(x2-x1)*(t-y1)/(y2-y1)
  const l=Math.ceil(Math.min(p,r)-.5),h=Math.ceil(Math.max(p,r)-.5)
  if(h>l)a.fill(1,y*W+l,y*W+h)
 }
}

export function project(actor,params={}){
 const {frame}=actor
 actor.adjust({shape:1,pose:1,...params},undefined)
 const tail=new Set()
 const parts=frame.getObjectByName('豹躯').children
 for(const [i,m] of parts.entries())if(m.material?.name==='tail'){
  for(const root of [m,parts[i+1]])root.traverse(n=>tail.add(n))
 }
 if(!tail.size)throw Error('Unrecognized tail hierarchy')
 actor.surface(true)
 frame.updateMatrixWorld(true)
 const side={main:mask(),full:mask()},front={main:mask(),full:mask()},rearView={main:mask(),full:mask()}
 const v=new Vector3()
 let triangles=0,tailTriangles=0
 frame.traverseVisible(m=>{
  if(!m.isMesh)return
  const g=m.geometry,p=g.attributes.position,idx=g.index?.array,n=idx?.length??p.count
  if(m.isInstancedMesh||g.isInstancedBufferGeometry)throw Error('Unexpected instanced mesh in neutral projection')
  const rear=tail.has(m),a=rear?side.full:side.main,b=rear?front.full:front.main
  const c=rear?rearView.full:rearView.main
  const x=new Float64Array(p.count),y=x.slice(),z=x.slice(),rx=x.slice(),ry=x.slice()
  for(let k=0;k<p.count;k++){
   m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld)
   x[k]=finite(CX+v.x*160);y[k]=finite(Y0-v.y*160);z[k]=finite(CX-v.z*160)
   rx[k]=CX-(cy*v.z+sy*v.x)*160
   ry[k]=Y0-(cp*v.y-sp*(cy*v.x-sy*v.z))*160
   if(Math.min(x[k],z[k],rx[k])<=0||Math.max(x[k],z[k],rx[k])>=W||
      Math.min(y[k],ry[k])<=0||Math.max(y[k],ry[k])>=H)
    throw Error('Mesh exceeds raw projection bounds')
  }
  const end=Math.min(n,g.drawRange.start+g.drawRange.count)
  for(let i=g.drawRange.start;i<end;i+=3){
   const u=idx?idx[i]:i,v=idx?idx[i+1]:i+1,w=idx?idx[i+2]:i+2
   triangle(a,z[u],y[u],z[v],y[v],z[w],y[w])
   triangle(b,x[u],y[u],x[v],y[v],x[w],y[w])
   triangle(c,rx[u],ry[u],rx[v],ry[v],rx[w],ry[w])
   if(rear)tailTriangles++;else triangles++
  }
 })
 put(side.full,side.main);put(front.full,front.main);put(rearView.full,rearView.main)
 return {side,front,rear:rearView,triangles,tailTriangles}
}

function bounds(a){
 let left=W,right=-1,top=H,bottom=-1
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(a[y*W+x]){
  left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
 }
 if(right<0)throw Error('Empty silhouette')
 return {left,right,top,bottom}
}

export function registration(main){
 const {left,right,top,bottom}=bounds(main)
 const upper=[],lower=[],centres=[]
 for(let x=left;x<=right;x++){
  let a=top,b=bottom
  while(a<=b&&!main[a*W+x])a++
  while(b>=a&&!main[b*W+x])b--
  if(b>=a){upper.push(a);lower.push(b+1)}
 }
 const base=q(lower,.955),crest=q(upper,.07),height=base-crest
 if(height<100)throw Error('Too small to register')
 for(let y=Math.round(base-.8*height);y<=base-.65*height;y++){
  let a=left,b=right
  while(a<=b&&!main[y*W+a])a++
  while(b>=a&&!main[y*W+b])b--
  if(b>=a)centres.push((a+b+1)/2)
 }
 if(!centres.length)throw Error('Missing trunk section')
 return {base,crest,height,centre:q(centres),scale:U/height}
}

function normalize(a,{centre,base,scale}){
 const m=mask(),{left,right,top,bottom}=bounds(a)
 const x0=Math.floor(CX+(left-centre)*scale),x1=Math.ceil(CX+(right+1-centre)*scale)
 const y0=Math.floor(Y0+(top-base)*scale),y1=Math.ceil(Y0+(bottom+1-base)*scale)
 if(x0<=0||x1>=W||y0<=0||y1>=H)throw Error('Registered silhouette exceeds assessment bounds')
 for(let y=y0;y<y1;y++){
  const row=Math.floor(base+(y+.5-Y0)/scale)*W
  for(let x=x0;x<x1;x++)m[y*W+x]=a[row+Math.floor(centre+(x+.5-CX)/scale)]
 }
 return m
}
export function align(view){
 const transform=registration(view.main)
 return {transform,main:normalize(view.main,transform),full:normalize(view.full,transform)}
}

function contour(a){
 const result=[]
 for(let i=W;i<a.length-W;i++)if(a[i]&&(!a[i-1]||!a[i+1]||!a[i-W]||!a[i+W]))result.push(i%W,Math.floor(i/W))
 return Int32Array.from(result)
}
function distances(a,b){
 const result=[]
 for(let i=0;i<a.length;i+=2){
  let best=Infinity
  for(let j=0;j<b.length;j+=2){
   const dx=b[j]-a[i],dy=b[j+1]-a[i+1],d=dx*dx+dy*dy
   if(d<best)best=d
   if(!best)break
  }
  result.push(Math.sqrt(best)/U)
 }
 return result
}
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
export function difference(a,b){
 let intersection=0,union=0
 for(let i=0;i<a.length;i++){
  intersection+=a[i]&b[i]
  union+=a[i]|b[i]
 }
 const A=contour(a),B=contour(b)
 if(!A.length||!B.length)throw Error('Empty contour')
 const ab=distances(A,B),ba=distances(B,A)
 return {iou:intersection/union,meanH:(mean(ab)+mean(ba))/2,p95H:q(ab.concat(ba),.95)}
}

function runs(a,station,vertical=false){
 const result=[],n=vertical?H:W
 for(let i=0;i<n;i++)if(a[vertical?W*i+station:W*station+i]){
  if(!result.length||i>result.at(-1).end+2)result.push({start:i,end:i+1})
  else result.at(-1).end=i+1
 }
 return result.filter(v=>v.end-v.start>=8)
}
function samples(a,where,fn,vertical=false){
 const result=[]
 const station=vertical?CX+Math.round(U*where):Y0-Math.round(U*where)
 for(let k=station-5;k<=station+5;k++){
  const list=runs(a,k,vertical)
  if(!list.length)continue
  const m=fn(list)
  if(Number.isFinite(m))result.push(m)
 }
 return q(result)
}
const span=list=>list.at(-1).end-list[0].start
const width=r=>r.end-r.start
const units=n=>n===null?null:n/U
function peak(a,left,right){
 const heights=[]
 for(let x=CX+Math.round(U*left);x<CX+Math.round(U*right);x++){
  const top=runs(a,x,true)[0]
  if(top)heights.push(Y0-top.start)
 }
 return units(q(heights,.98))
}
export function proportions({main:a,full},view){
 const atLeg=fn=>samples(a,.2,fn),atFoot=fn=>samples(a,.08,fn)
 const result={supportSpan:units(atFoot(span)),shankSpan:units(atLeg(span)),
  shankRuns:atLeg(r=>r.length),widestShankGap:units(atLeg(r=>Math.max(0,...r.slice(1).map((t,i)=>t.start-r[i].end))))}
 if(view==='front'){
  result.shoulderWidth=units(samples(a,.65,span))
  result.shankCentreGap=units(atLeg(r=>{
   const left=r.filter(t=>t.end<=CX).at(-1),right=r.find(t=>t.start>=CX)
   return r.some(t=>t.start<CX&&t.end>CX)||!left||!right?0:right.start-left.end
  }))
 }else if(view==='rear'){
  // Fixed bands are silhouette zones only. Occlusion can eliminate a
  // separately visible head, so a missing band is reported as null.
  result.headZonePeak=peak(a,-.58,-.35)
  result.shoulderZonePeak=peak(a,-.31,-.04)
  result.rumpZonePeak=peak(a,.17,.43)
  const {left,right}=bounds(full)
  result.fullSpan=(right+1-left)/U
 }else{
  // Only the first continuous run from the back. A second, detached run
  // can be a far paw. The near edge can still include fur or a foreshortened limb.
  const upper=(x,fn)=>units(samples(a,x,r=>fn(r[0]),true))
  result.chestDepth=upper(.04,width)
  result.bellyDepth=upper(.16,width)
  result.bellyClearance=upper(.16,t=>Y0-t.end)
  result.shoulderPeak=peak(a,-.60,-.1)
  result.croupPeak=peak(a,.2,.8)
  result.headPeak=peak(a,-1.5,-.65)
  const nose=samples(a,.47,r=>r[0].start)
  result.noseReach=nose===null?null:(CX-nose)/U
  result.jawClearance=nose===null?null:upper((nose-CX)/U+.09,t=>Y0-t.end)
  result.outerForeWidth=units(atLeg(r=>width(r[0])))
  result.outerHindWidth=units(atLeg(r=>width(r.at(-1))))
  const {left,right}=bounds(full)
  result.fullSpan=(right+1-left)/U
 }
 return result
}

const views=['side','front','rear']
// A false-colour plot of the measured binary grids. No original image data
// or shaded render is embedded. Coordinates match for every candidate.
async function plot(name,key,a,b){
 const dst=new URL(process.argv.includes('--save')?'./masks/':'../desk-test/f4-qa/',import.meta.url)
 await mkdir(dst,{recursive:true})
 const c=createCanvas(W,H),ctx=c.getContext('2d'),pixels=ctx.createImageData(W,H)
 const palette=[[23,29,37],[242,139,86],[83,186,231],[237,233,226]]
 for(let i=0;i<a.full.length;i++){
  const color=palette[a.full[i]+2*b.full[i]],k=i*4
  const alpha=a.main[i]||b.main[i]||!a.full[i]&&!b.full[i]?1:.62
  for(let j=0;j<3;j++)pixels.data[k+j]=Math.round(alpha*color[j])
  pixels.data[k+3]=255
 }
 ctx.putImageData(pixels,0,0)
 await writeFile(new URL(name+'-'+key+'.png',dst),c.toBuffer('image/png'))
}
async function measure(model,art,plotName){
 const out={triangles:model.triangles,tailTriangles:model.tailTriangles}
 for(const key of views){
  const b=align(model[key])
  if(plotName)await plot(plotName,key,art[key],b)
  out[key]={transform:b.transform,ratios:proportions(b,key),
   main:difference(art[key].main,b.main),full:difference(art[key].full,b.full)}
 }
 return out
}
function changes(a,b,reference){
 const out={}
 for(const key of views){
  const delta=(x,y)=>Object.fromEntries(Object.keys(x).map(k=>[k,y[k]-x[k]]))
  const f=a[key],g=b[key],t=reference[key].ratios
  const errorChange=Object.fromEntries(Object.keys(t).map(k=>{
   const v=f.ratios[k],w=g.ratios[k]
   return [k,[t[k],v,w].every(Number.isFinite)?Math.abs(w-t[k])-Math.abs(v-t[k]):null]
  }))
  out[key]={main:delta(f.main,g.main),full:delta(f.full,g.full),absoluteRatioErrorChange:errorChange}
 }
 return out
}

export async function evaluate({iiiOnly=false,threshold=205,overlay=false}={}){
 const source=await reference(threshold)
 const art={},report={art:{sha256:source.sha256,threshold,units:'height H, except runs (counts) and IoU (fraction)',
  holdout:'rear: from +X toward -Z by 70 deg, elevation 3 deg'}}
 for(const k of views){
  const a=art[k]=align(source[k])
  report.art[k]={transform:a.transform,ratios:proportions(a,k)}
 }
 for(const [name,url] of [['III','../form3/actors.mjs'],['IV','./actors.mjs']]){
  if(iiiOnly&&name==='IV')break
  const {animal}=await import(url)
  const actor=animal()
  if(name==='IV'){
   // Same actor, cranial fit, muscles and pose. Remove only the learned
   // torso correction to isolate its effect from stride and head placement.
   const control=project(actor,{applyField:false})
   report.noField=await measure(control,art,overlay?'noField':null)
   actor.surface(false)
  }
  const mesh=project(actor)
  report[name]=await measure(mesh,art,overlay?name:null)
 }
 if(report.IV)report.IVminusIII=changes(report.III,report.IV,report.art)
 return report
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const iiiOnly=process.argv.includes('--iii')
 const t=process.argv.find(x=>x.startsWith('--threshold='))
 const threshold=t?Number(t.slice(12)):205
 if(!Number.isInteger(threshold)||threshold<180||threshold>220)throw Error('Use an integer green cutoff of 180–220')
 const out=await evaluate({iiiOnly,threshold,overlay:process.argv.includes('--overlay')})
 const json=JSON.stringify(out,(k,v)=>typeof v==='number'?+finite(v).toFixed(6):v,2)+'\n'
 if(process.argv.includes('--save')){
  if(iiiOnly||threshold!==205)throw Error('Only the standard III / IV comparison may be archived')
  await writeFile(new URL('./perception.json',import.meta.url),json)
 }
 process.stdout.write(json)
}
