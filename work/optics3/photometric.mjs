// An idealised, calibrated orthographic capture. All lamps have unit
// strength, point from the surface toward the source and share the same
// linear response. There are attached shadows (clamped cosine), no cast
// shadows, specular reflection, interreflection or ambient term.
function dimensions({size,span,eye,right,up}){
 if(!Number.isInteger(size)||size<1||!Number.isFinite(span)||span<=0)throw RangeError('invalid camera')
 for(const a of [eye,right,up])if(a?.length!==3||!a.every(Number.isFinite))throw RangeError('invalid camera axis')
 return size*size
}

export function capture(view,seed=1){
 const n=dimensions(view)
 const {size,span,eye,right,up,depth,normal}=view
 if(depth?.length!==n||normal?.length!==3*n)throw RangeError('expected a depth and normal observation')
 const mask=new Uint8Array(n),lights=[],images=[]
 for(let j=0;j<8;j++){
  const a=(11.25+45*j)*Math.PI/180,b=(j%2?68:41)*Math.PI/180
  const x=Math.cos(a)*Math.sin(b),y=Math.sin(a)*Math.sin(b),z=Math.cos(b)
  lights.push([0,1,2].map(k=>x*right[k]+y*up[k]+z*eye[k]))
  images.push(new Uint8Array(n))
 }
 let state=seed>>>0
 const uniform=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 for(let i=0;i<n;i++){
  const d=depth[i]
  if(!Number.isFinite(d))continue
  mask[i]=1
  const u=((i%size+.5)/size-.5)*span,v=(.5-(Math.floor(i/size)+.5)/size)*span
  const x=right[0]*u+up[0]*v+eye[0]*d,y=right[1]*u+up[1]*v+eye[1]*d,z=right[2]*u+up[2]*v+eye[2]*d
  // Fixed diffuse reflectance in object space, unchanged between lamps
  // and views. This function is unknown to the estimator.
  const albedo=.71+.105*Math.sin(29*x+17*y-31*z)+.065*Math.cos(67*x-41*z)+.025*Math.sin(97*y+38*z)
  const a=normal[3*i],b=normal[3*i+1],c=normal[3*i+2]
  for(let j=0;j<lights.length;j++){
   const l=lights[j],signal=255*albedo*Math.max(0,a*l[0]+b*l[1]+c*l[2])
   const noise=2*(uniform()+uniform()-1)
   images[j][i]=Math.max(0,Math.min(255,Math.round(signal+noise)))
  }
 }
 return {size,span,eye:[...eye],right:[...right],up:[...up],mask,lights,images}
}

// Precompute (Lᵀ L)⁻¹ for every nondegenerate subset of the 6–8 lamps.
// The inverse trace scales with the variance of the fitted vector.
function inverse(lights,bits){
 let a=0,b=0,c=0,d=0,e=0,f=0,count=0
 for(let j=0;j<lights.length;j++)if(bits&(1<<j)){
  const [x,y,z]=lights[j]
  a+=x*x;b+=x*y;c+=x*z;d+=y*y;e+=y*z;f+=z*z;count++
 }
 if(count<3)return null
 const A=d*f-e*e,B=c*e-b*f,C=b*e-c*d,D=a*f-c*c,E=b*c-a*e,F=a*d-b*b
 const det=a*A+b*B+c*C
 if(det<1e-7)return null
 return {A:A/det,B:B/det,C:C/det,D:D/det,E:E/det,F:F/det,count,trace:(A+D+F)/det}
}

export function estimate(packet){
 const n=dimensions(packet),{images,lights,mask}=packet,m=lights.length
 if(m<6||m>8||images.length!==m||!(mask instanceof Uint8Array)||mask.length!==n||
    images.some(p=>!(p instanceof Uint8Array)||p.length!==n)||
    lights.some(l=>l.length!==3||!l.every(Number.isFinite)))throw RangeError('invalid lamp stack')
 const normal=new Float32Array(3*n),confidence=new Float32Array(n)
 const table=Array.from({length:1<<m},(_,bits)=>inverse(lights,bits))
 const y=new Float64Array(m)
 for(let i=0;i<n;i++){
  if(!mask[i])continue
  let active=0
  for(let j=0;j<m;j++){
   y[j]=images[j][i]
   // Samples near the black or saturation limit do not provide an
   // equality constraint, but still inform the robust consistency check.
   if(y[j]>4&&y[j]<251)active|=1<<j
  }
  if(!table[active])continue
  let minLoss=Infinity,bestX=0,bestY=0,bestZ=0,quality=0
  // For clean pixels the full lit set solves the problem in one pass.
  // On gross residuals, test smaller subsets deterministically. Score
  // every candidate on ALL lamps with a truncated squared loss.
  for(let bits=active;bits;bits=(bits-1)&active){
   const inv=table[bits]
   if(!inv)continue
   let p=0,q=0,r=0
   for(let j=0;j<m;j++)if(bits&(1<<j)){
    const l=lights[j]
    p+=l[0]*y[j];q+=l[1]*y[j];r+=l[2]*y[j]
   }
   const x=inv.A*p+inv.B*q+inv.C*r
   const v=inv.B*p+inv.D*q+inv.E*r
   const z=inv.C*p+inv.E*q+inv.F*r
   const gain=Math.sqrt(x*x+v*v+z*z)
   if(gain<8||gain>265)continue
   let loss=0,bad=0,supported=0
   for(let j=0;j<m;j++){
    const l=lights[j],err=Math.max(0,x*l[0]+v*l[1]+z*l[2])-y[j]
    if(Math.abs(err)>5){bad++;loss+=25}
    else{
     loss+=err*err
     if(active&(1<<j))supported|=1<<j
    }
   }
   const inliers=table[supported]
   if(!inliers||loss>=minLoss)continue
   bestX=x/gain;bestY=v/gain;bestZ=z/gain;minLoss=loss
   // Confidence is a reliability weight, not a calibrated probability.
   // Discount weak signal, poor angular coverage and inconsistent lamps.
   quality=Math.min(1,gain/64)*Math.min(1,Math.sqrt(3/inliers.trace))*
    Math.min(1,(inliers.count-1)/4)*(1-bad/m)/(1+loss/(16*m))
   if(bits===active&&!bad)break
  }
  normal[3*i]=bestX;normal[3*i+1]=bestY;normal[3*i+2]=bestZ
  confidence[i]=quality
 }
 return {normal,confidence}
}
