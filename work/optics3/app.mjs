import * as T from 'three'
import {landmarks} from './overlay.mjs'
import {geometry,glb} from './assets.mjs'
const $=id=>document.getElementById(id)
const {assets,report,sections}=JSON.parse($('data').textContent)
const methods={
 fusion:['联合重建','多光向图像＋带噪深度点'],
 lights:['仅光度','多光向图像，不给深度'],
 guided:['稀疏深度','带噪点＋轮廓引导，不给图像'],
 cast:['含投影','联合重建，模拟投射阴影'],
 few:['四组深度','四组稀疏深度＋全部图像'],
 compact:['四组采集','四组稀疏深度＋四组图像'],
 clean:['无深度噪声','联合重建，去掉深度噪声'],
 dense:['完整深度','16 个机位的完整深度'],
 eight:['八组深度','8 个机位的完整深度'],
 four:['四组全深度','4 个机位的完整深度'],
 coarse:['间隔 8 像素','每 8 像素采点，直接插值'],
 sparse:['间隔 16 像素','每 16 像素采点，直接插值'],
 noise:['带噪插值','带噪稀疏点，直接插值'],
 mask:['仅用轮廓','仅用轮廓，复核基线']
}
const nf=n=>n.toLocaleString('en-US'),mm=n=>n.toFixed(2),pct=n=>(100*n).toFixed(2)+'%'
const dims=['head','human','zheng','rock']
const initial=location.hash.slice(1)
let id=dims.includes(initial)?initial:'head',key='fusion',worker=null,turn=0
let yaw=31,pitch=12,zoom=1,preset=0,material='clay',offset=0
const url=URL.createObjectURL(new Blob([$('worker').textContent],{type:'text/javascript'}))
const canvas=$('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
renderer.setClearColor(0x27302f)
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,4)
const scene=new T.Scene()
const sun=new T.DirectionalLight(0xfff1d6,2.35)
sun.position.set(4,5,3)
const rim=new T.DirectionalLight(0xc3e0ff,1.45)
rim.position.set(-3,2,-3)
scene.add(sun,rim,new T.HemisphereLight(0xf0f6ff,0x898c87,1.1))
const finishes={clay:new T.MeshStandardMaterial({color:0xcac9bf,roughness:.73,side:T.DoubleSide}),
 normal:new T.MeshNormalMaterial({side:T.DoubleSide}),wire:new T.MeshBasicMaterial({color:0x98ccbc,wireframe:true})}
