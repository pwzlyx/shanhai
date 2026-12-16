import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const home=fileURLToPath(new URL('.',import.meta.url)),p=(...a)=>resolve(home,...a)
const exe=process.env.ESBUILD_BINARY_PATH||[p('../node_modules/.bin/esbuild'),p('../node_modules/darwin-arm64/bin/esbuild')].find(existsSync)||'esbuild'
const data={}
for(const path of ['hunter','zheng','forest','resources/river','resources/scans','frames']){
 for(const f of readdirSync(p(path)).sort())if(/\.(jpg|hdr|png|glb)$/.test(f))data[path+'/'+f]=readFileSync(p(path,f)).toString('base64')
}
const source=readFileSync(p('app.mjs'),'utf8')
const js=execFileSync(exe,['--bundle','--minify','--legal-comments=inline','--format=iife','--target=es2020','--loader=js'],{cwd:home,input:source,encoding:'utf8',maxBuffer:16000000})
let html=readFileSync(p('index.html'),'utf8').replace('/*APP*/',()=>js.replace(/<\/script/ig,'<\\/script')).replace('/*DATA*/',()=>JSON.stringify(data))
for(const text of ['../v10/Shanhai-X-src/LICENSE-three.txt','hunter/LICENSE-scan.txt'])html=html.replace('</body>',()=>'<!--\n'+readFileSync(p(text),'utf8').replaceAll('--','—')+'\n-->\n</body>')
if(Object.keys(data).filter(k=>k.startsWith('frames/')).length!==10||Buffer.byteLength(html)>99e6)throw Error('Check stills or offline page size')
const output=p('../../outputs/Shanhai-Visions-I.html')
html=html.replace(/[ \t]+$/gm,'')
writeFileSync(output,html)
console.log(output,Buffer.byteLength(html),'bytes')

const pairs=[
 ['01　溪岸背影','看人物能否从暗处读出来，再看脚底、地面和倒影的衔接。','渲染 05 · 洄水滩','engine5/frames/path-B','back'],
 ['02　林下远近','看树冠的缝隙、受光的枝叶，以及林地到远山的层次。','渲染 05 · 林地','engine5/frames/grove-B','forest'],
 ['03　人物近景','先看眼神和脸部体积，再看发根、皮肤与衣领。','渲染 05 · 人物','engine5/frames/portrait-B','hunter'],
 ['04　狰的头颈','从额角沿眼眶看到口鼻，观察绒毛的长短与走向。','第五轮 · 狰','lab5/frames/face-B','zheng']
]
function still(label,base64,subject){
 return `<figure><figcaption>${label}</figcaption><button><img alt="${label} · ${subject}" src="data:image/jpeg;base64,${base64}"></button></figure>`
}
const panels=pairs.map(([title,note,label,old,id])=>{
 const a=still(label,readFileSync(p('..',old+'.jpg')).toString('base64'),title)
 const b=still('第一阶段 · 章莪山记',data['frames/'+id+'.jpg'],title)
 return `<section><h2>${title}</h2><p>${note}</p><div class="pair">${a}${b}</div></section>`
})
writeFileSync(p('../../outputs/Shanhai-Visions-I-Compare.html'),readFileSync(p('compare.html'),'utf8').replace('<!--PAIRS-->',()=>panels.join('\n')))
