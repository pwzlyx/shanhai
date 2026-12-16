// node --test work/form2/produce-check.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {humanProfile} from './profiles/human.mjs'
import {beastProfile} from './profiles/beast.mjs'
import {buildAsset} from './core/asset.mjs'

const cli=fileURLToPath(new URL('./produce.mjs',import.meta.url))
function workspace(t){
 const cwd=mkdtempSync(join(tmpdir(),'form2-produce-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'})
 const put=(key,data)=>writeFileSync(join(cwd,key),data)
 const read=key=>readFileSync(join(cwd,key))
 function build(source,name){
  const r=run(source,name)
  assert.equal(r.status,0,r.stderr)
  const stats=JSON.parse(r.stdout),data=read(name)
  assert.equal(stats.output,name)
  assert.equal(stats.bytes,data.length)
  assert.equal(data.toString('ascii',0,4),'glTF')
  assert.equal(data.readUInt32LE(8),data.length)
  const end=20+data.readUInt32LE(12),json=JSON.parse(data.toString('utf8',20,end))
  assert.equal(json.images.length,3)
  assert(!json.animations&&!json.skins)
  const prim=json.meshes[0].primitives[0],p=json.accessors[prim.attributes.POSITION]
  assert.equal(stats.vertices,p.count)
  assert.equal(stats.triangles,json.accessors[prim.indices].count/3)
  const view=json.bufferViews[p.bufferView],start=end+8+view.byteOffset
  const positions=data.subarray(start,start+view.byteLength)
  return {data,stats,positions,spec:json.materials[0].extras.stockSpec}
 }
 return {run,build,read,put,files:()=>readdirSync(cwd)}
}

for(const [id,stock,profile] of [['human','twill',humanProfile],['zheng','hide',beastProfile]]){
 test(id+' · 预设和完整 JSON 配方生成相同资产',t=>{
  const w=workspace(t),preset=w.build(id,'sample.glb')
  assert.equal(preset.stats.profile,id)
  assert.equal(preset.spec.stock,stock)
  w.put('角色 配方.json',JSON.stringify({version:1,profile:profile(),material:{stock},
   options:{mass:1,length:{forearmR:1},rotations:{forearmR:[0,0,0]}}}))
  const result=w.build('角色 配方.json','离线 样本.glb')
  assert(result.data.equals(preset.data),'JSON 与预设不一致')
  assert.equal(w.files().length,3)
  t.diagnostic(JSON.stringify(preset.stats))
 })
}

test('沿用原 id 的自定义断面、姿势、骨长和材质全部生效',t=>{
 const w=workspace(t),profile=humanProfile()
 const options={mass:1.06,length:{forearmR:1.035},rotations:{forearmR:[-.2,0,0]}}
 const material={stock:'wool',color:0x67281a,scale:1.34,roughness:.95,wet:.1,wear:.24}
 profile.sections[6][3]*=.85
 const recipe=JSON.stringify({version:1,profile,options,material})
 w.put('pose.json',recipe)
 w.put('pose.glb','previous')
 const result=w.build('pose.json','pose.glb')
 const {geometry}=buildAsset(profile,options)
 assert(result.positions.equals(Buffer.from(geometry.attributes.position.array.buffer)))
 assert.deepEqual(result.spec,material)
 assert.equal(w.read('pose.json').toString(),recipe)
 assert.equal(w.files().length,2)
 geometry.dispose()
})

test('输入错误返回非零退出码并保留既有文件',t=>{
 const w=workspace(t)
 const profile=humanProfile(),base={version:1,profile,options:{},material:{stock:'hide'}}
 w.put('last.glb','previous')
 for(const patch of [null,{version:2},{profile:{}},{profile:{...profile,bounds:[[0],[1]]}},
  {material:{stock:'unknown'}},{options:{mass:0}},{options:{rotations:{ghost:[0,0,0]}}},
  {options:{rotations:[]}},{options:{surface:'callback'}},{options:{step:1e-7}}]){
  w.put('bad.json',patch?JSON.stringify({...base,...patch}):'{')
  const r=w.run('bad.json','last.glb')
  assert.equal(r.status,1,r.stderr)
  assert.match(r.stderr,/生成失败/)
  assert.equal(w.read('last.glb').toString(),'previous')
 }
 for(const args of [[],['human','out.json'],['missing.json','out.glb'],['absent','out.glb']]){
  assert.equal(w.run(...args).status,1)
 }
 assert.deepEqual(w.files().sort(),['bad.json','last.glb'])
})
