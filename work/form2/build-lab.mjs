import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {humanProfile} from './profiles/human.mjs'
import {beastProfile} from './profiles/beast.mjs'
const path=name=>fileURLToPath(new URL(name,import.meta.url))
const read=name=>readFileSync(path(name),'utf8')
const exe=process.env.ESBUILD_BINARY_PATH||['../node_modules/.bin/esbuild','../node_modules/darwin-arm64/bin/esbuild'].map(path).find(existsSync)||'esbuild'
const js=execFileSync(exe,['lab.mjs','--bundle','--minify','--legal-comments=inline','--format=iife','--target=es2022'],{cwd:path('.'),encoding:'utf8',maxBuffer:8e6})
const profiles={human:humanProfile(),zheng:beastProfile()}
const html=read('lab.html')
 .replace('/*APP*/',()=>js.replace(/<\/script/ig,'<\\/script'))
 .replace('/*DATA*/',()=>JSON.stringify(profiles).replaceAll('<','\\u003c'))
 .replace('</body>',()=>'<!--\n'+read('../v10/Shanhai-X-src/LICENSE-three.txt').replaceAll('--','—')+'\n-->\n</body>')
 .replace(/[ \t]+$/gm,'')
const dest=path('../../outputs/Shanhai-Model-Lab.html')
writeFileSync(dest,html)
console.log(dest,Buffer.byteLength(html),'bytes')
