import * as T from 'three'
const Vec = T.Vector3
const {abs, min, max, sin, cos, exp, floor, sqrt} = Math
const smooth = (a,b,x) => T.MathUtils.smoothstep(x,a,b)
const lobe = (x,w) => exp(-x*x/(w*w))

// In the portrait pose the lower legs and the two shoulder blades are fully
// skinned. Read both spaces so colour comes from the bind point and fibres
// grow out of the posed surface. Do not change the original vertex buffer.
function field(mesh){
 const {attributes:a,index} = mesh.geometry
 const bind = [], surface = [], normals = []
 const count=mesh.userData.skinIndexCount??index.count
 const tris = []
 let area = 0
 if(mesh.isSkinnedMesh)mesh.skeleton.update()
 for(let i=0;i<a.position.count;i++){
  bind.push(new Vec().fromBufferAttribute(a.position,i))
  surface.push(mesh.getVertexPosition(i,new Vec()))
  normals.push(new Vec())
 }
 const u=new Vec(),v=new Vec()
 for(let k=0;k<count;k+=3){
  const i=index.getX(k),j=index.getX(k+1),l=index.getX(k+2)
  const p=surface[i],q=surface[j],r=surface[l]
  u.subVectors(q,p).cross(v.subVectors(r,p))
  const size=u.length()*.5
  if(size<1e-9)continue
  if(mesh.isSkinnedMesh){
   normals[i].add(u)
   normals[j].add(u)
   normals[l].add(u)
  }
  area+=size
  tris.push({i,j,l,size})
 }
 for(let i=0;i<normals.length;i++){
  if(mesh.isSkinnedMesh)normals[i].normalize()
  else normals[i].fromBufferAttribute(a.normal,i)
 }
 return {bind,surface,normals,tris,area,a}
}

// One short tapered strip per fibre. The base, midshaft and tip live in the
// same local frame. A camera never rotates the shafts toward the viewer.
function template(count){
 const g = new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([
  -1,0,0,  1,0,0,  -.74,.45,0, .74,.45,0,  0,1,0
 ],3))
 g.setIndex([0,1,2,2,1,3,2,3,4])
 const fields={root:4,spine:4,normal:3,sourcePoint:4,sourcePigment:4,uv:2,grouping:4}
 for(const [k,size] of Object.entries(fields))
  g.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array(count*size),size))
 return g
}

function tailAxes(a){
 const out=[]
 for(let i=0;i<=44;i++){
  out.push(new Vec().fromBufferAttribute(a.position,i*17).add(new Vec().fromBufferAttribute(a.position,i*17+8)).multiplyScalar(.5))
 }
 return out.map((_,i)=>out[min(44,i+1)].clone().sub(out[max(0,i-1)]).normalize())
}

function seed(seed){
 return () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Irregularly spaced guides collect neighbouring shafts into wet locks.
// A shaft keeps its root and can only lean toward its own tangent plane.
function guide(x,y,z,scale,cross){
 const X=x/scale,Y=y/scale,Z=z/scale
 let distance=8,along=0,pressure=0
 const x0=floor(X),y0=floor(Y),z0=floor(Z)
 for(let i=x0;i<=x0+1;i++)for(let j=y0;j<=y0+1;j++)for(let k=z0;k<=z0+1;k++){
  let hash=Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791)
  hash=Math.imul(hash^(hash>>>16),0x7feb352d)
  hash=Math.imul(hash^(hash>>>15),0x846ca68b)
  hash^=hash>>>16
  const a=i-X+((hash&255)/255-.5)*.52
  const b=j-Y+(((hash>>>8)&255)/255-.5)*.52
  const c=k-Z+(((hash>>>16)&255)/255-.5)*.52
  const d=a*a+b*b+c*c
  if(d<distance){
   distance=d
   along=a*cross.x+b*cross.y+c*cross.z
   pressure=(hash>>>24)/255
  }
 }
 return {towards:along*scale,pressure}
}

