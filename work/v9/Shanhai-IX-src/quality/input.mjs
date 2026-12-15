// Timing contract for the offline duel. One step starts after press()/release()
// has reached the game. Device polling, GPU work and display lag are excluded.
import {Duel} from '../duel.js'
import {Presentation} from '../pose-clock.js'

const hz=120, dt=1/hz, ms=ticks=>Number((ticks*1000/hz).toFixed(3))
const moves=[
  {name:'纵斩',combo:0,hold:0,seconds:.98},
  {name:'横扫',combo:1,hold:0,seconds:1.04},
  {name:'蓄力',combo:2,hold:80,seconds:1.2},
  {name:'满蓄',combo:2,hold:200,seconds:1.2},
  {name:'终结',combo:2,hold:200,seconds:1.4,chain:2}
]
// Values are independent of the implementation. The last buffered press
// counts at the beginning of a step, before the remaining lifetime is reduced.
const windows=[
  {key:'attack',ttl:.35,hit:.73,miss:.88},
  {key:'sweep',ttl:.37,hit:.73,miss:.88},
  {key:'roll',ttl:.26,hit:.64,miss:.82}
]

function fixture(hit=true,hard=false){
  let step=0
  const events=[], sampler=new Presentation()
  const d=new Duel((name,info)=>events.push({name,step,info,chain:d.p.chain,combo:d.p.combo}),hard)
  Object.assign(d.p,{x:0,z:hit?4.1:12,a:Math.PI,sheathed:false})
  // Long recovery isolates the test without replacing AI, collision or damage.
  Object.assign(d.b,{x:0,z:0,a:0,state:'recover',d:30,t:0})
  d.keys.lock=true
  function tick(n=1){
    for(let i=0;i<n;i++){step++;sampler.beforeStep(d);d.tick(dt)}
  }
  function tap(key){d.press(key);if(key==='attack')d.release()}
  function start(move){
    if(move.chain===2){
      for(let j=0;j<2;j++){tap('attack');tick(120)}
    }
    events.length=0
    d.press(move.combo===1?'sweep':'attack')
    tick(move.hold);d.release();tick()
  }
  return {d,tick,tap,start,events,sampler}
}

function response(){
  let worst=0,count=0,slow=''
  for(const sheathed of [false,true]) for(const lock of [false,true]) for(const run of [false,true])
  for(const [key,state] of [['attack','slash'],['hold','charge'],['sweep','slash'],['guard','guard'],['roll','roll']]){
    const {d,tick,tap}=fixture()
    d.p.sheathed=sheathed;Object.assign(d.keys,{lock,y:+run});tick(12)
    if(key==='hold')d.press('attack');else tap(key)
    let waited=0
    do{tick();waited++}while(waited<120&&d.p.state!==state)
    if(waited>worst){worst=waited;slow=key+' / '+(run?'移动':'站立')+' / '+(lock?'锁定':'自由')+' / '+(sheathed?'收剑':'持剑')}
    count++
  }
  return {id:'IN-01',name:'自由态指令响应',value:ms(worst),limit:8.334,unit:'ms',
    detail:count+' 例，指令进入 Duel 到目标状态的最慢逻辑响应，最多 1 步。最慢样例 '+slow+'，1 秒未响应按超时计'}
}

