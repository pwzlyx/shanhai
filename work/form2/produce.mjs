// node work/form2/produce.mjs human /tmp/hunter.glb
// node work/form2/produce.mjs zheng /tmp/zheng.glb
// node work/form2/produce.mjs recipe.json /tmp/variation.glb
import {readFile,open,rename,unlink} from 'node:fs/promises'
import {dirname,extname,join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {buildAsset} from './core/asset.mjs'
import {validateMaterial} from './core/material.mjs'
import {exportGLB} from './core/export.mjs'

const usage='用法  node work/form2/produce.mjs <human | zheng | 配方.json> <输出.glb>'
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)

function fields(value,allowed,key){
 if(!object(value))throw TypeError(key+' 必须是对象')
 for(const k of Object.keys(value))if(!allowed.includes(k))throw Error(key+' 含未知字段 '+k)
}

// Never infer geometry from the recipe name. A saved rig can contain edited
// landmarks, cross-sections and muscles, or a completely new anatomy.
function validate(recipe){
 fields(recipe,['version','profile','options','material'],'recipe')
 const {version,profile:p,options={},material}=recipe
 if(version!==1)throw RangeError('仅支持 version 为 1 的配方')
 if(!object(p)||typeof p.id!=='string'||!p.id.trim())throw TypeError('缺少有效的 profile.id')
 if(!['y','z'].includes(p.axis)||!Array.isArray(p.sections)||!p.sections.every(row=>vector(row,4)))
  throw TypeError('无效的 profile.axis 或 profile.sections')
 if(!object(p.joints)||!Array.isArray(p.bones)||!Array.isArray(p.muscles)||
  !p.bones.every(object)||!p.muscles.every(object))throw TypeError('无效的 profile.joints、bones 或 muscles')
 if(!Array.isArray(p.bounds)||p.bounds.length!==2||!p.bounds.every(v=>vector(v,3))||
  !p.bounds[0].every((x,i)=>x<p.bounds[1][i]))throw RangeError('无效的 profile.bounds')
 if(!Number.isFinite(p.step)||p.step<=0)throw RangeError('无效的 profile.step')
 if(p.center!==undefined&&(!vector(p.center,4)||p.center[2]>=p.center[3]))throw RangeError('无效的 profile.center')
 if(p.floor!==undefined&&!Number.isFinite(p.floor))throw RangeError('无效的 profile.floor')
 fields(options,['mass','length','rotations','step'],'options')
 for(const k of ['length','rotations'])if(k in options&&!object(options[k]))throw TypeError('options.'+k+' 必须是对象')
 // solve() and generate() own bone references, transforms and grid limits.
 return {profile:p,options,material:validateMaterial(material)}
}

async function readRecipe(source){
 if(source==='human'){
  const {humanProfile}=await import('./profiles/human.mjs')
  return {version:1,profile:humanProfile(),material:{stock:'twill'}}
 }
 if(source==='zheng'){
  const {beastProfile}=await import('./profiles/beast.mjs')
  return {version:1,profile:beastProfile(),material:{stock:'hide'}}
 }
 if(extname(source).toLowerCase()!=='.json')throw Error(usage)
 const raw=await readFile(source,'utf8')
 try{return JSON.parse(raw.replace(/^\uFEFF/,''))}
 catch(e){throw SyntaxError('无法解析配方 JSON '+e.message)}
}

// Only replace an older export after a complete write on the same volume.
async function save(path,data){
 const tmp=join(dirname(path),'.form2-'+randomUUID()+'.tmp')
 const handle=await open(tmp,'wx')
 try{
  try{await handle.writeFile(new Uint8Array(data))}finally{await handle.close()}
  await rename(tmp,path)
 }catch(e){
  await unlink(tmp).catch(()=>{})
  throw e
 }
}

async function main(args){
 if(args.length===1&&['--help','-h'].includes(args[0]))return console.log(usage)
 const [source,target]=args
 if(args.length!==2||extname(target).toLowerCase()!=='.glb')throw Error(usage)
 const {profile,options,material}=validate(await readRecipe(source))
 const {geometry}=buildAsset(profile,options)
 try{
  const data=await exportGLB(geometry,material,profile.id)
  await save(target,data)
  console.log(JSON.stringify({output:target,profile:profile.id,stock:material.stock,
   vertices:geometry.attributes.position.count,triangles:geometry.index.count/3,bytes:data.byteLength}))
 }finally{geometry.dispose()}
}

main(process.argv.slice(2)).catch(e=>{
 console.error('生成失败  '+e.message)
 process.exitCode=1
})
