// Adapt the short-leg contrast in the CMU 15-464 assignment handout (2.1, item 4).
// Keep the volume III gait, root, sockets and limb directions. Scale all three
// leg segments about the socket. Contact labels ALWAYS come from the unscaled rig.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const pose=vm.runInNewContext(fs.readFileSync(__dirname+'/../../../design/vol3/book/poses.js','utf8')+'\nzhengPose')
const mm=x=>+(1000*x).toFixed(2)
function trial(label,scale,samples){
 const offset={LH:0,LF:.25,RH:.50,RF:.75}[label]
 let first,peak=0,height=0
 for(let k=0;k<=samples;k++){
   const cycle=offset+.78*k/samples,p=pose('walk',cycle%1)
   const [base,,,pad]=p[label]
   assert(Math.abs(pad[1])<1e-8)
   const q=base.map((b,j)=>b+scale*(pad[j]-b))
   q[2]+=1.8*cycle
   if(!first)first=q
   peak=Math.max(peak,Math.hypot(q[0]-first[0],q[2]-first[2]))
   height=Math.max(height,q[1])
 }
 return {foot:label,scale,driftMm:mm(peak),heightMm:mm(height)}
}
const rows=[]
for(const f of ['LF','RF','LH','RH']){
 const row=[1,.9,.6].map(s=>trial(f,s,1000))
 assert.equal(row[0].driftMm,0)
 assert(row[1].driftMm>0 && Math.abs(row[2].driftMm-4*row[1].driftMm)<.04)
 assert.deepEqual(row,row.map(d=>trial(f,d.scale,2000)))
 rows.push(...row)
}
console.table(rows)
