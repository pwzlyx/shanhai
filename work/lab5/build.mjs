import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import path from 'node:path'
const cwd=fileURLToPath(new URL('.',import.meta.url)),p=(...a)=>path.resolve(cwd,...a)
const local=p('../node_modules/.bin',process.platform==='win32'?'esbuild.cmd':'esbuild')
const exe=process.env.ESBUILD_BINARY_PATH||(existsSync(local)?local:p('../node_modules/darwin-arm64/bin/esbuild'))
const code=execFileSync(exe,['app.mjs','--bundle','--minify','--target=es2020','--legal-comments=inline','--format=iife'],{cwd,encoding:'utf8',maxBuffer:16e6,shell:exe.endsWith('.cmd')})
const out=p('../../outputs/Shanhai-Zheng-V.html')
mkdirSync(path.dirname(out),{recursive:true})
const license=readFileSync(p('../v10/Shanhai-X-src/LICENSE-three.txt'),'utf8')
const gallery={pair:'data:image/jpeg;base64,'+readFileSync(p('frames/compare.jpg')).toString('base64')}
for(const key of ['form','detail'])gallery[key]='data:image/png;base64,'+readFileSync(p('../../design/vol2/art/zheng-'+key+'.png')).toString('base64')
for(const prefix of ['','clay/']){
 const {frames}=JSON.parse(readFileSync(p('frames',prefix,'stats.json')))
 for(const {jpeg,jpegHash} of frames){
  const raw=readFileSync(p('frames',prefix,jpeg))
  if(createHash('sha256').update(raw).digest('hex')!==jpegHash)throw Error(jpeg)
  gallery[prefix+jpeg.slice(0,-4)]='data:image/jpeg;base64,'+raw.toString('base64')
 }
}
if(Object.keys(gallery).length!==39)throw Error('Incomplete frame set')
const page=readFileSync(p('index.html'),'utf8').replace('/*GALLERY*/',()=>JSON.stringify(gallery)).replace('/*ENGINE*/',()=>code.replace(/<\/script/ig,'<\\/script')).replace('</body>',()=>'<!--\n'+license+'\n-->\n</body>')
writeFileSync(out,page.replace(/[ \t]+$/gm,''))
console.log(out,Buffer.byteLength(page),'bytes')
