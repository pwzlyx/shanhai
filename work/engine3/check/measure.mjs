// Both engines use identical pixel metrics on lossless frame captures.
import {measure} from '../../engine1/check/measure.mjs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const base=fileURLToPath(new URL('../../desk-test/e3/frames/',import.meta.url))
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let rows=[],errors=[]
 try{({rows,errors}=await measure(resolve(base,process.argv[2]??'stable')))}
 catch(error){errors.push(error.message)}
 if(errors.length){
  console.log('**自检失败**\n\n'+errors.map(e=>'- '+e).join('\n')+'\n')
  process.exitCode=1
 }else console.log('**自检通过**　'+rows.length+' 组同参数 A → B，均非空且像素有变化。\n')
 if(rows.length)console.log([
  '| 机位 | 亮度 P05/50/95 | 黑截断 % | 白截断 % | 局部对比 | RGB 平均绝对差 |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',...rows,'',
  '箭头表示 A → B。亮度采用 0–255 的 Y′，截断统计纯黑、纯白像素。局部对比取每点与四向 4 像素邻点均值的亮度绝对差，再求平均。',
  '指标用于定位差异。画面优劣仍需对照原帧判断。'
 ].join('\n'))
}
