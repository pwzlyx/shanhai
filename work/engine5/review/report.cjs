// Check the published report independently of the live WebGL viewer.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dom=require('@mixmark-io/domino'),assert=require('node:assert/strict')
const html=fs.readFileSync(path.resolve(__dirname,'../../../outputs/Shanhai-Research-VI.html'),'utf8')
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'device.json'),'utf8'))
const {document}=dom.createWindow(html.replace(/<script>[\s\S]*?<\/script>/g,''))
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document})
const find=id=>document.getElementById(id)
const buttons=Array.from(find('choices').children)
assert.equal(buttons.length,6)
assert.equal(document.querySelectorAll('#tasks tbody tr').length,5)
assert.equal(document.querySelectorAll('#perf tbody tr').length,data.routes.length)
assert.equal(document.querySelectorAll('#isolated tbody tr').length,data.economy.length/2)
assert(find('film').getAttribute('src').startsWith('data:video/mp4;base64,'))
const ids=['bank','grove','portrait','path','valley','gate']
for(const [i,button] of buttons.entries()){
 button.onclick()
 assert.equal(button.getAttribute('aria-pressed'),'true')
 assert.equal(find('before').textContent,'渲染 04')
 assert.equal(find('after').textContent,'渲染 05')
 for(const [side,suffix] of [['left','A'],['right','B']]){
  const jpg=fs.readFileSync(path.resolve(__dirname,'../frames',ids[i]+'-'+suffix+'.jpg'))
  assert(find(side).getAttribute('src')==='data:image/jpeg;base64,'+jpg.toString('base64'))
 }
 find('cut').value='65'
 find('cut').oninput()
 assert.equal(find('divider').style.left,'65%')
}
console.log('Report verified: six pairs, slider, video, five modules and two performance tables')
