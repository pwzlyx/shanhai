// Run with Node.js. Optional --ui also needs @mixmark-io/domino in the project's work directory.
'use strict'
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), assert=require('node:assert/strict')
const html=fs.readFileSync(path.join(__dirname,'observe.html'),'utf8'), src=html.match(/<script>([\s\S]*?)<\/script>/)[1]
const {decide,states}=vm.runInNewContext(src.split('let deck,log')[0]+';({decide,states})')
const trials=Array.from(states(),row=>Array.from(row))
assert.equal(new Set(trials.map(a=>a.join(''))).size,8)
assert.deepEqual(trials.map(decide),[3,2,3,2,1,1,0,0])
function possible(s,a,b){return new Set(trials.filter(x=>x[a]===s[a]&&x[b]===s[b]).map(decide)).size}
for(const s of trials){
  const important=s[0]?1:2
  assert.equal(possible(s,0,important),1)
  assert.equal(possible(s,0,3-important),2)
  assert.equal(possible(s,1,2),2)
  for(let i=0;i<3;i++){
    const other=s.slice();other[i]^=1
    assert.equal(decide(s)!==decide(other),i===0||i===important)
  }
}
for(const [a,b] of [[0,1],[0,2],[1,2]]){
  // Upper bound for a single uniformly drawn case with no memory of past trials.
  const correct=trials.reduce((sum,s)=>sum+1/possible(s,a,b),0)
  console.log('fixed',a,b,correct+'/8');assert.equal(correct,a===0?6:4)
}
console.log('8 independent cases, 24 single-factor flips, adaptive strategy 8/8')
if(process.argv.includes('--ui')){
 const dom=require(require.resolve('@mixmark-io/domino',{paths:[path.resolve(__dirname,'../../work')]}))
 const document=dom.createWindow(html).document,run=code=>vm.runInContext(code,ctx)
 const ctx=vm.createContext({document}), $=id=>document.getElementById(id)
 run(src)
 for(const blind of [false,true]){
  $('blind').checked=blind
  for(let i=0;i<8;i++){
    assert.equal($('choices').children[0].disabled,true)
    const state=run('deck[log.length]')
    $('views').children[0].click()
    $('views').children[state[0]?1:2].click()
    const expected=decide(state)
    $('choices').children[expected].click()
    assert.equal($('result').textContent.includes('实际'),!blind)
    assert.equal(run('log.length'),i+1)
    if(i===7){
      assert.equal($('rows').children.length,8)
      assert($('stats').textContent.includes('正确 8 / 8'))
    }
    $('next').click()
  }
 }
 console.log('DOM guided + delayed reveal OK')
}
