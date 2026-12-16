// Require geometry from the same bind pose to fit independent body sizes.
// The full waist perimeter is withheld from the shape solver.
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {generate} from '../form2/core/envelope.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {builds} from './reference/builds.mjs'
import {humanReference} from './reference/human.mjs'
import {calibrate,drive,binding} from './drive.mjs'
import {audit,intersections} from './qa.mjs'
import {slice,tape} from './section.mjs'
import {layer} from './actors.mjs'

const profile=humanProfile(),mesh=generate(profile).geometry,base=mesh.clone(),apply=binding(mesh)
for(const [key,target] of Object.entries({mid:humanReference.m,...builds})){
 const fit=calibrate(profile,base,target)
 const state=drive(profile,fit,{pose:0})
 apply(state)
 const rest=mesh.clone()
 const initial=audit(base,mesh)
 const chest=tape(slice(mesh,1,target.chestheight)),waist=tape(slice(mesh,1,target.waistheightomphalion))
 const mm=x=>+(1000*x).toFixed(1)
 const error={
  chest:mm(chest.girth-target.chestcircumference),depth:mm(chest.depth-target.chestdepth),
  waistWidth:mm(waist.width-target.waistbreadth),waistDepth:mm(waist.depth-target.waistdepth),
  holdout:mm(waist.girth-target.waistcircumference)}
 console.log(key,'section errors (mm)',error)
 assert.ok(initial.sameIndex&&initial.sameUV)
 assert.equal(initial.flippedFaces,0)
 assert.ok(Math.max(...[error.chest,error.depth,error.waistWidth,error.waistDepth].map(Math.abs))<2)
 const noTape={...target}
 delete noTape.waistcircumference
 assert.deepEqual(calibrate(profile,base,noTape),fit)
 for(const pose of [0,.5,1]){
  const next=drive(profile,fit,{pose})
  apply(next)
  const qa=audit(rest,mesh),hits=intersections(mesh)
  console.log(key,pose,'volume %',qa.volumeChangePct.toFixed(4),'flips',qa.flippedFaces,'pairs',hits.pairs)
  assert.ok(qa.sameIndex&&qa.sameUV&&qa.areaRatio.min>0)
  assert.ok(Math.abs(qa.volumeChangePct)<2)
  assert.equal(qa.flippedFaces+hits.pairs+qa.posed.degenerateFaces+qa.posed.reversedNormals,0)
  for(const level of [humanReference.m.waistheightomphalion,humanReference.m.chestheight]){
   const {x,y,z}=next.warp(new Vector3(0,level,0))
   const torso=slice(mesh,1,y,x,z)
   assert.equal(torso.loops,3)
  }
  if(pose===1){
   const point=new Vector3(.232,.77,.058)
   const hem=next.warp(point.clone(),layer('袍 · 后幅'))
   const glove=next.warp(point.clone(),layer('连掌手套'))
   assert.ok(glove.z-hem.z>.08,'hem affected by forearm')
  }
 }
 apply(state)
 assert.deepEqual(rest.attributes.position.array,mesh.attributes.position.array)
}
