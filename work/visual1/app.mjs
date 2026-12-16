import {framing} from './framing.mjs'
import {contact} from './contact.mjs'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {height,bank,valley} from './ground.mjs'
import {light,optics} from './light.mjs'
import {forest} from './forest/index.mjs'
import {hunter} from './hunter/index.mjs'
import {zheng} from './zheng/index.mjs'
const $=s=>document.querySelector(s)
const canvas=$('canvas'),ui=$('#cover'),status=$('#progress'),exposure=$('#ev'),aperture=$('#iris')
const topics={
 forest:['涧水穿林','溪谷','临水','树下'],
 hunter:['行山者','面容','衣襟','全身','临涧背影'],
 zheng:['独角五尾','头颈','眼鼻','全身']
}
// Eye, centre of interest, vertical angle of view, lens blur, exposure, focal offset.
const shots={
 forest:[[2.24,1.18,5.42],[1.85,1.28,-3.2],47,.0016,-.31],
 creek:[[2.97,.36,3.6],[2.2,.16,-.75],40,.0026,-.32],
 wood:[[.43,.57,1.35],[-2.15,.43,-1.7],40,.0038,-.25],
 hunter:[[.184,1.68,.819],[-.019,1.604,.071],34,.010,-.30,-.037],
 cloth:[[-.67,1.46,1.62],[0,1.31,0],35,.010,-.31,-.11],
 body:[[1.4,1.37,5.2],[.34,1.02,0],28,.005,-.26],
 back:[[1.04,1.43,3.72],[.92,1.06,-.83],43,.0016,-.29,-.67],
 zheng:[[-2.82,2.43,7.01],[.04,2.34,2.34],28,.010,-.39,-.29],
 eye:[[1.95,2.24,5.14],[.21,2.06,2.715],21,.009,-.33,-.12],
 tails:[[9.98,2.76,4.59],[0,1.78,-.87],29,.007,-.29,-1.03]
}
const angles={forest:['forest','creek','wood'],hunter:['hunter','cloth','body','back'],zheng:['zheng','eye','tails']}
const views=Object.values(angles).flat()
let key,topic,rig,disabled=false,dirty=false
const data=JSON.parse($('#data').textContent)
$('#data').remove()
const textures=new Map()
function raw(name){
 if(!Object.hasOwn(data,name))throw new Error('缺少资源 '+name)
 const s=atob(data[name]),a=new Uint8Array(s.length)
 for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)
 return a.buffer
}
const io={
 async bytes(k){return raw(k)},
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
let dawn=true
const next=()=>new Promise(r=>requestAnimationFrame(r))
async function start(){
 const renderer=new T.WebGLRenderer({canvas,alpha:false,powerPreference:'high-performance',antialias:false,preserveDrawingBuffer:true})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.03,250)
 renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error([gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f)].join(' ').slice(0,790))}
 const orbit=new OrbitControls(camera,canvas)
 orbit.minDistance=.15;orbit.maxDistance=28;orbit.maxPolarAngle=Math.PI*.97
 orbit.zoomSpeed=.71;orbit.rotateSpeed=.56;orbit.panSpeed=.71
 status.textContent='载入林地、岩石与水面';await next()
 const [lights,ground,plants]=await Promise.all([light(scene,io),valley(io),forest(io,{height,bank})])
 scene.add(ground,plants)
 const lens=optics(renderer,lights),frame=framing(ground,plants,height)
 const actors={},shadow=contact(renderer,ground.getObjectByName('溪谷河床'))
 function size(){
  const scale=Math.min(devicePixelRatio||1,Math.sqrt(4500000/(innerWidth*innerHeight)))
  renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
  camera.aspect=innerWidth/innerHeight
  camera.fov=shots[key][2]*Math.min(1.62,Math.max(1,1.25/camera.aspect))
  camera.updateProjectionMatrix()
 }
 function render(){
  const [,,,iris,ev,offset=0]=shots[key]
  const view=topic==='forest'?camera:frame(camera,orbit.target)
  const dist=view.position.distanceTo(orbit.target)
  lens.draw(scene,view,Math.max(.12,dist+offset*Math.min(1,dist)),aperture.ariaPressed==='true'?iris:0,ev+Number(exposure.value))
  dirty=false
 }
 function move(delta){orbit.target.add(delta);camera.position.add(delta);orbit.update();requestRender()}
 function requestRender(){
  if(dirty||!key||disabled)return
  dirty=true;requestAnimationFrame(()=>{if(dirty&&!disabled)render()})
 }
 const loads={}
 async function select(name,id,sequence){
  if(topic===name&&(id==='back')===(key==='back'))return
  if(name!=='forest'&&!actors[name]){
   status.textContent=name==='hunter'?'载入人物与衣料':'载入狰与毛发'
   ui.hidden=false;await next()
   const model=await (loads[name]??=(name==='hunter'?hunter:zheng)(io))
   if(sequence!==request)return
   actors[name]=model
   actors[name].visible=false;scene.add(actors[name])
  }
  if(name==='hunter'){
   actors[name].rotation.y=id==='back'?Math.PI-.20:0
   actors[name].position.y=-.006
  }
  for(const [id,obj] of Object.entries(actors))obj.visible=id===name
  shadow(actors[name],name)
  lights.daylight(dawn)
  lights.portrait(name!=='forest')
  renderer.shadowMap.needsUpdate=true
 }
 function setup(){
  const [eye,at]=shots[key]
  camera.position.fromArray(eye);orbit.target.fromArray(at)
  size();orbit.update();render()
 }
 orbit.addEventListener('change',requestRender)
 window.addEventListener('resize',()=>{if(!disabled&&key){size();requestRender()}})
 window.addEventListener('keydown',e=>{
  if(!key||disabled||e.target.tagName==='INPUT'||e.metaKey||e.altKey||e.ctrlKey||$('dialog').open)return
  const m={KeyW:[0,0,-1],KeyS:[0,0,1],KeyA:[-1,0,0],KeyD:[1,0,0],KeyQ:[0,-1,0],KeyE:[0,1,0]}[e.code]
  if(m)move(new T.Vector3(...m).applyQuaternion(camera.quaternion).multiplyScalar(orbit.getDistance()*(e.shiftKey?.13:.034)))
 })
 return {setup,select,toggleSun(){lights.daylight(dawn);renderer.shadowMap.needsUpdate=true;requestRender()},requestRender,stop(){orbit.dispose()}}
}
function picture(){
 const pair=data['frames/'+key+'.jpg']
 if(!pair)throw Error('当前版本没有可用的备份静帧')
 $('#fallback').src='data:image/jpeg;base64,'+pair;$('#fallback').hidden=false
}
function fallback(error){
 console.error(error)
 disabled=true;rig?.stop();canvas.hidden=true
 $('#mode').textContent='此处显示保存的实机静帧。实时环视需要 WebGL 2。'
 $('.right').textContent='实机静帧 · 实时渲染暂不可用'
 $('#reset').hidden=true
 $('#controls').hidden=true
 if(!data['frames/forest.jpg']){status.textContent=String(error);ui.hidden=false;return}
 show(key||'forest')
}
let request=0
async function show(id){
 const n=++request
 if(!views.includes(id))id='forest'
 const group=Object.keys(angles).find(g=>angles[g].includes(id))
 try{
  if(!disabled)await rig.select(group,id,n)
  if(n!==request)return
  key=id;topic=group
  const [title,...names]=topics[group]
  const idx=Object.keys(topics).indexOf(group)
  $('#number').textContent='0'+(idx+1);$('#title').textContent=title
  for(const b of document.querySelectorAll('[data-topic]'))b.setAttribute('aria-pressed',String(b.dataset.topic===group))
  $('.shots').replaceChildren(...names.map((name,i)=>{
   const b=document.createElement('button'),view=angles[group][i]
   b.setAttribute('aria-pressed',String(id===view));b.textContent=name;b.onclick=()=>choose(view);return b
  }))
  if(!disabled)rig.setup();else picture()
  ui.hidden=true
 }catch(e){if(!disabled)fallback(e);else{ui.hidden=false;status.textContent=String(e)}}
}
function choose(view){if(!disabled&&!rig)return;if(location.hash!=='#'+view)location.hash=view;else show(view)}
function clean(){const on=document.body.classList.toggle('clean');$('#show').hidden=!on}
function reset(){exposure.value='0';$('output').textContent='0.0';if(key)show(key)}
$('#help').onclick=()=>$('dialog').showModal()
$('#close').onclick=()=>$('dialog').close()
$('#clean').onclick=$('#show').onclick=clean
$('#reset').onclick=reset;canvas.ondblclick=reset
exposure.oninput=()=>{$('output').textContent=Number(exposure.value).toFixed(1);rig?.requestRender()}
$('#sun').onclick=()=>{dawn=!dawn;$('#sun').ariaPressed=String(dawn);$('#sun').textContent=dawn?'晨光':'林荫';rig?.toggleSun()}
aperture.onclick=()=>{const on=aperture.ariaPressed!=='true';aperture.ariaPressed=String(on);aperture.textContent=on?'景深 开':'景深 关';rig?.requestRender()}
for(const b of document.querySelectorAll('[data-topic]'))b.onclick=()=>choose(b.dataset.topic)
window.addEventListener('hashchange',()=>{if(rig||disabled)show(location.hash.slice(1))})
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('dialog').open||e.target.tagName==='INPUT'||!key)return
 if(e.code==='KeyH'&&!e.repeat)clean()
 if(e.code==='KeyP'&&!e.repeat&&!disabled){
  const name=key
  canvas.toBlob(blob=>{
   if(!blob)return
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob);link.download='Shanhai-'+name+'.png'
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  },'image/png')
 }
 if(e.key==='0')reset()
 if(['1','2','3'].includes(e.key))choose(Object.keys(topics)[+e.key-1])
})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback(Error('WebGL 上下文中断'))})
;(async()=>{
 try{rig=await start();await show(location.hash.slice(1));}
 catch(e){fallback(e)}
})()
