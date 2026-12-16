// Run with node work/form2/measure.mjs. Compare the two model constructors
// directly, before camera, scene placement, maps, grooming and shader offsets.
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {ok} from 'node:assert/strict'
import {hunter as oldHunter} from '../form1/hunter/index.mjs'
import {hunter as newHunter} from './hunter/index.mjs'
import {zheng as oldZheng} from '../form1/zheng/index.mjs'
import {zheng as newZheng} from './zheng/index.mjs'

const io={
 bytes:k=>new Uint8Array(readFileSync(new URL('../visual1/'+k,import.meta.url))).buffer,
 texture(k,srgb){const t=new T.Texture();t.name=k;if(srgb)t.colorSpace=T.SRGBColorSpace;return t}
}
const errors=[],review=[]
const mm=v=>+(1000*v).toFixed(2),fmt=p=>p.toArray().map(mm).join('/')
const check=(condition,message)=>{if(!condition)errors.push(message)}
const center=b=>b.getCenter(P())
const extent=b=>b.getSize(P())
const union=boxes=>{
 const b=new T.Box3()
 for(const box of boxes)b.union(box)
 ok(!b.isEmpty(),'未取得有效轮廓')
 return b
}

// A triangle crossing a plane contributes a segment. Shared edge indices
// identify each connected section even where sleeve and torso overlap on screen.
// Only authored meshes are read. A groomed child never contributes its bounds.
const P=()=>new T.Vector3()
function surface(m){
 const {position,hairLayer}=m.geometry.attributes
 const pts=Array.from({length:position.count},(_,i)=>hairLayer?.getX(i)>=0?null:m.getVertexPosition(i,P()).applyMatrix4(m.matrixWorld))
 const ids=m.geometry.index?.array??pts.map((_,i)=>i)
 return {pts,ids,name:m.name}
}
function slice({pts,ids},axis,h){
 const vertices=new Map()
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2],u=pts[a],v=pts[b],w=pts[c]
  if(!u||!v||!w)continue
  const l=u[axis]<h,m=v[axis]<h,n=w[axis]<h
  if(l===m&&m===n)continue
  const hit=[]
  for(let j=0;j<3;j++){
   const s=ids[i+j],t=ids[i+(j+1)%3],p=pts[s],q=pts[t]
   if((p[axis]<h)===(q[axis]<h))continue
   const k=Math.min(s,t)*pts.length+Math.max(s,t)
   if(!vertices.has(k))vertices.set(k,{point:p.clone().lerp(q,(h-p[axis])/(q[axis]-p[axis])),adjacent:[]})
   hit.push(vertices.get(k))
  }
  hit[0].adjacent.push(hit[1]);hit[1].adjacent.push(hit[0])
 }
 const rings=[]
 for(const v of vertices.values())if(!v.seen){
  const points=[],stack=[v]
  while(stack.length){
   const t=stack.pop()
   if(t.seen)continue
   t.seen=true;points.push(t.point);stack.push(...t.adjacent)
  }
  rings.push(new T.Box3().setFromPoints(points))
 }
 return rings
}
function at(s,y){
 const contours=slice(s,'y',y)
 ok(contours.length,s.name+' 在 Y='+mm(y)+' mm 处未取得轮廓')
 return union(contours)
}
function connected({pts,ids,name}){
 // Check shared topology on continuous shells separately from layered cloth.
 const parent=Int32Array.from({length:pts.length},(_,i)=>i)
 function root(i){
  while(parent[i]!==i)i=parent[i]=parent[parent[i]]
  return i
 }
 for(let i=0;i<ids.length;i+=3){
  const a=root(ids[i])
  parent[root(ids[i+1])]=a
  parent[root(ids[i+2])]=a
 }
 const first=root(ids[0])
 check(ids.every(i=>root(i)===first),name+' 存在不相连的网格')
}
function geometry(model){
 model.updateMatrixWorld(true)
 const meshes=[],bones=new Map(),cache=new Map()
 model.traverseVisible(m=>{
   if(m.isBone)bones.set(m.name,m.getWorldPosition(P()))
   if(m.isMesh&&!m.userData.fibres&&!m.userData.groom)meshes.push(m)
 })
 function get(m){
  if(!cache.has(m)){
   const s=surface(m)
   s.box=new T.Box3()
   for(const v of s.pts)if(v){
    ok(Number.isFinite(v.x+v.y+v.z),m.name+' 非有限顶点')
    s.box.expandByPoint(v)
   }
   cache.set(m,s)
  }
  return cache.get(m)
 }
 const all=name=>meshes.filter(m=>m.name===name).map(get)
 const one=name=>{
  const list=all(name);ok(list.length===1,name+' 应恰有一件')
  return list[0]
 }
 const side=(name,d)=>{
  const list=all(name).filter(m=>center(m.box).x*d>0)
  ok(list.length===1,name+' 的单侧网格数量异常')
  return list[0]
 }
 return {meshes,bones,get,one,side}
}

