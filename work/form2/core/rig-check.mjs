// node --test work/form2/core/rig-check.mjs
// Independent kinematic checks in metres. No rendering or generated geometry.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {solve} from './rig.mjs'
import {humanProfile} from '../profiles/human.mjs'
import {beastProfile} from '../profiles/beast.mjs'

const add=(a,b)=>a.map((x,i)=>x+b[i])
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const scale=(a,n)=>a.map(x=>x*n)
const dist=(a,b)=>Math.hypot(...sub(a,b))
const span=m=>dist(m.a,m.b)
const boneLength=(p,b)=>dist(p.joints[b.from],p.joints[b.to])
const volume=m=>m.width*m.depth*span(m)
const index=list=>new Map(list.map(t=>[t.id,t]))
function near(actual,expected,label){
 assert.ok(Math.abs(actual-expected)<1e-9,label+'  '+actual+' ≠ '+expected)
}
function point(actual,expected,label){
 assert.equal(actual?.length,3,label)
 near(dist(actual,expected),0,label)
}
function rotateX([x,y,z],angle){
 const s=Math.sin(angle),c=Math.cos(angle)
 return [x,c*y-s*z,s*y+c*z]
}
const bend=-.35
const bent={rotations:{forearmR:[bend,0,0]}}
const shorten={length:{forearmR:.9}}
const stretch={length:{forearmR:1.1}}

// Keep an independent bind-space snapshot. Every run starts from the same
// object, so mutating caller data or accumulating changes across solves fails.
function run(p,options={}){
 const source=structuredClone(p),controls=structuredClone(options)
 const out=solve(p,options)
 assert.deepEqual(p,source,'profile 被改写')
 assert.deepEqual(options,controls,'options 被改写')
 assert.deepEqual(out.bones,p.bones)
 assert.deepEqual(Object.keys(out.joints).sort(),Object.keys(p.joints).sort())
 assert.equal(index(out.muscles).size,p.muscles.length)
 assert.equal(out.muscles.length,p.muscles.length)
 for(const b of p.bones){
  const bind=boneLength(p,b),actual=boneLength(out,b)
  assert.ok(bind>0,b.id)
  near(actual,bind*(options.length?.[b.id]??1),b.id+' 骨长')
 }
 return out
}

// Derive the influenced subtree through endpoint names, not array order.
function branch(profile,id){
 const byId=index(profile.bones),active=new Set([id])
 const joints=new Set([byId.get(id).to])
 for(const joint of joints)for(const b of profile.bones)if(b.from===joint){
  active.add(b.id);joints.add(b.to)
 }
 return {active,joints}
}

function checkBands(profile,out,expected,mass=1){
 const actual=index(out.muscles)
 let short=0,long=0,moved=0,worst=0
 for(const original of profile.muscles){
  const m=actual.get(original.id)
  assert.ok(m,original.id)
  for(const [key,link] of [['a','from'],['b','to']]){
   assert.equal(m[link],original[link])
   const end=expected(original[key],original[link])
   if(end)point(m[key],end,m.id+' '+key)
  }
  if(dist(m.a,original.a)>1e-9||dist(m.b,original.b)>1e-9)moved++
  assert.ok(m.width>0&&m.depth>0&&m.blend>0,m.id)
  const ratio=span(m)/span(original)
  assert.ok(Number.isFinite(ratio)&&ratio>0,m.id)
  if(ratio<1-1e-9){
   short++
   assert.ok(m.width>original.width*mass&&m.depth>original.depth*mass,m.id+' 缩短后横截面半径未增大')
  }
  if(ratio>1+1e-9)long++
  // Ellipsoidal volume is proportional to width × depth × axial span.
  // mass scales each radius. This proxy is not a volume of the fused mesh.
  const relative=volume(m)/(volume(original)*mass*mass)
  near(relative,1,m.id+' 等效体积')
  near(m.width/m.depth,original.width/original.depth,m.id+' 截面纵横比')
  worst=Math.max(worst,Math.abs(1-relative))
 }
 return {short,long,moved,worst}
}

for(const [name,make] of [['行山者',humanProfile],['狰',beastProfile]]){
 test(name+' · 绑定姿态、父子链、侧别、附着和体积',t=>{
  const p=make(),rest=run(p)
  for(const [id,pos] of Object.entries(p.joints))point(rest.joints[id],pos,id)
  const neutral=checkBands(p,rest,v=>v)
  assert.equal(neutral.moved,0)
  const id='forearmR',arm=index(p.bones).get(id),pivot=p.joints[arm.from]
  const tree=branch(p,id)
  assert.ok(tree.active.size>=2&&p.bones.some(b=>b.id==='forearmL'&&!tree.active.has(b.id)))
  const arc=v=>add(pivot,rotateX(sub(v,pivot),bend))
  const pose=run(p,bent)
  for(const [key,v] of Object.entries(p.joints))
   point(pose.joints[key],tree.joints.has(key)?arc(v):v,key+' 弯曲')
  const motion=checkBands(p,pose,(v,b)=>tree.active.has(b)?arc(v):v)
  assert.ok(motion.moved>0,'骨点转动未驱动肌肉')
  const displacement=dist(pose.joints[arm.to],p.joints[arm.to])
  assert.ok(displacement>1e-9,'腕点未移动')
  let contracted
  for(const option of [shorten,stretch]){
   const solved=run(p,option)
   const delta=scale(sub(p.joints[arm.to],pivot),option.length[id]-1)
   for(const [key,v] of Object.entries(p.joints))
    point(solved.joints[key],tree.joints.has(key)?add(v,delta):v,key+' 改长')
   // A changing parent translates its descendants rigidly. Attachments on
   // the scaled bone itself get a separate axial-only test below.
   const bands=checkBands(p,solved,(v,b)=>b===id?null:tree.active.has(b)?add(v,delta):v)
   if(option===shorten)contracted=bands
  }
  assert.ok(contracted.short>0,'缩短骨长未产生可测的肌束缩短')
  const mass=1.12,fuller=run(p,{mass})
  for(const [key,v] of Object.entries(p.joints))point(fuller.joints[key],v,key+' 横截面调节')
  checkBands(p,fuller,v=>v,mass)
  assert.deepEqual(run(p),rest,'重复求解结果不同')
  t.diagnostic(p.bones.length+' 根骨，'+p.muscles.length+' 束，右腕移 '+(displacement*1000).toFixed(3)+
   ' mm。弯曲缩短/伸长 '+motion.short+'/'+motion.long+'，骨长 ×0.9 缩短 '+contracted.short+
   ' 束，两工况最大等效体积相对误差 '+Math.max(motion.worst,contracted.worst).toExponential(2))
 })
}

