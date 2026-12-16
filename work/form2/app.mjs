import {framing} from '../visual1/framing.mjs'
import {contact} from '../visual1/contact.mjs'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {height,bank,valley} from '../visual1/ground.mjs'
import {light,optics} from '../visual1/light.mjs'
import {forest} from '../visual1/forest/index.mjs'
import {variant} from './variant.mjs'
const $=s=>document.querySelector(s)
const canvas=$('canvas'),ui=$('#cover'),status=$('#progress')
const topics={zheng:['狰','全身','头颈','眼鼻','正面','前掌'],hunter:['行山者','肩背','掌指','面容','衣襟','全身','背影','膝踝']}
const angles={zheng:['tails','zheng','eye','front','paws'],hunter:['drape','hand','hunter','cloth','body','back','ankle']}
const views=Object.values(angles).flat()
const shots={
 ankle:[[-.935,.437,1.212],[0,.287,.054],27,.003,-.26,-.082],
 paws:[[2.982,.735,4.676],[.283,.543,1.266],21,.003,-.29,-.26],
 front:[[.86,1.47,9.38],[.04,1.84,.64],28,.003,-.29,-1.02],
 hand:[[.742,.905,.338],[.241,.839,.179],24,.003,-.26,-.018],
 drape:[[.794,1.49,-1.488],[-.02,1.277,-.014],27,.003,-.26,-.084],
 hunter:[[.184,1.68,.819],[-.019,1.604,.071],34,.010,-.30,-.037],
 cloth:[[-.67,1.46,1.62],[0,1.31,0],35,.010,-.31,-.11],
 body:[[1.4,1.37,5.2],[.34,1.02,0],28,.005,-.26],
 back:[[1.04,1.43,3.72],[.92,1.06,-.83],43,.0016,-.29,-.67],
 zheng:[[-2.82,2.43,7.01],[.04,2.34,2.34],28,.010,-.39,-.29],
 eye:[[1.95,2.24,5.14],[.21,2.06,2.715],21,.009,-.33,-.12],
 tails:[[9.98,2.76,4.59],[0,1.78,-.87],29,.007,-.29,-1.03]
}
let newer=true,grey=false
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
 const shadow=contact(renderer,ground.getObjectByName('溪谷河床'))
 function size(){
  const scale=Math.min(devicePixelRatio||1,Math.sqrt(4500000/(innerWidth*innerHeight)))
  renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
  camera.aspect=innerWidth/innerHeight
  camera.fov=shots[key][2]*Math.min(1.62,Math.max(1,1.25/camera.aspect))
  camera.updateProjectionMatrix()
 }
 function render(){
  const [,,,iris,ev,offset=0]=shots[key]
  const view=frame(camera,orbit.target)
  const dist=view.position.distanceTo(orbit.target)
  lens.draw(scene,view,Math.max(.12,dist+offset*Math.min(1,dist)),iris,ev)
  dirty=false
 }
 function move(delta){orbit.target.add(delta);camera.position.add(delta);orbit.update();requestRender()}
 function requestRender(){
  if(dirty||!key||disabled)return
  dirty=true;requestAnimationFrame(()=>{if(dirty&&!disabled)render()})
 }
 const loads=new Map(),actors=new Map()
 async function select(name,id,sequence){
  const selected=newer
  const item=name+(selected?'b':'a')
  if(!actors.has(item)){
   status.textContent='载入'+(newer?'本轮':'上一轮')+topics[name][0]
   ui.hidden=false;await next()
   if(!loads.has(item))loads.set(item,variant(io,name,selected))
   const result=await loads.get(item)
   if(sequence!==request||disabled)return
   actors.set(item,result)
   result.model.visible=false
   scene.add(result.model)
  }
  if(sequence!==request||disabled)return
  for(const [id,obj] of actors)obj.model.visible=item===id
  const current=actors.get(item)
  current.surface(grey)
  const model=current.model
  if(name==='hunter'){
   model.rotation.y=id==='back'?Math.PI-.20:0
   model.position.y=-.006
  }
  shadow(model,name)
  lights.daylight(true);lights.portrait(true)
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
 return {setup,select,render,requestRender,stop(){orbit.dispose()}}
}
function picture(){
 const pair=data['frames/'+key+'.jpg']
 if(!pair)throw Error('缺少实机静帧')
 $('#fallback').src='data:image/jpeg;base64,'+pair;$('#fallback').hidden=false
}
function fallback(error){
 console.error(error);disabled=true;rig?.stop();canvas.hidden=true
 $('#reset').hidden=$('#controls').hidden=true
 $('.right').textContent='已保存的本轮灰模静帧 · 实时对照需要 WebGL 2'
 if(!data['frames/tails.jpg']){status.textContent=String(error);ui.hidden=false;return}
 show(key||'tails')
}
let request=0
async function show(id,keep=false){
 const n=++request
 if(!views.includes(id))id='body'
 const group=Object.keys(angles).find(g=>angles[g].includes(id))
 try{
  if(!disabled)await rig.select(group,id,n)
  if(n!==request)return
  key=id;topic=group
  const [title,...names]=topics[group]
  $('#number').textContent=disabled?'B':newer?'B':'A'
  $('#title').textContent=title+' · '+names[angles[group].indexOf(id)]
  for(const b of document.querySelectorAll('[data-topic]'))b.setAttribute('aria-pressed',String(b.dataset.topic===group))
  for(const [id,value] of [['old',!newer],['new',newer],['clay',grey],['color',!grey]])$('#'+id)?.setAttribute('aria-pressed',String(value))
  $('.shots').replaceChildren(...names.map((name,i)=>{
   const b=document.createElement('button'),view=angles[group][i]
   b.setAttribute('aria-pressed',String(id===view));b.textContent=name;b.onclick=()=>choose(view);return b
  }))
  if(!disabled){if(keep)rig.render();else rig.setup()}else picture()
  ui.hidden=true
 }catch(e){if(!disabled)fallback(e);else{ui.hidden=false;status.textContent=String(e)}}
}
function compare(b,clay){if(disabled||!rig||!key)return;newer=b;grey=clay;return show(key,true)}
$('#old').onclick=()=>compare(false,grey)
$('#new').onclick=()=>compare(true,grey)
$('#clay').onclick=()=>compare(newer,true)
$('#color').onclick=()=>compare(newer,false)
function reset(){if(key)show(key)}
function choose(view){if(!disabled&&!rig)return;if(location.hash!=='#'+view)location.hash=view;else show(view)}
function clean(){const on=document.body.classList.toggle('clean');$('#show').hidden=!on}
$('#help').onclick=()=>$('dialog').showModal()
$('#close').onclick=()=>$('dialog').close()
$('#clean').onclick=$('#show').onclick=clean
$('#reset').onclick=reset;canvas.ondblclick=reset
function fullBody(name){choose(name==='hunter'?'body':'tails')}
for(const b of document.querySelectorAll('[data-topic]'))b.onclick=()=>fullBody(b.dataset.topic)
window.addEventListener('hashchange',()=>{if(rig||disabled)show(location.hash.slice(1))})
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('dialog').open||e.target.tagName==='INPUT'||!key)return
 if(e.code==='KeyH'&&!e.repeat)clean()
 if(e.code==='KeyP'&&!e.repeat&&!disabled){
  const name=key+(newer?'-b':'-a')+(grey?'-clay':'-color')
  canvas.toBlob(blob=>{
   if(!blob)return
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob);link.download='Shanhai-'+name+'.png'
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  },'image/png')
 }
 if(e.key==='0')reset()
 if(!e.repeat&&e.code==='KeyB')compare(!newer,grey)
 if(!e.repeat&&e.code==='KeyG')compare(newer,!grey)
 if(['1','2'].includes(e.key))fullBody(Object.keys(topics)[+e.key-1])
})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback(Error('WebGL 上下文中断'))})
;(async()=>{
 try{rig=await start();await show(location.hash.slice(1));}
 catch(e){fallback(e)}
})()
