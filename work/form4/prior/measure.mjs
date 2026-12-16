// Run from the repo root. Input is local data only. No OBJ materials, scripts,
// or linked files are loaded. See README for the pinned source and its terms.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {slice,tape} from '../../form3/section.mjs'

const dir = process.argv.slice(2).find(k=>!k.startsWith('--')) ?? 'work/desk-test/f4-prior'
const digest = {
 "laohu": "5a194091251fbed5b29459209cae6c4683d7097d71e3c7212071eb746048e451",
 "mushizi": "108b679e30062f5b85e12187470f3e0b6d5c041efa5bf0b44a598b7127d5a051",
 "shizi": "108b679e30062f5b85e12187470f3e0b6d5c041efa5bf0b44a598b7127d5a051",
 "yazhoushi": "108b679e30062f5b85e12187470f3e0b6d5c041efa5bf0b44a598b7127d5a051",
 "andisichangweihumao": "29510a3a7873d31bb599bebdeeb0e229376e5ca4e23882a46cbb16c0ac21b272",
 "feizhoujinmao": "44f3f59bb89e8d9ca5d7b18847c0105d7ac8b22912114c6d9f22ed74355990b3",
 "feizhouningmao": "d3a1553173a9c3faf09a5973f9268bca93087bd25bd9d04ab5a9be2ea092cc36",
 "mengjialamao": "77d16adb8cfdbfdf67205f9739621fc594c07920c5eb85cd0a00e125be207828",
 "poluozhoujinmao": "f7b37989a0bf48605e6b6cc66283810f4feea9c15315a0d778e5886b5e543b15",
 "shamao": "46c1fa8258e1185b68a50710ae90872d5ff6c49533f308caa235ec5e4ccf089e",
 "yazhoujinmao": "eca85ce5b986a74136dac7c8b5083c542379cc157081b07f01a2cb26ab2fe576",
 "yinduningmao": "f950abb66ca588585af7f3022cb7567e06863913ec13f0ea2524ffe808894098",
 "yumao": "bba1b5ede9dca187339fb6b2127ccd698c1624ae2bafc30fa75840dad908bff0"
}
const stations = {chest:[326,395,.17],belly:[1796,2,.08],waist:[1815,578,-.02]}
const bigNames=['laohu','mushizi','shizi','yazhoushi']
if(process.argv.includes('--sources')){
 const rev='a2d4e18a71e74992dfa395af588a54e4796d5093'
 for(const name of Object.keys(digest)){
  const family=bigNames.includes(name)?'big_cat':'small_cat'
  const base='https://huggingface.co/datasets/Chunyi99/AnimalLift/resolve/'+rev
  console.log(name,base+'/'+family+'/dataset/groupA_different_breeds_'+name+'/shapes/model.obj')
 }
 process.exit(0)
}

