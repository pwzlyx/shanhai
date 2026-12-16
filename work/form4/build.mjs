import {mkdirSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const home=fileURLToPath(new URL('.',import.meta.url)),p=(...a)=>resolve(home,...a)
const exe=process.env.ESBUILD_BINARY_PATH||[p('../node_modules/.bin/esbuild'),p('../node_modules/darwin-arm64/bin/esbuild')].find(existsSync)||'esbuild'
const data={}
for(const path of ['hunter','zheng','forest','resources/river','resources/scans']){
 for(const f of readdirSync(p('../visual1',path)).sort())if(/\.(jpg|hdr|png|glb)$/.test(f))data[path+'/'+f]=readFileSync(p('../visual1',path,f)).toString('base64')
}
data.reference=readFileSync(p('../../design/vol2/art/zheng-form.png')).toString('base64')
for(const f of readdirSync(p('masks')).sort())if(/^(III|IV|noField)-(front|side|rear)\.png$/.test(f))data[f]=readFileSync(p('masks',f)).toString('base64')
if(Object.keys(data).filter(k=>/^(III|IV|noField)-/.test(k)).length!==9)throw Error('Run perception.mjs --save --overlay')
const probe=process.argv.includes('--capture')
const js=execFileSync(exe,['app.mjs','--bundle','--minify','--legal-comments=inline','--format=iife','--target=es2022','--define:CAPTURE='+String(probe)],{cwd:home,encoding:'utf8',maxBuffer:16000000})
let html=readFileSync(p('index.html'),'utf8').replace('/*APP*/',()=>js.replace(/<\/script/ig,'<\\/script')).replace('/*DATA*/',()=>JSON.stringify(data))
for(const text of ['../v10/Shanhai-X-src/LICENSE-three.txt','../form2/hunter/LICENSE-scan.txt'])html=html.replace('</body>',()=>'<!--\n'+readFileSync(p(text),'utf8').replaceAll('--','—')+'\n-->\n</body>')
if(probe)mkdirSync(p('../desk-test/f4'),{recursive:true})
if(!probe&&js.includes('/capture/'))throw Error('Recorder leaked into offline build')
const output=p(probe?'../desk-test/f4/review.html':'../../outputs/Shanhai-Form-IV.html')
html=html.replace(/[ \t]+$/gm,'')
if(Buffer.byteLength(html)>98e6)throw Error('Check offline page size')
writeFileSync(output,html)
console.log(output,Buffer.byteLength(html),'bytes')
