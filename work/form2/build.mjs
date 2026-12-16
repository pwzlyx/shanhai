import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const home=fileURLToPath(new URL('.',import.meta.url)),p=(...a)=>resolve(home,...a)
const exe=process.env.ESBUILD_BINARY_PATH||[p('../node_modules/.bin/esbuild'),p('../node_modules/darwin-arm64/bin/esbuild')].find(existsSync)||'esbuild'
const data={}
for(const path of ['hunter','zheng','forest','resources/river','resources/scans','frames']){
 const dir=path==='frames'?path:'../visual1/'+path
 for(const f of readdirSync(p(dir)).sort())if(/\.(jpg|hdr|png|glb)$/.test(f))data[path+'/'+f]=readFileSync(p(dir,f)).toString('base64')
}
const source=readFileSync(p('app.mjs'),'utf8')
const js=execFileSync(exe,['--bundle','--minify','--legal-comments=inline','--format=iife','--target=es2020','--loader=js'],{cwd:home,input:source,encoding:'utf8',maxBuffer:16000000})
let html=readFileSync(p('index.html'),'utf8').replace('/*APP*/',()=>js.replace(/<\/script/ig,'<\\/script')).replace('/*DATA*/',()=>JSON.stringify(data))
for(const text of ['../v10/Shanhai-X-src/LICENSE-three.txt','hunter/LICENSE-scan.txt'])html=html.replace('</body>',()=>'<!--\n'+readFileSync(p(text),'utf8').replaceAll('--','—')+'\n-->\n</body>')
if(Object.keys(data).filter(k=>k.startsWith('frames/')).length!==12||Buffer.byteLength(html)>99e6)throw Error('Check stills or offline page size')
const output=p('../../outputs/Shanhai-Form-II.html')
html=html.replace(/[ \t]+$/gm,'')
writeFileSync(output,html)
console.log(output,Buffer.byteLength(html),'bytes')

const plates={}
for(const code of ['ag','bg','ac','bc']){
 const dir=code==='bg'?'frames':'frames/'+code
 for(const id of readdirSync(p('frames')).filter(f=>f.endsWith('.jpg')).sort()){
  plates[code+'/'+id.slice(0,-4)]=readFileSync(p(dir,id)).toString('base64')
 }
}
const sheet=readFileSync(p('compare.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify(plates))
const path=p('../../outputs/Shanhai-Form-II-Compare.html')
writeFileSync(path,sheet)
console.log(path,Buffer.byteLength(sheet),'bytes')
