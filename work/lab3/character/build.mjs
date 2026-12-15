import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
const cwd=fileURLToPath(new URL('.',import.meta.url))
const local=path.resolve(cwd,'../../node_modules/.bin',process.platform==='win32'?'esbuild.cmd':'esbuild')
const exe=process.env.ESBUILD_BINARY_PATH||(existsSync(local)?local:path.resolve(cwd,'../../node_modules/darwin-arm64/bin/esbuild'))
const code=execFileSync(exe,['app.mjs','--bundle','--minify','--target=es2020','--legal-comments=inline','--format=iife'],{cwd,encoding:'utf8',maxBuffer:4e6,shell:exe.endsWith('.cmd')})
const out=path.resolve(cwd,'../../../outputs/Shanhai-Zheng-Lab.html')
mkdirSync(path.dirname(out),{recursive:true})
const license=readFileSync(path.resolve(cwd,'../../v10/Shanhai-X-src/LICENSE-three.txt'),'utf8')
const page=readFileSync(path.join(cwd,'index.html'),'utf8').replace('/*__LAB__*/',()=>code.replace(/<\/script/ig,'<\\/script')).replace('</body>',()=>'<!--\n'+license+'\n-->\n</body>')
writeFileSync(out,page.replace(/[ \t]+$/gm,""))
console.log(out,Buffer.byteLength(page),'bytes')
