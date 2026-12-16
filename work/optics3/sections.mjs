// Post-hoc measurements only. The two reconstruction outputs are frozen before
// any skeletal information enters this scorer. No depth image is read here.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {endianness} from 'node:os'
import {Matrix3,Vector3,BoxGeometry} from 'three'
import {humanProfile} from '../form2/profiles/human.mjs'
import {beastProfile} from '../form2/profiles/beast.mjs'
import {frame} from '../optics2/observations.mjs'
import {sha} from '../optics2/mesh.mjs'
import {cameraAngles,held,resolution,span} from './protocol.mjs'

const variants=['source','mask','guided','lights','fusion','dense']
const raw=name=>new URL('../desk-test/optics3/'+name,import.meta.url)
const report=new URL('sections.json',import.meta.url)
const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2]
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
const rms=xs=>Math.sqrt(mean(xs.map(x=>x*x)))
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
const axes=angles=>angles.map(([yaw,pitch])=>{
 const {right,up}=frame(yaw,pitch)
 return [right,up.map(x=>-x)]
})
const mid=(resolution-1)/2
const pixelsPerMetre=resolution/span
const project=(camera,point)=>camera.map(row=>mid+dot(row,point)*pixelsPerMetre)

// Each camera gives two linear constraints on the same unknown point.
// No sensor readings, silhouettes, true coordinates or depth terms are inputs.
export function triangulate(cameras,marks){
 assert.equal(cameras.length,marks.length)
 const q=Array(9).fill(0),rhs=new Vector3()
 for(let i=0;i<cameras.length;i++)for(let r=0;r<2;r++){
  const row=cameras[i][r],v=(marks[i][r]-mid)/pixelsPerMetre
  assert(Number.isFinite(v)&&row.length===3&&row.every(Number.isFinite))
  for(let j=0;j<3;j++){
   rhs.setComponent(j,rhs.getComponent(j)+row[j]*v)
   for(let k=0;k<3;k++)q[3*j+k]+=row[j]*row[k]
  }
 }
 const gram=new Matrix3().set(...q)
 assert(gram.determinant()>1e-10,'non-independent camera constraints')
 return rhs.applyMatrix3(gram.invert()).toArray()
}

function estimate(profile,calibration){
 const train=axes(cameraAngles),test=axes(held)
 const known={},predicted={},labels={},trainError=[],testError=[],xyzError=[]
 for(const [name,world] of Object.entries(profile.joints)){
  const point=world.map((x,i)=>(x-calibration.center[i])*calibration.scale)
  // Simulated annotation: exact identities and rounded pixel centres, even for
  // internal or occluded joints. Only these marks are passed to the fitter.
  const marks=train.map(c=>project(c,point).map(Math.round))
  assert(marks.flat().every(x=>x>=0&&x<resolution))
  const fitted=triangulate(train,marks)
  known[name]=point
  predicted[name]=fitted
  const reprojections=train.map((c,i)=>dist(project(c,fitted),marks[i]))
  const unseen=test.map(c=>dist(project(c,fitted),project(c,point)))
  const errorMM=dist(fitted,point)*1000/calibration.scale
  xyzError.push(errorMM)
  trainError.push(...reprojections)
  testError.push(...unseen)
  labels[name]={originalM:world,estimateM:fitted.map((x,i)=>x/calibration.scale+calibration.center[i]),
   errorMM,trainingRMSPx:rms(reprojections),heldRMSPx:rms(unseen)}
 }
 return {known,predicted,metrics:{joints:xyzError.length,meanMM:mean(xyzError),maxMM:Math.max(...xyzError),
  rmsMM:rms(xyzError),trainingRMSPx:rms(trainError),heldRMSPx:rms(testError),labels}}
}