function sample(label){
 const sections={},anchors={},ground={},interfaces={}
 function cross(name,b){sections[name]=[extent(b).x,extent(b).z]}
 // A positive separation of the two XZ envelopes at a common Y is
 // sufficient to show a gap. Overlap alone does not establish watertightness.
 function join(name,a,b){
  const u=a.distanceToPoint(b.clampPoint(center(a),P()))
  interfaces[name]=u
  check(u<1e-5,label+' '+name+' 接缝截面分离 '+mm(u)+' mm')
 }
 function contact(name,s){
  const low=s.box.min.y
  const bottom=new T.Box3()
  for(const p of s.pts)if(p&&p.y<=low+.0005)bottom.expandByPoint(p)
  ground[name]={low,axis:center(s.box).setY(0),footprint:center(bottom).setY(low)}
  check(Math.abs(low)<=.002,label+' '+name+' 底高异常 '+mm(low)+' mm')
 }
 return {label,sections,anchors,ground,interfaces,cross,join,contact}
}

async function human(build,label){
 const data=sample(label),{cross,anchors,join,contact}=data
 const {one,side,meshes}=geometry(await build(io))
 const layered=meshes.some(m=>m.name==='底 · 压沿')
 const shirt=one('连肩衣身')
 connected(shirt)
 cross('肩 1405',at(shirt,1.405))
 const waist=slice(shirt,'y',1.165)
 const core=waist.filter(b=>b.min.x<0&&b.max.x>0)
 ok(core.length===1,'腰部应具有独立中央截面')
 cross('腰 1165（去袖）',core[0])
 const skirt=y=>union(['袍 · 前幅','袍 · 后幅'].map(name=>at(one(name),y)))
 const panels=skirt(.795),sash=one('绛色束腰')
 cross('衣摆 795',panels)
 join('上衣与腰封',at(shirt,1.07),at(sash,1.07))
 join('腰封与下摆',at(sash,1.002),skirt(1.002))
 // The face scan changed shape. Use the head joint and its forward axis,
 // never the bounding box centre of the newly sculpted face.
 const head=meshes.find(m=>m.name==='猎人 · 扫描皮肤').parent
 anchors['头部']=head.getWorldPosition(P())
 anchors['头朝向']=head.localToWorld(P().set(0,0,2))
 const cuffs=slice(shirt,'y',1.103)
 for(const d of [-1,1]){
  const id=d<0?'−X':'+X'
  const hand=side('连掌手套',d),arm=side('束袖',d),leg=side('袴',d),boot=side('足履',d),sole=side('底',d)
  for(const [name,height,target] of [['大腿',550,leg],['膝',490,leg],['小腿',320,boot],['踝',160,boot]])
    cross(id+name+' '+height,at(target,height/1000))
  anchors[id+'手掌']=center(at(hand,.848))
  anchors[id+'指尖']=center(at(hand,hand.box.min.y+.0005))
  contact(id+'鞋底',sole)
  join(id+'袍片与裤腿',panels,at(leg,.795))
  const sleeve=union(cuffs.filter(b=>d>0?b.min.x>0:b.max.x<0))
  join(id+'袖口',sleeve,at(arm,1.103))
  join(id+'手腕',at(hand,.88),at(arm,.88))
  join(id+'裤靴',at(leg,.38),at(boot,.38))
  const welt=layered?side('底 · 压沿',d):sole
  join(id+'靴底',at(boot,.023),at(welt,.023))
  if(layered){
   const mid=side('底 · 叠麻',d)
   join(id+'麻底下缘',at(sole,.013),at(mid,.013))
   join(id+'麻底上缘',at(mid,.021),at(welt,.021))
   const patch=side('底 · 触地',d)
   check(Math.abs(patch.box.min.y)<.001,label+' '+id+' 鞋底内片未触地')
  }
 }
 return data
}

