import {makeBeast} from '../beast.js'

// Catavitello et al. (2015), https://doi.org/10.1371/journal.pone.0133936
// 仅供对照。测量场景和高度容差与 test-beast.mjs 的 forward 一致。
export function compareQuadruped(){
 const animal=makeBeast(),hz=120,speed=4.64
 const paws=animal.feet.map(leg=>({leg,on:false,landings:[]}))
 for(let frame=0;frame<=9*hz;frame++){
  const time=frame/hz,z=time*speed
  animal.root.position.set(0,0,z)
  animal.update({x:0,y:0,z,a:0,state:'chase',time,dt:1/hz,speed:.815})
  animal.root.updateMatrixWorld(true)
  for(const p of paws){
   const y=p.leg.paw.matrixWorld.elements[13]
   if(!Number.isFinite(y))throw new Error('爪节点世界高度无效')
   const on=y<=.227
   if(frame>=hz&&on&&!p.on)p.landings.push(frame)
   p.on=on
  }
 }
 function pair(front){
  const times=side=>paws.find(p=>p.leg.front===front&&p.leg.side===side).landings
  const left=times(-1),right=times(1),phases=[]
  for(let i=1;i<left.length;i++){
   const start=left[i-1],end=left[i]
   const events=right.filter(t=>t>=start&&t<end)
   if(events.length===1)phases.push(100*(events[0]-start)/(end-start))
  }
  const name=front?'前肢':'后肢',count=phases.length
  const counts=`有效周期 ${count}/${Math.max(0,left.length-1)}`
  if(!count)return `${name}无可比数据（${counts}）`
  const mean=phases.reduce((sum,p)=>sum+p,0)/count
  return `${name} ${mean.toFixed(2)}%（${counts}，范围 ${Math.min(...phases).toFixed(1)}%–${Math.max(...phases).toFixed(1)}%）`
 }
 return {
  summary:`狰以 ${speed} m/s 直线小跑，按 ${hz} Hz 采样。左右着地相位差均值为${pair(true)}，${pair(false)}。`,
  method:'预热 1 秒后记录 8 秒。爪节点世界高度由高于 227 mm 降至该值或以下记为着地。以左爪相邻两次着地为周期（含起点、排除终点），仅对同排右爪恰好着地一次的周期，计算其着地距周期开始的时间占比并等权平均。Catavitello 等（2015）报告犬步行、小跑和游泳合并的左右相位差为前肢 49.8%、后肢 50.2%。这里用着地事件，物种和相位标记均与论文不同，仅供对称步态参考，非对称疾驰不适用。'
 }
}
