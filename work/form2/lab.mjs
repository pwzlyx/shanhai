import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {buildAsset} from './core/asset.mjs'
import {ellipsoid,lean} from './core/envelope.mjs'
import {material} from './core/material.mjs'
import {exportGLB} from './core/export.mjs'

const $=id=>document.getElementById(id)
const all=s=>Array.from(document.querySelectorAll(s))
const data=JSON.parse($('data').textContent)
const vec=p=>new T.Vector3(...p)
const status=text=>{$('status').textContent=text}
const waitPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
const report=e=>{status('生成失败 · '+e.message);console.error(e)}

function main(){
 const renderer=new T.WebGLRenderer({canvas:$('model'),antialias:true,alpha:true})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.012,100)
 const orbit=new OrbitControls(camera,renderer.domElement)
 const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(room,.04).texture
 scene.environmentIntensity=.64
 pmrem.dispose();room.dispose()
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.toneMapping=T.ACESFilmicToneMapping
 const key=new T.DirectionalLight(0xfff1d7,2.15),edge=new T.DirectionalLight(0xc0e0ff,1.51)
 key.position.set(3,4,3);edge.position.set(-3,2,-3)
 scene.add(key,edge,new T.HemisphereLight(0xfff8ee,0x7894a4,.52))
 const clay=new T.MeshStandardMaterial({color:0xb2b8b3,roughness:.71})
 const pale=new T.MeshBasicMaterial({color:0xf0dec1})
 const gold=new T.MeshBasicMaterial({color:0xffb75f})
 const flesh=[0xab604a,0x925043,0xd59878,0xd2573e,0x498d94].map(color=>new T.MeshStandardMaterial({color,roughness:.69,side:T.DoubleSide}))
 const contours=new T.LineBasicMaterial({color:0xd7cbb0,transparent:true,opacity:.57})
 const surface=new T.Mesh(new T.BufferGeometry(),clay)
 const frame=new T.Group(),volumes=new T.Group()
 const grid=new T.GridHelper(12,48,0x9caaac,0x6e8486)
 grid.material.transparent=true;grid.material.opacity=.20;grid.material.depthWrite=false
 scene.add(frame,volumes,surface,grid)
 let id,rig,layer='skin',coating,recipe,busy=false
 const draw=()=>renderer.render(scene,camera)
 function resize(){
  const {clientWidth:w,clientHeight:h}=$('stage')
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
  draw()
 }
 function fit(){
  const human=id==='human'
  const bounds=surface.geometry.boundingBox
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
  const dir=vec(human?[.58,.15,1]:[1,.28,.54]).normalize()
  const span=Math.max(size.y*(human?1:1.26),Math.hypot(size.x,size.z)/camera.aspect)
  const distance=span/(2*Math.tan(camera.fov*Math.PI/360))*(human?1.32:1.46)
  orbit.target.copy(center);camera.position.copy(center).addScaledVector(dir,distance)
  orbit.minDistance=distance*.07;orbit.maxDistance=distance*3
  grid.scale.setScalar(human?.5:1);grid.position.y=bounds.min.y-.002
  orbit.update();draw()
 }
 orbit.addEventListener('change',draw)
 new ResizeObserver(()=>{resize();if(rig)fit()}).observe($('stage'))
 resize()
 function rebuildStructure(){
  const bones=rig.bones,geometry=surface.geometry
  const unit=geometry.boundingBox.getSize(new T.Vector3()).y
  for(const group of [frame,volumes]){
   for(const mesh of group.children)mesh.geometry.dispose()
   group.clear()
  }
  const joint=k=>vec(rig.joints[k])
  function addBone(g,b,highlight){
   const m=new T.Mesh(g,highlight?gold:pale)
   m.position.copy(b);m.renderOrder=10
   frame.add(m);return m
  }
  for(const b of bones){
   const a=joint(b.from),d=joint(b.to).sub(a),length=d.length()
   const r=Math.min(unit*.007,length*.052)
   const m=addBone(new T.CylinderGeometry(r*.42,r,length,10),a.addScaledVector(d,.5),b.id==='forearmR')
   m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())
  }
  for(const k in rig.joints){
   addBone(new T.SphereGeometry(unit*.010,12,9),joint(k),['elbowR','wristR'].includes(k))
  }
  // Draw the actual rib and pelvic section controls behind the muscles.
  for(const [i,[s,hi,lo,w]] of rig.sections.entries()){
   if(!w)continue
   const loop=[],upright=rig.axis==='y'
   for(let j=0;j<64;j++){
    const a=j*Math.PI/32,h=Math.sin(a),radial=(hi+lo+(hi-lo)*h)*.5
    const y=upright?s:radial,z=upright?radial:s
    const breadth=upright?w:w*(1+.104*h-.126*h*h)
    loop.push(new T.Vector3(lean(rig,y,z)+(rig.offsets?.[i]??0)+Math.cos(a)*breadth,y,z))
   }
   volumes.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(loop),contours))
  }
  for(const [i,m] of rig.muscles.entries()){
   const p=[],index=[],rows=28,cols=24
   for(let y=0;y<=rows;y++)for(let x=0;x<cols;x++){
    const [a,b,c]=ellipsoid(m,-Math.cos(Math.PI*y/rows),2*Math.PI*x/cols)
    p.push(a+lean(rig,b,c),b,c)
    const u=y*cols+x,v=y*cols+(x+1)%cols
    if(y<rows)index.push(u,v,u+cols,v,v+cols,u+cols)
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
   geo.setIndex(index);geo.computeVertexNormals()
   const mat=m.strain<-.001?3:m.strain>.001?4:i%3
   volumes.add(new T.Mesh(geo,flesh[mat]))
  }
  $('counts').textContent=bones.length+' 骨段　 /　 '+rig.muscles.length+' 肌束及支撑体　 /　 '+(geometry.index.count/3).toLocaleString('en-US')+' 三角面'
  const travel=joint('wristR').distanceTo(vec(data[id].joints.wristR))
  const changed=rig.muscles.filter(m=>Math.abs(m.strain)>.001).length
  $('metrics').textContent='右腕位移 '+(travel*100).toFixed(1)+' cm　·　'+changed+' 束伸缩'
 }
 function show(name){
  layer=name
  const skeleton=name==='bones'
  for(const el of all('[data-layer]'))el.setAttribute('aria-pressed',el.dataset.layer===name)
  for(const el of all('[data-id]'))el.setAttribute('aria-pressed',el.dataset.id===id)
  $('overlay').disabled=skeleton
  frame.visible=skeleton||$('overlay').checked
  for(const m of [pale,gold]){
   m.transparent=!skeleton;m.opacity=skeleton?1:.79;m.depthTest=skeleton;m.depthWrite=skeleton
  }
  volumes.visible=name==='muscles'
  surface.visible=name==='skin'||name==='material'
  surface.material=name==='material'?coating:clay
  $('legend').textContent={
   bones:'金色标出右前臂。改变肘角或骨长，查看腕部和下游关节如何随动。',
   muscles:'细线标出躯干截面。橙红表示肌束缩短，青色表示拉长。',
   skin:'躯干截面与四肢融合成一张表皮。这里单独检查基础形体，省去头部和外部附件。',
   material:'统一基材覆盖全身以检查尺度与拉伸。靠近观察纹理，转动模型观察反光。'
  }[name]
  draw()
 }
 const read=n=>Number($(n).value)/100
 function spec(){
  return {stock:$('stock').value,roughness:read('roughness'),wear:read('wear'),wet:read('wet')}
 }
 function applyCoating(){
  const s=spec(),next=material(s)
  coating?.dispose();coating=next;recipe.material=s
 }
 function labels(){
  for(const out of all('output')){
   const key=out.getAttribute('for')
   out.textContent=$(key).value+(key==='angle'?'°':'%')
  }
 }
 function lock(state){
  busy=state
  for(const el of all('aside button,aside input,aside select'))el.disabled=state
 }
 async function rebuild(resetView=false){
  if(busy)return
  lock(true);labels();status('正在生成形体…')
  await waitPaint()
  try{
   const options={mass:read('mass'),length:{forearmR:read('length'),spine:read('axial')},
    rotations:{forearmR:[-Number($('angle').value)*Math.PI/180,0,0]}}
   const profile=data[id],result=buildAsset(profile,options)
   recipe={version:1,profile,options,material:spec()}
   rig=result.rig
   surface.geometry.dispose();surface.geometry=result.geometry
   if(!coating||coating.name!==recipe.material.stock)applyCoating()
   rebuildStructure()
   if(resetView)fit()
   show(layer);status('')
  }catch(e){report(e)}finally{lock(false)}
 }
 function select(key){
  if(id===key||busy)return
  id=key
  $('stock').value=key==='human'?'twill':'hide'
  if(location.hash!=='#'+key)location.hash=key
  rebuild(true)
 }
 function save(contents,type,extension){
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([contents],{type}))
  a.href=url;a.download='shanhai-'+id+'.'+extension
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 for(const b of all('[data-id]'))b.onclick=()=>select(b.dataset.id)
 for(const b of all('[data-layer]'))b.onclick=()=>{if(rig)show(b.dataset.layer)}
 for(const input of all('input[type=range]'))input.oninput=labels
 for(const k of ['mass','angle','length','axial'])$(k).onchange=()=>rebuild()
 for(const k of ['stock','wear','wet','roughness'])$(k).onchange=()=>{
  try{applyCoating();show('material')}catch(e){report(e)}
 }
 $('bend').onclick=()=>{$('angle').value=20;rebuild()}
 $('reset').onclick=()=>{for(const k of ['mass','angle','length','axial'])$(k).value=$(k).defaultValue;rebuild()}
 $('fit').onclick=()=>{if(rig)fit()}
 $('overlay').onchange=()=>{if(rig)show(layer)}
 $('json').onclick=()=>save(JSON.stringify(recipe,null,2),'application/json','json')
 $('glb').onclick=async()=>{
  lock(true);status('正在打包表皮和材质…')
  try{
   await waitPaint()
   save(await exportGLB(surface.geometry,recipe.material,id),'model/gltf-binary','glb')
   status('')
  }catch(e){report(e)}finally{lock(false)}
 }
 const fromHash=()=>select(location.hash==='#zheng'?'zheng':'human')
 window.addEventListener('hashchange',fromHash)
 fromHash()
}
try{main()}catch(e){report(e)}
