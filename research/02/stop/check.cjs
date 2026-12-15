const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const original=read('../../../design/vol3/book/poses.js')
const rig=original.replace('action, phase, override)', 'action, phase, override, targets)').replace('foot=paw(label,front,s)','foot=targets?.[label]??paw(label,front,s)')
assert(rig.includes('targets?.')&&rig.includes('override, targets)'))
const {rootAt,schedule,stopPose,inspect,feet}=vm.runInNewContext(rig+'\n'+read('study.js')+'\n;({rootAt,schedule,stopPose,inspect,feet})')
const baseline=vm.runInNewContext(original+'\nzhengPose')
const mm=x=>+(x*1000).toFixed(3)
const variants=['clock','distance','land']
const output={reference:[],sweep:[]}
for(const hz of [60,120,240]){
 const p=schedule()
 for(const variant of variants){
   const r=inspect(p,variant,hz)
   output.reference.push({hz,variant,slipMm:mm(r.slip),airMm:mm(r.air),boneErrorMm:mm(r.peakBoneError)})
 }
}
for(const T of [.60,.72,.96]){
 const rows=variants.map(variant=>({T,variant,slipOver1mm:0,airOver1mm:0,peakSlipMm:0,peakAirMm:0,boneErrorMm:0}))
 for(let k=0;k<100;k++){
   const plan=schedule(k/100,T)
   assert(Math.abs(rootAt(T,T)-plan.travel)<1e-10)
   const ref=baseline('walk',k/100),at=stopPose(plan,0,'land')
   for(const f of feet)assert(Math.hypot(...at[f][3].map((v,j)=>v-ref[f][3][j]))<1e-7)
   if(plan.last){
    for(const t of [plan.last.lift,plan.last.touch]){
     const f=plan.last.foot,a=stopPose(plan,t-1e-6,'land')[f][3],b=stopPose(plan,t+1e-6,'land')[f][3]
     assert(Math.hypot(...a.map((v,i)=>v-b[i]))<.00001)
    }
   }
   for(const r of rows){
    const d=inspect(plan,r.variant,120)
    if(d.slip>.001)r.slipOver1mm++
    if(d.air>.001)r.airOver1mm++
    r.peakSlipMm=Math.max(r.peakSlipMm,mm(d.slip))
    r.peakAirMm=Math.max(r.peakAirMm,mm(d.air))
    r.boneErrorMm=Math.max(r.boneErrorMm,mm(d.peakBoneError))
   }
 }
 assert(rows[0].slipOver1mm>0&&rows[1].airOver1mm>0)
 assert(rows[1].slipOver1mm===0&&rows[2].slipOver1mm===0&&rows[2].airOver1mm===0)
 assert(rows.every(r=>r.boneErrorMm<.001))
 output.sweep.push(...rows)
}
console.table(output.reference);console.table(output.sweep)
const json=JSON.stringify(output,null,2)+'\n'
if(process.argv.includes('--write'))fs.writeFileSync(path.join(__dirname,'results.json'),json)
else assert.equal(read('results.json'),json)
