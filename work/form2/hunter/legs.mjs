import {V,add,grid,geometry,smooth,lerp,TAU,PI,sin,cos,abs,exp} from '../../form1/hunter/shape.mjs'

// The last, the gaiter and the binding use the same section coordinates. All
// tailoring dimensions here are millimetres. Only positions in the mesh are m.
const bell=(x,w)=>exp(-x*x/(w*w))
const ridge=(x,w)=>bell(x,w)-.65*bell(x+w*1.07,w*.61)
const curve=(a,b,c,d,u)=>b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
function section(rows,h){
 let i=0
 while(i+2<rows.length&&h>rows[i+1][0])i++
 const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(i+2,rows.length-1)]
 const t=(h-b[0])/(c[0]-b[0])
 // Nonuniform spacing. Scale each tangent to the current interval.
 return b.slice(1).map((n,k)=>{
  const j=k+1,l=(c[0]-b[0]),u=(c[j]-a[j])*l/(c[0]-a[0]),v=(d[j]-n)*l/(d[0]-b[0])
  return n+(c[j]-n)*t*t*(3-2*t)+t*(1-t)*(u*(1-t)-v*t)
 })
}

// Unequal toe shoulders, broader ball, recessed inner arch and a shallow heel cup.
// The ankle stays on the original axis. The toe can move medially inside its last.
const plan=[[-12,208],[25,198],[53,163],[62,119],[55,60],[46,8],[44,-41],[33,-74],
 [0,-86],[-32,-74],[-43,-41],[-41,6],[-47,61],[-61,122],[-60,165],[-47,197]]
function last(a){
 const k=(a/TAU%1+1)%1*16,i=Math.floor(k),t=k-i
 return [0,1].map(j=>curve(plan[(i+15)%16][j],plan[i%16][j],plan[(i+1)%16][j],plan[(i+2)%16][j],t))
}
const lift=(x,z)=>16*smooth(119,230,z)**1.72+3.1*smooth(-56,-91,z)**2+
 (5.3+6.6*smooth(37,-43,x))*smooth(-20,25,z)*smooth(92,39,z)

// Height, width radius, instep, heel/Achilles, blend away from horizontal last.
// The front recedes quickly over the toes, slowly over the instep. The calf
// swells backwards rather than scaling up the whole lower leg.
const shaft=[
 [20,48,72,-74,0],[32,49,73,-73,.025],[45,49,71,-72,.067],
 [54,49,70,-71,.162],[63,49,69,-68,.398],[72,48,68,-65,.642],
 [86,47,62,-62,.818],[105,45,57,-57,.967],[121,43,53,-57,1],
 [136,41,50,-54,1],[162,39,48,-53,1],[192,41,49,-55,1],
 [221,45,51,-61,1],[254,51,54,-69,1],[287,58,57,-76,1],
 [325,63,60,-79,1],[351,64,62,-77,1],[376,62,65,-70,1],
 [394,60,65,-66,1],[415,57,66,-61,1],[435,55,69,-60,1]
]
// Height, lateral axis offset, width, front, back. The upper rings stay
// beneath the two separate robe panels after the shared pose is applied.
const trouser=[
 [364,-5,46,53,-50],[389,-6,51,54,-51],[402,-7,57,60,-55],
 [413,-8,71,73,-69],[429,-10,82,82,-79],[448,-12,80,83,-76],
 [470,-13,72,84,-65],[492,-16,70,87,-64],[519,-20,72,88,-66],
 [552,-26,78,94,-75],[597,-34,82,96,-89],[662,-46,84,96,-94],
 [720,-57,81,92,-96],[800,-71,74,91,-90],[869,-76,73,83,-81]
]

