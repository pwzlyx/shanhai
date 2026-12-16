// Render the full-body transfer controls and orthographic error maps.
import {buildSubjects} from './transfer.mjs'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {pack,sha} from './mesh.mjs'
import {png} from './raster.mjs'
import {observe} from './observations.mjs'
import {geometryErrors} from './geometry.mjs'
import assert from 'node:assert/strict'
const base=resolve(process.argv[2]||'work/desk-test/optics2')
const dir=resolve(base,'atlas'),local=s=>new URL(s,import.meta.url)
const cfg=JSON.parse(readFileSync(resolve(base,'settings.json')))
const data=JSON.parse(readFileSync(local('transfer.json')))
const subjects=buildSubjects(),n=cfg.size
const out=(path,b)=>writeFileSync(resolve(dir,path),b)
const assets={}
function save(id,b){
 writeFileSync(local('atlas/'+id+'.png'),png(b,n))
 assets[id]=sha(b)
}
function heatmap(a,b,limit){
 const bytes=Buffer.alloc(n*n*4)
 for(let i=0;i<a.length;i++){
  if(a[i]===-Infinity&&b[i]===-Infinity)continue
  if(!Number.isFinite(a[i]+b[i])){bytes.set([255,105,141,255],4*i);continue}
  const t=Math.min(1,Math.abs(a[i]-b[i])/limit)
  // Cyan to yellow. The limit is one percent of the source box diagonal.
  bytes.set([Math.round(32+t*223),Math.round(87+t*126),Math.round(101-t*19),255],4*i)
 }
 return bytes
}
mkdirSync(dir,{recursive:true})
mkdirSync(local('atlas'),{recursive:true})
cfg.cameras=cfg.cameras.filter(c=>c.role==='test')
cfg.geometries={}
for(const [id,{shapes,info}] of Object.entries(subjects)){
 for(const [mode,g] of Object.entries(shapes)){
  const key=id+'-'+mode
  cfg.geometries[key]=pack(key,g,out)
  assert.equal(cfg.geometries[key].triangles,data[id].meshes[mode].triangles)
 }
 for(const c of cfg.cameras){
  const image=g=>observe(g,c.yaw,c.pitch,n,cfg.span,true)
  const a=image(shapes.source)
  for(const mode of ['mask','depth']){
   const b=image(shapes[mode]),err=geometryErrors(a,b)
   assert.ok(Math.abs(err.depthMeanMM/info.scale-data[id].views[c.id][mode].depthMeanMM)<1e-8)
   save([id,mode,c.id,'error'].join('-'),heatmap(a.depth,b.depth,info.diagonalM*info.scale*.01))
  }
 }
 for(const mesh of Object.values(shapes))mesh.dispose()
}
out('settings.json',JSON.stringify(cfg))
execFileSync(process.execPath,[fileURLToPath(local('reference.mjs')),dir],{stdio:'inherit'})
for(const geom of Object.keys(cfg.geometries))for(const {id} of cfg.cameras){
 const key=geom+'-'+id+'-path'
 save(key,readFileSync(resolve(dir,'reference',key+'.rgba')))
}
writeFileSync(local('atlas.json'),JSON.stringify(assets,null,2)+'\n')
