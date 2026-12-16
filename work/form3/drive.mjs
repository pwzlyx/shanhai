// Fit FIRST in model space, then pose. One vertex order per species. The
// same continuous field transports garment vertices and attachment points.
import {Vector3, MathUtils} from 'three'
import {solve} from '../form2/core/rig.mjs'
import {slice,tape} from './section.mjs'
import {humanReference} from './reference/human.mjs'
import {leopardTargets,leopardLimbTargets} from './reference/quadruped.mjs'
const {abs,exp,hypot,sqrt,sin,cos,atan2,min,max}=Math
const smooth=MathUtils.smoothstep
const bell=(v,r)=>exp(-((v/r)**2))
const blend=(a,b,t)=>a+(b-a)*t
const human=humanReference.m
const girth=(path,w,d)=>{
 let acc=0,[x,y]=path[path.length-1]
 for(const [a,b] of path){acc+=hypot((a-x)*w,(b-y)*d);x=a;y=b}
 return acc
}
function widthScale(path,depthScale,goal){
 let l=.35,h=1.7
 for(let i=0;i<30;i++){
  const w=(l+h)/2
  if(girth(path,w,depthScale)<goal)l=w;else h=w
 }
 return (l+h)/2
}
// The extended head-to-tail-base length is a design dimension in metres.
// It is not inferred from the apparent length of a flexed pose.
export const designLength=5.94
export function calibrate(profile,geometry,target=human){
 if(profile.id==='human'){
  const chest=tape(slice(geometry,1,human.chestheight)),waist=slice(geometry,1,human.waistheightomphalion)
  // Calibrate using the same sleeve clearance and anterior wall that
  // will be applied to the surface. Keep the waist tape as a holdout.
  const depth=target.chestdepth/chest.depth
  const fit={chest:[widthScale(chest.path,depth,target.chestcircumference),depth],
   waist:[target.waistbreadth/waist.width,target.waistdepth/waist.depth],
   chestLift:target.chestheight-human.chestheight,waistLift:target.waistheightomphalion-human.waistheightomphalion}
  if(![...fit.chest,...fit.waist,fit.chestLift,fit.waistLift].every(Number.isFinite))throw RangeError('Missing chest or waist dimensions')
  const loop=slice(geometry,1,human.chestheight)
  for(let i=0;i<4;i++){
   const {warp}=driveHuman(profile,fit,1,0,0)
   const path=loop.path.map(([x,z])=>{
    const p=warp(new Vector3(x,human.chestheight,z))
    return [p.x,p.z]
   })
   const zs=path.map(q=>q[1])
   const ratio=target.chestdepth/(max(...zs)-min(...zs))
   fit.chest[0]*=widthScale(tape({path}).path,ratio,target.chestcircumference)
   fit.chest[1]*=ratio
  }
  return fit
 }
 const chest=tape(slice(geometry,2,0,0,2))
 const beastTarget=leopardTargets(designLength)
 // Retain some of the massive rib cage in the drawing. The degree of
 // departure is recorded, never counted as another animal observation.
 const breadth=beastTarget.chestM/chest.girth
 const depth=blend(1,breadth,.61)
 const width=widthScale(chest.path,depth,blend(chest.girth,beastTarget.chestM,.80))
 return {chest:[width,depth],length:designLength}
}

// The two-bone chain stays in its sagittal plane. At the distal hinge,
// counter-rotate the paw and keep the sole parallel to the terrain.
function chain(profile,side,fore,reach,shape){
 const j=profile.joints,at=k=>j[k+side]
 const a=at(fore?'shoulder':'hip'),b=at(fore?'elbow':'knee'),c=at(fore?'wrist':'hock')
 const U=fore?'humerus':'femur',V=fore?'forearm':'tibia'
 const seg=(a,b)=>hypot(b[1]-a[1],b[2]-a[2])
 const u=seg(a,b),v=seg(b,c)
 const measures=leopardLimbTargets(seg(at('shoulder'),at('hip')))
 const ratio=blend(v/u,measures[V+'M']/measures[U+'M'],.58*shape)
 const A=(u+v)/(1+ratio),B=A*ratio
 const dy=c[1]-a[1],dz=c[2]+reach-a[2],r=hypot(dy,dz)
 if(r>A+B||r<abs(A-B))throw Error('Unreachable contact')
 const D=(r*r+A*A-B*B)/(2*r),H=(fore?1:-1)*sqrt(max(0,A*A-D*D))
 const sy=(dy*D-dz*H)/r,sz=(dz*D+dy*H)/r
 const rotation=(y,z,lo,hi)=>atan2((hi[1]-lo[1])*z-(hi[2]-lo[2])*y,(hi[1]-lo[1])*y+(hi[2]-lo[2])*z)
 const first=rotation(sy,sz,a,b),second=rotation(dy-sy,dz-sz,b,c)
 return {a,b,c,dy:a[1]+sy-b[1],dz:a[2]+sz-b[2],reach,
  rotations:{[U+side]:[first,0,0],[V+side]:[second-first,0,0],[(fore?'carpus':'metatarsus')+side]:[-second,0,0]},
  length:{[U+side]:A/u,[V+side]:B/v}}
}

