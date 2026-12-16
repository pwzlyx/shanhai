// ANSUR II public male measurements, PSU archive. See human.md for the
// station definitions and the use of a single, jointly central observation.
const features=Object.freeze([
 'stature','acromialheight','biacromialbreadth','bideltoidbreadth',
 'chestbreadth','chestdepth','waistbreadth','waistdepth',
 'waistheightomphalion','hipbreadth','buttockdepth','crotchheight'
])
const mm=Object.freeze({
 stature:1733,acromialheight:1416,biacromialbreadth:413,bideltoidbreadth:506,
 chestheight:1264,chestbreadth:294,chestdepth:250,chestcircumference:1062,
 waistheightomphalion:1054,waistbreadth:322,waistdepth:233,waistcircumference:929,
 hipbreadth:348,buttockheight:861,buttockdepth:245,buttockcircumference:1023,
 crotchheight:827,cervicaleheight:1501,axillaheight:1304,suprasternaleheight:1410,
 iliocristaleheight:1070,bicristalbreadth:263,trochanterionheight:880,
 kneeheightmidpatella:474,lateralfemoralepicondyleheight:499
})
export const humanReference=Object.freeze({
 survey:'ANSUR II (2012)',source:'https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv',
 sha256:'0547aea0170e5293de519389981135e75803f02e6d40c77ace740decc0caac64',
 rows:4082,adultRows:4081,selectedRow:1948,features,mm,
 m:Object.freeze(Object.fromEntries(Object.entries(mm).map(([key,value])=>[key,value/1000])))
})

// Optional audit from the public CSV parsed as an array of row objects.
// Use inclusive quartiles and break exact ties by original file order.
// Deliberately do not return identifiers or other demographic columns.
export function selectReference(rows){
 const values=rows.map((record,i)=>({record,row:i+1})).filter(x=>Number(x.record.Age)>=18)
 if(values.length<2)throw new RangeError('adult records required')
 const bands=features.map(key=>{
  const xs=values.map(x=>Number(x.record[key])).sort((a,b)=>a-b)
  if(!xs.every(x=>Number.isFinite(x)&&x>0))throw new RangeError(key)
  const quantile=p=>{
   const j=(xs.length-1)*p,i=Math.floor(j)
   return xs[i]+(j-i)*(xs[Math.ceil(j)]-xs[i])
  }
  const iqr=quantile(.75)-quantile(.25)
  if(iqr<=0)throw new RangeError(key+' IQR')
  return {key,median:quantile(.5),iqr}
 })
 let best=Infinity,chosen
 for(const x of values){
  const d=bands.reduce((n,{key,median,iqr})=>n+((Number(x.record[key])-median)/iqr)**2,0)
  if(d<best){best=d;chosen=x}
 }
 const selected=Object.fromEntries(Object.keys(mm).map(key=>{
  const v=Number(chosen.record[key])
  if(!Number.isFinite(v)||v<=0)throw new RangeError(key)
  return [key,v]
 }))
 return {rows:rows.length,adultRows:values.length,selectedRow:chosen.row,mm:selected,score:best}
}
