import {fileURLToPath} from 'node:url'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'

const cwd=fileURLToPath(new URL('.',import.meta.url))
const out=resolve(cwd,'../../desk-test/e4-present')
mkdirSync(out,{recursive:true})
const bin=resolve(cwd,'../../node_modules/.bin',process.platform==='win32'?'esbuild.cmd':'esbuild')
const exe=process.env.ESBUILD_BINARY_PATH||(existsSync(bin)?bin:resolve(cwd,'../../node_modules/darwin-arm64/bin/esbuild'))
const source=execFileSync(exe,['window.mjs','--bundle','--target=es2020','--minify','--format=iife','--legal-comments=inline'],
 {cwd,encoding:'utf8',shell:exe.endsWith('.cmd'),maxBuffer:4e6})
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>山海行 · 窗口采样对照</title>
<style>body{max-width:970px;margin:3rem auto;background:#101d1a;color:#efece2;font:16px/1.7 system-ui;padding:0 1rem}output,a{color:#dfbf85}canvas{width:48%}section{display:flex;gap:2%}pre{overflow:auto;font-size:15px}</style>
<h1>山海行 · 窗口采样对照</h1><p>左边沿用 03 的多采样窗口，右边使用 04 的单采样窗口。各自交替运行两代渲染器的时域与成像。请保持页面在前台。</p>
<section></section><p><output>正在准备</output>　<a hidden download="window.json">保存批次数据</a></p><pre></pre>
<script>${source.replace(/<\/script/ig,'<\\/script')}</script></html>`
writeFileSync(resolve(out,'index.html'),page)
console.log('Window test built at',out)
