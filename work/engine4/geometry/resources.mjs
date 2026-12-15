// Three r180 consumes Math.random for UUIDs. Route only synchronous built-in
// constructors through a private stream, keeping gameplay's generator intact.
// No user callbacks or scene events may run inside this helper.
let state=0x45b0d9ae
const uuid=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
export function allocate(Type,...args){
 const saved=Math.random
 try{Math.random=uuid;return new Type(...args)}
 finally{Math.random=saved}
}
