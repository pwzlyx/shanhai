// Camera centres are at infinity; each basis is orthonormal. Verify a proposed
// inward displacement against *other* first-return estimates, never test views.
// A missing return is stored in front of the volume (0.40 m), not at z=0.
const dot=(u,x,y,z)=>u[0]*x+u[1]*y+u[2]*z
export function confirm(views,guides){
 return views.map((v,k)=>{
  const {size:n,right:R,up:U,eye:E,depth:d}=v
  const pitch=v.span/n,mid=(n-1)/2
  const fixed=d.slice()
  for(let i=0;i<d.length;i++){
   const z=d[i],delta=guides[k].depth[i]-z
   if(!Number.isFinite(z)||z>.30||delta<1.5*pitch)continue
   const u=(i%n-mid)*pitch,w=(mid-Math.floor(i/n))*pitch
   const x=R[0]*u+U[0]*w+E[0]*z,y=R[1]*u+U[1]*w+E[1]*z,t=R[2]*u+U[2]*w+E[2]*z
   // A large cut through the visual hull requires two corroborating views.
   let needed=delta>8*pitch?2:1
   for(let j=0;j<views.length&&needed;j++){
    if(j===k)continue
    const m=views[j]
    const a=Math.round(mid+dot(m.right,x,y,t)/pitch)
    const b=Math.round(mid-dot(m.up,x,y,t)/pitch)
    if(a<0||a>=n||b<0||b>=n)continue
    const q=m.depth[b*n+a]
    if(q<.30&&Math.abs(dot(m.eye,x,y,t)-q)<2*pitch)needed--
   }
   if(needed)fixed[i]=.40
  }
  return {...v,depth:fixed}
 })
}
