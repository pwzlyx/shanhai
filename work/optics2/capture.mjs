// Loopback-only, fixed asset names and fixed raster size. Never serves the project tree.
import {createServer} from 'node:http'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const lib=dirname(createRequire(import.meta.url).resolve('three'))
const dir=resolve(process.argv[2]||'work/desk-test/optics2')
const out=resolve(dir,'realtime')
mkdirSync(out,{recursive:true})
const cfg=readFileSync(resolve(dir,'settings.json'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const {size,cameras,geometries}=JSON.parse(cfg)
const files=new Map([
 ['/settings.json',['application/json',cfg]],
 ['/realtime.mjs',['text/javascript',readFileSync(fileURLToPath(new URL('realtime.mjs',import.meta.url)))]],
 ...['three.module.js','three.core.js'].map(f=>['/'+f,['text/javascript',readFileSync(resolve(lib,f))]]),
 ['/', ['text/html; charset=utf-8','<!doctype html><meta charset="utf-8"><title>山海行 · 实时采集</title><body><p id="s">载入校准对象</p><script type=module src="/realtime.mjs"></script>']]
])
const allow=new Set()
for(const [name,g] of Object.entries(geometries)){
 const data=readFileSync(resolve(dir,name+'.bin'))
 if(hash(data)!==g.hash)throw Error('stale mesh '+name)
 files.set('/'+name+'.bin',['application/octet-stream',data])
 for(const c of cameras){
  if(name==='sphere'&&c!==cameras[0])continue
  for(const mode of ['real','vis'])allow.add(name+'-'+c.id+'-'+mode)
 }
}
const port=57439,host='127.0.0.1:'+port,origin='http://'+host,bytes=size*size*4
const seen={}
createServer(async(req,res)=>{
 const fail=()=>{res.writeHead(400);res.end('rejected')}
 res.setHeader('Cache-Control','no-store')
 if(req.headers.host!==host)return fail()
 if(req.method==='GET'&&files.has(req.url)){
  const [type,body]=files.get(req.url)
  res.setHeader('Content-Type',type);res.end(body);return
 }
 if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
 const name=req.url.slice(6)
 if(req.method!=='POST'||!req.url.startsWith('/save/')||!allow.has(name)||req.headers.origin!==origin||
    +req.headers['content-length']!==bytes||!/^180-\d{1,2}$/.test(req.headers['x-capture']||''))return fail()
 try{
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  const data=Buffer.concat(chunks)
  if(data.length!==bytes)return fail()
  writeFileSync(resolve(out,name+'.rgba'),data)
  seen[name]=hash(data)
  console.log(name,Object.keys(seen).length+'/'+allow.size)
  if(Object.keys(seen).length===allow.size){
   writeFileSync(resolve(out,'capture.json'),JSON.stringify({config:hash(cfg),threeAndSamples:req.headers['x-capture'],hashes:seen}))
  }
  res.end('ok')
 }catch{fail()}
}).listen(port,'127.0.0.1',()=>console.log(origin))
