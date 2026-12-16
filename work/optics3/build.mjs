import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {sha} from '../optics2/mesh.mjs'
import {pack} from '../optics2/mesh.mjs'
import {subject} from './subjects.mjs'
const here=dirname(fileURLToPath(import.meta.url)),p=f=>resolve(here,f),read=f=>readFileSync(p(f),'utf8')
const exe=process.env.ESBUILD_BINARY_PATH||[p('../node_modules/.bin/esbuild'),p('../node_modules/darwin-arm64/bin/esbuild')].find(existsSync)||'esbuild'
const bundle=f=>execFileSync(exe,[f,'--bundle','--minify','--format=iife','--platform=browser','--target=es2022','--define:import.meta.url=undefined','--alias:node:assert/strict=./no-files.mjs','--alias:node:fs=./no-files.mjs','--alias:node:crypto=./no-files.mjs'],{cwd:here,encoding:'utf8',maxBuffer:1e7}).replace(/<\/script/ig,'<\\/script')
const sections=JSON.parse(read('sections.json'))
const report=JSON.parse(read('results.json')),assets={}
for(const [k,h] of Object.entries(report.hashes))assert.equal(sha(readFileSync(p(k+'.mjs'))),h)
for(const [id,r] of Object.entries(report.targets)){
 const raw=subject(id).mesh
 const info=pack(id,raw,(_,bytes)=>assets[id]=gzipSync(bytes,{level:9}).toString('base64'))
 assert.deepEqual(info,r.geometries.source)
 raw.dispose()
}
const w=bundle('worker.mjs'),app=bundle('app.mjs')
const html=read('index.html').replace('__DATA__',()=>JSON.stringify({report,assets,sections}).replaceAll('<','\\u003c'))
 .replace('__WORKER__',()=>w).replace('__APP__',()=>app)
 .replace('__LICENSE__',()=>['../v10/Shanhai-X-src/LICENSE-three.txt','../visual1/hunter/LICENSE-scan.txt'].map(s=>read(s).replaceAll('--','—')).join('\n'))
 .replace(/[ \t]+$/gm,'')
mkdirSync(p('../../outputs'),{recursive:true})
writeFileSync(p('../../outputs/Shanhai-Research-IX.html'),html)
console.log('Offline viewer',Buffer.byteLength(html),'bytes, worker',w.length)