// Distance-based UVs on both axes. A shared row distance keeps the grain
// aligned across folds. The small vertical bias preserves the longer toe arc.
function grain(g,w,h){
 const {position:p,uv}=g.attributes,cols=w+1
 const du=new Float64Array(cols),dv=new Float64Array(h+1)
 const a=V(),b=V()
 for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
  const k=j*cols+i
  a.fromBufferAttribute(p,k)
  if(i)du[i]+=a.distanceTo(b.fromBufferAttribute(p,k-1))/(h+1)
  if(j)dv[j]+=a.distanceTo(b.fromBufferAttribute(p,k-cols))/cols
 }
 let v=0
 const arc=new Float64Array(cols)
 for(let j=0;j<=h;j++){
  v+=dv[j]
  let u=0
  for(let i=0;i<=w;i++){
   const k=j*cols+i
   u+=du[i]
   if(j)arc[i]+=a.fromBufferAttribute(p,k).distanceTo(b.fromBufferAttribute(p,k-cols))
   uv.setXY(k,5*u,5*lerp(v,arc[i],.42))
  }
 }
 return g
}

export function legs(root,{dark,boot,glove,thread,strap}){
 const fabric={dark,boot,glove,thread,strap}
 for(const side of [-1,1]){
  const pz=side===1?-84:62
  const point=(x,y,z)=>V((148+x)*side*.001,y*.001,(pz+z)*.001)
  const mesh=(name,key,g)=>{
   const o=add(root,name,g,fabric[key])
   o.userData.fabric=key
   o.userData.side=side
   return o
  }
  const sheet=(name,key,w,h,f)=>mesh(name,key,grain(grid(w,h,f),w,h))
  const angle=u=>side*TAU*(u-.5)
  const knee=y=>smooth(106,480,y)*(side===1?23:17)
  const offset=y=>-6*smooth(177,400,y)-2*side*bell(y-313,84)
  const edge=a=>401+5*cos(a+.33)+3*side*sin(2*a-.7)
  function pants(a,y){
   const [xm,rx,f,b]=section(trouser,y)
   const d=sin(a),c=cos(a),rear=Math.max(0,-c),front=Math.max(0,c)
   const h=y-6*side+3*sin(3*a+.032*y)*bell(y-498,109)
   const q=a+.27*sin(.014*(y-427))+.17*side+.067*cos(3*a+.018*y+side)
   // Wool folds radiate from the tie, flatten over the kneecap and compress
   // behind the flexed knee. A few ridges die away along the thigh seam.
   const tuck=y-429+8*cos(3*a-.92)+5*d*side
   const gather=bell(tuck,33)*(4.7*sin(8*q)+2.4*sin(13*q+.43)+1.3*sin(19*q+.6))+
    4.5*ridge(tuck-1+9*d,10)*(.5+.5*cos(3*a-.027*y))
   const tension=(1-.81*front**3)*bell(h-492,63)
   const crease=tension*(7*ridge(h-463+28*d+6*sin(3*a),13)
     +6*ridge(h-505-22*d+11*c,12)+3*ridge(h-532+24*d,11))
   const diagonal=bell(h-535,94)*(7*ridge(h-548+36*d+13*c,17)+5*ridge(h-593-38*d,14))
   const seam=3.2*bell(1-d,.048)*smooth(415,501,y)
   const long=bell(h-568,105)*(4.8*sin(6*a+.015*y+side)+2.8*sin(9*a-.011*y+side))
   const wrinkle=(gather+crease+diagonal+long+seam)*smooth(392,418,y)
   const patella=10*bell(h-488,29)*front**8
   const press=rear**3*bell(h-483,17)*7
   const z=knee(y)-pz*smooth(479,740,y)-9*smooth(571,823,y)
   // The advancing thigh presses into the diagonal front hem. Let the
   // cloth flatten over the quadriceps near that contact, above the patella.
   const contact=side<0?17*bell(y-600,47)*bell(d-.16,.58)*front**2:0
   return point(xm+(rx+wrinkle)*d,y,z+(f+b)*.5+((f-b)*.5+wrinkle)*c+patella+press-contact)
  }
  sheet('袴','dark',96,105,(u,v)=>pants(angle(u),364+505*v))

  function upper(a,h,r=0){
   const [x0,z0]=last(a),[rx,f,b,k]=section(shaft,h)
   const d=sin(a),c=cos(a),back=Math.max(0,-c),front=Math.max(0,c)
   const spring=lift(x0,z0)*smooth(116,47,h)
   const calf=bell(h-313+20*d,59)
   const muscle=calf*(5.1*bell(d+.56,.34)+4.3*bell(d-.5,.31))*back
   const tendon=bell(h-164,51)*(5.9*back**14-2.7*bell(back-.83,.085))
   const shin=3.6*bell(h-273,110)*front**10
   const ankle=4.6*bell(h-101+8*d,16)*d**6
   const leather=bell(h-141,46)*(3.6*ridge(h-132+13*d+11*c,10)+3*ridge(h-155-7*d,9)
    +1.1*sin(8*a+.046*h+.2*side))
   const wrinkles=(1.07*sin(5*a+.024*h)+.96*sin(9*a-.014*h+side))*smooth(90,205,h)
   const vamp=front**3*bell(h-72,16)*(1.52*ridge(h-66+5*d,4.1)+.84*ridge(h-78-5*d,3.3))
   const cut=1.6*smooth(405,370,h)*bell(h-383,11)
   const bulge=r+leather+muscle+tendon+shin+ankle+wrinkles-cut
   const x=lerp(.927*x0,d*rx,k)+offset(h)+bulge*d
   const z=lerp((z0-61)*.971+61,(f+b)*.5+c*(f-b)*.5,k)+bulge*c+knee(h)
   return point(x,h+spring+vamp,z)
  }
  // Densely sample the rapid change of slope around the break of the vamp.
  const shoeH=(a,t)=>20+94*t+.749*(edge(a)-114)*t*t+(.251*(edge(a)-114))*t**3
  sheet('足履','boot',96,118,(u,v)=>upper(angle(u),shoeH(angle(u),v)))
  // A turned cuff visibly tucks into the wool. Tie tape and gaiters below
  // use this same deformed surface, including the rolled edges of the cloth.
  sheet('绑腿 · 束口','glove',96,16,(u,v)=>{
   const a=angle(u),h=edge(a)-24+29*smooth(0,.84,v)-4*smooth(.84,1,v)
   const out=-1.4+4.9*smooth(0,.19,v)+.9*sin(PI*v)-11*smooth(.73,1,v)
   return upper(a,h,out)
  })
  const phase=(a,h)=>a+side*.55+.64*sin(2*a-.42)+.15*sin(3*a+.43)+TAU*(h-168)/44
  // One continuous, bias-cut legging. The lip dips through the base shell
  // on both edges. Its irregular angle follows tension instead of level rings.
  const wrapH=(a,n)=>168+44*n-(side*.55+.64*sin(2*a-.42)+.15*sin(3*a+.43))*44/TAU
  sheet('绑腿','glove',432,16,(u,v)=>{
   const n=(side===1?1-u:u)*4.665,a=-TAU*n
   const h=wrapH(a,n)+44*(v-.5)
   const roll=(1.56+1.38*sin(PI*v)+1.01*bell(v-.83,.098))*smooth(0,.1,v)*smooth(1,.946,v)
   const ends=smooth(0,.027,u)*smooth(1,.969,u)
   return upper(a,h,lerp(-1.1,roll-.52,ends)-1.7*(1-smooth(0,.066,v)*smooth(1,.963,v)))
  })
  // Narrow leather straps cross over the bindings under tension. Match the
  // height of the spiral below so neither side hangs free at the Achilles.
  const wrapped=(a,h)=>{
   const t=phase(a,h)/TAU+.5,v=t-Math.floor(t)
   return (1.04+1.38*sin(PI*v)+1.01*bell(v-.83,.098))*smooth(147,166,h)*smooth(389,364,h)
  }
  for(const sign of [-1,1]){
   sheet('腿缠 · 交搭',sign===1?'strap':'boot',212,12,(u,v)=>{
    u=side===sign?u:1-u
    const a=1.75+sign*TAU*(1.93*u+.05*sin(PI*u))
    const h=152+237*u+4*sin(a+.14*side)+(v-.5)*(15.4+2.8*u)
    const inset=3.2*(1-smooth(.022,.057,u))+3.4*smooth(.932,.976,u)
    const border=smooth(0,.12,v)*smooth(1,.88,v)*smooth(0,.029,u)*smooth(1,.974,u)
    const lift=sign===1?1.84*bell(sin(a-1.75),.55):0
    return upper(a,h,wrapped(a,h)-1.3-inset+(3.3+lift+.59*sin(PI*v))*border)
   })
  }

  // The welt follows the shaped arch. Below it the heel and forefoot touch
  // the plane, with a slight toe spring for the turned-up linen sole.
  const sole=(a,h,inset=0)=>{
   const [x,z]=last(a)
   return point(x*(1-inset/58),h+lift(x,z),61+(z-61)*(1-inset/142))
  }
  const soleLayer=(name,key,rows,h)=>{
   sheet(name,key,96,h,(u,v)=>{
    const [y,cut]=section(rows,v)
    return sole(angle(u),y,cut)
   })
  }
  soleLayer('底','dark',[[0,0,3.6],[.18,1.7,1.1],[.38,4.7,.1],[.8,10.9,0],[1,13.7,1.9]],10)
  soleLayer('底 · 叠麻','glove',[[0,11.8,3],[.22,13.7,.6],[.78,20.4,.9],[1,22.3,3.5]],9)
  soleLayer('底 · 压沿','boot',[[0,20,2.2],[.3,21.3,0],[.72,25.1,.28],[1,26.3,7]],9)
  // Close the walking surface with a fan and intermediate rings so the
  // bottom curves up into the waist, even from a ground-level viewpoint.
  const positions=[],uv=[],indices=[],count=96
  function addSolePoint(x,z,height=lift(x,z)){
   const p=point(x,height,z)
   positions.push(...p.toArray());uv.push(x/200,z/200)
  }
  addSolePoint(0,61)
  for(let j=1;j<=10;j++)for(let i=0;i<count;i++){
   const [x,z]=last(angle(i/count))
   addSolePoint(x*(1-3.6/58)*j/10,61+(z-61)*(1-3.6/142)*j/10,j===10?lift(x,z):undefined)
   const k=(j-1)*count+1+i,n=(j-1)*count+1+((i+1)%count)
   if(j===1)indices.push(0,n,k)
   else indices.push(k-count,n,k,k-count,n-count,n)
  }
  mesh('底 · 触地','dark',geometry(positions,indices,null,uv))
  // Reinforced toe cap and a short heel counter, each fitted to the last.
  function toe(a){return 38+27*smooth(.25,1,cos(a))+.8*side*sin(3*a)}
  // Follow the surface normal across the shallow top, where a horizontal
  // offset alone would drive the seam into the upper.
  function fitted(a,h,r){
   const along=upper(a+.002,h).sub(upper(a-.002,h))
   const slope=upper(a,h+.12).sub(upper(a,h-.12))
   return upper(a,h).addScaledVector(along.cross(slope).normalize(),r*.001*side)
  }
  sheet('足履 · 头翘','glove',84,31,(u,v)=>{
   const a=side*(u-.5)*3.21
   const h=lerp(22,toe(a),v)
   const taper=smooth(0,.13,u)*smooth(1,.87,u)*smooth(1,.976,v)*smooth(0,.106,v)
   return fitted(a,h,-.8+2.66*taper)
  })
  sheet('足履 · 后帮','glove',78,26,(u,v)=>{
   const a=PI+side*(u-.5)*3.67
   const h=lerp(22,43+56*smooth(.03,1,-cos(a)),v)
   const taper=smooth(0,.1,u)*smooth(1,.89,u)*smooth(1,.951,v)*smooth(0,.11,v)
   return upper(a,h,-.7+3*taper)
  })
  // Small raised sewn edge, not a loose cord around the shoe.
  sheet('靴底 · 麻缝','thread',276,6,(u,v)=>{
   const a=angle(u)
   return sole(a,16.9+2.2*(v-.5)+.52*sin(56*a),1.4-1.59*sin(PI*v))
  })
  sheet('靴底 · 头缝','thread',102,6,(u,v)=>{
   const a=side*(u-.5)*2.79
   return fitted(a,toe(a)-2.4+.77*(v-.5),1.24+1.26*sin(PI*v))
  })
 }
}
