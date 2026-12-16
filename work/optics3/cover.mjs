// Reuse the evaluation camera, measured mesh bytes and one fixed grey shader.
// No material maps, postprocessing, per-model alignment or image retouching.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {observe} from '../optics2/observations.mjs'
import {sha} from '../optics2/mesh.mjs'
import {png} from '../optics2/raster.mjs'
import {unpack} from './assets.mjs'
const local=f=>new URL(f,import.meta.url)
const {targets,held}=JSON.parse(readFileSync(local('results.json')))
const n=512,split=Buffer.alloc(n*n*4)
function publish(name,raw){
 const bytes=png(raw,n)
 if(process.argv.includes('--check'))assert.deepEqual(bytes,readFileSync(local(name)),name)
 else writeFileSync(local(name),bytes)
}
for(const [id,view] of [['head',0],['zheng',3]]){
 for(const mode of ['mask','fusion','source']){
  const b=readFileSync('work/desk-test/optics3/'+id+'-'+mode+'.bin')
  const meta=targets[id].geometries[mode]
  assert.equal(sha(b),meta.hash)
  const mesh=unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),meta)
  const {depth,normal}=observe(mesh,...held[view],n,.428,true)
  const raw=Buffer.alloc(n*n*4)
  for(let i=0;i<depth.length;i++){
   const r=normal[3*i],u=normal[3*i+1],f=normal[3*i+2]
   const light=.13+.72*Math.max(0,.514*r+.687*u+.514*f)+.39*Math.max(0,-.65*r+.38*u-.65*f)
   const value=light**.455
   const color=Number.isFinite(depth[i])?[223*value,219*value,203*value]:[35,44,42]
   raw.set([...color,255],i*4)
   const x=i%n
   if(id==='head'&&mode===(x<n/2?'mask':'fusion'))
    split.set(x===n/2?[199,175,121,255]:[...color,255],i*4)
  }
  publish(id+'-'+mode+'.png',raw)
  mesh.dispose()
 }
}
publish('cover.png',split)
