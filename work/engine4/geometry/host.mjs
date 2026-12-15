// Placement is owned by the sample, never inferred by the renderer.
import {outcrop} from './rock.mjs'
export function planGeometry(scene,options){
 let state=options.sky?81651131:26540201
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const r=(a,b)=>a+random()*(b-a)
 const pieces=[]
 function rock(x,y,z,w,h,d,angle=0){
  const palettes=options.sky?[0x646358,0x6e6a58,0x736f64,0x776b5d]:[0x615948,0x575856,0x6e695e,0x5c534a]
  pieces.push([x,y-.13*h,z,w,h,d,angle,random(),palettes[Math.floor(random()*palettes.length)]])
 }
 function shelf(x,y,z,size,az,n){
  const C=Math.cos(az),S=Math.sin(az)
  rock(x,y,z,size,.87*size,.59*size,az)
  for(let i=0;i<n;i++){
   const u=size*r(-1.49,1.52),v=size*r(.16,1.073),w=size*r(.12,.45)
   rock(x+u*C-v*S,y-.061*w,z+u*S+v*C,w,w*r(.3,.91),w*r(.5,.9),az+r(-.4,.38))
  }
 }
 if(options.sky){
  // Shelves at the verge of the court, clear of the central walkway.
  shelf(-4.57,-.075,8.92,.83,.20,8)
  shelf(4.85,-.04,8.44,.94,-.61,8)
  shelf(5.86,.134,7.16,1.22,.47,6)
  shelf(-4.26,.31,6.24,.76,-.261,4)
  shelf(4.81,1.01,-5.7,1.32,.21,8)
  shelf(-6.7,.86,-6.13,1.72,-.71,5)
  for(const side of [-1,1]){
   // Spalled steps leave chips in the outer margins of adjacent treads.
   for(let j=0;j<8;j++)for(let n=0;n<2;n++){
    const w=r(.042,.157)
    rock(side*r(2.08,2.51),(j+1)*1.25/8,8-(j+r(.26,.73))*.55,w,w*.48,w*.54,r(-.35,.62))
   }
   for(let n=0;n<9;n++){
    const w=r(.085,.29)
    rock(side*r(2.34,3.985),.004,r(8.76,10.81),w,w*r(.21,.52),w*.54,r(-.57,.36))
   }
  }
 }else{
  // Keep high ledges beyond the walking radius. Low fragments are on
  // sandbars beside the six-second route rather than across its centre.
  shelf(-12.82,0,-12.95,1.44,-.53,8)
  shelf(-9.85,-.064,-15.53,1.05,.48,8)
  shelf(-6.64,-.094,-17.14,.94,-.43,5)
  shelf(-4.17,-.04,-18.37,1.01,.28,5)
  shelf(-14.67,0,-9.32,.94,.37,5)
  for(const [x,z,az] of [[-8.57,-14.51,-.73],[-6.37,-14.41,-.93],[-10.97,-12.51,-.62],
    [4.15,5.014,-.29],[-4.48,5.26,.34],[-3.24,2.31,.5],[5.68,-1.05,-.24],[-4.91,-4.83,.43],
    [-7.4,3.79,-.61],[-2.92,9.11,.23],[1.08,4.014,.22],[-1.83,-3.46,.37],[3.17,-6.21,.91]]){
   const w=r(.42,.84)
   rock(x,0,z,w,w*.36,w*.61,az)
   for(let k=0;k<5;k++){
    const u=r(-1.26,1.24),v=r(-.37,.51),q=r(.084,.261)
    rock(x+u,0,z+v,q,r(.33,.62)*q,q*.676,az+r(-.64,.74))
   }
  }
 }
 return {batches:[()=>outcrop(pieces)]}
}
