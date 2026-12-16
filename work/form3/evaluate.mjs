// node work/form3/evaluate.mjs [--check]
// All geometric measurements use the exposed base surface in world metres.
// The rig and the landmarks advected with the surface are deliberately distinct.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {generate} from '../form2/core/envelope.mjs'
import {humanProfile} from '../form2/profiles/human.mjs'
import {restModel} from '../form2/profiles/beast.mjs'
import {zhengProfile} from '../form2/profiles/zheng.mjs'
import {musculature} from '../form2/zheng/anatomy.mjs'
import {Vector3} from 'three'
import {drive,binding,calibrate,designLength} from './drive.mjs'
import {audit,intersections} from './qa.mjs'
import {slice,tape} from './section.mjs'
import {humanReference} from './reference/human.mjs'
import {leopardLimbTargets,leopardTargets} from './reference/quadruped.mjs'

const check=process.argv.includes('--check')
const file=new URL('metrics.json',import.meta.url)
const protocol={
  original:[0,0,0],fit:[1,0,0],half:[1,.5,0],full:[1,1,0],
  slimRest:[1,0,-.04],slim:[1,1,-.04],broadRest:[1,0,.04],broad:[1,1,.04]
}
const human=humanReference.m,limbTarget=leopardLimbTargets(1)
const targets={
  human:{chest:{depth:human.chestdepth,girth:human.chestcircumference},
    waist:{width:human.waistbreadth,depth:human.waistdepth,girth:human.waistcircumference}},
  zheng:{designLength,chest:{girth:leopardTargets(designLength).chestM},waist:{},
    elbowRatio:limbTarget.forearmM/limbTarget.humerusM,kneeRatio:limbTarget.tibiaM/limbTarget.femurM}
}

function sections(g,h,d){
  // Use the original loin station transported with the material, rather than
  // sampling a different part of the back as the shoulder-hip span increases.
  const levels=h?{chest:human.chestheight,waist:human.waistheightomphalion}:
    {chest:0,waist:d.warp(new Vector3(0,2,-.67)).z}
  const result={}
  for(const [name,level] of Object.entries(levels)){
    const loop=slice(g,h?1:2,level,0,h?0:2)
    const {width,depth,loops,girth}=tape(loop)
    const actual={width,depth,girth},delta={}
    for(const [k,ref] of Object.entries(targets[h?'human':'zheng'][name]))delta[k]=actual[k]-ref
    result[name]={axis:h?'y':'z',level,loops,...actual,surfaceGirth:loop.girth,delta}
  }
  return result
}

// Use the pose-specific joint line to find each individual closed section.
// Positive projected clearances are conservative lower bounds in this plane.
// The test does not imply the same clearance at other heights.
function separation(g,h,d){
  const j=d.joints
  // Follow the axial station as the pelvis descends. A fixed world plane
  // can move above the axilla in a crouch, which has one loop by design.
  const station=y=>d.warp(new Vector3(0,y,0)).y
  const results={}
  for(const y of h?[station(human.chestheight),station(human.waistheightomphalion),station(.49)]:[.725]){
    const arm=y>.7,upper=h&&y>1.2
    const rings={}
    if(h&&arm)rings.torso=slice(g,1,y,0,0)
    const chains=h?(arm?[['elbow',upper?'shoulder':'wrist']]:[['knee','ankle']]):
      [['elbow','wrist'],['knee','hock']]
    for(const [a,b] of chains)for(const s of ['L','R']){
      const [x1,y1,z1]=j[a+s],[x2,y2,z2]=j[b+s],t=(y-y1)/(y2-y1)
      rings[a+s]=slice(g,1,y,x1+(x2-x1)*t,z1+(z2-z1)*t)
    }
    const {torso,elbowL:l,elbowR:r,kneeL:k,kneeR:b}=rings
    const gaps=h?(arm?{left:torso.left-l.right,right:r.left-torso.right}:{legs:b.left-k.right}):
      {front:r.left-l.right,hind:b.left-k.right,between:Math.min(l.low,r.low)-Math.max(k.high,b.high)}
    const loops=Object.values(rings)[0].loops
    const widths=Object.fromEntries(Object.entries(rings).map(([key,ring])=>[key,ring.width]))
    const separated=loops===Object.keys(rings).length&&Math.min(...Object.values(gaps))>0
    results[y]={loops,gaps,widths,separated}
  }
  return results
}

function proportions(j,h){
  const result={}
  for(const s of ['L','R']){
    const yz=(a,b)=>Math.hypot(j[a+s][1]-j[b+s][1],j[a+s][2]-j[b+s][2])
    result[s]={shoulderHip:yz('shoulder','hip'),
      elbowRatio:yz('elbow','wrist')/yz('shoulder','elbow'),
      kneeRatio:yz('knee',h?'ankle':'hock')/yz('hip','knee')}
  }
  return result
}
function muscles(d,neutral,h){
  const ids=h?['biceps','triceps','quadriceps','hamstrings']:['triceps','brachialis','quadriceps','hamstring']
  const result={}
  const span=m=>Math.hypot(...m.a.map((x,i)=>x-m.b[i]))
  for(const id of ids)for(const side of ['L','R']){
    const key=id+side
    const m=d.rig.muscles.find(m=>m.id===key),ref=neutral.rig.muscles.find(m=>m.id===key)
    result[key]={length:span(m),lengthPct:100*(span(m)/span(ref)-1),widthPct:100*(m.width/ref.width-1)}
  }
  return result
}

