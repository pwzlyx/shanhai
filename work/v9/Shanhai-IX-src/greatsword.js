import {defineActionSet,trackPhase} from './action-set.js'
import {track,mix,smooth,saturate} from './motion-core.js'
import {attackFor,advanceFor,duanyueRules} from './weapon.js'

// Asset-local controller for 断岳. Every authored row has the same channel
// order: yaw, elevation, blade roll, grip XYZ, chest pitch/twist, pelvis
// lowering, forward transfer, lateral transfer and ribcage bank.
const rest=[-1.87,.201,.16, -.296,.12,.362, .09,-.15,.0,0,0,-.047]
const raised=[-.171,1.899,-.072, -.113,.662,.359, -.116,.359,.091,-.106,-.064,-.124]
const gather=[-.333,2.105,-.167, -.118,.688,.328, -.168,.452,.142,-.139,-.079,-.158]
const block=[-1.48,.483,.032, -.115,.305,.516, .309,.112,.114,-.025,.033,.062]
const rush=[-2.015,.287,.087, -.318,.224,.397, .82,.56,.161,.162,-.094,.192]
const brace=track([[0,...gather],[.215,-1.21,.718,.05,-.237,.354,.464,.325,.552,.162,-.054,-.081,.14],
 [.47,...rush],[.69,-2.083,.192,.155,-.346,.178,.334,.649,.491,.125,.148,-.046,.121],[1,...raised]])