function driveHuman(p,fit,t,pose,bulk){
 const rotations={forearmR:[-.36*pose,0,0],forearmL:[-.48*pose,0,0]}
 const rig=solve(p,{rotations})
 const muscle=m=>rig.muscles.find(x=>x.id===m)
 const sides=['L','R'].map(side=>{
  const [,y,z]=p.joints['elbow'+side]
  const [angle]=rotations['forearm'+side]
  return {y,z,angle,rx:muscle('biceps'+side).width/p.muscles.find(m=>m.id==='biceps'+side).width-1}
 })
 function warp(v,region){
  let {x,y,z}=v
  const a=abs(x),s=sides[+(x>0)]
  const torso=smooth(y,.81,human.waistheightomphalion)*(1-smooth(y,human.chestheight,1.485))
  const k=smooth(y,human.waistheightomphalion,human.chestheight)
  const w=blend(fit.waist[0],fit.chest[0],k),d=blend(fit.waist[1],fit.chest[1],k)
  // Translate the sleeve as the torso expands instead of increasing arm girth.
  const hem=region==='cloth',sleeve=region==='cuff'
  const arm=hem?0:sleeve?1:smooth(a,.148,.236)
  // Exclude the upper thigh from the forearm field where the palm and
  // leg overlap in elevation. The shoulder still blends into the armpit.
  const lateral=hem?0:sleeve?1:blend(smooth(a,.181,.201),arm,smooth(y,.84,1.065))*(1-smooth(y,1.37,1.49))*smooth(y,.48,.73)
  const width=1+torso*((w-1)*t+bulk)
  const biceps=bell(y-1.28,.105)*lateral
  const wall=.0025*bell(y-1.29,.096)*bell(a-.087,.055)*t
  let Y=y,Z=z
  if(lateral>0){
   const theta=s.angle*(1-smooth(y,s.y-.093,s.y+.116))*lateral
   const u=cos(theta),q=sin(theta)
   Y=s.y+(y-s.y)*u-(z-s.z)*q
   Z=s.z+(y-s.y)*q+(z-s.z)*u
   Z+=biceps*(s.rx+.5*bulk)*(z-s.z)
   x+=biceps*(s.rx+bulk)*(x-Math.sign(x)*.24)
  }
  x+=(width-1)*blend(x,Math.sign(x)*.167,arm)
  Z+=(z+.012)*torso*(1-arm)*((d-1)*t+bulk)+wall
  // Keep a free space between sleeve and flank at the waist.
  x+=Math.sign(x)*.024*t*lateral
  Y+=t*torso*blend(fit.waistLift,fit.chestLift,k)
  // Both boot centres move with the support leg below the knee.
  // Stagger the hips and flex the knees without stretching the trunk.
  const step=pose*(1-smooth(y,.16,.87))*(1-lateral)
  const sign=smooth(v.x,-.078,.078)*2-1
  const flex=pose*bell(y-.47,.174)
  x+=sign*(.077*step+.03*flex)+.027*pose*smooth(y,.21,.9)
  Z+=-.095*sign*step+.077*flex-.036*pose*smooth(y,.28,.85)
  Y-=.038*pose*smooth(y,.115,.756)
  // Upper back and shoulders rotate together around the vertical axis.
  const turn=.114*pose*smooth(y,.89,1.38)
  const tx=x*cos(turn)+Z*sin(turn)
  Z=Z*cos(turn)-x*sin(turn)
  const lean=.161*pose*smooth(y,.69,1.33),q=sin(lean),u=cos(lean)
  return v.set(tx,.916+(Y-.916)*u-Z*q,Z*u+(Y-.916)*q)
 }
 return {warp,rig}
}

