// Test the game attachments and Three's CPU skinning path on the real actor.
// Do not call Skeleton.pose() here. It reconstructs bind matrices from the
// very inverses under test and folds a non-unit root scale into the pelvis.
import {DynamicDrawUsage,Matrix4,Vector3} from 'three'
import {pathToFileURL} from 'node:url'
import {makeHunter,hunter} from '../loadout.js'
import {makeBiped} from '../biped.js'
import {trainingKit} from '../example-moveset.js'
import {SoloPractice} from '../sessions.js'

const {abs,max}=Math
function visibleBody(actor){
 const {weapon,gourd}=actor.rig.sockets,meshes=new Set()
 function visit(o){
  if(o===weapon||o===gourd||!o.visible)return
  if(o.isMesh&&o.material.visible)meshes.add(o)
  for(const child of o.children)visit(child)
 }
 visit(actor.root)
 return meshes
}
function propVisible(socket){
 let seen=false
 socket.traverseVisible(o=>{if(o.isMesh&&o.material.visible)seen=true})
 return seen
}
const same=(a,b)=>a.size===b.size&&[...a].every(m=>b.has(m))

// An independent, unposed biped supplies the bind transforms for both scales.
// Verify all four slots, including the index of each zero-weight influence.
function checkBinding(actor,skins,q){
 const rest=makeBiped(actor.rig.profile)
 rest.root.updateMatrixWorld(true)
 const names=new Map(Object.entries(actor.rig.bones).map(([k,b])=>[b,k]))
 const v=new Vector3(),tmp=new Vector3(),sum=new Vector3()
 let mixed=0
 for(const m of skins){
  const {position:p,skinIndex:index,skinWeight:weight}=m.geometry.attributes
  const skeleton=m.skeleton
  if(!p?.count||index?.itemSize!==4||weight?.itemSize!==4||index.count!==p.count||
     weight.count!==p.count||!skeleton?.bones.length||skeleton.bones.length!==skeleton.boneInverses.length){
   q.bind.push('蒙皮属性缺失或长度不一致');continue
  }
  const maps=skeleton.bones.map((bone,j)=>{
   const ref=rest.bones[names.get(bone)]
   if(!ref||!skeleton.boneInverses[j]?.isMatrix4)return null
   return new Matrix4().multiplyMatrices(ref.matrixWorld,skeleton.boneInverses[j])
  })
  for(let j=0;j<p.count;j++){
   q.vertices++
   v.fromBufferAttribute(p,j).applyMatrix4(m.bindMatrix)
   sum.set(0,0,0)
   let wTotal=0,first=-1,blend=false,valid=true
   for(let k=0;k<4;k++){
    const id=index.getComponent(j,k),w=weight.getComponent(j,k)
    if(!Number.isInteger(id)||!maps[id]||!(w>=0&&w<=1)){valid=false;break}
    if(w>.01){if(first<0)first=id;else if(first!==id)blend=true}
    sum.addScaledVector(tmp.copy(v).applyMatrix4(maps[id]),w)
    wTotal+=w
   }
   const e=sum.distanceTo(v)
   if(!valid||abs(wTotal-1)>1e-5||!(e<=1e-5)){
    q.bind.push('绑定异常 '+(m.name||'网格')+' 顶点 '+j)
    break
   }
   if(blend)mixed++
   q.error=max(q.error,e)
  }
 }
 if(!skins.length||!mixed)q.bind.push('缺少可见混合蒙皮 '+actor.weapon.id)
 q.mixed+=mixed
}

