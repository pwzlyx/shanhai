import {Euler,Quaternion,Vector3} from 'three'
const vector=xyz=>new Vector3(...xyz)
function check(ok,reason){if(!ok)throw new RangeError(reason)}
const xyz=p=>Array.isArray(p)&&p.length===3&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Number.isFinite(p[2])
const name=n=>typeof n==='string'&&n.length>0&&!(n in Object.prototype)
const positive=v=>Number.isFinite(v)&&v>0

// Translate authored girth sections by interpolated displacements along
// the axial chain. Rows stay parallel, so this handles proportions and
// shallow sagittal flexion. A folding spine needs an oriented sweep.
function axial(profile,posed){
 const {axisJoints:keys,joints,sections}=profile
 if(keys===undefined)return {}
 const y=profile.axis==='y',s=y?1:2,r=y?2:1
 check(Array.isArray(keys)&&keys.length>=2&&keys.every((k,i)=>name(k)&&Object.hasOwn(joints,k)
   &&(!i||joints[keys[i-1]][s]<joints[k][s])),'invalid axial chain')
 const offsets=[]
 const rows=sections.map(([a,hi,lo,width])=>{
  let i=1
  while(i<keys.length-1&&joints[keys[i]][s]<a)i++
  const u=keys[i-1],v=keys[i]
  const t=Math.max(0,Math.min(1,(a-joints[u][s])/(joints[v][s]-joints[u][s])))
  const delta=k=>(1-t)*(posed[u][k]-joints[u][k])+t*(posed[v][k]-joints[v][k])
  offsets.push(delta(0))
  return [a+delta(s),hi+delta(r),lo+delta(r),width]
 })
 return {sections:rows,offsets}
}

// Parent-first forward kinematics. Joint and muscle coordinates in a profile
// are immutable bind-space measurements in metres. No engine-specific bone
// names, meshes, skin weights or renderer state are needed by the solver.
export function solve(profile,options={}){
 const {joints:bind,bones,muscles}=profile
 const {mass=1,length={},rotations={}}=options
 check(positive(mass),'mass must be positive')
 check(bind&&Array.isArray(bones)&&bones.length&&Array.isArray(muscles),'invalid anatomical profile')
 const valid=new Set(),children=new Map(),parent=new Map()
 for(const [key,pos] of Object.entries(bind))check(name(key)&&xyz(pos),'invalid joint '+key)
 for(const b of bones){
  const {id,from,to}=b
  check(name(id)&&!valid.has(id),'duplicate or invalid bone '+id)
  check(Object.hasOwn(bind,from)&&Object.hasOwn(bind,to)&&!parent.has(to),'invalid bone endpoints '+id)
  check(vector(bind[from]).distanceTo(vector(bind[to]))>1e-7,'zero length bone '+id)
  valid.add(id);parent.set(to,from)
  if(!children.has(from))children.set(from,[])
  children.get(from).push(b)
 }
 for(const id of Object.keys(length))check(valid.has(id)&&positive(length[id]),'invalid length '+id)
 for(const id of Object.keys(rotations))check(valid.has(id)&&xyz(rotations[id]),'invalid rotation '+id)
 const roots=Object.keys(bind).filter(k=>!parent.has(k))
 check(roots.length===1,'skeleton must have one root')
 const transforms=new Map(),joints={[roots[0]]:[...bind[roots[0]]]}
 const queue=[[roots[0],new Quaternion()]]
 for(const [from,parentRotation] of queue){
  for(const {id,to} of children.get(from)||[]){
   const q=parentRotation.clone()
   if(rotations[id])q.multiply(new Quaternion().setFromEuler(new Euler(...rotations[id])))
   const stretch=length[id]??1
   const origin=vector(bind[from]),offset=vector(joints[from])
   const basis=vector(bind[to]).sub(origin).normalize()
   // Extend only the axial component. A longer humerus must not give
   // a proportionately larger transverse offset to every tendon.
   const carry=pos=>{
    const delta=vector(pos).sub(origin)
    delta.addScaledVector(basis,(stretch-1)*delta.dot(basis))
    return delta.applyQuaternion(q).add(offset).toArray()
   }
   transforms.set(id,carry)
   joints[to]=carry(bind[to]);queue.push([to,q])
  }
 }
 check(transforms.size===bones.length,'cyclic or disconnected skeleton')
 const seen=new Set()
 const bands=muscles.map(m=>{
  const {id,from,to,width,depth,blend,taper=0}=m
  check(name(id)&&!seen.has(id)&&valid.has(from)&&valid.has(to),'invalid muscle binding '+id)
  seen.add(id)
  check(xyz(m.a)&&xyz(m.b)&&positive(width)&&positive(depth)&&positive(blend)
   &&Number.isFinite(taper)&&Math.abs(taper)<1,'invalid muscle dimensions '+id)
  const a=transforms.get(from)(m.a),b=transforms.get(to)(m.b)
  const neutral=vector(m.a).distanceTo(vector(m.b)),span=vector(a).distanceTo(vector(b))
  check(neutral>1e-6&&span>1e-6,'collapsed muscle '+id)
  // Volume of an ellipsoidal belly is proportional to span*width*depth.
  // Contraction changes transverse radii, not the length of the parent bone.
  const gain=mass*Math.sqrt(neutral/span)
  return {...m,taper,a,b,width:width*gain,depth:depth*gain,strain:span/neutral-1}
 })
 return {...profile,...axial(profile,joints),joints,bones:bones.map(b=>({...b})),muscles:bands}
}
