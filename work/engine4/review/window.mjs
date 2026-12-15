// Separate WebGL contexts are required to test the window sample count.
// Render the same pair of kernels in both contexts to expose interaction
// between the shader change and window antialiasing.
import * as T from 'three'
import {isolated} from './bench.mjs'

const lines=document.querySelector('pre'),message=document.querySelector('output')
const rows=[],contexts=[]
function makeWindow(antialias){
 const canvas=document.createElement('canvas')
 document.querySelector('section').append(canvas)
 const context=canvas.getContext('webgl2',{antialias,alpha:false})
 if(!context)throw Error('需要 WebGL 2')
 const renderer=new T.WebGLRenderer({canvas,context,antialias})
 const samples=context.getParameter(context.SAMPLES)
 if(!!context.getContextAttributes().antialias!==antialias||antialias!==(samples>1))
  throw Error('设备没有提供所需的两种窗口采样模式')
 contexts.push(renderer)
 return {renderer,samples}
}
async function compare(){
 const aa=makeWindow(true),single=makeWindow(false)
 lines.textContent='轮次  画幅  窗口样本数  时域03  时域04  成像03  成像04  （毫秒）\n'
 for(let r=1;r<=3;r++)for(const w of r%2?[1280,1920]:[1920,1280]){
  for(const mode of (r+(w===1280?0:1))%2?[aa,single]:[single,aa]){
   const sample=await isolated(mode.renderer,w,w*9/16,(i,n)=>{
    message.textContent='第 '+r+' 轮　'+w+' 宽　'+mode.samples+' 样本　'+i+' / '+n
   },()=>document.hidden)
   const keys=['时域-03','时域-04','成像-03','成像-04']
   if(!sample.hdr||sample.stats.some(s=>s.count!==20))throw Error('缺少 HDR 或有效查询')
   const results=keys.map(k=>sample.stats.find(s=>s.key===k))
   rows.push({round:r,samples:mode.samples,...sample})
   lines.textContent+=[r,w,mode.samples,...results.map(s=>s.median.toFixed(4))].join('    ')+'\n'
  }
 }
 const save=document.querySelector('a')
 save.href=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}))
 save.hidden=false;message.textContent='窗口对照完成'
}
compare().catch(e=>message.textContent=e.message).finally(()=>contexts.forEach(x=>x.dispose()))
