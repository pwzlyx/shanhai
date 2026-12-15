;(()=>{
 const el=id=>document.getElementById(id)
 const results=@@RESULTS@@
 let seconds=.24,time=.15,mode=0,lines=false,request=0,preview=true
 const bg=el('seek')
 function draw(){
   for(const [letter,joined] of [['A',false],['B',true]]){
     const state=sceneAt(time,joined,seconds)
     el('svg'+letter).innerHTML=drawPose(state,mode,{bones:true,mass:!lines,tails:true},'horn')
       .replaceAll('id="gl"','id="gl'+letter+'"').replaceAll('url(#gl)','url(#gl'+letter+')')
     el('label'+letter).textContent=time<0?'拍地':time>=seconds?'上挑':joined?'保持接续':'保持原姿势'
   }
   bg.value=Math.round(time*1000)
   el('moment').textContent=(time>0?'+':'')+time.toFixed(3)+' s'
 }
 function update(){
   seconds=Number(el('span').value)/1000
   bg.max=Math.round((seconds+.868)*1000)
   const sample=results.frames.find(f=>f.seconds===seconds&&f.fps===60)
   el('peakA').textContent=sample.hold.noseCm.toFixed(1)+' cm'
   el('peakB').textContent=sample.bridge.noseCm.toFixed(1)+' cm'
   for(const [id,t] of [['out',0],['enter',seconds]])el(id).style.left=(t+.45)*100/(seconds+.868+.45)+'%'
   jump(seconds*.65);preview=true
 }
 function stop(){
   if(request)cancelAnimationFrame(request)
   request=0;el('play').textContent='播放对照'
 }
 function jump(t){stop();preview=false;time=t;draw()}
 el('span').onchange=update
 bg.oninput=()=>jump(Number(bg.value)/1000)
 el('before').onclick=()=>jump(seconds-1/60)
 el('after').onclick=()=>jump(seconds)
 el('play').onclick=()=>{
   if(request)return stop()
   if(preview||time>=seconds+.867){time=-.45;preview=false;draw()}
   let then=performance.now()
   function loop(now){
     time+=Math.max(0,Math.min(.08,(now-then)/1000))*Number(el('speed').value);then=now
     if(time>=seconds+.868)return jump(seconds+.868)
     draw();request=requestAnimationFrame(loop)
   }
   el('play').textContent='暂停';request=requestAnimationFrame(loop)
 }
 for(const b of document.querySelectorAll('[data-camera]'))b.onclick=()=>{
   mode=Number(b.getAttribute('data-camera'))
   for(const v of document.querySelectorAll('[data-camera]'))v.setAttribute('aria-pressed',String(v===b))
   draw()
 }
 el('bones').onclick=()=>{lines=!lines;el('bones').setAttribute('aria-pressed',String(lines));draw()}
 function page(){
   const panels=Array.from(document.querySelectorAll('main>section'))
   const active=panels.find(p=>p.id===location.hash.slice(1))||el('lab')
   for(const p of panels)p.hidden=p!==active
   for(const a of document.querySelectorAll('nav a')){
    if(a.getAttribute('href')==='#'+active.id)a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
   }
   stop();window.scrollTo(0,0)
 }
 window.addEventListener('hashchange',page)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 update();page()
})()
