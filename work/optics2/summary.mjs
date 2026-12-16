import {measure} from './metrics.mjs'
import assert from 'node:assert/strict'
export function summarize(cfg,shape,images){
 const n=cfg.size
 const read=k=>{assert.ok(images[k],k);return images[k]}
 const pair=(a,b)=>measure({A:a,B:b,C:a,D:b},n,n).AB
 const calibration={}
 for(const id of ['sphere-oblique','scan-oblique','scan-side','scan-high','scan-front']){
  const [a,v,b,o,s]=['real','vis','path','open','shadow'].map(k=>read(id+'-'+k))
  calibration[id]={baseToOpen:pair(a,o),baseToPath:pair(a,b),visToPath:pair(v,b),visToShadow:pair(v,s),
    openToShadow:pair(o,s),shadowToPath:pair(s,b)}
 }
 const repeat=pair(read('scan-oblique-path'),read('repeat-oblique-path'))
 const matrix={},byView={}
 for(const {id} of cfg.cameras){
  const panels=['scan','mask','depth'].flatMap(g=>['real','vis','path'].map(r=>read(g+'-'+id+'-'+r)))
  let pixels=0
  for(let i=3;i<n*n*4;i+=4)if(panels.some(p=>p[i]))pixels++
  const same=byView[id]={pixels}
  const raw=matrix[id]={}
  for(const mode of ['mask','depth']){
   same[mode]={};raw[mode]={}
   for(const engine of ['real','vis']){
    const A=read('scan-'+id+'-'+engine),B=read('scan-'+id+'-path')
    const C=read(mode+'-'+id+'-'+engine),D=read(mode+'-'+id+'-path')
    const cell=measure({A,B,C,D},n,n)
    assert.ok(cell.unionPixels>0&&cell.unionPixels<=pixels)
    raw[mode][engine]=cell
    // Outside the cell's union all four colours equal the same background.
    // Rescale to ONE domain so toggling input cannot change a fixed pair.
    same[mode][engine]=Object.fromEntries(['AB','CD','AC','BD','BC','interaction']
       .map(k=>[k,cell[k].mae*cell.unionPixels/pixels]))
   }
  }
 }
 const held=cfg.cameras.filter(c=>c.role==='test').map(c=>c.id)
 const mean=fn=>held.reduce((a,id)=>a+fn(id),0)/held.length
 const average={}
 for(const mode of ['mask','depth']){
  const g=average[mode]={}
  for(const metric of ['depthMeanMM','iou','normalMeanDeg','depthP95MM'])g[metric]=mean(id=>shape.errors[id][mode][metric])
  for(const engine of ['real','vis'])g[engine]=Object.fromEntries(Object.keys(byView[held[0]][mode][engine])
     .map(k=>[k,mean(id=>byView[id][mode][engine][k])]))
 }
 return {held,average,byView,matrix,calibration,repeat}
}
