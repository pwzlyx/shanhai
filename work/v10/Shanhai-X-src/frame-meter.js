// Actual browser animation callback intervals. Does not count physics ticks,
// add render passes, poll the GPU or sample an external clock.
export function makeFrameMeter(element){
 const values=new Float64Array(120)
 let clock=0,index=0,n=0,refresh=0
 function reset(){
  clock=index=n=refresh=0
  if(!element.hidden)element.textContent='正在采样…'
 }
 function toggle(){element.hidden=!element.hidden;reset()}
 function frame(now,high){
  if(element.hidden)return
  if(!clock){clock=refresh=now;return}
  const ms=now-clock;clock=now
  if(ms<=0)return
  values[index]=ms;index=(index+1)%values.length;n=Math.min(n+1,values.length)
  if(now-refresh<400||n<4)return
  const sample=values.slice(0,n).sort()
  const mean=sample.reduce((a,b)=>a+b,0)/n
  const p95=sample[Math.ceil(.95*n)-1]
  element.textContent=Math.round(1000/mean)+' FPS   ·   P95 '+p95.toFixed(1)+' ms   ·   '+(high?'高画质':'流畅画质')
  refresh=now
 }
 return {toggle,frame,reset}
}
