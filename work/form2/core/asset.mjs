import {generate} from './envelope.mjs'
import {chartSurface} from './charts.mjs'

// Keep the single closed shell for modelling, then split only the attribute
// seams required for texture coordinates. The lab and CLI call this same step.
export function buildAsset(profile,options={}){
 const {rig,geometry:shell}=generate(profile,options)
 try{
  const geometry=chartSurface(shell)
  return {rig,geometry,shellVertices:shell.attributes.position.count}
 }finally{shell.dispose()}
}