const lateral=track([
 [0,...rest],[.112,-.11,.49,-.82,-.096,.277,.529,.124,.096,.084,-.018,.061,.038],
 [.283,1.778,.215,-1.42,.272,.318,.352,.12,.837,.118,-.11,.098,.047],
 [.359,1.353,.193,-1.47,.236,.343,.499,.153,.317,.143,-.027,.073,.1],
 [.45,0,.025,-1.53,.007,.357,.66,.27,-.29,.139,.134,-.058,.078],
 [.58,-1.549,-.113,-1.39,-.33,.251,.404,.33,-.932,.117,.148,-.107,-.075],
 [.698,-1.989,-.063,-1.18,-.437,.209,.25,.283,-.863,.102,.094,-.079,-.093],
 [.84,-2.16,.081,-.65,-.412,.176,.26,.13,-.471,.063,.036,-.04,-.063],
 [1,...rest]
])
function vertical(power){
 const h=power
 return track([
  [0,...rest],[.096,-1.22,.682,.257,-.322,.292,.426,.162,.024,.056,-.036,-.046,-.08],
  [.243,...raised],[.303,-.182,1.956+.162*h,-.108,-.113,.682,.383,-.137-.066*h,.392+.121*h,.1+.061*h,-.102,-.057,-.117],
  [.359,-.084,1.635+.064*h,-.071,-.081,.684,.492,.034,.125,.101+.04*h,.019,-.009,-.049],
  [.411,-.035,.86,-.034,-.042,.58,.59,.28,-.172,.121+.024*h,.14,.05,.026],
  [.45,.002,.041,.004,-.013,.384,.667,.449+.09*h,-.384,.159+.041*h,.183,.081,.054],
  [.531,.057,-.318,.041,.032,.137,.639,.524+.092*h,-.551,.18+.032*h,.206,.086,.08],
  [.606,.071,-.264,.072,.059,.17,.622,.485,-.55,.158,.17,.071,.073],
  [.684,-.124,-.279,.11,.016,.141,.606,.436,-.431,.142,.139,.047,.039],
  [.836,-.976,-.126,.25,-.212,.096,.479,.207,-.24,.082,.034,-.004,-.04],
  [1,...rest]
 ])
}
const tracks={cleave:vertical(0),arc:lateral,weight:vertical(.65),finish:vertical(1)}
const simple={
 guard:block,roll:[-1.617,.136,.212,-.31,.171,.246,.61,-.27,.188,.022,-.062,-.21],
 hurt:[-2.1,-.182,.15,-.406,.048,.213,-.151,.218,.114,-.08,-.044,-.175],
 dead:[-1.88,-.168,.114,-.459,-.051,.111,.854,-.12,.421,-.094,.079,-.338],
 heal:[-1.914,-.175,.107,-.42,-.161,.088,.06,.064,.037,0,0,.015]
}
const copy=(o,a,b,t)=>{for(let i=0;i<12;i++)o[i]=mix(a[i],b[i],t)}
function sample(out,s,g,carry){
 const t=saturate(s.t||0),ch=s.charge||0,pulse=Math.sin(s.time*2.4)
 const clip=attackFor(s,this.rules)
 const action=s.state==='slash',charging=s.state==='charge'
 if(action){
  // Author all variants around the same visual marker. A replacement move
  // can move the marker without rewriting animation or interaction code.
  const u=trackPhase(clip,t)
  this.tracks[clip.id](u,out)
  if(s.draw&&clip.slot==='secondary'&&u<.283){
   // Coming off the back, stay on the outside of the shoulder. The normal
   // sweep begins from the opposite side and would add a full revolution.
   const lift=smooth(u/.283)
   out[0]=mix(1.535,1.778,lift)
   out[1]=.215+.381*Math.sin(lift*Math.PI)
   out[3]=mix(-.11,.272,lift);out[4]=mix(.578,.318,lift);out[5]=mix(.153,.352,lift)
  }
  if(ch>.01&&u<.359){
   const weight=smooth(ch*3.66)*(1-smooth((u-.156)/.203))
   for(let j=0;j<12;j++)out[j]=mix(out[j],mix(raised[j],gather[j],smooth(ch)),weight)
   out[1]+=.087*Math.sin(Math.PI*saturate(u/.301))*weight
  }
 }else if(charging){
  const k=smooth(ch/.276),effort=smooth(ch)
  for(let j=0;j<12;j++)out[j]=mix(rest[j],mix(raised[j],gather[j],effort),k)
  out[1]+=k*(.017*pulse+.005*Math.sin(s.time*25)*effort)
 }else if(s.state==='brace')brace(t,out)
 else{
  const w=s.state==='hurt'?Math.sin(Math.PI*Math.sqrt(t)):s.state==='roll'?smooth(t/.165)*(1-smooth((t-.75)/.25)):
   s.state==='heal'?Math.sin(Math.PI*t):s.state==='dead'?smooth(t*1.42):1
  copy(out,rest,simple[s.state]||rest,w)
  out[0]-=.225*g.run;out[1]-=.135*g.run;out[2]+=.154*g.run
  out[3]-=.037*g.run;out[4]-=.056*g.run;out[5]-=.122*g.run
  out[1]+=.019*pulse+.041*g.bounce;out[4]+=.014*pulse
 }
 const reach=smooth(carry),mid=Math.sin(Math.PI*reach)
 if(reach>0){
  const back=this.carry
  for(let j=0;j<6;j++){
   const target=j===0&&s.draw&&clip.slot==='secondary'&&action?back[0]+Math.PI*2:back[j]
   out[j]=mix(out[j],target,reach)
  }
  // Keep the path outside the shoulder through draw and sheathe.
  out[1]+=.124*g.run*reach+.383*mid+(s.state==='roll'?.134*Math.sin(t*Math.PI)*reach:0)
  out[3]-=.153*mid;out[4]+=.168*mid-.09*g.run*reach;out[5]-=.046*g.run*reach
 }
 const push=s.block||0
 out[6]-=.115*push;out[8]+=.061*push;out[9]-=.065*push
 out[12]=1-smooth((carry-.6)/.282)
 out[13]=(1-smooth(carry/.222))*(this.grips[1]==null?0:1)
}
function feet(s,i,foot){
 const side=i?1:-1,t=saturate(s.t||0),strike=s.state==='slash'
 if(!strike&&s.state!=='brace')return
 const clip=attackFor(s,this.rules)
 const lead=i===1,dist=strike?advanceFor(s,this.rules):.72
 const progress=strike?smooth((t-clip.stepStart)/(clip.stepEnd-clip.stepStart)):smooth(t/.5)
 const from=lead?.019:.192,to=lead?.332:.531
 const step=smooth((t-from)/(to-from)),lift=Math.sin(step*Math.PI)
 const weight=1-smooth((t-.63)/.37)
 const miss=strike&&s.struck&&!s.connected?smooth((t-clip.contact)/(clip.missEnd-clip.contact)):0
 foot.x=side*(.193+.076*weight)
 foot.y=.112+(.113+.042*dist)*lift
 foot.z=side*(.153+.063*weight)+(step-progress)*dist*.86+.098*miss*side
 foot.pitch=.28*lift*Math.cos(Math.PI*step);foot.yaw=side*(.164+.167*weight)
 foot.plant=lift<.02?1:0
}
export const greatsword=defineActionSet({
 id:'duanyue',trailWindow:[.244,.641],rules:duanyueRules,tracks,grips:[0,-.215],
 tip:2.235,base:.25,carry:[-4.72,-.661,-.049,-.398,.704,-.247],
 sample,feet,blendTime:{charge:.129,brace:.104,slash:.129,roll:.161,guard:.127,hurt:.086,dead:.194}
})
