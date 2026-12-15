import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import path from 'node:path'
const cwd=fileURLToPath(new URL('.',import.meta.url)),p=(...a)=>path.resolve(cwd,...a)
const local=p('../node_modules/.bin',process.platform==='win32'?'esbuild.cmd':'esbuild')
const exe=process.env.ESBUILD_BINARY_PATH||(existsSync(local)?local:p('../node_modules/darwin-arm64/bin/esbuild'))
function build(...args){
 return execFileSync(exe,[...args,'--bundle','--target=es2020','--legal-comments=inline'],{cwd,encoding:'utf8',maxBuffer:16e6,shell:exe.endsWith('.cmd')})
}
mkdirSync(p('dist'),{recursive:true})
const sdk=build('core/index.mjs','--external:three','--format=esm')
if(/Shanhai-X-src|makeGate\(|SoloPractice/.test(sdk))throw Error('Game leaked into renderer')
writeFileSync(p('dist/shanhai-renderer.mjs'),sdk.replace(/[ \t]+$/gm,''))
console.log('ESM',Buffer.byteLength(sdk),'bytes')
if(!process.argv.includes('--sdk')){
 const code='((Math)=>{'+build('app.mjs','--minify','--format=iife')+'})(Object.create(globalThis.Math));'
 const out=p('../../outputs/Shanhai-Render-III.html')
 mkdirSync(path.dirname(out),{recursive:true})
 const license=readFileSync(p('../v10/Shanhai-X-src/LICENSE-three.txt'),'utf8')
 const gallery={pair:'data:image/jpeg;base64,'+readFileSync(p('frames/compare.jpg')).toString('base64')}
 const {frames}=JSON.parse(readFileSync(p('frames','stats.json')))
 for(const {jpeg,jpegHash} of frames){
  const raw=readFileSync(p('frames',jpeg))
  if(createHash('sha256').update(raw).digest('hex')!==jpegHash)throw Error(jpeg)
  gallery[jpeg.slice(0,-4)]='data:image/jpeg;base64,'+raw.toString('base64')
 }
 if(Object.keys(gallery).length!==13)throw Error('Incomplete frame set')
 const page=readFileSync(p('index.html'),'utf8').replace('/*CAPTURES*/',()=>JSON.stringify(gallery))
  .replace('/*APP*/',()=>code.replace(/<\/script/ig,'<\\/script')).replace('</body>',()=>'<!--\n'+license+'\n-->\n</body>')
 writeFileSync(out,page.replace(/[ \t]+$/gm,''))
 console.log(out,Buffer.byteLength(page),'bytes')
}