function driveBeast(p,fit,t,pose,bulk){
 const rotations={},length={}
 const legs=['L','R'].map((side,i)=>[false,true].map(fore=>{
  const part=chain(p,side,fore,pose*(fore?(i?.45:-.312):(i?-.306:.271)),t)
  Object.assign(rotations,part.rotations);Object.assign(length,part.length)
  return part
 }))
 const rig=solve(p,{rotations,length})
 // Use solved fibre length, rather than the bend angle, to drive transverse
 // bulge. Shear between the joint stations keeps opposite limbs independent.
 const extents=new Map(p.muscles.map((m,i)=>[m.id,rig.muscles[i].width/m.width-1]))
 for(const [i,pair] of legs.entries())for(const [front,l] of pair.entries()){
  const suffix=i?'R':'L'
  l.bulge=extents.get((front?'triceps':'quadriceps')+suffix)
  l.lower=extents.get((front?'radius':'gastrocnemius')+suffix)
 }
 function warp(v){
  const {x,y,z}=v
  const u=abs(x),side=+(x>0),fore=+(z>0),l=legs[side][fore]
  const [ax,ay]=l.a,[bx,by]=l.b,[cx,cy]=l.c
  const far=smooth(abs(z),.08,.48)
  const arm=smooth(u,.066,.486)*far
  const leg=arm*(1-smooth(y,1.19,2.14))
  const above=smooth(y,by,ay),below=1-smooth(y,cy,by)
  const influence=(1-above-below)*arm
  let Y=y+influence*l.dy
  let Z=z+influence*l.dz+below*arm*l.reach
  const centre=blend(blend(bx,cx,below),ax,above)
  let X=x+(x-centre)*(l.bulge*bell(y-(ay+by)/2,.38)+l.lower*bell(y-(by+cy)/2,.24)+bulk)*leg
  // The carpal pads spread under load. The outer toes stay closer to
  // the load axis on the advancing side, independently of the forearm.
  const toe=p.joints[(fore?'fore':'hind')+'Toe'+(side?'R':'L')]
  X-=(x-toe[0])*t*(.124-.048*pose*(side===fore))*(1-smooth(y,.14,.45))
  // The rib cage tapers into the waist, with distinct pectoral, loin,
  // scapular and pelvic frames. Do not shrink the wrists with the trunk.
  const chest=bell(z,z<0?.93:.60)*smooth(y,.72,1.27)
  const contour=smooth(y,.51,1.31)*(1-smooth(z,1.28,2.17))
  const loin=bell(z+.67,.41)*smooth(y,.8,1.56)
  const trim=t*contour
  const midline=.036+.031*z
  const breadth=(fit.chest[0]-1)*chest-.074*loin
  X+=(x-midline)*(t*breadth+bulk*contour)
  Y+=(y-2.12)*(t*((fit.chest[1]-1)*chest-.1*loin)+bulk*contour)
  // Extend the shoulder-to-hip distance while preserving the paw shape.
  Z+=t*(.30*smooth(z,0,.73)-.31*smooth(-z,0,.89))
  const blade=bell(z-.82+.68*(y-2.24),.245)*bell(y-2.23,.56)
  const haunch=bell(z+1.30+.43*(y-1.69),.34)*bell(y-1.69,.6)
  X-=trim*(x-midline)*(.076+.058*haunch-.015*blade)*smooth(abs(z),.12,.65)
  // Shoulder blade glides opposite the reaching forepaw. Keep the elbow
  // channel clear; the two sides carry different loads.
  const sling=smooth(z,.11,.74)*(1-smooth(z,1.32,1.93))*smooth(y,1.05,2.47)
  Y+=sling*(.072*t+.091*pose*(side?-1:1)*smooth(u,.01,.53))
  Z+=.114*pose*sling*(side?1:-1)*smooth(u,0,.56)
  Y-=.165*t*smooth(y,.11,1.64)+.085*pose*smooth(z,-.6,1.57)*smooth(y,.26,1.39)
  return v.set(X,Y,Z)
 }
 return {warp,rig,legs}
}
export function drive(profile,fit,{shape=1,pose=0,bulk=0}={}){
 if(!Number.isFinite(shape)||shape<0||shape>1||!Number.isFinite(pose)||pose<0||pose>1||!Number.isFinite(bulk)||abs(bulk)>.065)throw RangeError('Outside calibrated range')
 const {warp,rig,legs}=profile.id==='human'?driveHuman(profile,fit,shape,pose,bulk):driveBeast(profile,fit,shape,pose,bulk)
 const joints={}
 for(const [key,pos] of Object.entries(profile.joints))joints[key]=warp(new Vector3(...pos)).toArray()
 return {warp,rig,joints,legs}
}
export function binding(g,toWorld,mask=null,region){
 const bind=g.attributes.position.clone(),p=g.attributes.position
 const toLocal=toWorld?.clone().invert(),v=new Vector3()
 return function apply({warp}){
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(bind,i)
   if(toWorld)v.applyMatrix4(toWorld)
   if(!mask||mask(v))warp(v,region)
   if(toWorld)v.applyMatrix4(toLocal)
   p.setXYZ(i,v.x,v.y,v.z)
  }
  p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
  return g
 }
}