const models=[null,null,null]
let anatomy=false
function showMarks(){
 const b=sections[id]
 $('anatomy').hidden=!b
 $('anatomy').setAttribute('aria-pressed',anatomy)
 $('boneNote').hidden=!b||!anatomy
 if(b&&anatomy)$('boneNote').textContent='青线连接同一组模拟标注推算的 '+b.landmarks.joints+' 个骨点，橙线量取躯干宽厚。'+(b.byMethod[key]?'三列共用截面中心。':'本档仅左右两列测量了截面。')+' 骨点不参与网格生成。'
 for(const model of models)if(model)for(const child of model.children)child.visible=anatomy
 draw()
}
$('anatomy').onclick=()=>{anatomy=!anatomy;showMarks()}
function replace(i,attributes){
 const old=models[i]
 if(old){scene.remove(old);old.traverse(child=>{child.geometry?.dispose();if(child!==old)child.material?.dispose()})}
 models[i]=attributes?new T.Mesh(geometry(attributes),finishes[material]):null
 if(models[i]){
  if(sections[id]){
   const overlay=landmarks(sections[id],id,['mask',key,'source'][i])
   overlay.visible=anatomy
   models[i].add(overlay)
  }
  scene.add(models[i])
 }
 $('count'+i).textContent=models[i]?nf(models[i].geometry.index.count/3)+' 面':'—'
}
function select(parent,attribute,value){
 for(const b of $(parent).querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset[attribute]===String(value))
}
const rad=Math.PI/180
function render(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const ratio=Math.min(2,window.devicePixelRatio||1)
 const W=Math.round(w*ratio),H=Math.round(h*ratio)
 if(W!==canvas.width||H!==canvas.height)renderer.setSize(W,H,false)
 const a=yaw*rad,b=pitch*rad
 const c=new T.Vector3(0,offset,0)
 camera.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).add(c)
 camera.lookAt(c)
 const span=.427/zoom,aspect=W/(3*H)
 camera.right=.5*span*Math.max(1,aspect)
 camera.left=-camera.right;camera.top=camera.right/aspect;camera.bottom=-camera.top
 camera.updateProjectionMatrix()
 renderer.setScissorTest(true)
 for(let i=0;i<3;i++){
  const x=Math.round(W*i/3),width=Math.round(W*(i+1)/3)-x
  renderer.setScissor(x,0,width,H)
  renderer.setViewport(x,0,width,H)
  renderer.setClearColor(i===1?0x2a3331:0x242c2b)
  for(const [j,m] of models.entries())if(m)m.visible=i===j
  renderer.render(scene,camera)
 }
 renderer.setScissorTest(false)
 $('angle').textContent=Math.round(yaw)+'° / '+Math.round(pitch)+'°'
 select('angles','i',preset)
}
let dirty=false
function draw(){if(!dirty){dirty=true;requestAnimationFrame(()=>{dirty=false;render()})}}
function viewpoint(i){
 preset=i;[yaw,pitch]=report.held[i];zoom=1;offset=0;draw()
}
function zoomBy(f){
 zoom=Math.max(.85,Math.min(4,zoom*f))
 offset=id==='head'?Math.min(.075,Math.max(0,(zoom-1)*.041)):0
 draw()
}
let drag
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
canvas.onpointermove=e=>{
 if(!drag||!canvas.hasPointerCapture(e.pointerId))return
 yaw=((drag[2]-(e.clientX-drag[0])*.45+540)%360+360)%360-180
 pitch=Math.max(-85,Math.min(85,drag[3]+(e.clientY-drag[1])*.4));preset=-1;draw()
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-.0016*e.deltaY))},{passive:false})
$('plus').onclick=()=>zoomBy(1.32)
$('minus').onclick=()=>zoomBy(1/1.32)
$('reset').onclick=()=>viewpoint(0)
$('angles').onclick=e=>{if(e.target.dataset.i)viewpoint(+e.target.dataset.i)}
$('material').onclick=e=>{
 const m=e.target.dataset.m
 if(!m)return
 material=m
 for(const mesh of models)if(mesh)mesh.material=finishes[m]
 select('material','m',m);draw()
}
const desc={
 head:'看眼窝、鼻翼和颈侧。保留多光向图像，去掉深度点后，部分凹陷仍能恢复。',
 human:'留意肩臂缝隙。这个对象加入带噪点后，平均深度差略升，躯干截面却更接近原件。',
 zheng:'从后侧看肩胸与前肢的分离。稀疏深度对背腹厚度有帮助，足部和腿间仍可能错位。',
 rock:'风化岩只用于最终验证。深槽的遮挡比平滑表面复杂，可切换「含投影」查看剩余误差。'
}
function metrics(i,m){
 $('metric'+i).innerHTML=m?'<span>深度差 <strong>'+mm(m.depthMeanMM)+' mm</strong></span><span>法线 <strong>'+mm(m.normalMeanDeg)+'°</strong></span><span>轮廓 <strong>'+pct(m.iou)+'</strong></span>':'<span>五视角测量中…</span>'
}
function status(text,busy,error=false){
 $('status').textContent=text
 $('status').dataset.error=error
 $('veil').textContent=text
 $('veil').hidden=!busy&&!error
 $('save').disabled=busy||error
 $('method').disabled=busy
}
function table(){
 const r=report.targets[id],k=methods[key]
 $('methodLabel').textContent=k[0]
 $('method').value=key
 $('rows').innerHTML=Object.entries(methods).map(([mode,[title]])=>{
  const {counts:c,mean:m,before}=r.records[mode]
  return '<tr class="'+(mode===key?'active':'')+'"><td><button data-key="'+mode+'">'+title+'</button></td>'+
   [nf(c.readings),c.images,pct(m.iou),mm(m.depthMeanMM),mm(m.depthP95MM),mm(m.normalMeanDeg)+'°',nf(before.smallFaces)].map(v=>'<td>'+v+'</td>').join('')+'</tr>'
 }).join('')
}
function handle({data:d}){
 if(d.error){status(d.error,false,true);return}
 if(d.note){status(d.note,true);return}
 const r=report.targets[id]
 if(d.original)replace(2,d.original)
 if(d.baseline)replace(0,d.baseline)
 if(d.result&&d.serial===turn){
  const {counts:c,before,topo,metrics:m}=d
  replace(1,d.result)
  metrics(1,m.mean)
  const expected=r.records[key]
  const consistent=expected.topo.triangles===topo.triangles&&Math.abs(expected.mean.depthMeanMM-m.mean.depthMeanMM)<.001
  status(consistent?'本机重建完成　·　五个留出机位均值':'已重新计算　·　本机数值偏离存档',false)
  $('input').textContent='16 张轮廓　/　'+c.images+' 张灰度图　/　'+nf(c.readings)+' 个深度点　/　剔除 '+nf(before.smallFaces)+' 面'
  const s=sections[id]?.byMethod?.[key]?.all.meanAbsPct
  const extra=s===undefined?'':'　躯干 12 项厚度误差均值为 '+mm(s)+'%。'
  showMarks()
  $('explain').innerHTML='<b>'+methods[key][1]+'</b>　'+desc[id]+extra
 }
 draw()
}
function run(restart){
 const r=report.targets[id]
 replace(1,null)
 metrics(0,r.records.mask.mean)
 metrics(1,null)
 $('metric2').innerHTML='<span>已知目标</span><span>长度基准 <strong>'+r.diagonal.toFixed(2)+' m</strong></span><span>包围盒对角线</span>'
 $('input').textContent='';$('explain').textContent=''
 status('开始重建',true)
 table()
 showMarks()
 const req={serial:++turn,key}
 if(restart){
  worker?.terminate()
  replace(0,null);replace(2,null)
  select('subjects','id',id)
  viewpoint(0)
  worker=new Worker(url)
  worker.onerror=e=>status('求解器出错　'+e.message,false,true)
  worker.onmessage=handle
  req.input=assets[id];req.meta={scale:r.scale,source:r.geometries.source}
 }
 worker.postMessage(req)
 draw()
}
for(const [k,[name,label]] of Object.entries(methods)){
 const opt=document.createElement('option')
 opt.value=k;opt.textContent=name+' · '+label;$('method').appendChild(opt)
}
$('method').onchange=()=>{key=$('method').value;run(false)}
$('rows').onclick=e=>{
 const k=e.target.dataset.key
 if(k&&!$('method').disabled){key=k;run(false);$('subjects').scrollIntoView({block:'start'})}
}
$('subjects').onclick=e=>{const v=e.target.dataset.id;if(v&&v!==id)location.hash=v}
window.addEventListener('hashchange',()=>{
 const next=location.hash.slice(1)
 id=dims.includes(next)?next:'head'
 run(true)
})
$('save').onclick=()=>{
 if(!models[1])return
 const file=glb(models[1].geometry,id,key,report.targets[id])
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([file],{type:'model/gltf-binary'}))
 link.download='Shanhai-'+id+'-'+key+'.glb'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
new ResizeObserver(draw).observe($('viewport'))
select('material','m',material)
run(true)
