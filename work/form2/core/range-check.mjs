import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generate} from './envelope.mjs'
import {humanProfile} from '../profiles/human.mjs'
import {beastProfile} from '../profiles/beast.mjs'

// Fast sweep of the four slider extrema. The independent envelope suite
// also checks directed edge pairs and vertex fans for the principal poses.
for(const profile of [humanProfile,beastProfile]){
 test(profile.name+' · 形体控件的十六组边界组合',()=>{
  const p=profile()
  for(let i=0;i<16;i++){
   const options={mass:i&8?.96:1.08,length:{forearmR:i&2?.9:1,spine:i&4?.96:1.04},
    rotations:{forearmR:[i&1?-Math.PI/9:0,0,0]}}
   const {geometry:g}=generate(p,options)
   try{
    const points=g.attributes.position,idx=g.index.array
    const parent=Int32Array.from({length:points.count},(_,i)=>i)
    function root(k){
     while(k!==parent[k]){parent[k]=parent[parent[k]];k=parent[k]}
     return k
    }
    for(let j=0;j<idx.length;j+=3){
     parent[root(idx[j])]=parent[root(idx[j+1])]=root(idx[j+2])
    }
    const msg=JSON.stringify(options)
    assert.ok(points.array.every(Number.isFinite),msg)
    assert.ok(parent.every((_,i)=>root(i)===root(0)),msg)
    assert.equal(points.count-idx.length/6,2,msg)
   }finally{g.dispose()}
  }
 })
}