// Intersect the axis line with the triangle mesh by projecting triangles to
// the transverse plane. Its signed determinant gives the direction of crossing.
// Coincident hits on shared edges count once. Opposing tangencies count zero.
export function firstExit({positions:p,indices:f},origin,axis){
 const u=(axis+1)%3,v=(axis+2)%3,x=origin[u],y=origin[v],hits=[]
 for(let i=0;i<f.length;i+=3){
  const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
  if(x<Math.min(p[a+u],p[b+u],p[c+u])||x>Math.max(p[a+u],p[b+u],p[c+u]))continue
  if(y<Math.min(p[a+v],p[b+v],p[c+v])||y>Math.max(p[a+v],p[b+v],p[c+v]))continue
  const ax=p[a+u],ay=p[a+v],bx=p[b+u]-ax,by=p[b+v]-ay,cx=p[c+u]-ax,cy=p[c+v]-ay
  const det=bx*cy-by*cx
  if(Math.abs(det)<1e-16)continue
  const s=((x-ax)*cy-(y-ay)*cx)/det,t=((y-ay)*bx-(x-ax)*by)/det
  if(s< -1e-9||t< -1e-9||s+t>1+1e-9)continue
  const d=(1-s-t)*p[a+axis]+s*p[b+axis]+t*p[c+axis]-origin[axis]
  hits.push({d,sign:Math.sign(det)})
 }
 hits.sort((a,b)=>a.d-b.d)
 const crossings=[]
 for(let i=0;i<hits.length;){
  const h=hits[i++]
  let tangent=false
  while(i<hits.length&&hits[i].d-h.d<1e-9){
   if(h.sign!==hits[i].sign)tangent=true
   i++
  }
  if(!tangent)crossings.push(h)
 }
 const j=crossings.findIndex(h=>h.d>0)
 assert(j>0&&j%2===1&&crossings.length%2===0,'centre outside a closed interval')
 assert(crossings.every((h,i)=>h.sign===(i%2?1:-1)),'inconsistent winding along section')
 const minus=-crossings[j-1].d,plus=crossings[j].d
 assert(minus>1e-9&&plus>1e-9)
 return {minus,plus,count:crossings.length}
}

function mesh(id,name,{vertices,triangles,hash}){
 const bytes=readFileSync(raw(id+'-'+name+'.bin'))
 assert.equal(sha(bytes),hash,'input hash mismatch '+id+' '+name)
 assert.equal(bytes.length,4*(vertices*6+triangles*3))
 assert.equal(endianness(),'LE')
 const positions=new Float32Array(bytes.buffer,bytes.byteOffset,vertices*3)
 const indices=new Uint32Array(bytes.buffer,bytes.byteOffset+vertices*24,triangles*3)
 assert(positions.every(Number.isFinite)&&indices.every(i=>i<vertices))
 return {positions,indices}
}

// Six fixed axial sites per body. Avoid the shoulder and hip sockets where
// the trunk and proximal limbs share a continuous surface. No model-dependent
// search for the best intersection or fit is performed.
function sites(id){
 if(id==='human')return [
  ...[.25,.5,.75,1].map(t=>['sacrum','lumbar',t]),
  ...[.2,.4].map(t=>['lumbar','thorax',t])]
 return [.5,.6,.7,.8,.9,1].map(t=>['pelvis','thorax',t])
}

function summary(values){
 return {
  n:values.length,
  meanAbsMM:mean(values.map(v=>Math.abs(v.deltaMM))),
  meanAbsPct:mean(values.map(v=>Math.abs(v.deltaPct))),
  biasMM:mean(values.map(v=>v.deltaMM)),
  maxAbsMM:Math.max(...values.map(v=>Math.abs(v.deltaMM))),
  extraCrossings:values.filter(v=>v.crossings>2).length
 }
}
function score(profile){
 const {id}=profile
 const manifest=JSON.parse(readFileSync(raw(id+'.json'),'utf8'))
 const {result}=manifest
 assert.equal(result.id,id)
 for(const [k,v] of Object.entries({cameraAngles,held,resolution,span}))assert.deepEqual(manifest[k],v)
 const {known,predicted,metrics}=estimate(profile,result)
 const unit=1000/result.scale
 const world=p=>p.map((x,i)=>x/result.scale+result.center[i])
 const meshes=Object.fromEntries(variants.map(key=>[key,mesh(id,key,result.geometries[key])]))
 const measurements=[],drift=[]
 const lines=[['width',0],['dorsoventral',profile.axis==='y'?2:1]]
 for(const [from,to,t] of sites(id)){
  const trueCentre=mix(known[from],known[to],t),centre=mix(predicted[from],predicted[to],t)
  const section={from,to,t,centreM:world(centre),centreErrorMM:dist(centre,trueCentre)*unit}
  for(const [label,axis] of lines){
   const ref=firstExit(meshes.source,trueCentre,axis)
   const reference=(ref.minus+ref.plus)*unit
   const row={axis:'xyz'[axis],sourceAtKnownMM:reference}
   for(const key of variants){
    const {minus,plus,count}=firstExit(meshes[key],centre,axis)
    const thicknessMM=(minus+plus)*unit
    // Evaluate source at the very same estimated site. The locator error
    // is reported separately, not credited to the reconstruction algorithm.
    const baseline=row.source?.thicknessMM??thicknessMM
    const deltaMM=thicknessMM-baseline
    row[key]={minusMM:minus*unit,plusMM:plus*unit,thicknessMM,crossings:count,deltaMM,
     deltaPct:100*deltaMM/baseline}
   }
   drift.push(Math.abs(row.source.thicknessMM-reference))
   section[label]=row
  }
  measurements.push(section)
 }
 const byMethod={}
 for(const key of variants.slice(1)){
  const width=measurements.map(s=>s.width[key]),depth=measurements.map(s=>s.dorsoventral[key])
  byMethod[key]={all:summary([...width,...depth]),width:summary(width),dorsoventral:summary(depth)}
 }
 const files=Object.fromEntries(variants.map(key=>[key,result.geometries[key].hash]))
 return {scale:result.scale,center:result.center,files,landmarks:metrics,
  locator:{meanAbsThicknessMM:mean(drift),maxAbsThicknessMM:Math.max(...drift)},
  byMethod,measurements}
}

