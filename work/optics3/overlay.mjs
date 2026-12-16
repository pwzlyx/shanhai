import * as T from 'three'
// Identical triangulated landmarks are shown in all three views. Only the
// twelve measured chords change with the surface. This is not an animation rig.
export function landmarks(body,id,key){
 const xyz=p=>new T.Vector3(...p.map((v,j)=>(v-body.center[j])*body.scale))
 const group=new T.Group(),pts=Object.values(body.landmarks.labels).map(l=>xyz(l.estimateM))
 const marks=new T.Points(new T.BufferGeometry().setFromPoints(pts),
  new T.PointsMaterial({size:4,sizeAttenuation:false,color:0x173c3c,depthTest:false,depthWrite:false}))
 const bones=[],lines=[]
 function chain(names){
  const joint=name=>xyz(body.landmarks.labels[name].estimateM)
  for(let i=1;i<names.length;i++)bones.push(joint(names[i-1]),joint(names[i]))
 }
 if(id==='human')chain(['sacrum','lumbar','thorax','collar','neckBase'])
 else chain(['pelvis','thorax'])
 for(const s of ['L','R']){
  const limb=names=>[names[0],...names.slice(1).map(n=>n+s)]
  if(id==='human'){
   chain(limb(['collar','blade','shoulder','elbow','wrist','carpus','fingertips']))
   chain(limb(['sacrum','hip','knee','ankle','ball','toes']))
  }else{
   chain(limb(['thorax','shoulder','elbow','wrist','forePad','foreToe']))
   chain(limb(['pelvis','hip','knee','hock','hindPad','hindToe']))
  }
 }
 for(const point of body.measurements)for(const chord of [point.width,point.dorsoventral]){
  const row=chord[key]
  if(!row)continue
  const a=xyz(point.centreM),b=a.clone()
  a[chord.axis]-=row.minusMM*body.scale/1000
  b[chord.axis]+=row.plusMM*body.scale/1000
  lines.push(a,b)
 }
 function stroke(list,color,order){
  const line=new T.LineSegments(new T.BufferGeometry().setFromPoints(list),new T.LineBasicMaterial({color,depthTest:false,depthWrite:false}))
  line.renderOrder=order
  group.add(line)
 }
 stroke(bones,0x24645c,2)
 if(lines.length)stroke(lines,0xbf5425,3)
 marks.renderOrder=4
 group.add(marks)
 return group
}
