// No mesh or renderer dependency. The simulation uses the compact, ordered
// attack array. Authors use named slots and never have to repeat that order.
export const slots=Object.freeze(['primary','secondary','heavy','finish'])
const ruleFields=['chargeTime','finalChargeTime','chargedAt','drawBonus']
const actionFields=['id','seconds','advance','contact','visualContact','aimUntil',
 'stepStart','stepEnd','follow','missFollow','roll','missRoll','missTravel','missEnd']
function requireField(ok,name){
 if(!ok)throw new TypeError('Invalid action set: '+name)
}
function fields(o,allowed,name){
 requireField(o&&typeof o==='object'&&!Array.isArray(o),name)
 for(const k of Object.keys(o))requireField(allowed.includes(k),name+'.'+k)
}
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
const finite=Number.isFinite
const named=s=>typeof s==='string'&&s.trim().length>0
function validateClip(a,slot){
 requireField(named(a.id),slot+'.id')
 for(const key of actionFields.slice(1))requireField(finite(a[key]),slot+'.'+key)
 requireField(a.seconds>0&&a.advance>=0&&a.missTravel>=0,slot+' duration or distance')
 requireField(a.contact>0&&a.contact<1&&a.visualContact>0&&a.visualContact<1,slot+' contact')
 requireField(a.aimUntil>=0&&a.aimUntil<=a.contact,slot+' aiming window')
 requireField(a.stepStart>=0&&a.stepStart<a.stepEnd&&a.stepEnd<=a.contact,slot+' step')
 requireField(a.missEnd>a.contact&&a.missEnd<=1,slot+' missEnd')
 requireField(a.contact<a.roll&&a.roll<=a.missRoll&&a.missRoll<=1,slot+' roll')
 requireField(a.contact<a.follow&&a.follow<=a.missFollow&&a.missFollow<=1,slot+' follow')
}
const ruleSets=new WeakSet()
export function defineRules(settings,actions){
 fields(settings,ruleFields,'settings')
 fields(actions,slots,'actions')
 requireField(ruleFields.every(k=>finite(settings[k]))&&settings.chargeTime>0&&
   settings.finalChargeTime>0&&settings.chargedAt>0&&settings.chargedAt<=1&&settings.drawBonus>=0,'charge')
 const ids=new Set()
 const attacks=slots.map(slot=>{
  const a=actions[slot]
  fields(a,actionFields,slot)
  validateClip(a,slot)
  requireField(!ids.has(a.id),'duplicate clip '+a.id)
  ids.add(a.id)
  return Object.freeze({...a,slot})
 })
 const rules=Object.freeze({...settings,attacks:Object.freeze(attacks)})
 ruleSets.add(rules)
 return rules
}

// The authored key and gameplay event can have different normalized times.
// No per-frame allocations, and no visual drift at the event itself.
export function trackPhase(clip,progress){
 const t=Math.max(0,Math.min(1,progress))
 const c=clip.contact,k=clip.visualContact
 return t<c?k*t/c:k+(1-k)*(t-c)/(1-c)
}

function vector(v,size,name){
 requireField(Array.isArray(v)&&v.length===size&&Array.from(v).every(finite),name)
 return Object.freeze([...v])
}
export function defineActionSet(spec){
 const {id,rules,tracks,grips,base,tip,blendTime={},sample,feet}=spec
 requireField(named(id)&&typeof sample==='function'&&(feet==null||typeof feet==='function'),'controller')
 requireField(finite(base)&&finite(tip)&&base<tip,'prop endpoints')
 requireField(Array.isArray(grips)&&grips.length>=1&&grips.length<=2&&finite(grips[0])&&
   (grips[1]==null||finite(grips[1])),'grips')
 const carry=vector(spec.carry,6,'carry'),trailWindow=vector(spec.trailWindow,2,'trailWindow')
 requireField(0<=trailWindow[0]&&trailWindow[0]<trailWindow[1]&&trailWindow[1]<=1,'trailWindow')
 requireField(Object.values(blendTime).every(x=>finite(x)&&x>=0),'blendTime')
 requireField(ruleSets.has(rules)&&tracks,'use defineRules')
 const curves=Object.create(null)
 slots.forEach((slot,i)=>{
  const clip=rules.attacks[i]
  requireField(own(tracks,clip.id)&&typeof tracks[clip.id]==='function',slot+' track')
  requireField((blendTime.slash??.155)<clip.seconds*clip.contact,slot+' blend past contact')
  curves[clip.id]=tracks[clip.id]
 })
 return Object.freeze({...spec,carry,trailWindow,grips:Object.freeze([...grips]),
  tracks:Object.freeze(curves),blendTime:Object.freeze({...blendTime})})
}

// Share untouched curve functions. Copy the data, even if an override changes
// only one marker, so two independently equipped actors cannot mutate a parent.
export function deriveActionSet(parent,overrides){
 const {actions={},settings={},blendTime={},...spec}=overrides
 fields(spec,['id','base','tip','grips','carry','trailWindow','sample','feet'],'overrides')
 requireField(named(spec.id)&&spec.id!==parent.id,'variant id')
 fields(actions,slots,'actions')
 const {attacks,...defaults}=parent.rules
 const next={},tracks=Object.create(null)
 slots.forEach((slot,i)=>{
  const {slot:_,...base}=attacks[i]
  const change=own(actions,slot)?actions[slot]:{}
  fields(change,[...actionFields,'track'],slot)
  const {track=parent.tracks[base.id],...patch}=change
  const clip=next[slot]={...base,...patch}
  tracks[clip.id]=track
 })
 return defineActionSet({...parent,...spec,rules:defineRules({...defaults,...settings},next),
  blendTime:{...parent.blendTime,...blendTime},tracks})
}