function read(name){
 const bytes=readFileSync(join(dir,name+'.obj'))
 const hash=createHash('sha256').update(bytes).digest('hex')
 if (hash!==digest[name]) throw Error('Unexpected mesh revision: '+name)
 const array=[],indices=[]
 for(const line of bytes.toString('utf8').split(/\r?\n/)){
  if(line.startsWith('v ')){
   const [x,y,z]=line.slice(2).trim().split(/\s+/).map(Number)
   array.push(-z,y,x) // OBJ +X points to the nose, project +Z does.
  } else if(line.startsWith('f ')){
   const corners=line.slice(2).trim().split(/\s+/).map(s=>Number(s.split('/')[0])-1)
   for(let i=2;i<corners.length;i++)indices.push(corners[0],corners[i-1],corners[i])
  }
 }
 const count=array.length/3
 if(!array.every(Number.isFinite) || !indices.every(i=>Number.isInteger(i)&&i>=0&&i<count))
  throw Error('Bad OBJ')
 return {hash,attributes:{position:{array,count}},index:{array:indices}}
}
function span(path,y,strict=true){
 const xx=[]
 for(let i=0;i<path.length;i++){
  const [u,v]=path[i],[a,b]=path[(i+1)%path.length]
  if((v<y)!==(b<y))xx.push(u+(a-u)*(y-v)/(b-v))
 }
 if(strict&&xx.length!==2)throw Error('Ambiguous horizontal chord')
 return xx.length>1?Math.max(...xx)-Math.min(...xx):0
}
function section(g,x,center=.05){
 const ring=slice(g,2,x,0,center)
 const {depth:d,low,high,path}=ring
 if(ring.loops!==1||(center===.05&&(low<-.09||high>.20)))throw Error('Possible leg contact at '+x)
 // A polyline's chord length is piecewise linear between successive heights.
 // Search exact breakpoints rather than a grid or a fitted ellipse.
 let peak=NaN,w=0
 for(const [,y] of path){
  const chord=span(path,y,false)
  if(chord>w){w=chord;peak=(y-low)/d}
 }
 if(!(w>0&&peak>0&&peak<1))throw Error('Invalid width profile')
 return {w,d,c:tape(ring).girth,aspect:w/d,peak,
  lower:span(path,low+.25*d)/w,middle:span(path,low+.5*d)/w,upper:span(path,low+.75*d)/w}
}
function measure(g,ref){
 // Linear interpolation between corresponding midline points, not global X.
 const z=(a,i)=>a.attributes.position.array[3*i+2]
 function locate([i,j,level]){
  const dz=z(ref,j)-z(ref,i),scale=(z(g,j)-z(g,i))/dz
  if(!(scale>0&&level>z(ref,i)&&level<z(ref,j)))throw Error('Invalid marker pair')
  for(const k of [i,j]){
   const p=g.attributes.position.array
   if(Math.abs(p[3*k])>.002||p[3*k+1]>0)throw Error('Lost ventral anchor')
  }
  return [z(g,i)+(level-z(ref,i))*scale,scale]
 }
 const chest=section(g,locate(stations.chest)[0])
 const out={}
 for(const [name,station] of Object.entries(stations)){
  const [x,scale]=locate(station)
  const {w,d,c,aspect,lower,middle,upper,peak}=section(g,x)
  const nearby=[-.01,-.005,.005,.01].map(d=>section(g,x+d*scale))
  const drift=(k,v)=>Math.max(...nearby.map(s=>Math.abs(s[k]-v)))
  out[name]={aspect,lower,middle,upper,peak,widthRatio:w/chest.w,depthRatio:d/chest.d,
   girthRatio:c/chest.c,aspectDrift:drift('aspect',aspect),peakDrift:drift('peak',peak),
   lowerDrift:drift('lower',lower),upperDrift:drift('upper',upper)}
 }
 return {vertices:g.attributes.position.count,triangles:g.index.array.length/3,
  widthPerGirth:chest.w/chest.c,depthPerGirth:chest.d/chest.c,sections:out}
}
function print(v){
 console.log(JSON.stringify(v,(k,v)=>typeof v==='number'?+v.toFixed(5):v,2))
}
if(process.argv.includes('--form3')||process.argv.includes('--form4')){
 const {animal}=process.argv.includes('--form3')?await import('../../form3/actors.mjs'):await import('../actors.mjs')
 const actor=animal()
 actor.adjust({shape:1,pose:0,applyField:!process.argv.includes('--no-field')})
 const shell=actor.body.geometry.clone().applyMatrix4(actor.body.matrixWorld)
 const result={}
 for(const [name,z] of Object.entries({chest:.4,belly:-.1,waist:-.7,oldCalibration:0})){
  const {w,d,c,aspect,lower,upper,peak}=section(shell,z,2)
  result[name]={z,w,d,c,aspect,peak,lower,upper}
 }
 print(result)
 process.exit(0)
}
const unique=new Map(),details={},duplicates={},ref=read('laohu')
for(const name of Object.keys(digest)){
 const g=read(name)
 if(unique.has(g.hash)){ duplicates[name]=unique.get(g.hash); continue }
 unique.set(g.hash,name)
 details[name]=measure(g,ref)
}
function stats(big){
 const samples=Object.keys(details).filter(k=>bigNames.includes(k)===big)
 const perStation={}
 for(const station of Object.keys(stations)){
  const summary={}
  for(const field of ['aspect','peak','lower','upper','widthRatio','depthRatio','girthRatio','aspectDrift','peakDrift','lowerDrift','upperDrift']){
   const values=samples.map(k=>details[k].sections[station][field]).sort((a,b)=>a-b)
   const k=(values.length-1)/2
   summary[field]=[values[0],(values[Math.floor(k)]+values[Math.ceil(k)])/2,values.at(-1)]
  }
  perStation[station]=summary
 }
 return {count:samples.length,...perStation}
}
print({big:stats(true),small:stats(false),duplicates,...(process.argv.includes('--detail')?{details}:{})})
