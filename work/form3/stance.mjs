import {Vector3,MathUtils} from 'three'
// The riverbed is a displaced PlaneGeometry whose X/Z lattice remains
// rectilinear. Sample the same two triangles as WebGL, including fine relief.
export function terrainSampler(mesh){
 const g=mesh.geometry,p=g.attributes.position
 const w=g.parameters.widthSegments,h=g.parameters.heightSegments,stride=w+1
 const find=(v,hi,at)=>{
  let lo=0
  if(v<at(lo)||v>at(hi))throw RangeError('Foot outside riverbed')
  while(hi-lo>1){
   const m=(lo+hi)>>1
   if(at(m)<=v)lo=m;else hi=m
  }
  return [lo,(v-at(lo))/(at(hi)-at(lo))]
 }
 return (x,z)=>{
  const [i,u]=find(x,w,k=>p.getX(k))
  const [j,v]=find(z,h,k=>p.getZ(k*stride))
  const a=i+j*stride,b=a+stride,c=b+1,d=a+1
  return u+v<=1 ? p.getY(a)*(1-u-v)+p.getY(b)*v+p.getY(d)*u :
    p.getY(b)*(1-u)+p.getY(d)*(1-v)+p.getY(c)*(u+v-1)
 }
}

// Fit a shallow support plane around each contact, not a point on a pebble.
// Only ankle and paw offsets change. All claws and follicles use this map.
export function stance(state,frame,height){
 const supports=[]
 frame.updateMatrix()
 const world=v=>v.applyMatrix4(frame.matrix)
 const center=new Vector3(),probe=new Vector3()
 for(const prefix of ['hind','fore'])for(const side of ['L','R']){
  center.fromArray(state.joints[prefix+'Toe'+side])
  const x=center.x,z=center.z
  let sum=0,u=0,v=0
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   world(probe.set(x+a*.15,0,z+b*.166))
   const h=height(probe.x,probe.z)-probe.y
   sum+=h;u+=a*h;v+=b*h
  }
  const tilt=q=>MathUtils.clamp(q,-.21,.21)
  supports.push({x,z,y:sum/9-.009,u:tilt(u/.90),v:tilt(v/.996)})
 }
 const warp=v=>{
  state.warp(v)
  if(v.y<.84){
   const d=supports[+(v.x>0)+2*(v.z>0)]
   const plane=d.y+(v.x-d.x)*d.u+(v.z-d.z)*d.v
   // Let the compliant sole take local relief. Preserve a rigid support
   // at the wrist and cap the correction at a riverbank drop.
   if(v.y<.225){
    world(probe.set(v.x,0,v.z))
    const local=height(probe.x,probe.z)-probe.y-.009
    v.y+=MathUtils.clamp(local-plane,-.044,.044)*(1-MathUtils.smoothstep(v.y,.03,.225))
   }
   v.y+=plane*(1-MathUtils.smoothstep(v.y,.15,.84))
  }
  return v
 }
 return {warp,supports}
}
