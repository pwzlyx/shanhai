import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
export const sha=b=>createHash('sha256').update(b).digest('hex')
export function pack(name,g,out){
 const p=g.attributes.position,n=g.attributes.normal,f=g.index
 assert(p.count===n.count&&p.array.every(Number.isFinite)&&n.array.every(Number.isFinite))
 assert(f.count%3===0&&f.array.every(i=>i>=0&&i<p.count))
 const bytes=Buffer.concat([p.array,n.array,Uint32Array.from(f.array)].map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)))
 out(name+'.bin',bytes)
 return {vertices:p.count,triangles:f.count/3,hash:sha(bytes)}
}
