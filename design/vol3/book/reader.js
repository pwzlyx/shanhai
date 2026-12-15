(()=>{
const $=id=>document.getElementById(id), all=sel=>[...document.querySelectorAll(sel)]
const moves=@@MOVES@@
const fNames={LF:'左前',RF:'右前',LH:'左后',RH:'右后'}
const full=[[0,100]]
const ranges={
 walk:{LF:[[0,3],[25,100]],RF:[[0,53],[75,100]],LH:[[0,78]],RH:[[0,28],[50,100]]},
 run:{LH:[[0,20]],RH:[[10,30]],RF:[[50,70]],LF:[[60,80]]},
 swipe:{RF:[[0,18],[82,100]]},slam:{RF:[[0,20],[58,100]]}
}
let action='lash',angle=4,p=40,play=false,last=0,raf=0
$('actions').innerHTML=Object.entries(moves).map(([k,v],i)=>`<a href="#${k}" data-action="${k}"><small>0${i+1}</small> ${v[0]}</a>`).join('')
function paint(){
 const [title,dur,,hint,keys]=moves[action],t=p/100
 const q=fieldPose(action,t)
 const key=keys.filter(k=>k[0]<=p+.00001).pop()
 $('current').textContent='关键姿势　/　'+key[0]+'%'
 $('keyTitle').textContent=key[1];$('keyNote').textContent=key[2]
 $('support').textContent=Object.entries(fNames).filter(([k])=>q[k][3][1]<.000001).map(([,v])=>v).join(' · ')||'四足腾空'
 $('hint').textContent=hint
 $('viewTitle').textContent=title+'　'+dur.toFixed(2)+' 秒'
 $('clock').textContent=(t*dur).toFixed(2)+' / '+dur.toFixed(2)+' s'
 $('seek').value=Math.round(p*10)
 $('phase').textContent=Math.round(p)+'%'
 $('bars').style.setProperty('--p',p+'%')
 $('skeleton').innerHTML=drawPose(q,angle,{mass:$('showMass').checked,bones:$('showBones').checked,tails:$('showTails').checked},action)
 all('[data-angle]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.angle===angle)))
 all('[data-phase]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.phase===key[0])))
}
function stop(){
 cancelAnimationFrame(raf);play=false;$('play').textContent='▶　播放'
}
function advance(now){
 const dt=Math.max(0,Math.min(150,now-last));last=now
 p+=dt*Number($('speed').value)/(moves[action][1]*10)
 if(p>=100){
   if($('repeat').checked)p%=100
   else{p=100;stop()}
 }
 paint()
 if(play)raf=requestAnimationFrame(advance)
}
function jump(v){stop();p=v;paint()}
function select(k){
 action=k;angle=moves[k][2]
 $('keys').innerHTML=moves[k][4].map(([q,t])=>`<button data-phase="${q}"><small>${q}%</small>${t}</button>`).join('')
 $('bars').innerHTML=Object.entries(fNames).map(([key,n])=>`<div class="bar"><span>${n}</span><div>${(ranges[k]?.[key]||full).map(([a,b])=>`<i style="left:${a}%;width:${b-a}%"></i>`).join('')}</div><b></b></div>`).join('')
 all('[data-phase]').forEach(b=>b.onclick=()=>jump(+b.dataset.phase))
 all('[data-action]').forEach(a=>a.setAttribute('aria-current',String(a.dataset.action===k)))
 const unique=['lash','horn'].includes(k)
 document.querySelector('.more').href=unique?'#identity':'#zheng-moves'
 document.querySelector('.more').textContent=unique?'读独角与五尾分镜　↗':'读基本动作设计　↗'
 if(unique)$('showTails').checked=true
 jump(({lash:40,horn:36,run:40,swipe:38,slam:58,bite:36})[k]||0)
}
$('play').onclick=()=>{
 if(play){stop();return}
 if(p>=100)p=0
 play=true;$('play').textContent='Ⅱ　暂停';last=performance.now()
 raf=requestAnimationFrame(advance)
}
$('seek').oninput=()=>jump(+$('seek').value/10)
$('next').onclick=()=>jump(moves[action][4].find(k=>k[0]>p+.0001)?.[0]??0)
$('prev').onclick=()=>jump(moves[action][4].filter(k=>k[0]<p-.0001).pop()?.[0]??100)
all('[data-angle]').forEach(b=>b.onclick=()=>{angle=+b.dataset.angle;paint()})
for(const k of ['showMass','showBones','showTails'])$(k).onchange=()=>{
 if(!$('showMass').checked&&!$('showBones').checked)$(k==='showMass'?'showBones':'showMass').checked=true
 paint()
}
function route(){
 stop()
 let k=location.hash.slice(1),key=Object.prototype.hasOwnProperty.call(moves,k)?k:null
 let id=all('.sheet').some(s=>s.id===k)?k:'studio'
 all('.sheet').forEach(b=>b.hidden=b.id!==id)
 all('nav a').forEach(a=>a.setAttribute('aria-current',String(a.hash==='#'+id)))
 if(id==='studio')select(key||'lash')
 window.scrollTo(0,0)
}
addEventListener('hashchange',route)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
route()
})()