function coat(mesh,material,rng){
 const {bind,surface,normals,tris,area,a}=field(mesh)
 const part=a.coatPart.getX(0),face=part===0&&mesh.material.name==='mane'
 const body=!!a.coatBindPosition||mesh.isSkinnedMesh||mesh.userData.posed,tail=part>=8,brush=part===7,chin=part===1
 const axes=tail&&tailAxes(a)
 const density = face ? 21400 : body ? 9950 : tail ? 7890 : brush ? 16400 : chin ? 10400 : 4820
 const geo=template(Math.ceil(area*density)+1)
 const attrs=geo.attributes
 const mutable=!!a.coatBindPosition
 if(mutable){
  const size=attrs.root.count*3
  geo.userData.binding={triangles:new Uint32Array(size),barycentric:new Float64Array(size),
   tangent:new Float32Array(size),vertices:a.position.count}
  geo.setAttribute('sourceNormal',new T.InstancedBufferAttribute(new Float32Array(size),3))
  for(const field of [attrs.root,attrs.spine,attrs.normal])field.setUsage(T.DynamicDrawUsage)
 }
 const ab=new Vec(),ac=new Vec(),v1=new Vec(),v2=new Vec()
 const pos=new Vec(),n=new Vec(),b=new Vec(),flow=new Vec(),cross=new Vec()
 let sum=rng(),num=0
 for(const {i,j,l,size} of tris){
  if(mutable){
   ab.subVectors(surface[j],surface[i])
   ac.subVectors(surface[l],surface[i])
  }
  sum+=density*size
  const count=floor(sum)
  sum-=count
  for(let h=0;h<count;h++){
   const q=sqrt(rng()),r=q*rng(),s=q-r,t=1-q
   const mix=(vec,list)=>vec.copy(list[i]).multiplyScalar(t).addScaledVector(list[j],s).addScaledVector(list[l],r)
   mix(pos,surface)
   mix(n,normals).normalize()
   if(n.lengthSq()<.9)continue
   mix(b,bind)
   const {x,y,z}=b,u=abs(x),sg=x<0?-1:1
   const patch=a.coatRegion?.getX(i)||0
   const uu=t*a.uv.getX(i)+s*a.uv.getX(j)+r*a.uv.getX(l)
   const vv=t*a.uv.getY(i)+s*a.uv.getY(j)+r*a.uv.getY(l)
   const c0=t*a.color.getX(i)+s*a.color.getX(j)+r*a.color.getX(l)
   const c1=t*a.color.getY(i)+s*a.color.getY(j)+r*a.color.getY(l)
   const c2=t*a.color.getZ(i)+s*a.color.getZ(j)+r*a.color.getZ(l)
   let len,width,lift,clump=.47
   if(face){
    if(patch===4){
     clump=.62
     // The inner bowl stays dark, with a pale ruff growing from the helix.
     const shell=smooth(.016,.237,c0)
     if(n.z>0&&rng()>.13+.86*shell)continue
     flow.set(sg*(.6-u),.35-y,.13)
     len=.044+.079*shell
     width=.00115
     lift=.32
    }else{
     // No fur inside the tear duct, eyelids or nostril recess.
     const d=y-.148-.26*(u-.319)
     if(z>.41 && ((u-.319)**2/.0207+d*d/.0061)<1.04)continue
     if(z>.861 && u<.17 && y<-.065 && y>-.24)continue
     const nose=smooth(.37,.78,z)*(1-smooth(.18,.395,u))
     const eyebrow=smooth(.11,.25,y)*smooth(.16,.46,z)
     const cheek=smooth(.26,.57,u)*(1-smooth(-.03,.25,y))
     const orbit=lobe(u-.31,.185)*lobe(d,.119)*smooth(.34,.61,z)
     const bridge=smooth(.39,.76,z)*(1-smooth(.03,.183,u))*smooth(-.16,-.02,y)
     flow.set(sg*((1-bridge)*.64+.28*cheek),-.43+1.08*eyebrow+bridge+.25*orbit,-.8+.69*bridge)
     const mane=smooth(.411,.597,u)*(1-smooth(.129,.346,y))
     const coronet=smooth(.428,.616,y)*(1-smooth(.18,.395,u))*smooth(-.245,.052,z)
     clump=.22+.68*mane+.55*coronet
     flow.y-=.32*mane
     flow.y+=.79*coronet
     len=(.051+.056*cheek+.069*mane+.098*coronet-.033*nose)*(1-.51*orbit)
     width=.0014-.00042*nose
     lift=.155+.09*cheek+.159*mane+.186*coronet
    }
   }else if(body){
    if(y<-1.80||y<-1.56&&n.y<-.45)continue
    const leg=smooth(.08,.66,-y)*smooth(.218,.43,u)
    const hackle=smooth(.32,.91,z)*smooth(.43,.89,y)*(1-smooth(1.41,2.17,z))
    const belly=smooth(-.04,.52,-y)*(1-leg)
    const bib=smooth(.71,1.52,z)*(1-smooth(.29,.69,u))*(1-smooth(-.27,.15,y))
    const scapula=lobe(z-.746+.63*(y-.326),.32)*lobe(y-.228,.591)
    const thigh=lobe(z+1.306+.434*y,.386)*lobe(y+.166,.627)
    const pastern=smooth(1.20,1.555,-y)
    flow.set(x*(.164+.24*bib),-.527-.83*leg+hackle*.697-.43*belly-.39*scapula-.286*thigh,
      -1+.89*leg+.44*belly+.52*scapula+.44*thigh+.701*pastern)
    clump=(.639-.32*leg+.373*hackle+.235*belly)*(1-.48*pastern)
    len=(.061-.029*leg+.084*hackle+.062*belly+.047*bib)*(1-pastern)+.018*pastern
    width=.00205-.00041*leg-.000301*pastern
    lift=(.149+.23*hackle+.187*belly)*(1-.43*pastern)
   }else if(tail){
    flow.copy(axes[Math.round(vv*44)])
    clump=.714
    len=.089
    width=.00204
    lift=.224
   }else if(brush){
    clump=.949
    flow.set(x*.43,-.18-y*.42-.73*smooth(.21,.569,z),1)
    len=.235+.084*smooth(.29,.58,z)
    width=.00155
    lift=.172
   }else if(chin){
    flow.set(.61*sg,-.83,-.95)
    len=.136-.091*smooth(.47,.91,z)
    width=.0013
    lift=.28
   }else{
    if(n.y<-.29||pos.y<((part===3?-.22:0)+.021))continue
    flow.set(.12*sg,-.92,part<4?.69:-.25)
    len=part<4?.021:.042
    width=.0013
    lift=.187
   }

   // Directions are correlated by proximity. Neighbouring guard hairs split
   // from their lock near the tip, while independent wisps stand proud.
   const wave = sin(x*28+y*21-z*13+1.6*sin(z*15+y*17))*.46+
     sin(y*29-z*36+x*11)*.35+sin(z*39+y*17)*.19
   const grain = sin(x*47+z*23+sin(y*19))+sin(z*59-y*42+1.3*cos(26*x))
   flow.addScaledVector(n,-n.dot(flow))
   if(flow.lengthSq()<.001)continue
   flow.normalize()
   cross.crossVectors(n,flow)
   const split=rng()<.016
   const {towards,pressure}=guide(x,y,z,.029+.063*clump,cross)
   const damp=pressure*clump
   flow.addScaledVector(cross,.103*wave+.014*grain+(rng()-.5)*(split?.418:.073)).normalize()
   len*=.741+.29*rng()+.091*wave+.026*grain+.292*damp
   if(split)len*=1.18
   width*=.786+.311*rng()
   lift*=.524+.493*rng()+.119*wave+.337*damp
   if(split)lift+=.094
   const yaw=(rng()-.5)*1.42+.29*wave
   const tone=.925+.153*rng()+.067*wave+.019*grain+(split?.071:0)-.116*damp
   const lean=max(-.216,min(.216,.602*towards*(.38+.556*clump)/len))
   if(mutable){
    // Express the combed direction in the smooth tangent plane projected
    // from the triangle edges. This carries twist about the surface normal,
    // which a shortest rotation between old and new normals would lose.
    const {triangles,barycentric,tangent}=geo.userData.binding
    v1.crossVectors(ac,n);v2.crossVectors(n,ab)
    const den=ab.dot(v1)
    if(abs(den)<1e-14)continue
    const k=3*num
    triangles[k]=i;triangles[k+1]=j;triangles[k+2]=l
    barycentric[k]=t;barycentric[k+1]=s;barycentric[k+2]=r
    tangent[k]=flow.dot(v1)/den;tangent[k+1]=flow.dot(v2)/den;tangent[k+2]=len
    attrs.sourceNormal.setXYZ(num,n.x,n.y,n.z)
   }
   attrs.root.setXYZW(num,pos.x,pos.y,pos.z,width)
   attrs.normal.setXYZ(num,n.x,n.y,n.z)
   attrs.spine.setXYZW(num,len*flow.x,len*flow.y,len*flow.z,len*lift)
   attrs.sourcePoint.setXYZW(num,x,y,z,patch)
   attrs.sourcePigment.setXYZW(num,c0,c1,c2,part)
   attrs.uv.setXY(num,uu,vv)
   attrs.grouping.setXYZW(num,tone,lean+(rng()-.5)*.034+wave*.03,yaw,split?1:max(.0,min(1.,(.0022-width)*733.)))
   num++
  }
 }
 geo.instanceCount=num
 geo.boundingBox=new T.Box3().setFromPoints(surface).expandByScalar(.65)
 geo.boundingSphere=geo.boundingBox.getBoundingSphere(new T.Sphere())
 const hairs=new T.Mesh(geo,material)
 hairs.name='狰 · '+(face?'耳廓与面绒':body?'护毛与腹绒':tail?'尾背':brush?'霜色尾缨':chin?'颌下长绒':'腕与掌缘')
 hairs.receiveShadow=true
 hairs.userData.fibres=num
 return hairs
}