// Paired orthogonal chords through the trunk avoid counting hanging legs
// as belly height or including the mane, head and five tails in the shoulder.
function chord({pts,ids},z,vertical){
 const origin=vertical?P().set(.035,-4,z):P().set(-4,2.05,z)
 const ray=new T.Ray(origin,vertical?P().set(0,1,0):P().set(1,0,0))
 const b=new T.Box3(),p=P()
 for(let i=0;i<ids.length;i+=3){
  const a=pts[ids[i]],c=pts[ids[i+1]],d=pts[ids[i+2]]
  if(!a||!c||!d||z<Math.min(a.z,c.z,d.z)||z>Math.max(a.z,c.z,d.z))continue
  if(ray.intersectTriangle(a,c,d,false,p))b.expandByPoint(p)
 }
 ok(!b.isEmpty(),'躯干采样线未命中 Z='+z)
 return vertical?extent(b).y:extent(b).x
}
function quadrant(b){
 const p=center(b)
 return (p.z>0?'前':'后')+(p.x<0?'−X':'+X')
}
async function beast(build,label){
 const data=sample(label),{anchors,cross,sections,contact,join}=data
 const {meshes,bones,get,one}=geometry(await build(io))
 const trunk=one('狰 · 肩胛、胸廓与前肢')
 connected(trunk)
 for(const [name,p] of bones)anchors[name]=p
 ok(bones.size>=12,'缺少原始站姿骨点')
 for(const [name,z] of [['肩',1010],['胸',495],['腰',-565],['髋',-1468]])
  sections[name+' '+z]=[chord(trunk,z/1000,false),chord(trunk,z/1000,true)]
 // Y=605 mm intersects the metatarsal frame, clear of both versions' toes.
 for(const [y,f,r] of [[1015,'肘','膝'],[775,'前臂','胫'],[605,'腕上','跗']]){
  const rings=slice(trunk,'y',y/1000)
  ok(rings.length===4&&new Set(rings.map(quadrant)).size===4,label+' y='+y+' 骨点高度未分成四肢')
  for(const b of rings)cross(quadrant(b)+(center(b).z>0?f:r)+' '+y,b)
 }
 const soles=meshes.filter(m=>m.material.name==='horn'&&m.parent.parent.name!=='独角').map(get)
 ok(soles.length===4&&new Set(soles.map(m=>quadrant(m.box))).size===4,'应有四掌')
 // In Form I the dorsal surface was separate. Form II joins it to the trunk.
 const skin=meshes.filter(m=>[2,3].includes(m.geometry.attributes.coatPart?.getX(0))).map(get)
 const leg=slice(trunk,'y',.31),joined=slice(trunk,'y',.10)
 for(const sole of soles){
  const id=quadrant(sole.box)
  const paw=skin.find(m=>quadrant(m.box)===id)
  contact(id+'掌垫',sole)
  const patch=paw?at(paw,.10):union(joined.filter(b=>quadrant(b)===id))
  join(id+'足掌',patch,at(sole,.10))
  if(paw)join(id+'足背',at(paw,.31),union(leg.filter(b=>quadrant(b)===id)))
 }
 return data
}
const delta=(a,b)=>mm(a)+'→'+mm(b)+' ('+(b>a?'+':'')+mm(b-a)+')'
function compare(a,b,humanModel){
 const label=humanModel?'行山者':'狰'
 console.log('\n'+label+'  form1 → form2（变化），毫米')
 if(!humanModel)console.log('肩胸腰髋按 Z 站位，X 弦高 Y=2050，Y 弦位 X=35。其余按距地 Y 横切，取正面 X 宽、侧面 Z 深。')
 const rows=[]
 for(const [name,old] of Object.entries(a.sections)){
  const now=b.sections[name],trunk=!humanModel&&/^[肩胸腰髋]/.test(name)
  ok(now&&now.every(v=>v>0&&Number.isFinite(v)),name+' 缺少有效截面')
  rows.push([name,delta(old[0],now[0]),trunk?'Y':'Z',delta(old[1],now[1])])
  if(/[膝踝腕跗肘]/.test(name)&&now[0]>old[0]+.0001)
    review.push(label+' '+name+' 正面变宽 '+mm(now[0]-old[0])+' mm')
 }
 for(const [name,width,axis,depth] of rows)
   console.log(name.padEnd(14),'X',width.padEnd(24),axis,depth)
 const ratio=(obj,n,d)=>obj.sections[n][0]/obj.sections[d][0]
 const pairs=humanModel?[['肩 1405','腰 1165（去袖）'],['−X膝 490','−X踝 160'],['+X膝 490','+X踝 160']]:
   [['肩 1010','腰 -565'],['胸 495','腰 -565'],['后−X膝 1015','后−X跗 605'],['后+X膝 1015','后+X跗 605']]
 for(const [n,d] of pairs){
  const f=ratio(a,n,d),g=ratio(b,n,d)
  console.log(n+' / '+d+' 正面宽比',f.toFixed(3)+'→'+g.toFixed(3))
  if(g<f)review.push(label+' '+n+' / '+d+' 宽比减小')
  check(g>1,label+' '+n+' 不再比 '+d+' 宽')
 }
 ok(Object.keys(a.anchors).length===Object.keys(b.anchors).length,'站姿锚点数量变化')
 const drift=Object.entries(a.anchors).map(([k,p])=>{
  ok(b.anchors[k],'站姿参照缺失 '+k)
  return [k,p.distanceTo(b.anchors[k])]
 }).sort((x,y)=>y[1]-x[1])
 const [k,v]=drift[0]
 console.log(humanModel?'手掌、最低指尖截面、头部及朝向':'原始骨点',drift.length,'处最大偏移',mm(v),'mm',v>0?k:'')
 check(v<=.001,label+' '+k+' 站姿变化超过 1 mm')
 for(const [name,old] of Object.entries(a.ground)){
  const now=b.ground[name],shift=old.axis.distanceTo(now.axis)
  console.log(name,'底高',delta(old.low,now.low),'底件中心 X/Z 位移',mm(shift),'mm，近地接触包络中心 XYZ',fmt(old.footprint),'→',fmt(now.footprint))
  check(shift<.002,label+' '+name+' 底件中心偏移超过 2 mm')
 }
 console.log('接合处横切包络，旧/新',Object.keys(a.interfaces).length,'/',Object.keys(b.interfaces).length,'组')
}

console.log('模型空间平地 Y=0，不含整场统一偏移。排除饰物、附加发束和材质。')
console.log('行山者测肩袖整体、独立腰截面、袍片、裤腿及靴体。横截面为正面 X 宽、侧面 Z 深。')
compare(await human(oldHunter,'旧行山者'),await human(newHunter,'新行山者'),true)
compare(await beast(oldZheng,'旧狰'),await beast(newZheng,'新狰'),false)
for(const issue of review)console.warn('需看图复核',issue)
for(const error of errors)console.error('FAIL',error)
if(errors.length)process.exitCode=1
else console.log('站姿与基本接合检查通过。横切包络交叠不能证明无穿插，尺寸变化不能代替灰模和实机判断。')
