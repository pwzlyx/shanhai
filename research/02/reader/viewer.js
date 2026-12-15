;(()=>{
 const el=id=>document.getElementById(id)
 const list=sel=>Array.from(document.querySelectorAll(sel))
 const views=[['A','clock'],['B','distance'],['C','land']]
 const names={LF:'左前',RF:'右前',LH:'左后',RH:'右后'}
 const mm=x=>(1000*x).toFixed(1)+' mm'
 const seek=el('seek')
 let plan,time,mode=0,lines=false,request=0,preview=true
 function draw(){
   for(const [key,variant] of views){
     const pose=stopPose(plan,time,variant)
     el('svg'+key).innerHTML=drawPose(pose,mode,{bones:true,mass:!lines,tails:true},'walk')
       .replaceAll('id="gl"','id="gl'+key+'"').replaceAll('url(#gl)','url(#gl'+key+')')
     let count=0
     el('feet'+key).innerHTML=Object.keys(names).map(f=>{
       const down=support(pose,f)
       count+=Number(down)
       return '<div class="'+(down?'':'up')+'">'+names[f]+' <b>'+(down?'贴地':(pose[f][3][1]<.001?'&lt;1':(pose[f][3][1]*1000).toFixed(0))+'㎜')+'</b></div>'
     }).join('')
     el('label'+key).textContent=count+' 掌贴地'
   }
   seek.value=Math.round(time*1000)
   el('moment').textContent=(time>0?'+':'')+time.toFixed(3)+' s'
 }
 function stop(){
   if(request)cancelAnimationFrame(request)
   request=0;el('play').textContent='播放'
 }
 function jump(t){stop();preview=false;time=t;draw()}
 function update(){
   const seconds=Number(el('span').value)/1000,phase=Number(el('phase').value)/100
   plan=schedule(phase,seconds)
   seek.max=Math.round((seconds+.30)*1000)
   for(const [key,variant] of views){
     const data=inspect(plan,variant,120)
     el('slip'+key).textContent=mm(data.slip)
     el('air'+key).textContent=mm(data.air)
   }
   for(const [id,t] of [['cue',0],['halt',seconds]])el(id).style.left=(t+.42)*100/(seconds+.72)+'%'
   const last=plan.last
   el('status').textContent='减速路程 '+plan.travel.toFixed(2)+' 米。'+
    (last?'C 组的'+names[last.foot]+'掌在减速后 '+last.lift.toFixed(3)+' 秒提起，'+last.touch.toFixed(3)+' 秒落地。':'这一组恰好没有悬掌，B 与 C 相同。')
   jump(seconds+.30);preview=true
 }
 el('span').onchange=el('phase').onchange=update
 seek.oninput=()=>jump(Number(seek.value)/1000)
 el('before').onclick=()=>jump(-.42)
 el('after').onclick=()=>jump(plan.T)
 el('end').onclick=()=>jump(plan.T+.30)
 el('play').onclick=()=>{
   if(request)return stop()
   const end=plan.T+.30
   if(preview||time>=end-1e-8){time=-.42;preview=false;draw()}
   let then=performance.now()
   function loop(now){
     time+=Math.max(0,Math.min(.09,(now-then)/1000))*Number(el('speed').value);then=now
     if(time>=end){
       if(!el('repeat').checked)return jump(end)
       time=-.42+(time-end)
     }
     draw();request=requestAnimationFrame(loop)
   }
   el('play').textContent='暂停';request=requestAnimationFrame(loop)
 }
 for(const b of list('[data-camera]'))b.onclick=()=>{
   mode=Number(b.getAttribute('data-camera'))
   for(const v of list('[data-camera]'))v.setAttribute('aria-pressed',String(v===b))
   draw()
 }
 el('bones').onclick=()=>{lines=!lines;el('bones').setAttribute('aria-pressed',String(lines));draw()}
 const zoom=el('zoom')
 function showPhoto(){
   el('large').src=el('plate').getAttribute('src')
   zoom.showModal()
 }
 for(const t of list('[data-plate],#plate'))t.onclick=showPhoto
 el('close').onclick=()=>zoom.close()
 function neighbor(name){
   const own=/^\/media\/([a-f0-9]{20})\//.exec(location.pathname)
   if(!own)return name
   const peer=new URLSearchParams(location.search).get('peer')
   if(!/^[a-f0-9]{20}$/.test(peer||'')||name.split('#')[0]!=='Shanhai-Zheng-IV.html')return null
   return '/media/'+peer+'/Shanhai-Zheng-IV.html?peer='+own[1]+(name.includes('#')?name.slice(name.indexOf('#')):'')
 }
 for(const a of list('[data-neighbor]')){
   const href=neighbor(a.getAttribute('href'))
   a.setAttribute('href',href||'/#home')
   if(!href){
     a.textContent=a.id==='model'?'回到工作台首页 ↗':a.textContent+'（从工作台打开）'
     if(a.id==='model')el('hint').hidden=false
   }
 }
 function page(){
   const panels=list('main>section')
   const active=panels.find(p=>p.id===location.hash.slice(1))||el('quality')
   for(const p of panels)p.hidden=p!==active
   for(const a of list('nav a')){
     if(a.getAttribute('href')==='#'+active.id){
       a.setAttribute('aria-current','page')
       a.scrollIntoView?.({block:'nearest',inline:'nearest'})
     }else a.removeAttribute('aria-current')
   }
   if(zoom.open)zoom.close()
   stop();if(active===el('lab')&&!plan)update()
   window.scrollTo(0,0)
 }
 window.addEventListener('hashchange',page)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 page()
})()
