import metrics from './perception.json' with {type:'json'}
import {terrainSampler} from '../form3/stance.mjs'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {framing} from '../visual1/framing.mjs'
import {contact} from '../visual1/contact.mjs'
import {height,bank,valley} from '../visual1/ground.mjs'
import {light,optics} from '../visual1/light.mjs'
import {forest} from '../visual1/forest/index.mjs'
import {animal,walker} from './actors.mjs'
import * as prior from '../form3/actors.mjs'
const $=s=>document.querySelector(s)
const data=JSON.parse($('#assets').textContent),canvas=$('canvas'),progress=$('#wait small')
$('#assets').remove()
const textures=new Map()
const io={
 async bytes(k){
  const s=atob(data[k]),a=new Uint8Array(s.length)
  for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)
  return a.buffer
 },
 async texture(k,srgb=false){
  const v=k+'/'+srgb
  if(!textures.has(v))textures.set(v,(async()=>{
   const image=new Image();image.src='data:image/'+(k.endsWith('.png')?'png':'jpeg')+';base64,'+data[k]
   await image.decode()
   const map=new T.Texture(image);map.name=k;map.anisotropy=8
   if(srgb)map.colorSpace=T.SRGBColorSpace
   map.needsUpdate=true;return map
  })())
  return textures.get(v)
 }
}
const shots={
 encounter:[[1.22,1.34,8.65],[-.90,1.354,.06],31.8,.00123,-.58,-2.06],
 beast:[[9.75,1.55,5.92],[.03,1.58,-.97],26,.002,-.47,-.82],
 rear:[[5.34,2.75,-11.12],[.03,1.70,-1.61],36,.002,-.47,-.82],
 watch:[[2.24,1.25,5.35],[.13,1.514,2.34],31.8,.007,-.48,-.42],
 human:[[1.67,1.19,4.13],[.16,.96,.04],28,.005,-.35,-.18]
}
function compare(view){
 const [paper,mask,note]={
  side:['0 0 1536 485','100 170 1630 628','前掌前伸，后足蹬开，角尖降到背线以下。比较下颌、腹线和承重侧前臂。'],
  front:['75 488 420 504','209 130 925 685','收窄站距后，胸腹和两侧肩胛仍需分开看。画稿正面没有画出独立的五尾。'],
  rear:['514 488 1022 536','165 138 1250 678','后侧未参与拟合。新版在这一面退步，尤其是尾根、肢体遮挡与支撑间距。']
 }[view]
 const pct=v=>(100*v).toFixed(1)+'%'
 const board=$('#board')
 board.replaceChildren()
 for(const [key,label] of [['reference','原画'],['III','上版 III'],['noField','本版 IV · 关闭截面拟合'],['IV','本版 IV · 开启截面拟合']]){
  const art=key==='reference',values=art?null:metrics[key][view]
  const score=art?'《山海行》卷二':('主体 '+pct(values.main.iou)+'　含尾 '+pct(values.full.iou))
  const fig=document.createElement('figure')
  const src=data[art?key:key+'-'+view+'.png']
  const [x,y,w,h]=(art?paper:mask).split(' ')
  const clip='<defs><clipPath id="crop-'+key+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/></clipPath></defs>'
  fig.innerHTML='<figcaption>'+label+'<span>'+score+'</span></figcaption><svg role="img" aria-label="'+label+'" viewBox="'+(art?paper:mask)+'" >'+clip+'<image clip-path="url(#crop-'+key+')" width="'+(art?1536:2048)+'" height="1024" href="data:image/png;base64,'+src+'"/></svg>'
  board.append(fig)
 }
 $('#caption').textContent=note+' 百分比表示两幅轮廓交集占并集的比例。'
 for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view)
}
const paint=()=>new Promise(r=>requestAnimationFrame(r))
async function run(){
 const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',preserveDrawingBuffer:true})
 renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error([gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f)].join(' ').slice(0,720))}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,16/9,.026,250)
 const orbit=new OrbitControls(camera,canvas)
 orbit.minDistance=.24;orbit.maxDistance=21;orbit.maxPolarAngle=Math.PI*.94
 orbit.zoomSpeed=.72;orbit.rotateSpeed=.53;orbit.panSpeed=.72
 const [sky,ground,plants]=await Promise.all([light(scene,io),valley(io),forest(io,{height,bank})])
 scene.add(ground,plants)
 const lens=optics(renderer,sky),frame=framing(ground,plants,height),shadow=contact(renderer,ground.getObjectByName('溪谷河床'))
 sky.daylight(true);sky.portrait(true)
 const bed=terrainSampler(ground.getObjectByName('溪谷河床'))
 const actors=new T.Group()
 scene.add(actors)
 progress.textContent='生成行山者的骨架与衣物';await paint()
 let human=await walker(io)
 progress.textContent='生成狰的骨架、肌束与毛发';await paint()
 let beast=animal()
 actors.add(beast.frame,human.frame)
 const current=[human,beast]
 let previous
 async function version(old){
  if(old=== (human!==current[0]))return
  if(old&&!previous){
   $('#wait').hidden=false
   progress.textContent='准备上版的同机位对照'
   try{await paint();await paint();previous=[await prior.walker(io),prior.animal()]}
   finally{$('#wait').hidden=true}
  }
  actors.remove(human.frame,beast.frame)
  ;[human,beast]=old?previous:current
  actors.add(human.frame,beast.frame)
  $('#old').setAttribute('aria-pressed',old)
  $('#now').setAttribute('aria-pressed',!old)
 }
 const settings={shape:1,pose:1,applyField:true}
 let grey=false,id='',lock=true,dirty=false
 function place(){
  const pair=id==='encounter'
  $('#field').hidden=beast!==current[1]||id==='human'
  settings.turn=pair?-.177:0
  settings.fan=pair?.53:.11
  $('#sample').hidden=id!=='human'&&!pair
  human.frame.visible=pair||id==='human'
  beast.frame.visible=id!=='human'
  human.frame.position.set(pair?-1.055:0,pair?bed(-1.055,4.61)-.014:-.008,pair?4.61:0)
  human.frame.rotation.y=pair?Math.PI-.426:0
  beast.frame.rotation.y=pair?-.18:0
  beast.frame.position.set(pair?.02:0,0,pair?.38:0)
 }
 function shade(){
  human.surface(grey);beast.surface(grey)
  shadow(actors,beast.frame.visible?'zheng':'hunter')
  renderer.shadowMap.needsUpdate=true
  $('#clay').setAttribute('aria-pressed',grey)
  $('#color').setAttribute('aria-pressed',!grey)
 }
 function draw(){
  const [,,,aperture,ev,offset]=shots[id]
  const view=frame(camera,orbit.target)
  const d=view.position.distanceTo(orbit.target)
  lens.draw(scene,view,Math.max(.15,d+offset*Math.min(d,1)),aperture,ev)
  dirty=false
 }
 function resize(w=innerWidth,h=innerHeight,scale=devicePixelRatio||1){
  scale=Math.min(scale,Math.sqrt(8500000/(w*h)))
  renderer.setSize(Math.round(w*scale),Math.round(h*scale),false)
  camera.aspect=w/h;camera.fov=shots[id][2]*Math.min(1.8,Math.max(1,1.43/camera.aspect));camera.updateProjectionMatrix()
 }
 function show(key,width){
  lock=true;id=Object.hasOwn(shots,key)?key:'encounter'
  const [eye,at]=shots[id]
  camera.position.fromArray(eye);orbit.target.fromArray(at);orbit.update()
  if(width)resize(width,width*9/16,1);else resize()
  place();apply();shade();draw()
  for(const a of document.querySelectorAll('header a'))a.classList.toggle('active',a.hash==='#'+id)
  lock=false
 }
 function apply(){
  for(const k of ['pose','shape'])settings[k]=Number($('#'+k).value)/100
  settings.build=$('#build').value
  if(human.frame.visible)human.adjust(settings,bed)
  if(!beast.frame.visible)return
  const {roots}=beast.adjust(settings,bed)
  if(!roots.fibres||roots.degenerate)throw Error('毛发绑定失效')
 }
 function setGrey(v){grey=v;shade();draw()}
 function chrome(v){
  $('header').hidden=$('footer').hidden=!v
  $('#restore').hidden=v
 }
 const blob=(type='image/png')=>new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('无法导出画布')),type,.966))
 async function save(){
  const a=document.createElement('a'),u=URL.createObjectURL(await blob())
  a.href=u;a.download='山海行-'+id+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)
 }
 if(!CAPTURE)show(location.hash.slice(1))
 $('#wait').hidden=true
 if(CAPTURE){
  const qs=new URLSearchParams(location.search)
  const size=Number(qs.get('w'))||1280
  for(const mode of (qs.get('take')||'encounter,watch,beast,human').split(',')){
   const [scene,view]=mode.split('-')
   const key=scene==='previous'?'encounter':scene
   await version(scene==='previous')
   if(!Object.hasOwn(shots,key))throw Error(key)
   $('#pose').value=view==='rest'?0:100
   grey=view==='clay'
   show(key,size)
   const r=await fetch('/capture/'+mode+'.png',{method:'POST',body:await blob()})
   if(!r.ok)throw Error('无法写入画布')
  }
  progress.textContent='已保存画布'
  document.title='已保存画布'
  return
 }
 orbit.addEventListener('change',()=>{
  if(lock||dirty)return
  dirty=true;requestAnimationFrame(()=>{if(dirty)draw()})
 })
 window.addEventListener('resize',()=>{resize();draw()})
 window.addEventListener('hashchange',()=>show(location.hash.slice(1)))
 for(const k of ['pose','shape'])$('#'+k).onchange=()=>{apply();shade();draw()}
 $('#build').onchange=()=>{settings.build=$('#build').value;human.adjust(settings,bed);shade();draw()}
 $('#color').onclick=()=>setGrey(false);$('#clay').onclick=()=>setGrey(true)
 for(const id of ['old','now'])$('#'+id).onclick=async()=>{
  await version(id==='old');place();apply();shade();draw()
 }
 function useField(on){
  settings.applyField=on
  $('#field').setAttribute('aria-pressed',on)
 }
 $('#field').onclick=()=>{useField(!settings.applyField);apply();shade();draw()}
 $('#reset').onclick=async()=>{await version(false);useField(true);$('#build').value='mid';$('#shape').value=$('#pose').value=100;grey=false;show(id)}
 $('#hide').onclick=()=>chrome(false);$('#restore').onclick=()=>chrome(true)
 $('#save').onclick=save
 $('#evidence').onclick=()=>{
  compare(id==='rear'?'rear':id==='beast'?'side':'front')
  $('dialog').showModal()
 }
 for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>compare(b.dataset.view)
 canvas.ondblclick=()=>show(id)
 if(matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch')
 window.addEventListener('keydown',e=>{if(!e.metaKey&&!e.ctrlKey&&e.code==='KeyH')chrome($('header').hidden)})
}
run().catch(e=>{console.error(e);$('#wait').hidden=false;progress.textContent='渲染未完成 · 请使用支持 WebGL 2 的浏览器\n'+e.message})
