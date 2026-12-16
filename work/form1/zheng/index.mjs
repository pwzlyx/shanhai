import {coat} from './coat.mjs'
import {optics,sculpt} from './face.mjs'
import * as THREE from 'three'
import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from '../../lab4/character/sculpt.mjs'
import {refineFur} from '../../lab4/surface/fur.mjs'
import {refineHead} from '../../lab5/character/head.mjs'
import {refineTorso} from '../../lab5/torso/body.mjs'
import {refineCoat} from '../../lab5/surface/coat.mjs'
import {refineEyes} from '../../lab5/eyes/eye.mjs'
import {refineDetail} from '../../lab5/detail/material.mjs'
import {tails} from '../../visual1/zheng/tails.mjs'

export async function zheng(io) {
 const model=sculptZheng(makeBeast())
 refineHead(model)
 refineTorso(model)
 refineFur(model)
 refineCoat(model)
 refineEyes(model)
 refineDetail(model)
 model.reset()
 model.update({x:0,z:0,a:0,time:1.3,dt:0,state:'idle',speed:0})
 tails(model.root)
 const g=new THREE.Group()
 g.name='章莪 · 狰'
 g.add(model.root)
 g.updateMatrixWorld(true)
 musculature(model.root)
 sculpt(model.root)
 optics(model.root)
 coat(model.root)
 return g
}

// Bake the inherited weight-bearing pose before sculpting muscle planes.
// Lock the original carpus, metatarsus and all four ground contacts.
function musculature(root){
 const source=root.getObjectByName('狰 · 肩胛、胸廓与前肢')
 source.skeleton.update()
 const shell=new THREE.Mesh(source.geometry.clone(),source.material)
 shell.name=source.name
 shell.position.copy(source.position)
 shell.scale.copy(source.scale)
 shell.quaternion.copy(source.quaternion)
 shell.castShadow=shell.receiveShadow=true
 shell.userData.posed=true
 source.parent.add(shell)
 source.removeFromParent()
 shell.updateWorldMatrix(true,false)
 const spot=(x,w)=>Math.exp(-(x*x)/(w*w))
 const s=THREE.MathUtils.smoothstep
 const p=new THREE.Vector3()
 const g=shell.geometry
 const attr=g.attributes.position
 const inverse=shell.matrixWorld.clone().invert()
 for(let i=0;i<attr.count;i++){
  source.getVertexPosition(i,p).applyMatrix4(shell.matrixWorld)
  const {x,y,z}=p,u=Math.abs(x),sign=Math.sign(x)
  const blend=s(y,.45,.865)
  const outer=s(u,.32,.89)
  // The shoulder blade descends towards the front of the chest. The
  // triceps curves back towards the elbow. Recess their shared border.
  const scap=z-.826+.59*(y-2.18)
  const blade=spot(scap,.187)*spot(y-2.234,.548)
  const deltoid=spot(z-1.108+.116*(y-2.068),.236)*spot(y-2.08,.362)
  const triceps=spot(z-.707-.337*(y-1.68),.231)*spot(y-1.663,.437)
  const cleft=spot(z-.967-.33*(y-1.8),.106)*spot(y-1.697,.271)
  const flank=spot(z-.887,.758)*spot(y-1.915,.969)
  const front=spot(z-.819,.826)*spot(y-1.301,.428)
  const elbow=spot(z-.711,.584)*spot(y-1.122,.319)
  const radius=spot(z-.978+.691*(y-.871),.156)*spot(y-.823,.346)
  // Sloped thigh rather than one round mass. A narrower hock exposes
  // the fold below the biceps femoris, with the calcaneus behind it.
  const hip=spot(z+1.415,.69)*spot(y-1.744,.787)
  const knee=spot(z+1.087+.527*(y-1.33),.269)*spot(y-1.536,.491)
  const ham=spot(z+1.637+.112*(y-1.79),.239)*spot(y-1.828,.551)
  const groove=spot(z+1.391+.473*(y-1.711),.136)*spot(y-1.71,.467)
  const hock=spot(y-.941,.263)*spot(z+1.637,.593)
  const shaft=spot(y-.696,.262)*spot(z+1.661,.353)
  const waist=spot(z+.544,.504)
  const ribs=spot(z-.044,.46)*spot(y-1.963,.458)
  const ribLine=spot(z+.136-.52*(y-1.98),.194)*spot(y-1.86,.436)
  const fold=spot(z+.302-.51*(y-1.976),.11)*spot(y-1.838,.435)
  p.x+=sign*blend*outer*(.076*blade+.042*deltoid+.041*triceps-.024*cleft-.179*flank-.057*front
    -.141*hip+.056*knee+.04*ham-.025*groove-.029*hock+.054*ribs+.03*ribLine-.021*fold-.053*waist)
  p.x+=sign*blend*s(u,.51,.89)*(.042*radius-.061*elbow-.023*shaft)
  const bottom=spot(y-1.189,.433)
  const barrel=s(z,-1.3,-.464)*(1-s(z,.183,.814))
  p.y+=.191*barrel*bottom+.137*waist*spot(y-1.458,.439)
  p.y+=.134*spot(z-1.467,.546)*spot(y-1.163,.393)
  p.y-=.127*s(y,2.24,2.996)*spot(z-.654,.627)
  p.y-=.058*spot(y-2.748,.392)*spot(z+1.39,.693)
  // The tuck and knee taper into the same belly. Preserve the vertebral
  // arch and leave the five tail roots fixed relative to the pelvis.
  const leg=s(u,.226,.543)*blend
  p.z+=leg*(.186*spot(y-1.328,.473)*spot(z+1.625,.637)-.083*hock
    +.114*spot(y-1.332,.412)*spot(z-.885,.553)-.121*spot(y-1.863,.463)*spot(z-1.392,.476))
  p.z+=leg*(.154*spot(y-1.533,.46)*spot(z-.346,.312)
   -.081*spot(y-1.168,.242)*spot(z-.758,.263))
  p.applyMatrix4(inverse)
  attr.setXYZ(i,p.x,p.y,p.z)
 }
 attr.needsUpdate=true
 g.computeVertexNormals()
 g.computeBoundingBox()
 g.computeBoundingSphere()
}
