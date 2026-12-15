;(function(){
'use strict'
const style=document.createElement('style')
style.textContent=`
.timing{border:1px solid var(--line);padding:clamp(13px,2vw,27px);margin:23px 0 35px;background:#eee9db;color:var(--ink);font:14px/1.6 var(--hei);font-variant-numeric:tabular-nums}
.timing *{box-sizing:border-box}.timing .tm-head,.timing .tm-row,.timing .tm-read{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.timing .tm-head,.timing .tm-read{justify-content:space-between}.timing .tm-head b{font:600 20px var(--song)}
.timing .tm-meta,.timing .tm-next{color:var(--quiet);font-size:13px}
.timing .tm-row{margin:13px 0}.timing button{color:var(--pine);font:inherit;letter-spacing:.03em;cursor:pointer;line-height:1.6;padding:5px 12px;border:1px solid #b6b5a0;background:transparent;border-radius:3px}
.timing button:hover,.timing button:focus-visible{background:#d9d7c5;color:#132f25}.timing button[aria-pressed=true],.timing .tm-play{color:#fffefa;background:var(--pine);border-color:var(--pine)}
.timing .tm-read{margin:17px 0 10px}.timing .tm-time{font-size:17px;font-weight:600}.timing .tm-status{padding:2px 9px;background:#dedacb;font-size:13px}
.timing .tm-status.live{background:var(--red);color:#fff}
.timing .tm-track{position:relative;padding:4px 0 0;margin:0 5px 5px}.timing .tm-bar{display:flex;gap:1px;text-align:center;color:#fff;font-size:13px;letter-spacing:.08em}
.timing .tm-bar span{background:#56726a;line-height:2.45}.timing .tm-bar span+span{background:#9c683b}.timing .tm-bar span+span+span{background:#465562}
.timing .tm-hit{height:7px;background:var(--red);margin-top:3px}
.timing .tm-cursor{position:absolute;top:0;height:49px;border-left:2px solid #171f1c;box-shadow:1px 0 0 #fff8e7;pointer-events:none}
.timing input[type=range]{cursor:ew-resize;display:block;width:calc(100% + 16px);margin:0 -8px;accent-color:var(--pine);height:26px}
.timing .tm-cue{min-height:3.8em;background:#f8f5ec;padding:12px;margin-top:10px;border-left:3px solid var(--red);display:grid;gap:3px}
.timing .tm-keys{display:flex;flex-wrap:wrap;gap:5px;margin-top:14px}.timing .tm-keys button{font-size:13px;display:grid;gap:3px;flex:1 1 105px;text-align:left;padding:7px;line-height:1.45}.timing .tm-keys small{font:12px var(--hei);opacity:.86;color:inherit}
.timing .tm-label{display:block;color:var(--red);font-size:13px}
@media print{.timing{display:none}}
`
document.head.appendChild(style)
let stopActive=()=>{}
const stamp=t=>Number(t.toFixed(5))+' 秒'
for(const host of Array.from(document.querySelectorAll('.timing'))){
 const list=MOVES[host.getAttribute('data-beast')]
 const el=(tag,cls,txt,parent=host)=>{const e=document.createElement(tag);e.className='tm-'+cls;if(txt)e.textContent=txt;parent.appendChild(e);return e}
 const btn=(row,cls,txt,task)=>{let b=el('button',cls,txt,row);b.type='button';b.onclick=task;return b}
 const hdr=el('div','head')
 el('b','title','招式时间轴',hdr)
 const meta=el('span','meta','',hdr),nav=el('div','row')
 const tabs=list.map((m,i)=>btn(nav,'select',m.name,()=>select(i)))
 const line=el('div','read'),clock=el('span','time','',line),status=el('span','status','',line)
 const track=el('div','track'),bar=el('div','bar','',track)
 const phases=['前摇','出招','收势'],blocks=phases.map(s=>el('span','period',s,bar))
 const hit=el('div','hit','',track),pin=el('div','cursor','',track)
 const input=el('input','seek','',track)
 input.type='range';input.min='0';input.step='0.00001'
 const caption=el('span','label')
 const row=el('div','row'),play=btn(row,'play','播放',toggle)
 btn(row,'reset','复位',()=>{pause();draw(0)})
 const slow=btn(row,'speed','半速',()=>{rate=rate===1?.5:1;slow.setAttribute('aria-pressed',String(rate===.5))})
 slow.setAttribute('aria-pressed','false')
 el('span','meta','拖动时间轴或点选下方动作节点',row)
 const note=el('div','cue'),last=el('strong','last','',note),next=el('span','next','',note)
 const keys=el('div','keys')
 let move,total=0,t=0,rate=1,playing=false,previous=null,events=[],keyButtons=[],raf=0
 function select(i){
   pause()
   move=list[i];total=+move.stages.reduce((a,b)=>a+b,0).toFixed(5)
   tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
   meta.textContent=move.source
   const pct=x=>x/total*100+'%'
   blocks.forEach((b,j)=>{b.style.width=pct(move.stages[j]);b.title=phases[j]+' '+stamp(move.stages[j])})
   const [a,b]=move.hit
   hit.style.marginLeft=pct(a);hit.style.width=pct(b-a)
   const brackets=move.name==='坠山'?'[]':move.source.includes('现行')?'()':'[)'
   caption.textContent='朱红条 · 有效判定 '+brackets[0]+a+'，'+b+brackets[1]+' 秒　共 '+Math.round((b-a)*1e5)/100+' 毫秒'
   input.max=String(total);input.setAttribute('aria-label',move.name+'时刻（秒）')
   keys.textContent=''
   events=move.keys.slice()
   const end=+(move.stages[0]+move.stages[1]).toFixed(5)
   if(events[events.length-1][0]<end)events.push([end,'进入收势'])
   keyButtons=events.map(([at,title])=>{
      const b=btn(keys,'key','',()=>{pause();draw(at)})
      el('small','tick',stamp(at),b);el('span','desc',title,b);return b
   })
   draw(0)
 }
 function draw(value){
   t=Math.min(total,Math.max(0,+value.toFixed(5)));input.value=String(t)
   pin.style.left=t/total*100+'%'
   const [a,b]=move.hit,[f,m]=move.stages
   const active=(a<t&&t<b)||(a===t&&(move.name==='坠山'||!move.source.includes('现行')))||(b===t&&move.name==='坠山')
   const part=t===total?'结束':phases[t<f?0:t<+(f+m).toFixed(5)?1:2]
   clock.textContent=t.toFixed(3)+' / '+total.toFixed(2)+' 秒'
   status.className='tm-status'+(active?' live':'')
   status.textContent=part+(active?' · 判定中':' · 无判定')
   let idx=0;while(events[idx+1]&&events[idx+1][0]<=t)idx++
   last.textContent=t===total?'本次动作结束':events[idx][1]
   next.textContent=t===total?'可复位重看，也可以换一招。':events[idx+1]?'下一节点　'+stamp(events[idx+1][0])+' · '+events[idx+1][1]:'下一节点　'+stamp(total)+' · 本次动作结束'
   keyButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===idx&&t<total)))
 }
 function tick(time){
   if(!playing)return
   if(previous!==null)draw(t+(time-previous)*rate/1000)
   previous=time
   if(t<total)raf=requestAnimationFrame(tick);else pause()
 }
 function pause(){if(playing)cancelAnimationFrame(raf);playing=false;previous=null;play.textContent='播放'}
 function toggle(){
   if(playing){pause();return}
   stopActive();stopActive=pause
   if(t>=total)draw(0)
   playing=true;play.textContent='暂停';raf=requestAnimationFrame(tick)
 }
 input.oninput=()=>{pause();draw(+input.value)}
 select(0)
}
})()
