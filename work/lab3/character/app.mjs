import {makePair,pose,snapshot} from './model.mjs'
import {render,framing} from './raster.mjs'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const stage=$('.stage'),canvases=all('canvas')
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h))
let pair,objects,cam,view=0,state=0,mode=2,queued=false,timer,drag
const cues=[
 [['看肘尖','沿肩胛斜脊往下看，比较肘后的转折和腕部的收窄。'],['看肩线','观察抬掌侧的肩胛隆起，再看另一侧屈肘的弧度。'],['看前臂','右掌前探时，比较从肘尖到腕根的曲线。']],
 [['看趾根','比较两侧趾与中间两趾的错位，向下旋转可看掌垫。'],['看悬掌','留意卸重后趾根收拢、趾垫复原和硬爪露出的长度。'],['看掌底','近侧掌离地前伸，远侧掌保持接地。']],
 [['看比例','拉远后看收窄的腕部能否衬出胸肩的厚度。'],['看重心','观察抬起的右掌与支撑侧肩线。'],['看步幅','两版使用相同的足端轨迹，比较前肢外轮廓。']]
]
function setPose(){
 objects=pair.map(a=>{pose(a,state);return snapshot(a)})
 for(let i=0;i<2;i++)all('.counter')[i].textContent=objects[i].reduce((n,o)=>n+o.idx.length/3,0).toLocaleString('en-US')+' 面'
 const lows=objects.map(parts=>{
  let y=Infinity
  for(const o of parts)if(/腕|掌|趾|硬爪/.test(o.name))for(const v of o.idx)y=Math.min(y,o.pts[3*v+1])
  return (y*100).toFixed(2)
 })
 $('#measure').textContent='当前姿势两只前掌及腕部的最低顶点相对地面高度为 A '+lows[0]+' 厘米、B '+lows[1]+' 厘米。负值表示低于地面。样件不设遮挡地板，可从下方检查接缝。'
}
function redraw(fast=false){
 if(!cam)return
 for(let i=0;i<2;i++){
  const c=canvases[i]
  c.parentElement.hidden=mode!==2&&i!==mode
 }
 stage.classList.toggle('split',mode===2)
 for(let i=0;i<2;i++){
  const c=canvases[i]
  if(c.parentElement.hidden)continue
  const w=c.clientWidth,h=c.clientHeight
  if(!w||!h)continue
  const ratio=Math.min(fast?.88:Math.max(1.42,window.devicePixelRatio||1),Math.sqrt((fast?230000:1220000)/(w*h)))
  const W=c.width=Math.round(w*ratio),H=c.height=Math.round(h*ratio)
  const data=render(objects[i],cam,W,H,!fast)
  const ctx=c.getContext('2d',{alpha:false}),frame=ctx.createImageData(W,H)
  frame.data.set(data);ctx.putImageData(frame,0,0)
 }
}
function updateUI(){
 const [a,b]=cues[view][state]
 $('#cue').textContent=a;$('#note').textContent=b
 for(const [name,value] of Object.entries({mode,view,pose:state}))
  for(const el of all('[data-'+name+']'))el.setAttribute('aria-pressed',String(+el.dataset[name]===value))
 redraw()
}
function frame(keep=false){
 const framingNow=framing(view,state,pair[0].feet[1].tip)
 if(keep&&cam)Object.assign(framingNow,{theta:cam.theta,phi:cam.phi,zoom:cam.zoom})
 cam=framingNow;updateUI()
}
function motion(){
 if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;redraw(true)})}
 clearTimeout(timer);timer=setTimeout(()=>redraw(),150)
}
function zoom(value){cam.zoom=clamp((cam.zoom||1)*value,.38,5);motion()}
function changePose(p){state=p;setPose();frame(true)}
function init(){
 pair=makePair();setPose();frame()
 $('#loading').hidden=true
 all('[data-mode]').forEach(el=>el.onclick=()=>{mode=+el.dataset.mode;updateUI()})
 all('[data-view]').forEach(el=>el.onclick=()=>{view=+el.dataset.view;frame()})
 all('[data-pose]').forEach(el=>el.onclick=()=>changePose(+el.dataset.pose))
 $('#less').onclick=()=>zoom(.8);$('#more').onclick=()=>zoom(1.25);$('#reset').onclick=()=>frame()
 stage.onpointerdown=e=>{
  stage.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.classList.add('drag')
 }
 stage.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return
  cam.theta-=(e.clientX-drag.x)*.009
  cam.phi=clamp(cam.phi+(e.clientY-drag.y)*.008,-1.35,1.35)
  drag.x=e.clientX;drag.y=e.clientY;motion()
 }
 stage.onpointercancel=stage.onlostpointercapture=stage.onpointerup=()=>{drag=null;stage.classList.remove('drag')}
 stage.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.002,-.36,.36)))},{passive:false})
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  const k=e.key.toLowerCase()
  if(['a','b','d'].includes(k)){mode=['a','b','d'].indexOf(k);updateUI()}
  else if(['1','2','3'].includes(k))changePose(+k-1)
  else if(k.startsWith('arrow')){
   e.preventDefault()
   cam.theta+=k==='arrowleft'?-.14:k==='arrowright'?.14:0
   cam.phi=clamp(cam.phi+(k==='arrowup'?.11:k==='arrowdown'?-.11:0),-1.35,1.35)
   motion()
  }
  else if(k==='0')frame()
 })
 window.addEventListener('resize',motion)
 if(window.ResizeObserver)new ResizeObserver(()=>redraw()).observe(stage)
}
requestAnimationFrame(()=>{try{init()}catch(e){
 $('#loading').hidden=false
 $('#loading').textContent='当前环境无法绘制。请用支持 Canvas 2D 的浏览器打开此离线页。A 为 V10 原形，B 修整肩肘并重建前掌。'
 console.error(e)
}})
