// Check the published report independently of the live WebGL viewer.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dom=require('@mixmark-io/domino'),assert=require('node:assert/strict')
const html=fs.readFileSync(path.resolve(__dirname,'../../../outputs/Shanhai-Research-V.html'),'utf8')
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'device.json'),'utf8'))
const {document}=dom.createWindow(html.replace(/<script>[\s\S]*?<\/script>/g,''))
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document})
const find=id=>document.getElementById(id)
const buttons=Array.from(find('choices').children)
assert.equal(buttons.length,8)
assert.equal(document.querySelectorAll('#tasks tbody tr').length,5)
assert.equal(document.querySelectorAll('#perf tbody tr').length,data.routes.length)
assert.equal(document.querySelectorAll('#isolated tbody tr').length,data.micro.length*4)
assert.equal(document.querySelectorAll('#window tbody tr').length,2)
const ids=['gate','bank','gate','court','stone','valley','bank','path']
for(const [i,button] of buttons.entries()){
 button.onclick()
 assert.equal(button.getAttribute('aria-pressed'),'true')
 assert.equal(find('before').textContent,i<2?'初始光向':'渲染 03')
 assert.equal(find('after').textContent,i<2?'转动 −78°':'渲染 04')
 for(const [side,suffix] of [['left',i<2?'B':'A'],['right',i<2?'sun':'B']]){
  const jpg=fs.readFileSync(path.resolve(__dirname,'../frames',ids[i]+'-'+suffix+'.jpg'))
  assert(find(side).getAttribute('src')==='data:image/jpeg;base64,'+jpg.toString('base64'))
 }
 find('cut').value='65'
 find('cut').oninput()
 assert.equal(find('divider').style.left,'65%')
}
console.log('Report verified: eight pairs, slider, five tasks and three performance tables')
