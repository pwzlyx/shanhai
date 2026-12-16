// Reversible RGBA8 PNGs. No colour conversion, premultiplication or interpolation.
import {deflateSync,inflateSync,crc32} from 'node:zlib'
import assert from 'node:assert/strict'
const signature=Buffer.from([137,80,78,71,13,10,26,10])
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(tag,data){
 const bytes=Buffer.concat([Buffer.from(tag),data])
 return Buffer.concat([word(data.length),bytes,word(crc32(bytes))])
}
export function png(raw,n){
 const stride=4*n
 assert.equal(raw.length,n*stride)
 const body=Buffer.alloc((stride+1)*n)
 for(let row=0;row<n;row++)body.set(raw.subarray(row*stride,(row+1)*stride),row*(stride+1)+1)
 const header=Buffer.concat([word(n),word(n),Buffer.from([8,6,0,0,0])])
 return Buffer.concat([signature,chunk('IHDR',header),chunk('sRGB',Buffer.from([0])),
   chunk('IDAT',deflateSync(body,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
// Decoder for this writer's single unfiltered IDAT and fixed 8-bit colour layout.
export function decode(bytes,n){
 assert.deepEqual(bytes.subarray(0,8),signature)
 let cursor=8,raw
 for(const tag of ['IHDR','sRGB','IDAT','IEND']){
  const end=cursor+8+bytes.readUInt32BE(cursor)
  assert.equal(bytes.toString('ascii',cursor+4,cursor+8),tag)
  assert.equal(crc32(bytes.subarray(cursor+4,end)),bytes.readUInt32BE(end))
  const part=bytes.subarray(cursor+8,end)
  if(tag==='IHDR')assert.deepEqual(part,Buffer.concat([word(n),word(n),Buffer.from([8,6,0,0,0])]))
  if(tag==='IDAT')raw=inflateSync(part,{maxOutputLength:(4*n+1)*n})
  cursor=end+4
 }
 assert.equal(cursor,bytes.length)
 const stride=4*n,b=Buffer.alloc(n*stride)
 assert.equal(raw.length,b.length+n)
 for(let j=0;j<n;j++){
  const start=j*(stride+1)
  assert.equal(raw[start],0)
  b.set(raw.subarray(start+1,start+1+stride),j*stride)
 }
 return b
}