function exercise(kit,q){
 const actor=makeHunter(kit),{rig,root}=actor,{weapon,gourd}=rig.sockets
 const layers=visibleBody(actor),skins=[...layers].filter(m=>m.isSkinnedMesh)
 const bones=Object.values(rig.bones)
 if(actor.outfit!=='training')q.swap.push('初始装束 '+kit.weapon.id)
 const previous=q.bind.length
 checkBinding(actor,skins,q)
 if(typeof actor.setOutfit!=='function'||!skins.length||q.bind.length!==previous){
  q.pose.push('无法采样 '+kit.weapon.id);q.swap.push('无法对照 '+kit.weapon.id);return
 }
 // A skin stuck in its bind pose can stay inside the bounds. Measure
 // actual movement in pelvis space, removing travel, yaw and body scale.
 const local=new Matrix4(),relative=new Vector3()
 const reference=skins.map(m=>new Float32Array(m.geometry.attributes.position.count*3))
 let motion=0
 const d=new SoloPractice(()=>{},kit.weapon.rules)
 d.p.z=11
 const v=new Vector3(),pelvis=new Vector3(),phases=new Set()
 const samples=new Set([12,44,58,76,96,120,140,154,166,192,224,244,260,290,346,376,400,420,464,504,564,612])
 let armor
 for(let i=1;i<=612;i++){
  d.keys.y=+(i>=25&&i<220)
  d.keys.sprint=i>=100&&i<220
  if(i===145)d.press('jump')
  if(i===265||i===523)d.press('sheathe')
  if(i===365){d.press('attack');d.release()}
  d.tick(1/120)
  if(i%2)continue
  const p=d.p
  root.position.set(p.x,p.y,p.z);root.rotation.y=p.a
  actor.update({...p,dt:1/60,time:i/120})
  const location=kit.weapon.id+' '+p.state+' 第 '+i+' 步'
  const drawn=!p.sheathed
  // The hand-off is allowed to reveal a prop partway through the transition.
  function accessories(){
   return !propVisible(gourd)&&(p.state==='sheathe'||(weapon.visible===drawn&&propVisible(weapon)===drawn))
  }
  if(!accessories())q.swap.push('收拔显示 '+location)
  if(!samples.has(i))continue
  phases.add(p.state==='run'&&p.sprinting?'sprint':p.state==='idle'&&drawn?'drawn':p.state)
  root.updateMatrixWorld(true)
  q.frames++
  pelvis.setFromMatrixPosition(rig.body.matrixWorld)
  local.copy(rig.body.matrixWorld).invert()
  for(const [index,m] of skins.entries()){
   const start=reference[index]
   for(let j=0;j<m.geometry.attributes.position.count;j++){
    m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld)
    const radius=v.distanceTo(pelvis)/rig.profile.scale
    // Current humanoid's longest reach, including hand geometry, fits
    // inside this pelvis-centred sphere even during the overhead attack.
    if(!(radius<=1.6)){q.pose.push(location+' 顶点 '+j);break}
    q.radius=max(q.radius,radius)
    v.applyMatrix4(local)
    if(i===12)v.toArray(start,3*j)
    else motion=max(motion,relative.fromArray(start,3*j).distanceToSquared(v))
    q.points++
   }
  }
  const saved=bones.map(b=>b.matrixWorld.clone())
  for(const option of ['armor','training']){
   actor.setOutfit(option)
   root.updateMatrixWorld(true)
   const now=visibleBody(actor)
   if(actor.outfit!==option||bones.some((b,j)=>!saved[j].equals(b.matrixWorld)))
    q.swap.push('装束或姿态变化 '+location)
   if(option==='armor'){
    armor??=now
    if(!now.size||!same(now,armor)||skins.some(m=>now.has(m))||!weapon.visible||!propVisible(weapon))
     q.swap.push('战甲显示 '+location)
   }else if(!same(now,layers)||!accessories())q.swap.push('训练服恢复 '+location)
   q.switches++
  }
 }
 if(!(motion>.001**2))q.pose.push('蒙皮未相对骨盆运动 '+kit.weapon.id)
 for(const name of ['idle','run','sprint','jump','sheathe','drawn','slash'])
  if(!phases.has(name))q.pose.push('缺少姿态 '+kit.weapon.id+' '+name)
}

