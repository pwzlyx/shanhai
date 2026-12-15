// Renderer-independent structural tests. Pixel results must additionally
// be examined on actual framebuffers, see ART.md.
import * as T from 'three'
import {makeView} from '../view.js'
import {SoloPractice} from '../sessions.js'

function virtualCanvas(){
 const gradient=()=>({addColorStop(){}})
 const ctx=new Proxy({
  createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:gradient,createRadialGradient:gradient
 },{get(obj,k){return k in obj?obj[k]:()=>{}}})
 return {width:32,height:32,getContext:()=>ctx}
}
export function checkSurface(){
 const oldDocument=globalThis.document,oldWindow=globalThis.window
 const renderer={shadowMap:{},setPixelRatio(){},setSize(){},getDrawingBufferSize:v=>v.set(1280,720),render(){},setRenderTarget(){}}
 let view
 try{
  globalThis.window={devicePixelRatio:1}
  globalThis.document={createElement:virtualCanvas}
  view=makeView(renderer)
  view.resize(1280,720,false)
 }finally{
  if(oldWindow===undefined)delete globalThis.window
  else globalThis.window=oldWindow
  if(oldDocument===undefined)delete globalThis.document
  else globalThis.document=oldDocument
 }
 const water=view.scene.children.find(o=>o.userData.water)?.userData.water
 const row=(id,name,value,limit,unit,detail)=>({id,name,value,limit,unit,detail})
 const bad=[],sizes=new Map(),shaders=new Map()
 let mesh=0,geometryBytes=0
 view.scene.traverse(o=>{
  const m=o.material
  if(!o.isMesh||!(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial))return
  mesh++
  const g=o.geometry
  if(!sizes.has(g)){
   const n=g.attributes.position.count
   for(const [key,a] of Object.entries(g.attributes)){
    if(!a.array.every(Number.isFinite)||a.count!==n)bad.push(o.name+key)
    geometryBytes+=a.array.byteLength
   }
   if(g.index){
    if(!g.index.array.every(i=>i>=0&&i<n))bad.push(o.name+' index')
    geometryBytes+=g.index.array.byteLength
   }
   sizes.set(g,(g.index?.count||n)/3)
  }
  if(shaders.has(m))return
  const lib=m.isMeshStandardMaterial?T.ShaderLib.standard:T.ShaderLib.lambert
  const shader={vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader,uniforms:{}}
  m.onBeforeCompile(shader,renderer)
  if(!shader.uniforms.cloudField?.value?.isTexture||!shader.fragmentShader.includes('float rainKey='))bad.push('光照 '+m.name)
  if(!Number.isFinite(m.color.r+m.color.g+m.color.b))bad.push('颜色 '+m.name)
  shaders.set(m,shader)
 })
 if(!mesh||!shaders.size)bad.push('材质缺失')
 const sun=view.scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
 const contacts=[...shaders.values()].find(s=>s.uniforms.valleyFeet)?.uniforms.valleyFeet
 if(!sun||!contacts||contacts.value.length!==6)bad.push('主光或接触阴影缺失')
 for(const shader of shaders.values())if(sun.position.angleTo(shader.uniforms.valleySun.value)>1e-5)bad.push('主光方向不一致')
 const impulses=[],trace=[],action=water.disturb
 water.disturb=(x,z,k)=>{
  if(!water.submerged(x,z))bad.push('干地触发水波')
  impulses.push([x,z]);action(x,z,k)
 }
 const faults=[]
 for(const hz of [30,60,120]){
  const d=new SoloPractice(()=>{},view.hero.weapon.rules)
  d.p.x=0;d.p.z=8;d.p.a=Math.PI;d.keys.yaw=0
  view.reset();impulses.length=0
  for(let i=0;i<hz*6;i++){
   d.keys.y=+(i>=hz&&i<4*hz)
   for(let j=0;j<120/hz;j++)d.tick(1/120)
   view.draw(1/hz,1/hz,d,false,null,false,true)
   if(i<hz&&impulses.length)faults.push('静止触发')
   if(contacts?.value.slice(2).some(v=>v.w!==0))faults.push('场外对手仍有足印')
   if(i===0&&contacts?.value.slice(0,2).some(v=>v.w<.5))faults.push('待机双脚阴影缺失')
  }
  if(!impulses.length||water.wake.value.some(v=>v.w!==0))faults.push('缺少足印或水波未消退')
  trace.push(impulses.slice())
 }
 const count=trace[0].length
 if(trace.some(a=>a.length!==count))faults.push('跨帧率事件数不同')
 let delta=0
 for(const a of trace)for(let j=0;j<Math.min(a.length,count);j++)
  delta=Math.max(delta,1000*Math.hypot(a[j][0]-trace[0][j][0],a[j][1]-trace[0][j][1]))
 if(delta>15)faults.push('跨帧率位置差超标')
 water.disturb=action
 water.disturb(0,0,1);view.reset()
 if(water.wake.value.some(v=>v.w!==0))faults.push('重试残留')
 // Validate actual skin weights and exercise both sides independently.
 const skinFaults=[],clayFaults=[],v=new T.Vector3()
 const hunter=view.hero.root.getObjectByName('练功服 · 贴身蒙皮')
 const chest=view.beast.root.getObjectByName('狰 · 肩胛、胸廓与前肢')
 view.scene.updateMatrixWorld(true)
 for(const m of [hunter,chest]){
  if(!m?.isSkinnedMesh){skinFaults.push('缺蒙皮');continue}
  const {skinWeight:w,skinIndex:k,position:p}=m.geometry.attributes
  const bones=m.skeleton.bones.length
  if(m===chest&&bones<9)skinFaults.push('肩胛骨链缺失')
  const used=new Set()
  for(let j=0;j<p.count;j++){
   let sum=0
   for(let t=0;t<4;t++){
    const a=w.getComponent(j,t),b=k.getComponent(j,t)
    if(!(a>=0&&a<=1&&Number.isInteger(b)&&b>=0&&b<bones))skinFaults.push('骨骼引用或权重')
    if(a>.001)used.add(b)
    sum+=a
   }
   m.getVertexPosition(j,v)
   if(Math.abs(1-sum)>.00001||!Number.isFinite(v.lengthSq()))skinFaults.push('权重和或变形顶点')
  }
  if(m===chest&&used.size<9)skinFaults.push('肩胛骨未绑定')
 }
 if(hunter?.drivers?.length===2){
  const attrs=hunter.geometry.morphAttributes
  for(const list of [attrs.position,attrs.normal]){
   if(list?.length!==6||list.some(a=>a.count!==hunter.geometry.attributes.position.count||
     !a.array.every(Number.isFinite)||!a.array.some(n=>Math.abs(n)>1e-6)))skinFaults.push('形态或法线缺失')
  }
  const saved=hunter.drivers.map(({arm,fore})=>[arm.quaternion.clone(),fore.quaternion.clone()])
  for(const {arm,fore} of hunter.drivers){arm.quaternion.identity();fore.quaternion.identity()}
  view.hero.root.updateMatrixWorld(true)
  const rest=hunter.morphTargetInfluences.slice()
  for(const [n,{arm,fore}] of hunter.drivers.entries()){
   arm.rotation.x=1.11;fore.rotation.x=1.41;view.hero.root.updateMatrixWorld(true)
   const w=hunter.morphTargetInfluences
   if(w.length!==6||w.some((a,i)=>!Number.isFinite(a)||Math.abs(a)>1||
    (Math.floor(i/3)===n?Math.abs(a-rest[i])<.05:Math.abs(a-rest[i])>1e-6)))skinFaults.push('形态串扰或未驱动')
   for(let j=0;j<hunter.geometry.attributes.position.count;j+=11){
    hunter.getVertexPosition(j,v)
    if(!Number.isFinite(v.lengthSq()))skinFaults.push('屈肘变形')
   }
   arm.quaternion.identity();fore.quaternion.identity()
  }
  hunter.drivers.forEach(({arm,fore},i)=>{arm.quaternion.copy(saved[i][0]);fore.quaternion.copy(saved[i][1])})
  view.hero.root.updateMatrixWorld(true)
 }else skinFaults.push('双臂驱动缺失')
 const before=new Map(),rocks=[]
 view.scene.traverse(o=>{
  if(!o.isMesh)return
  before.set(o,[o.material,o.visible,o.geometry.drawRange.start,o.geometry.drawRange.count])
  if(o.userData.studyStone)rocks.push(o)
 })
 for(let repeat=0;repeat<2;repeat++){
  view.setClay(true);view.setClay(true)
  if(!view.clay||!rocks.length||[hunter,chest,...rocks].some(o=>o?.material?.name!=='素陶'))clayFaults.push('素陶或岸岩缺失')
  for(const [m,[,visible]] of before){
   const end=m.userData.groom?0:m.userData.skinIndexCount
   if(visible!==m.visible||(end!=null&&m.geometry.drawRange.count!==end))clayFaults.push('毛束与可见性')
  }
  view.setClay(false);view.setClay(false)
  if(view.clay)clayFaults.push('状态残留')
  for(const [m,[mat,visible,start,count]] of before){
   const r=m.geometry.drawRange
   if(mat!==m.material||visible!==m.visible||start!==r.start||count!==r.count)clayFaults.push('未原样还原')
  }
 }

 // Inspect channel content in addition to shader wiring. Null maps and
 // constant fallback pixel data cannot satisfy the material contract.
 const fieldFaults=[],tailFaults=[],maps=new Set()
 function field(tex,size,name){
  if(!tex?.isDataTexture||tex.image.width<size||tex.image.height<size||
    !tex.generateMipmaps||tex.minFilter!==T.LinearMipmapLinearFilter||
    !tex.image.data||tex.image.data.length!==tex.image.width*tex.image.height*4){
   fieldFaults.push(name+' · 分辨率或过滤');return
  }
  maps.add(tex)
  const lo=[255,255,255,255],hi=[0,0,0,0]
  const data=tex.image.data
  for(let k=0;k<data.length;k+=4*53)for(let c=0;c<4;c++){
   lo[c]=Math.min(lo[c],data[k+c]);hi[c]=Math.max(hi[c],data[k+c])
  }
  if(lo.some((x,i)=>hi[i]-x<12))fieldFaults.push(name+' · 通道无变化')
 }
 const mats=Array.from(shaders.keys())
 const pelt=mats.find(m=>m.name==='pelt')
 const relief=Array.from(shaders.values()).find(s=>s.uniforms.uRelief)?.uniforms.uRelief?.value
 field(pelt?.map,1024,'狰毛');field(mats.find(m=>m.name==='horn')?.map,512,'角质')
 field(hunter?.material.map,256,'练功服');field(relief,512,'风化岩')
 if(maps.size!==4)fieldFaults.push('纹理错误复用')
 const guardHair=view.beast.root.getObjectByName('狰 · 肩背底毛')
 for(const [body,name,channels] of [[hunter,'finishMask',2],[hunter,'panel',1],[chest,'coatRegion',1],[guardHair,'hairLayer',1],[guardHair,'hairWidth',1]]){
  const a=body?.geometry.attributes[name]
  if(!a||a.itemSize!==channels||!a.array.some(v=>v!==0))fieldFaults.push(name+' 缺失')
 }
 const tails=[...before.keys()].filter(o=>o.material.name==='tail')
 if(tails.length!==5)tailFaults.push('尾数')
 for(const m of tails){
  const {uv,color}=m.geometry.attributes
  const rings=new Map()
  for(let j=0;j<uv.count;j++){
   const t=uv.getY(j)
   const r=rings.get(t)||{lo:1,hi:0}
   r.lo=Math.min(r.lo,color.getX(j));r.hi=Math.max(r.hi,color.getX(j))
   rings.set(t,r)
  }
  const sorted=[...rings].sort((a,b)=>a[0]-b[0])
  let start=0,dark=false
  for(const [t,r] of sorted){
   if(r.hi<.055&&!dark){start++;if(t<.7)tailFaults.push('墨环位置')}
   dark=r.hi<.055
  }
  if(start!==1||sorted.at(-1)[1].lo<.45)tailFaults.push('墨环或浅梢')
 }
 const faces=[...sizes.values()].reduce((a,b)=>a+b,0)
 return [
  row('VL-06','毛、角、衣、岩材质输入异常',fieldFaults.length,0,'例','检查四张分区纹理的 mip 过滤、通道变化及顶点属性。'+(fieldFaults[0]||'')),
  row('VL-07','五尾墨环与浅梢异常',tailFaults.length,0,'例','沿 '+tails.length+' 条独立尾链的纵向 UV 检查一段完整深环和浅色末梢。'+(tailFaults[0]||'')),
  row('VL-04','胸肩蒙皮与双臂形态异常',skinFaults.length,0,'例','逐顶点验证两个主体蒙皮，检查狰九骨参与度、练功服六路形态和法线，左右臂独立屈抬。'+(skinFaults[0]||'')),
  row('VL-05','灰模与材质切换异常',clayFaults.length,0,'例','重复切换两轮，核对 '+rocks.length+' 组岸岩、两个主体及 '+before.size+' 个网格的材质引用、可见性和绘制范围。'+(clayFaults[0]||'')),
  row('VL-01','材质接入与几何数据异常',bad.length,0,'例',mesh+' 个受光网格，'+shaders.size+' 种材质实例。检查着色器注入、主光方向、索引范围与顶点有限值。'+(bad[0]||'')),
  row('VL-02','受光网格基础三角面数',faces,800000,'面','标准与漫反射材质去重后 '+sizes.size+' 份几何，属性与索引合计 '+(geometryBytes/1048576).toFixed(2)+' MiB。不含天空、特效和反射重复提交。'),
  row('VL-03','触地阴影与踏水事件异常',faults.length,0,'例','30 / 60 / 120 Hz，自由练习从 (0, 8) 沿 −Z 直跑 3 s，前后静止 1 s、2 s。踏水各 '+trace.map(a=>a.length).join('/')+' 次，位置差 '+delta.toFixed(2)+' mm（限 15 mm），检查消退与复位。'+(faults[0]||''))
 ]
}
