import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]||'work/desk-test/optics2')
const cfg=JSON.parse(readFileSync(resolve(dir,'settings.json')))
const {size,span,distance,roughness,sky,linearBase,lights,cameras,geometries}=cfg
mkdirSync(resolve(dir,'reference'),{recursive:true})
const input=[[size,span,distance,roughness,sky,...linearBase,lights.length]]
for(const l of lights)input.push([...l.direction,...l.linear,l.power])
for(const name of Object.keys(geometries).sort()){
 const g=geometries[name]
 const file=name+'.bin'
 assert.equal(createHash('sha256').update(readFileSync(resolve(dir,file))).digest('hex'),g.hash)
 for(const view of cameras){
  if(name==='sphere'&&view!==cameras[0])continue
  const record=(tag,seed)=>input.push([file,g.vertices,g.triangles,'reference/'+tag,seed,4,16,...view.eye,...view.right,...view.up])
  record(name+'-'+view.id,147)
  if(name==='scan'&&view===cameras[0])record('repeat-'+view.id,289)
 }
}
const args=input.map(a=>a.join(' ')).join('\n')+'\n'
writeFileSync(resolve(dir,'rays.txt'),args)
execFileSync(process.env.CXX||'c++',['-std=c++17','-O3','-pthread',fileURLToPath(new URL('reference.cpp',import.meta.url)),'-o','trace'],{cwd:dir,stdio:'inherit'})
execFileSync('./trace',[],{cwd:dir,input:args,stdio:['pipe','inherit','inherit']})

const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const hashes={}
for(const row of input.slice(1+lights.length))for(const mode of ['path','open','shadow']){
 const key=row[3].split('/')[1]+'-'+mode
 hashes[key]=sha(resolve(dir,'reference',key+'.rgba'))
}
const manifest={config:sha(resolve(dir,'settings.json')),source:sha(new URL('reference.cpp',import.meta.url)),rays:sha(resolve(dir,'rays.txt')),hashes}
writeFileSync(resolve(dir,'reference','trace.json'),JSON.stringify(manifest))