// A third, asymmetric chain deliberately uses no production bone names.
// Its distal bone appears before its parent. There is a static side branch.
function sample(){
 return {
  joints:{base:[1,1,0],hub:[1,2,0],bud:[1,3,0],tip:[1.2,3.5,.1],spur:[1.4,1.5,0]},
  bones:[{id:'leaf',from:'bud',to:'tip'},{id:'stem',from:'base',to:'hub'},
    {id:'branch',from:'hub',to:'bud'},{id:'lateral',from:'base',to:'spur'}],
  muscles:[{id:'tie',from:'stem',to:'branch',a:[1,1.4,-.15],b:[1.1,2.6,-.15],width:.1,depth:.08,blend:.02,taper:0},
   {id:'support',from:'branch',to:'leaf',a:[1.05,2.48,.2],b:[1.15,3.2,.03],width:.06,depth:.04,blend:.01,taper:.13}]
 }
}
test('第三套非对称轮廓 · 跨关节缩短、轴向伸长、父子局部旋转顺序',()=>{
 const p=sample(),flex=run(p,{rotations:{branch:[bend,0,0]}})
 const stats=checkBands(p,flex,(v,b)=>b==='stem'?v:add(p.joints.hub,rotateX(sub(v,p.joints.hub),bend)))
 assert.equal(stats.short,1)
 const extended=run(p,{length:{branch:1.1}})
 checkBands(p,extended,([x,y,z],b)=>[x,b==='branch'?2+(y-2)*1.1:b==='leaf'?y+.1:y,z])
 // Noncommuting parent Z and child X rotations; test with a translated root.
 const a=.21,c=Math.cos(a),s=Math.sin(a)
 const parent=([x,y,z])=>[1+c*(x-1)-s*(y-1),1+s*(x-1)+c*(y-1),z]
 const carry=v=>parent(add(p.joints.hub,rotateX(sub(v,p.joints.hub),bend)))
 const chain=run(p,{rotations:{stem:[0,0,a],branch:[bend,0,0]}})
 point(chain.joints.hub,parent(p.joints.hub),'根旋转')
 point(chain.joints.tip,carry(p.joints.tip),'末端继承')
 point(chain.joints.spur,p.joints.spur,'旁支')
 checkBands(p,chain,(v,b)=>b==='stem'?parent(v):carry(v))
})

test('非法骨架、附着和控制量必须显式拒绝',()=>{
 const invalid=[
  ['非有限关节',p=>{p.joints.bud[0]=NaN}],
  ['未知关节',p=>{p.bones[0].to='missing'}],
  ['零长骨',p=>{p.joints.tip=p.joints.bud}],
  ['重复骨名',p=>{p.bones[1].id='leaf'}],
  ['多父关节',p=>{p.bones[3].to='tip'}],
  ['孤立关节',p=>{p.joints.extra=[0,0,0]}],
  ['孤立环',p=>{p.bones[2].from='tip'}],
  ['错误附着',p=>{p.muscles[0].to='none'}],
  ['零肌长',p=>{p.muscles[0].a=p.muscles[0].b}],
  ['负宽度',p=>{p.muscles[0].width=-1}],
  ['非有限端点',p=>{p.muscles[0].b[2]=Infinity}],
  ['不合法锥度',p=>{p.muscles[0].taper=1}],
  ['零倍率',(_,o)=>{o.mass=0}],
  ['未知骨长',(_,o)=>{o.length={foreign:1}}],
  ['非有限骨长',(_,o)=>{o.length={stem:Infinity}}],
  ['负骨长',(_,o)=>{o.length={leaf:-1}}],
  ['未知旋转',(_,o)=>{o.rotations={foreign:[0,0,0]}}],
  ['缺少旋转轴',(_,o)=>{o.rotations={stem:[0,.3]}}],
  ['非有限旋转',(_,o)=>{o.rotations={stem:[0,0,NaN]}}],
  ['稀疏旋转',(_,o)=>{o.rotations={stem:new Array(3)}}]
 ]
 for(const [reason,change] of invalid){
  const p=sample(),o={}
  change(p,o)
  assert.throws(()=>solve(p,o),RangeError,reason)
 }
})
