// node work/optics2/prepare.mjs ./work/desk-test/optics2
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pack,sha} from './mesh.mjs'
import {SphereGeometry,Color} from 'three'
import {original,training,inputAngles,frame,observe} from './observations.mjs'
import {reconstruct} from './reconstruct.mjs'
import {geometryErrors} from './geometry.mjs'
import {study} from './scene.mjs'
import assert from 'node:assert/strict'

const dir=resolve(process.argv[2]||'work/desk-test/optics2')
mkdirSync(dir,{recursive:true})
const out=(path,data)=>writeFileSync(resolve(dir,path),data)
const scan=original(),maps=training(scan)
const shape={scan}
// All reconstructions complete before any test ray is evaluated.
for(const mode of ['mask','depth']){
 const input=mode==='mask'?maps.map(m=>({...m,depth:m.depth.map(v=>Number.isFinite(v)?0:-Infinity)})):maps
 shape[mode]=reconstruct(input,{mode,step:.0025})
}
const geometries=Object.fromEntries(Object.entries(shape).map(([k,g])=>[k,pack(k,g,out)]))
geometries.sphere=pack('sphere',new SphereGeometry(.14,96,64),out)
const cameras=study.cameras.map(c=>({...c,...frame(c.yaw,c.pitch)}))
const config={...study,cameras,geometries,linearBase:new Color(study.base).toArray(),
 lights:study.lights.map(l=>({...l,linear:new Color(l.color).toArray()}))}
out('settings.json',JSON.stringify(config,null,2)+'\n')
const inputs={source:scan.userData.source,views:inputAngles,stepMM:2.5,observationWidth:maps[0].size,span:maps[0].span,
 reconstruction:sha(readFileSync(new URL('reconstruct.mjs',import.meta.url)))}
const errors={}
for(const {id,yaw,pitch,role} of cameras){
 assert.equal(role==='train',inputAngles.some(([a,b])=>yaw===a&&pitch===b))
 const image=g=>observe(g,yaw,pitch,study.size,study.span,true)
 const ref=image(scan)
 errors[id]={}
 for(const mode of ['mask','depth'])errors[id][mode]=geometryErrors(ref,image(shape[mode]))
}
out('shape.json',JSON.stringify({inputs,errors},null,2)+'\n')
console.log('source, mask, depth triangles',Object.values(geometries).slice(0,3).map(g=>g.triangles))
for(const [id,e] of Object.entries(errors))console.log(id,...Object.values(e).map(m=>[m.iou,m.depthMeanMM,m.normalMeanDeg].map(n=>n.toFixed(3))))
