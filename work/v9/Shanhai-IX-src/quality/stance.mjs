import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {evaluate, search, eligibleRecovery, speedCap} from './stance-solver.mjs'
import {greatsword} from '../greatsword.js'
const archived=JSON.parse(readFileSync(new URL('./stance-plan.json',import.meta.url)))
const N=8000
function info(result){
  const meanByTolerance={}
  for(const mm of [2,4,8]){
    let sum=0
    for(let k=1;k<=N;k++)for(let i=0;i<2;i++){
      const p=result.paths[k].foot[i],q=result.paths[k-1].foot[i]
      if(Math.max(Math.abs(p.y-.112),Math.abs(q.y-.112))*1000<=mm)
        sum+=500*Math.hypot(p.x-q.x,p.z-q.z)
    }
    meanByTolerance[mm]=sum
  }
  return {meanByTolerance,contactPairs:result.touch,eachMm:result.slip.map(v=>1000*v)}
}

export function checkStance(){
  const rerun=search()
  assert.equal(rerun.tried,672)
  // Counterexample: a 120 mm, hurried step looks excellent on slip alone.
  const rush=evaluate([{a:.03,b:.30,h:.12},{a:.60,b:.90,h:.12}],N)
  assert(rush.speed>speedCap&&!eligibleRecovery(rush,N),'未能识别收势脚速异常')
  // Re-test the *archived* candidate, even if the search now favours another one.
  const old=evaluate(null,N,true), trial=evaluate(archived.plan,N,true)
  const live=info(old), candidate=info(trial)
  let speed=0,drift=0,end=0,unloaded=0,worst=0,under=0,coverage=1
  for(const n of [11,22,44,74,144,400,N]){
    const a=n===N?old:evaluate(null,n,true)
    const b=n===N?trial:evaluate(archived.plan,n,true)
    for(const m of [a,b]){
      speed=Math.max(speed,m.speed)
      unloaded+=m.gap
      coverage=Math.min(coverage,...m.touch.map(t=>t/n))
      under=Math.max(under,m.under*1000)
    }
    worst=Math.max(worst,...b.slip.map(v=>v*1000))
    for(let k=0;k<=n;k++){
      drift=Math.max(drift,1000*a.paths[k].tip.distanceTo(b.paths[k].tip))
      if(k===0||k===n)for(let j=0;j<2;j++)
        end=Math.max(end,1000*a.paths[k].foot[j].distanceTo(b.paths[k].foot[j]))
    }
  }
  const row=(id,name,value,limit,unit,detail)=>({id,name,value,limit,unit,detail})
  const rows=[
    row('ST-01','正式版收势单脚平均滑移',live.meanByTolerance[4],100,'mm','V4 基线保护。固定世界根，首招命中、非拔剑、最后 37%，双方每脚分别累加后取均值'),
    {...row('ST-02','正式版收势较差脚滑移目标',Math.max(...live.eachMm),5,'mm','每脚独立统计，取较差一脚。实验组成绩不计入正式版'),goalOnly:true},
    row('ST-03','实验组收势较差脚滑移',worst,5,'mm','固定候选，七种采样密度下取最差单脚值'),
    row('ST-04','收势双脚同时悬空',unloaded,0,'帧','两组、各采样密度合计。仅限此收势，允许其他动作有腾空期'),
    row('ST-05','收势接地帧对占比不足量',Math.max(0,(.5-coverage)*100),0,'百分点','各脚各密度至少 50%，两组最低 '+(coverage*100).toFixed(2)+'%'),
    row('ST-06','收势踝高低于站立高度',under,.1,'mm','两组踝关节低于 112 mm 的最大差值，不含鞋面形变'),
    row('ST-07','实验组剑尖轨迹偏移',drift,.1,'mm','与正式版同一时刻的三维距离，取全段最大值'),
    row('ST-08','实验组两脚起止偏移',end,.001,'mm','两脚在收势首尾的三维位置偏差上限'),
    row('ST-09','收势脚速峰值',speed,speedCap,'m/s','两组各密度的踝关节三维位移除以时间，限此段收势。另用快速抬脚反例自检'),
    row('ST-10','无可行收步方案',Number(!rerun.eligible||!Number.isFinite(rerun.score)),0,'次','在 60 等分采样下先检查滑移、支撑、接地、脚速与下沉，再按代价排序')
  ]
  return {rows,diagnostics:{live,candidate,intervals:N,ms:370*greatsword.rules.attacks[0].seconds,
    searchCount:rerun.tried,eligible:rerun.eligible,counterexample:{peakSpeed:rush.speed,worstSlipMm:1000*Math.max(...rush.slip)},samePlan:JSON.stringify(archived.plan)===JSON.stringify(rerun.plan),searched:rerun.plan,archived:archived.plan}}
}