// Compare the same input against an always-armoured twin. A paused switch
// must use the last solved cloth parameters without advancing the skeleton.
function pausedSwap(kit,q){
 const test=makeHunter(kit),reference=makeHunter(kit)
 if(typeof test.setOutfit!=='function'){q.paused.push('缺少换装接口 '+kit.weapon.id);return}
 reference.setOutfit('armor')
 const d=new SoloPractice(()=>{},kit.weapon.rules)
 d.p.z=12
 const strips=actor=>[...visibleBody(actor)]
  .filter(m=>m.geometry.attributes.position.usage===DynamicDrawUsage)
  .map(m=>m.geometry.attributes.position)
 const expected=strips(reference),bones=Object.values(test.rig.bones)
 const swaps=new Map([[70,'run'],[102,'sprint'],[140,'jump'],[200,'idle']])
 for(let frame=1;frame<=200;frame++){
  d.keys.y=+(frame<157)
  d.keys.sprint=frame>77&&frame<157
  if(frame===116)d.press('jump')
  for(let i=0;i<2;i++)d.tick(1/120)
  const s={...d.p,dt:1/60,time:frame/60}
  for(const a of [test,reference]){
   a.root.position.set(s.x,s.y,s.z);a.root.rotation.y=s.a
   a.update(s);a.root.updateMatrixWorld(true)
  }
  // Leave the armour on briefly, so later samples also catch stale
  // non-zero data when returning to a previously rendered garment.
  if(swaps.has(frame-4))test.setOutfit('training')
  if(!swaps.has(frame))continue
  const saved=bones.map(b=>b.matrixWorld.clone())
  const phase=s.state==='run'&&s.sprinting?'sprint':s.state
  const label=kit.weapon.id+' 第 '+frame+' 帧 '+phase
  const missed=phase!==swaps.get(frame)||test.outfit!=='training'
  test.setOutfit('armor')
  test.update({...s,dt:0})
  test.root.updateMatrixWorld(true)
  const actual=strips(test)
  const altered=bones.some((b,i)=>!saved[i].equals(b.matrixWorld))
  let empty=0,delta=0
  const mismatch=!expected.length||actual.length!==expected.length
  for(let j=0;j<expected.length;j++){
   const a=actual[j],b=expected[j]
   if(!a?.count||a.count!==b.count||a.itemSize!==3||b.itemSize!==3){
    empty++;continue
   }
   if(!a.array.some(v=>v!==0)||!b.array.some(v=>v!==0))empty++
   for(let k=0;k<a.array.length;k++)delta=max(delta,abs(a.array[k]-b.array[k]))
   q.panels++
  }
  q.swaps++;q.empty+=empty;q.difference=max(q.difference,delta)
  if(missed||altered||mismatch||empty||!(delta<=1e-6))
   q.paused.push(label+'，空布片 '+empty+'，坐标分量最大差 '+(1000*delta).toFixed(3)+' mm'+
    (missed?'，未复现预设场景':'')+(altered?'，骨架变化':'')+(mismatch?'，动态网格数量异常':''))
 }
}

export function checkFit(){
 const q={bind:[],pose:[],swap:[],vertices:0,mixed:0,error:0,frames:0,radius:0,points:0,switches:0,
  paused:[],swaps:0,panels:0,empty:0,difference:0}
 for(const kit of [hunter,trainingKit]){
  exercise(kit,q)
  pausedSwap(kit,q)
 }
 const row=(id,name,bad,detail)=>({id,name,value:bad.length,limit:0,unit:'例',
  detail:detail+(bad.length?'。首例 '+bad[0]:'')})
 return [
  row('SK-01','蒙皮权重与绑定还原异常',q.bind,'两套装配共 '+q.vertices+' 个蒙皮顶点，'+q.mixed+' 个含至少两个权重超过 1% 的不同关节。索引有效，权重非负，权重和误差 ≤0.00001，独立绑定还原误差 ≤0.01 mm，实测最大 '+(1000*q.error).toFixed(6)+' mm'),
  row('SK-02','动作中蒙皮顶点越界',q.pose,'待机、跑步、冲刺、跳跃、收拔与首招共 '+q.frames+' 帧，'+q.points+' 个顶点样本。除去体型缩放后，每套装配至少一顶点在骨盆坐标系内移动超过 1 mm。全部顶点到骨盆距离须有限且 ≤1.6 m，实测最大 '+q.radius.toFixed(3)+' m。此项不判断局部穿插'),
  row('SK-03','装束切换与随身物件显示异常',q.swap,q.switches+' 次原地换装，逐一比对骨骼世界矩阵与两套可见身体网格。训练服收剑隐藏背挂，持剑和出招显示，战甲保留原武器。收拔过渡允许提前显示'),
  row('SK-04','暂停换甲布片异常',q.paused,q.swaps+' 次静帧换甲，覆盖跑步、冲刺、跳跃和停步。骨架世界矩阵须保持不变。与全程战甲同输入对照 '+q.panels+' 片动态布料，空布片 '+q.empty+'，局部顶点坐标分量最大差 '+(1000*q.difference).toFixed(6)+' mm，上限 0.001 mm')
 ]
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 for(const row of checkFit()){
  console.log(row.value?'失败':'通过',row.id,row.name,row.value,row.unit,row.detail)
  if(row.value)process.exitCode=1
 }
}
