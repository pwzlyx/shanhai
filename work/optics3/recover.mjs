// Public, geometry-only entry point. The supplied masks, known cameras,
// optional calibrated lamp stacks and sparse first hits are the entire input.
import {frame,observe} from '../optics2/observations.mjs'
import {solve} from './solve.mjs'
import {topology} from './quality.mjs'
import {mainSurface} from './isolated.mjs'
import {cameraAngles} from './protocol.mjs'

function validate(data,angles){
 if(!Array.isArray(data)||data.length<2||angles.length!==data.length)throw Error('camera count')
 const {span,size}=data[0]
 if(!Number.isFinite(span)||span<=0||!Number.isInteger(size)||size<4)throw Error('image dimensions')
 for(const [i,p] of data.entries()){
  if(p.span!==span||p.size!==size||!(p.mask instanceof Uint8Array)||p.mask.length!==size*size)throw Error('mask dimensions')
  if(!(p.anchors instanceof Float32Array)||p.anchors.length!==p.mask.length)throw Error('anchor dimensions')
  const basis=frame(...angles[i])
  for(const key of ['eye','right','up'])if(!basis[key].every((x,j)=>Math.abs(x-p[key][j])<1e-6))throw Error('camera calibration')
  for(let j=0;j<p.mask.length;j++){
   const a=p.anchors[j]
   if(p.mask[j]>1||(!Number.isNaN(a)&&(!p.mask[j]||!Number.isFinite(a)||Math.abs(a)>.23)))throw Error('invalid depth or mask')
  }
  if('sensor' in p||'normal' in p||'depth' in p)throw Error('unexpected dense reference')
 }
}
function largest(raw){
 const before=topology(raw)
 const mesh=before.components>1?mainSurface(raw):raw
 const topo=mesh===raw?before:topology(mesh)
 if(raw!==mesh)raw.dispose()
 return {mesh,before,topo}
}
// Reuse only if masks and cameras are identical. Projection data is derived
// exclusively from the silhouette mesh, with no access to a reference mesh.
export function prepare(data,angles=cameraAngles){
 validate(data,angles)
 const shape=largest(solve(data,{method:'hull'}))
 const guides=angles.map(([a,b])=>observe(shape.mesh,a,b,data[0].size,data[0].span,true))
 return {shape,guides,angles:angles.map(pair=>pair.slice()),masks:data.map(p=>p.mask.slice())}
}
export function recover(data,options={method:'integrate'},state=prepare(data)){
 validate(data,state.angles)
 if(data.some((v,i)=>v.span!==state.guides[i].span||v.size!==state.guides[i].size||
    v.mask.some((b,k)=>b!==state.masks[i][k])))throw Error('mismatch with silhouette guide')
 if(options.method==='hull')return state.shape
 return largest(solve(data,options,state.guides))
}
