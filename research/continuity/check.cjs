const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const scope=vm.createContext({}),read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
for(const filename of ['../../design/vol3/book/poses.js','../../design/vol3/book/signature.js','bridge.js'])
 vm.runInContext(read(filename),scope,{filename})
const {fieldPose,bridge,sceneAt,measurePair}=scope
const {studyClips,legs4,jointSet,gap3}=vm.runInContext('({studyClips,legs4,jointSet,gap3})',scope)
const names=Object.keys(studyClips),cm=v=>+(v*100).toFixed(3)
const report={points:jointSet(fieldPose('slam',.72)).length,clips:names,endpointMaxCm:[],frames:[]}
for(const a of names)report.endpointMaxCm.push(names.map(b=>cm(measurePair(fieldPose(a,1),fieldPose(b,0)).max)))
const start=fieldPose('slam',.72),end=fieldPose('horn',.18)
const delta=measurePair(start,end)
report.directCm=Object.fromEntries(Object.entries(delta).map(([k,v])=>[k,cm(v)]))
assert.equal(delta.paw,0)
assert(delta.nose>.44&&delta.nose<.45)
for(const seconds of [.16,.24,.32]){
 assert(measurePair(bridge(0,seconds),start).max<1e-8)
 assert(measurePair(bridge(1,seconds),end).max<1e-8)
 for(let j=0;j<=1000;j++){
  const p=bridge(j/1000,seconds)
  assert(jointSet(p).flat().every(Number.isFinite))
  assert(measurePair(start,p).paw<1e-10)
  for(const f of legs4){
   const expected=f[1]==='F'?[.95,.93,.425]:[1.02,1.015,.66]
   expected.forEach((n,k)=>assert(Math.abs(gap3(p[f][k],p[f][k+1])-n)<1e-7))
  }
  p.tail.forEach((chain,i)=>chain.slice(1).forEach((pt,k)=>{
   assert(pt[1]>=0&&Math.abs(gap3(pt,chain[k])-(4.5-.45*Math.abs(i-2))/10)<1e-7)
  }))
 }
 for(const fps of [30,60,120]){
  const row={seconds,fps}
  for(const b of [false,true]){
   // Sample at exact frame intervals anchored on entry to the horn motion.
   const samples=Array.from({length:Math.ceil(seconds*fps)+1},(_,i)=>sceneAt(seconds-i/fps,b,seconds))
   const pairs=samples.slice(1).map((s,k)=>measurePair(s,samples[k]))
   row[b?'bridge':'hold']={noseCm:cm(Math.max(...pairs.map(p=>p.nose))),maxCm:cm(Math.max(...pairs.map(p=>p.max)))}
  }
  assert(row.bridge.maxCm < row.hold.maxCm)
  report.frames.push(row)
 }
}
const file=path.join(__dirname,'results.json'),output=JSON.stringify(report,null,2)+'\n'
if(process.argv.includes('--write'))fs.writeFileSync(file,output)
else assert.equal(fs.readFileSync(file,'utf8'),output,'results changed; inspect the source before updating')
console.log(report.points,report.directCm,report.frames.find(x=>x.seconds===.24&&x.fps===60))
console.table(report.endpointMaxCm)