export function groom(root,makeMaterial){
 const mats=new Map(),start=seed(275137),base=[]
 root.traverseVisible(mesh=>{
  if(!mesh.isMesh||!['pelt','mane','tail'].includes(mesh.material.name))return
  if(mesh.userData.groom){mesh.visible=false;return}
  if(mesh.userData.skinIndexCount)mesh.geometry.setDrawRange(0,mesh.userData.skinIndexCount)
  base.push(mesh)
 })
 for(const mesh of base){
  if(!mats.has(mesh.material))mats.set(mesh.material,makeMaterial(mesh.material))
  mesh.add(coat(mesh,mats.get(mesh.material),start))
 }
}

// Source and fibres share the same local frame. Only the render geometry
// changes: the pigment, UVs and undeformed tangent coordinates never do.
export function updateFibres(mesh){
 const {position:p,normal:n}=mesh.geometry.attributes
 const out={fibres:0,groups:0,degenerate:0}
 const normal=new Vec(),flow=new Vec(),ab=new Vec(),ac=new Vec(),a=new Vec()
 for(const child of mesh.children){
  if(!child.userData.fibres)continue
  const geo=child.geometry,binding=geo?.userData.binding
  if(!binding)continue
  const {triangles,barycentric,tangent,vertices}=binding
  if(p.count!==vertices||n.count!==vertices)throw Error('Coat requires the original vertex numbering')
  const attrs=geo.attributes
  for(let i=0,k=0;i<geo.instanceCount;i++,k+=3){
   const x=triangles[k],y=triangles[k+1],z=triangles[k+2]
   const u=barycentric[k],v=barycentric[k+1],w=barycentric[k+2]
   a.fromBufferAttribute(p,x)
   ab.fromBufferAttribute(p,y)
   ac.fromBufferAttribute(p,z)
   attrs.root.setXYZ(i,u*a.x+v*ab.x+w*ac.x,u*a.y+v*ab.y+w*ac.y,u*a.z+v*ab.z+w*ac.z)
   ab.sub(a)
   ac.sub(a)
   normal.set(u*n.getX(x)+v*n.getX(y)+w*n.getX(z),
              u*n.getY(x)+v*n.getY(y)+w*n.getY(z),
              u*n.getZ(x)+v*n.getZ(y)+w*n.getZ(z))
   if(normal.lengthSq()<1e-16){out.degenerate++;continue}
   normal.normalize()
   flow.copy(ab).multiplyScalar(tangent[k]).addScaledVector(ac,tangent[k+1])
   flow.addScaledVector(normal,-normal.dot(flow))
   if(flow.lengthSq()<1e-16){out.degenerate++;continue}
   flow.multiplyScalar(tangent[k+2]/flow.length())
   attrs.spine.setXYZ(i,flow.x,flow.y,flow.z)
   attrs.normal.setXYZ(i,normal.x,normal.y,normal.z)
  }
  for(const field of [attrs.root,attrs.spine,attrs.normal])field.needsUpdate=true
  geo.boundingBox.setFromBufferAttribute(p).expandByScalar(.65)
  geo.boundingBox.getBoundingSphere(geo.boundingSphere)
  out.groups++;out.fibres+=geo.instanceCount
 }
 return out
}