function selfTest(){
 const cameras=axes(cameraAngles),point=[.054,-.072,.031]
 const points=cameras.map(c=>project(c,point))
 assert(dist(triangulate(cameras,points),point)<1e-12)
 assert.throws(()=>triangulate(cameras.slice(0,1),points.slice(0,1)),/non-independent/)
 // A torso with two separated flanks. A through-going diameter would include
 // the flanks. A point incorrectly placed in the gap must not be measured.
 const positions=[],indices=[]
 for(const x of [0,-3,3]){
  const g=new BoxGeometry(2,2,2).translate(x,0,0),offset=positions.length/3
  positions.push(...g.attributes.position.array)
  indices.push(...g.index.array.map(i=>i+offset))
  g.dispose()
 }
 const m={positions,indices}
 assert.deepEqual(firstExit(m,[0,0,0],0),{minus:1,plus:1,count:6})
 assert.throws(()=>firstExit(m,[1.5,0,0],0),/outside/)
}

function main(){
 const args=process.argv.slice(2)
 assert(args.length===0||(args.length===1&&args[0]==='--check'),'usage: node work/optics3/sections.mjs [--check]')
 selfTest()
 const data={
  protocol:{
   input:'Form II 中性骨点经已知正交相机投影后四舍五入到整数像素。对应关系预知，内部及被遮挡的点仍有标记。没有自动识别，没有人工实测误差。',
   fit:'16 个训练机位的二维坐标线性最小二乘求三维位置，不使用深度。训练重投影对比整数像素，留出重投影对比 5 个新机位的连续真值，以二维欧氏距离计算 RMS。',
   sampling:'用估计骨点插值确定截面中心，沿 X 和背腹轴双向取首次穿出，忽略更远的分离表面。相连表面的外扩仍计入误差。crossings 为整条直线的交点数。',
   reference:'以 source 在同一估计中心的厚度为基准。deltaMM 是重建减原件，deltaPct 逐条除以该处原件厚度。all 对每个对象六处双轴共 12 条等权。locator 单列估计站位引起的原件厚度绝对偏差。',
   limits:'只验证已知姿势的局部厚度保留。骨点位于模型内部，理想标注结果不能证明从实际图片可以获得骨点，也不能证明原件比例正确。',
   resolution,span,cameraAngles,held
  },
  human:score(humanProfile()),zheng:score(beastProfile())
 }
 const json=JSON.stringify(data,(_,v)=>typeof v==='number'?Number(v.toFixed(9)):v,2)+'\n'
 if(args.length)assert(readFileSync(report,'utf8')===json,'sections.json is stale')
 else writeFileSync(report,json)
 for(const id of ['human','zheng']){
  const {landmarks:m,byMethod,locator}=data[id]
  console.log(id,'landmarks',m.joints,'mean mm',m.meanMM,'train/held rms px',m.trainingRMSPx,m.heldRMSPx,'sampling',locator)
  console.table(Object.fromEntries(Object.entries(byMethod).map(([k,v])=>[k,v.all])))
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url))main()