function evaluate(p,g){
  const h=p.id==='human',fit=calibrate(p,g),apply=binding(g),original=g.clone()
  const cases={},rest=new Map()
  for(const [name,[shape,pose,bulk]] of Object.entries(protocol)){
    const options={shape,pose,bulk},d=drive(p,fit,options)
    apply(d)
    const source=audit(original,g)
    const build=shape+'/'+bulk
    if(!pose)rest.set(build,{name,geometry:g.clone(),d})
    const neutral=rest.get(build)
    const qa=audit(neutral.geometry,g),hits=intersections(g)
    const fromSource={sameIndex:source.sameIndex,sameUV:source.sameUV,
      volumeChangePct:source.volumeChangePct,areaRatio:source.areaRatio,flippedFaces:source.flippedFaces}
    const entry=cases[name]={...options,neutral:neutral.name,audit:qa,fromSource,intersections:hits,
      sections:sections(g,h,d),limbs:{solver:proportions(d.rig.joints,h),surface:proportions(d.joints,h)},
      muscles:muscles(d,neutral.d,h),separation:separation(g,h,d)}
    const bad=Object.entries(entry.separation).filter(([,v])=>!v.separated).map(([y])=>y)
    console.log(p.id,name,'volume %',qa.volumeChangePct.toFixed(4),'normal reversals',qa.posed.reversedNormals,
      'flips',qa.flippedFaces,'pairs',hits.pairs,'section warnings',bad)
  }
  return {reference:targets[p.id],fit,source:audit(original,original).posed,cases}
}

const p=humanProfile()
const report={
  units:{length:'m',volume:'m³',change:'%',ratios:'unitless'},
  method:{
    audit:'Same shape and bulk at pose 0. Signed volume. flippedFaces counts turns beyond 90 degrees from neutral.',
    fromSource:'Relative to the original unwarped geometry, including changes in build.',
    sections:'Torso loop only. Width along X, depth along Z for humans or Y for Zheng. Girth by convex hull. Delta = actual minus reference.',
    reference:'Only neutral poses comparable. Human external chest width is not compressed rib width. No measured leopard waist or chest depth.',
    limbs:'YZ distances, distal / proximal. Solver = forward kinematics. Surface = profile joints transported through the complete field.',
    muscles:'Selected cross-joint solver bands. Length and width changes relative to same build at rest. Not measured flesh deformation.',
    separation:'Y stations through the transported human axis or fixed lower beast leg. Gaps between projected closed loop bounds. Only local to the sampled plane.'
  },
  human:evaluate(p,generate(p).geometry)
}
const {root}=restModel(),profile=zhengProfile(root),mesh=musculature(root)
report.zheng=evaluate(profile,mesh.geometry.clone().applyMatrix4(mesh.matrixWorld))

const output=JSON.stringify(report,(key,v)=>{
  if(typeof v!=='number')return v
  assert.ok(Number.isFinite(v),'Non-finite statistic '+key)
  return +v.toFixed(7)
},2)+'\n'
for(const id of ['human','zheng'])for(const [name,entry] of Object.entries(report[id].cases)){
  const {audit:a,fromSource:b,intersections:h,separation:s}=entry
  const where=id+' '+name
  assert.ok(a.sameIndex&&a.sameUV&&b.sameIndex&&b.sameUV,where+' topology / UV')
  assert.ok(a.posed.volume>0&&a.areaRatio.min>0,where+' collapsed surface')
  assert.equal(a.flippedFaces,0,where+' turn beyond 90 degrees in supported range')
  assert.equal(b.flippedFaces,0,where+' turn beyond 90 degrees from source')
  for(const k of ['nonFinite','zeroNormals','reversedNormals','degenerateFaces'])assert.equal(a.posed[k],0,where+' '+k)
  assert.equal(h.pairs,0,where+' self-intersection')
  assert.ok(Object.values(s).every(v=>v.separated),where+' limb section')
  if(entry.pose>0){
    assert.ok(Math.abs(a.volumeChangePct)<2,where+' volume exceeds 2% regression budget')
    assert.ok(a.areaRatio.max>a.areaRatio.min,where+' no local change under pose')
    assert.ok(Object.values(entry.muscles).some(m=>Math.abs(m.lengthPct)>1e-5),where+' inert rig')
  }
}
if(check){
  const baseline=readFileSync(file,'utf8')
  assert.ok(baseline===output,'metrics.json differs. Review the current algorithm before refreshing the measurements.')
}else writeFileSync(file,output)
console.log(check?'Verified metrics.json':'Saved metrics.json')
