// Standalone study, sharing only the original volume III pose and drawing functions.
const studyClips={
 walk:['四拍走',1.2],run:['奔跑',.6],swipe:['挥掌',1],bite:['撕咬',1.8],
 slam:['拍地',1.1],horn:['上挑',1.4],lash:['蛇探',1.9]
}
const legs4=['LF','RF','LH','RH']
const gap3=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const jointSet=p=>[p.hip,p.chest,p.neck,p.head,p.nose,p.chin,...legs4.flatMap(f=>p[f]),...p.tail.flat(),...hornCurve(p)]
function measurePair(a,b){
 const left=jointSet(a),right=jointSet(b)
 return {paw:Math.max(...legs4.map(f=>gap3(a[f][3],b[f][3]))),chest:gap3(a.chest,b.chest),
  nose:gap3(a.nose,b.nose),tail:gap3(a.tail[2][10],b.tail[2][10]),
  max:Math.max(...left.map((p,i)=>gap3(p,right[i])))}
}
// The bridge is specific to two fully planted moments. Do not interpolate
// arbitrary poses, infer load, or try to correct a running stop by this method.
const phaseOut=.72,phaseIn=.18,epsilon=.0001
function channels(p){
 const jaw=p.nose.map((v,i)=>(v+p.chin[i])*.5)
 const pitch=Math.atan2(p.nose[2]-p.chin[2],p.nose[1]-p.chin[1])
 const tilt=(p.RF[0][1]-p.LF[0][1])*.5,turn=(p.RF[0][2]-p.LF[0][2])*.5
 const links=p.tail.flatMap(c=>c.slice(1).flatMap((q,i)=>q.map((v,k)=>v-c[i][k])))
 return [...p.chest,...p.hip,...jaw,pitch,tilt,turn,...links]
}
const c0=channels(fieldPose('slam',phaseOut)),c1=channels(fieldPose('horn',phaseIn))
const cm=channels(fieldPose('slam',phaseOut-epsilon/studyClips.slam[1]))
const cp=channels(fieldPose('horn',phaseIn+epsilon/studyClips.horn[1]))
function bridge(u,seconds=.24){
 const u2=u*u,u3=u2*u
 const c=c0.map((v,i)=>v+(c1[i]-v)*(3*u2-2*u3)+seconds/epsilon*
     ((v-cm[i])*(u3-2*u2+u)+(cp[i]-c1[i])*(u3-u2)))
 // Four pads stay planted. The book's solver recomputes all limb joints.
 const p=zhengPose('swipe',0,{chest:c.slice(0,3),hip:c.slice(3,6),jaw:c.slice(6,9),
                             pitch:c[9],tilt:c[10],turn:c[11]})
 let cursor=12
 p.tail.forEach((chain,i)=>{
   const length=(4.5-.45*Math.abs(i-2))/10
   for(let j=1;j<chain.length;j++){
     const v=c.slice(cursor,cursor+3);cursor+=3
     const s=length/Math.hypot(...v)
     chain[j]=chain[j-1].map((x,k)=>x+s*v[k])
   }
 })
 return p
}
// Matched running times. A holds the last pose; B continues into a planted transition.
function sceneAt(t,joined,seconds=.24){
 if(t<0)return fieldPose('slam',Math.max(0,phaseOut+t/studyClips.slam[1]))
 if(t<seconds)return joined?bridge(t/seconds,seconds):fieldPose('slam',phaseOut)
 return fieldPose('horn',Math.min(1,phaseIn+(t-seconds)/studyClips.horn[1]))
}