function buffering(dodge){
  let failed=0,total=0,first=''
  for(const w of windows.filter(w=>(w.key==='roll')===dodge))
  for(const move of moves.slice(0,4))for(const hit of [true,false]){
    // First valid step uses a strict comparison against the recovery marker.
    const opens=Math.floor(move.seconds*hz*(hit?w.hit:w.miss))+1
    const expiry=Math.ceil(w.ttl*hz)
    for(const lead of [expiry+1,expiry,expiry-1,1,0,-1]){
      const {events,start,tap,tick}=fixture(hit)
      start(move)
      const origin=events.find(e=>e.name==='swing')?.step
      tick(opens-lead-1);tap(w.key);tick(240)
      const next=events.filter(e=>e.name==='roll'||e.name==='swing').slice(1)
      const ok=lead>=expiry?next.length===0:
        next.length===1&&next[0].step===origin+opens+Math.max(0,-lead)&&
        (dodge?next[0].name==='roll':next[0].name==='swing'&&next[0].chain===1&&next[0].combo===+(w.key==='sweep'))
      const verdict=events.find(e=>e.name==='strike'||e.name==='miss')
      if(!ok||!origin||verdict?.name!==(hit?'strike':'miss')){
        failed++;first||=move.name+(hit?'命中':'挥空')+' / '+w.key+' / 提前 '+lead+' 步'
      }
      total++
    }
  }
  return {id:dodge?'IN-03':'IN-02',name:dodge?'翻滚窗口错判':'连段窗口错判',value:failed,limit:0,unit:'例',
    detail:total+' 例，命中和挥空各测过期点、开放点及其前后 1 步。'+
      (dodge?'动作进度超过 64% 或 82% 开放，缓冲 260 ms':'动作进度超过 73% 或 88% 开放，纵斩和横扫缓冲分别 350、370 ms')+(failed?'。首个异常 '+first:'')}
}

function contacts(){
  let bad=0,peak=0,frozenBad=0,total=0,freezes=0,first=''
  for(const move of moves)for(const hit of [true,false])for(const hard of [true,false]){
    const {d,tick,start,events,sampler}=fixture(hit,hard)
    start(move)
    const initial=d.stats.hits
    let locked=false,broken=false,checked=0
    for(let i=0;i<210;i++){
      const before=events.length
      tick()
      if(locked){
        const resumed=sampler.read(d,.5)
        if(!(resumed.p.t>d.p.t-dt/d.p.d&&resumed.p.t<d.p.t))broken=true
        locked=false
      }
      // Break and horn can be emitted after strike within the same tick.
      if(hit&&events.length>before&&events.slice(before).some(e=>e.name==='strike')){
        locked=true;checked++
        for(const [alpha,freeze] of [[0,true],[.21,true],[.85,true],[.03,false]]){
          const shown=sampler.read(d,alpha,freeze)
          if(shown.p.t!==d.p.t||shown.b.hit!==d.b.hit||shown.clock!==d.clock)broken=true
        }
      }
    }
    const swings=events.filter(e=>e.name==='swing')
    const verdicts=events.filter(e=>e.name==='strike'||e.name==='miss')
    const swing=swings[0],event=verdicts[0]
    const ok=swings.length===1&&verdicts.length===1&&event.name===(hit?'strike':'miss')&&
      swing.chain===(move.chain||0)&&swing.combo===move.combo&&d.stats.hits-initial===+hit&&
      (!hit||event.info?.full===(move.hold===200))
    if(!ok){bad++;first||=move.name+(hit?'命中':'挥空')+(hard?'险境':'普通')}
    if(swing&&event){
      const error=event.step-swing.step-move.seconds*.45*hz
      peak=Math.max(peak,Math.abs(error))
      if(error< -1e-8&&ok){bad++;first||=move.name+'提前判定'}
    }
    if(hit){freezes++;if(checked!==1||locked||broken||!ok)frozenBad++}
    total++
  }
  return [
    {id:'IN-04',name:'判定错漏与重复',value:bad,limit:0,unit:'例',detail:total+' 例，五种动作 × 命中或挥空 × 两档难度。每次动作只判定一次且不得提前'+(bad?'。首个异常 '+first:'')},
    {id:'IN-05',name:'判定时刻最大偏差',value:ms(peak),limit:8.334,unit:'ms',detail:'从挥动事件到判定，比较招式时长的 45% 标记，容许 1 个逻辑步。事件完整性见 IN-04'},
    {id:'IN-06',name:'定格与恢复异常',value:frozenBad,limit:0,unit:'例',detail:freezes+' 次命中，检查 Presentation 定格时命中姿势不回跳，下一逻辑步恢复插值。未测浏览器实际停顿时长'}
  ]
}
export function checkInput(){
  return [response(),buffering(false),buffering(true),...contacts()]
}
