// A stable role registry. Module membership comes from the runtime manifest.
// The checkout is enough to resume a role, regardless of the worker instance.
import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=path=>readFileSync(resolve(root,path),'utf8')
const json=path=>JSON.parse(read(path))
const {roles,practices}=json('team/roster.json'),modules=json('quality/modules.json')
const pkg=json('package.json'),release='V'+pkg.version.split('.')[1]
const registry=new Map(),notes={},areas={},files={},ids=Object.keys(roles)
const guardIds=new Set([...read('quality/policy.mjs').matchAll(/'([A-Z]+-\d+)'\s*:/g)].map(m=>m[1]))
const key=s=>s.replace(/^\.\//,'').toLowerCase()
function assign(name,id){
 const k=key(name)
 assert(!registry.has(k),'重复归属 '+name+' '+registry.get(k)+' / '+id)
 registry.set(k,id)
}
for(const [id,r] of Object.entries(roles)){
 assign(id,id)
 assert(r.name&&r.scope&&id!==r.review&&Object.hasOwn(roles,r.review),id+' 缺独立复核岗')
 const path='team/roles/'+id+'.md'
 const memo=notes[id]=read(path)
 for(const section of ['本轮交付','可复用经验','下一步','验证']){
  const s=memo.split('## '+section+'\n')[1]?.split('\n## ')[0]
  assert(s?.trim(),id+' 交接未完成 '+section)
 }
 areas[id]=r.modules.map(m=>{
  assert(Object.hasOwn(modules,m),'模块不存在 '+m);assign(m,id);return modules[m]
 })
 files[id]=[path,...r.extra,...areas[id].flatMap(m=>m.files.map(f=>f+'.js'))]
 for(const f of files[id]){
  assert(existsSync(resolve(root,f)),id+' 缺文件 '+f)
  assign(f,id)
 }
 for(const test of r.tests)assert(pkg.scripts[test],id+' 缺命令 '+test)
}
for(const m of Object.keys(modules))assert(registry.has(key(m)),m+' 未分工')
const runtime=readdirSync(root).filter(f=>f.endsWith('.js'))
for(const file of [...runtime,...readdirSync(root).filter(f=>f.endsWith('.mjs')),
 ...readdirSync(root+'quality').filter(f=>/\.(cjs|mjs)$/.test(f)).map(f=>'quality/'+f)])
 assert(registry.has(key(file)),file+' 缺责任岗')
const all=new Set()
for(const p of practices){
 assert(p.id&&!all.has(p.id)&&p.title&&p.rule&&p.evidence,p.id+' 经验记录不完整')
 all.add(p.id)
 assert(Object.hasOwn(roles,p.origin)&&p.apply.length&&p.checks.length,p.id+' 缺来源、推广岗位或回归')
 for(const id of p.apply)assert(id!==p.origin&&Object.hasOwn(roles,id),p.id+' 推广岗位有误')
 for(const check of p.checks)assert(guardIds.has(check),p.id+' 引用的检查已失效 '+check)
 for(const s of p.scripts||[])assert(pkg.scripts[s],p.id+' 引用的命令已失效 '+s)
}
const line=id=>[id,roles[id].name,roles[id].modules.join('、')||'验收与基线',roles[id].scope,roles[id].review]
const applicable=id=>practices.filter(p=>p.apply.includes(id)||p.origin===id||id==='lead')
const tip=p=>[p.id+'　'+p.title,p.origin+' → '+p.apply.join('、'),p.rule,p.evidence,
 '复测 '+[...p.checks,...(p.scripts||[])].join('、')].join('\n\n')
const workload=id=>roles[id].tests.map(t=>'npm run '+t).join('  /  ')
const summary=[ids.length+' 个岗位',Object.keys(modules).length+' 个模块',runtime.length+' 个运行时文件',practices.length+' 条跨岗经验'].join('，')
function handbook(){
 const table=['| 岗位标识 | 负责人 | 模块 | 长期职责 | 交叉复核 |','|---|---|---|---|---|',
  ...ids.map(i=>'| '+line(i).join(' | ')+' |')].join('\n')
 return ['# 山海行 · 开发团队手册',release+'　·　'+pkg.version+'　·　'+summary,
  '## 岗位与分工',table,read('team/process.md').trim(),'## 全队共用的经验',
  ...practices.map(p=>'### '+tip(p)),'## 岗位交接',
  ...ids.map(id=>notes[id].trim().replace(/^# /,'### ').replace(/^## /gm,'#### ')),
  '## 维护入口','岗位与经验来自 team/roster.json。文件归属跟随 quality/modules.json。每岗在 team/roles/ 下维护自己的交接记录。用 npm run team -- --write 重新汇总，发布前执行 npm run test:team。历史版本保留在 quality/history/。',''].join('\n\n')
}
const [opt]=process.argv.slice(2)
if(opt==='--write'){
 writeFileSync(root+'Shanhai-Team.md',handbook())
 console.log('已汇总 Shanhai-Team.md')
}else if(opt==='--check'){
 assert(read('Shanhai-Team.md')===handbook(),'手册与岗位记录不一致，请重新汇总')
 console.log('团队分工检查通过，'+summary)
}else if(opt){
 const id=registry.get(key(opt))
 if(!id)throw new Error('未登记的岗位、模块或文件 '+opt)
 console.log('负责 '+line(id).slice(0,4).join(' · ')+'\n复核 '+roles[id].review)
 console.log('本岗文件 '+files[id].join('、')+'\n自检 '+workload(id)+'\n')
 console.log(notes[id].trim())
 console.log('\n'+applicable(id).map(tip).join('\n\n'))
 console.log('\n反馈与验收边界见 PLAYTEST.md 和 Shanhai-Standard.md。跨岗接口变更由 lead 协调。')
}else{
 console.log('山海行 '+release+' · '+summary)
 for(const id of ids)console.log(line(id).slice(0,4).join('  '))
 console.log('按岗位、模块或文件查询，例如 npm run team -- animation 或 npm run team -- gait.js')
}
