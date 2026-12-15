// Fast standalone checks. Full runs also check the frozen policy registry.
const name=process.argv[2]
const choices={
 camera:['checkCamera',7],arms:['checkArms',6],
 running:['checkRunning',7],surface:['checkSurface',5]
}
if(!Object.hasOwn(choices,name))throw new Error('Choose '+Object.keys(choices).join(', '))
const [method,count]=choices[name]
const rows=(await import('./'+name+'.mjs'))[method]()
if(rows.length!==count)throw new Error('Missing checks')
for(const r of rows){
 const ok=Number.isFinite(r.value)&&r.value>=0&&r.value<=r.limit
 console.log(ok?'通过':'失败',r.id,r.name,+r.value.toFixed(4),r.unit,'上限',r.limit)
 if(!ok){console.error(r.detail);process.exitCode=1}
}
