import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkFit} from './fit.mjs'
import {checkSideCamera} from './side-camera.mjs'
import {checkStride} from './stride.mjs'
import {checkRunning} from './running.mjs'
import {checkSurface} from './surface.mjs'
import {checkArms} from './arms.mjs'
import {checkCamera} from './camera.mjs'
import {checkFoundation} from './foundation.mjs'
import {checkInput} from './input.mjs'
import {checkLocomotion} from './locomotion.mjs'
import {checkStance} from './stance.mjs'
import {compareCadence} from './cadence.mjs'
import {compareQuadruped} from './quadruped-reference.mjs'
import {classify,selfTest,verdict,suites as scripts} from './policy.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const flags=process.argv.slice(2)
if(flags.some(f=>!['--report','--strict'].includes(f)))throw Error('仅接受 --report 和 --strict')
const strict=flags.includes('--strict')
const files=readdirSync(root)
const digest=paths=>{
 const h=createHash('sha256')
 for(const p of paths.sort())h.update(p+'\0').update(readFileSync(root+p)).update('\0')
 return h.digest('hex')
}
const version=JSON.parse(readFileSync(root+'package.json')).version
const source=digest([...files.filter(f=>f.endsWith('.js')),'shell.html','title.svg','package.json'])
const harness=digest([...scripts,...readdirSync(root+'quality').filter(f=>f.endsWith('.mjs')||['modules.json','stance-plan.json','controls.cjs'].includes(f)).map(f=>'quality/'+f)])
const time=new Date().toISOString()
const base=scripts.map(name=>{
  const p=spawnSync(process.execPath,[name],{cwd:root,encoding:'utf8',timeout:120000})
  const pass=p.status===0
  console.log(pass?'完成':'异常',name)
  if(!pass)console.error(p.error||p.stderr||p.stdout)
  return {name,pass,log:(p.stdout||'')+(p.stderr||'')+(p.error?.message||'')}
})
const stance=checkStance()
const rows=classify([...checkFit(),...checkStride(),...checkRunning(),...checkSurface(),...checkArms(),...checkCamera(),...checkSideCamera(),...checkFoundation(),...checkInput(),...checkLocomotion(),...stance.rows])
selfTest(rows)
const warnings=[]
function observe(name,measure,fallback){
  try{return measure()}catch(e){
    const msg=name+'对照不可用，原因是 '+e.message
    warnings.push(msg)
    console.warn(msg)
    return fallback
  }
}
const cadence=observe('跑步',compareCadence,[]), animal=observe('四足',compareQuadruped,{summary:'无四足对照结果。',method:''})
const hard=rows.filter(r=>!r.goalOnly), goals=rows.filter(r=>r.goalOnly)
const fail=rows.filter(r=>!r.pass), count=a=>a.filter(r=>r.pass).length+'/'+a.length
const normal=verdict(rows,base), target=verdict(rows,base,true)
const num=(v,n=3)=>String(+v.toFixed(n))
const f=(x,n=2)=>x.toFixed(n)
const diag=stance.diagnostics
const status='验收脚本 '+count(base)+' 完成，强制检查 '+count(hard)+' 通过，改进目标 '+count(goals)+' 达标'
const title='山海行 · 运动、材质与镜头验收报告'
const line=r=>['| '+r.id,r.name,num(r.value,6)+' '+r.unit,'≤ '+num(r.limit,6)+' '+r.unit,r.pass?'通过':r.goalOnly?'未达标':'失败',r.detail+' |'].join(' | ')
const table=group=>['| 编号 | 检查 | 实测 | 上限 | 结果 | 范围与定位 |','|---|---|---:|---:|---|---|',...group.map(line)]
const contact=({meanByTolerance:m,contactPairs:p})=>[f(m[2],3),f(m[4],3),f(m[8],3),p.join(' / ')].join(' | ')
const fmt=b=>b?'通过':'未通过'
const markdown=[
 '# '+title,'','标准 v1.5 · 游戏 '+version+' · '+time.slice(0,10)+' UTC · '+process.version,
 '','**'+status+'。** 普通回归'+fmt(normal)+'，严格验收'+fmt(target)+'。玩家评价单独记录在 PLAYTEST.md，脚本无权代签。','',
 '本次未通过的指标'+(fail.length?'为 '+fail.map(r=>r.id+' '+r.name+'（'+num(r.value)+' '+r.unit+'）').join('、'):'为零')+'。'+(normal?'':'请同时检查旧脚本的退出结果。'),'',
 '## 训练服、换装与暂停首帧','',...table(hard.filter(r=>r.id.startsWith('SK-'))),'',
 '## 平地直线刹停','',...table(hard.filter(r=>r.id.startsWith('BR-'))),'',
 '## 起停、转向和背挂','',...table(hard.filter(r=>r.id.startsWith('RN-'))),'',
 '## 材质与地面交互','','VL 检查几何与事件数据，不测 GPU 性能和主观写实程度。渲染对照与测试边界见 ART.md。','',...table(hard.filter(r=>r.id.startsWith('VL-'))),'',
 '## 跑动摆臂','',...table(hard.filter(r=>r.id.startsWith('AR-'))),'',
 '## 镜头调度','',...table(hard.filter(r=>r.id.startsWith('CM-'))),'',
 '## 正式版改进目标','',...table(goals),'',
 '## 第一顺位 · 通用动作与骨架','',...table(hard.filter(r=>r.id.startsWith('FN-'))),'','## 回归保护与独立实验','',
 'FN 测通用动作和骨架，IN 测逻辑输入与判定，LO 测正式版平地移动，ST 并排测正式版和固定实验方案。数值用未格式化结果判定。通过回归只表明未突破本项目设置的上限。','',
 ...table(hard.filter(r=>!/^(FN|AR|CM|RN|VL|SK|BR)-/.test(r.id))),'','## 收势对照','',
 '首招命中后最后 '+f(diag.ms,1)+' ms。仍用归档参数复测。搜索 '+diag.searchCount+' 组，其中 '+diag.eligible+' 组通过初筛。'+(diag.eligible?'本次最优参数与归档'+(diag.samePlan?'一致':'不同，请复核，未覆盖归档'):'本次没有可选方案')+'。下表给出不同接地高度容差下的单脚平均累计滑移。','',
 '| 方案 | ±2 mm | ±4 mm | ±8 mm | 左 / 右接地帧对数（各 '+diag.intervals+' 对） |','|---|---:|---:|---:|---:|',
 '| 正式版 | '+contact(diag.live)+' |','| 实验组 | '+contact(diag.candidate)+' |','',
 '数值单位为 mm。相邻两帧踝高都在容差内才累计水平路程。抬脚会减少接地帧对，需同时看 ST-04 和 ST-05。ST-03 另取七种采样密度下的最差单脚，和表内均值口径不同。实验组仅在独立场景运行。','',
 '另测一个快速抬脚的反例。较差脚滑移只有 '+f(diag.counterexample.worstSlipMm,5)+' mm，脚速却达到 '+f(diag.counterexample.peakSpeed,2)+' m/s。ST-09 的速度上限会排除这类候选。','',
 '## 公开数据对照 · 不计通过率','',...warnings.map(w=>'**'+w+'**\n'),
 '标准人物收剑直跑，固定根速度，120 Hz。预热 1 秒后采样 10 秒。踝高达到 160 mm 后首次回落至 116 mm 或以下计一次落脚。合并左右脚的完整同脚周期，周期长乘速度得跨步长。','',
 '| 速度 m/s | 周期数 | 角色跨步长 m | 参考均值 ± SD | 角色周期/分 | 参考均值 ± SD | 频率差 |','|---:|---:|---:|---:|---:|---:|---:|',
 ...cadence.map(({ref:r,n,stride,cadence,deltaPct})=>'| '+[r.speed,n,f(stride),f(r.stride)+' ± '+f(r.strideSD),f(cadence),f(r.cadence)+' ± '+f(r.cadenceSD),(deltaPct>0?'+':'')+f(deltaPct,1)+'%'].join(' | ')+' |'),'',
 '参考 [Fukuchi 等（2017）表 4](https://peerj.com/articles/3298.pdf#page=17)，28 人跑台实验。周期指同一只脚连续两次落地，频率差按角色相对均值计算。没有匹配负重、腿长与风格。两项指标在固定速度下相关。','',
 animal.summary,'',animal.method+' [犬步态研究原文](https://doi.org/10.1371/journal.pone.0133936)','',
 '## 复测信息','',
 '- 验收脚本为 '+base.map(r=>r.name+'（'+(r.pass?'完成':'异常')+'）').join('、')+'。其中 test-ankle.mjs 是观测脚本。完整日志见 quality/latest.json。',
 '- 本报告未测设备到屏幕的延迟、真实接触力、斜坡和近身穿模，也未验证新动作是否好玩。阶段体验按 PLAYTEST.md 执行。',
 '- 执行 npm run quality 刷新报告。执行 npm run quality:strict 同时检查改进目标。原版报告保存在 quality/history/ 下。',
 '- 游戏源码及配置 SHA-256 为 '+source+'。',
 '- 验收代码与归档方案 SHA-256 为 '+harness+'。',''
].join('\n')
if(flags.includes('--report')){
  writeFileSync(root+'Shanhai-Quality.md',markdown)
  writeFileSync(root+'quality/latest.json',JSON.stringify({version,standard:'1.5',time,node:process.version,source,harness,normal,target,base,rows,stance:diag,cadence,animal,warnings},null,2)+'\n')
}
console.log(status)
for(const r of fail)console.log(r.goalOnly?'目标未达':'失败',r.id,r.name,num(r.value),r.unit,'上限',r.limit)
console.log('普通回归'+fmt(normal)+'，严格验收'+fmt(target))
if(!(strict?target:normal))process.exitCode=1
