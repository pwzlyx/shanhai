const $=id=>document.getElementById(id)
const {r,t,imgs}=JSON.parse($('data').textContent)
const view={angle:'oblique',mode:'mask',engine:'real',subject:'human',tabs:'study'}
let zoom=false,source=false
const fmt=n=>n.toFixed(2)
const pct=v=>fmt(v*100)+'%'
const presets=[['mask','real','只用轮廓'],['mask','vis','轮廓＋自遮挡'],['depth','real','轮廓＋深度'],['depth','vis','深度重建＋自遮挡']]
const modes={mask:'只用轮廓',depth:'轮廓＋深度'}
const row=list=>'<tr>'+list.map(x=>'<td>'+x+'</td>').join('')+'</tr>'
for(const k in modes){
 const g=r.average[k]
 $('shapeTable').innerHTML+=row([modes[k],r.cfg.geometries[k].triangles.toLocaleString('en-US'),pct(g.iou),fmt(g.depthMeanMM)+' mm',fmt(g.normalMeanDeg)+'°'])
}
for(const [mode,engine,name] of presets)$('gainTable').innerHTML+=row([name,...r.held.map(id=>fmt(r.byView[id][mode][engine].BC)),fmt(r.average[mode][engine].BC)])
$('calib').textContent='校准球实时与离线的亮度差为 '+fmt(r.calibration['sphere-oblique'].baseToPath.mae)+'，同一扫描斜前视角用不同随机种子离线复算的差为 '+fmt(r.repeat.mae)+'。这两项用各自前景并集。'
function card(id,label,caption,sub){
 const btn=document.createElement('button')
 btn.className='tile'
 btn.innerHTML='<span class="view'+(id.endsWith('error')?' error':'')+'"><img alt=""><b class="tag">'+label+'</b></span><span class="cap">'+caption+'<small>'+sub+'</small></span>'
 const img=btn.querySelector('img')
 img.alt=label+' '+caption
 img.dataset.view=view.angle
 img.src=imgs[id]
 btn.setAttribute('aria-label','查看大图 '+label+' '+caption)
 btn.onclick=()=>{
  const full=$('large').querySelector('img')
  full.src=img.src
  full.alt=img.alt
  full.style.background=id.endsWith('error')?'#192124':'#808080'
  $('large').querySelector('span').textContent=img.alt+'　'+sub
  $('large').showModal()
 }
 $('images').append(btn)
}
const values=items=>'<div class="values">'+items.map(([value,unit,label])=>'<div><b>'+value+'</b><i>'+unit+'</i><small>'+label+'</small></div>').join('')+'</div>'
const bars=(items,max=14)=>items.map(([title,v])=>'<div class="bar"><span>'+title+'<b>'+fmt(v)+'</b></span><em><u style="width:'+Math.min(v*100/max,100)+'%"></u></em></div>').join('')
const caption=t=>'<div class="eyebrow">'+t+'</div>'
const note=t=>'<p class="note">'+t+'</p>'
function render(){
 const {tabs,angle,mode,engine,subject}=view
 const body=tabs==='body',study=tabs==='study'
 const cam=r.cfg.cameras.find(c=>c.id===angle)
 const a=r.average,f=r.byView[angle]
 for(const id of Object.keys(view)){
  for(const button of $(id).querySelectorAll('[data-v]')){
   button.setAttribute('aria-pressed',button.dataset.v===view[id])
   button.hidden=body&&button.dataset.v==='front'
  }
 }
 for(const id of ['mode','engine'])$(id).parentElement.hidden=!study
 $('subject').parentElement.hidden=!body
 $('images').replaceChildren()
 $('images').classList.toggle('zoom',zoom&&!body)
 $('zoom').textContent=body?(source?'恢复重建图':'左列换成原始基体'):(zoom?'恢复完整画幅':'同步放大面部')
 $('view').textContent=(cam.role==='train'?'已见角度 · 不计入均值':'留出视角 '+(1+r.held.indexOf(angle))+' / 3')+'　·　'+cam.yaw+'° / '+cam.pitch+'°'
 $('hint').textContent=body?'左列为离线灰模，右列为深度误差':'640 × 640　点击任一画面查看大图'
 $('legend').hidden=!body
 if(study){
  const g=r.shape.errors[angle][mode],m=f[mode][engine],e=engine==='vis'?'实时＋自遮挡':'实时'
  const label=modes[mode]
  const frame=(shape,kind)=>[shape,angle,kind].join('-')
  card(frame('scan',engine),'A','扫描原件',e)
  card(frame('scan','path'),'B','扫描原件','离线参考')
  card(frame(mode,engine),'C',label,e)
  card(frame(mode,'path'),'D',label,'离线参考')
  $('title').textContent='模型与渲染，各丢了什么？'
  $('about').textContent='上下对比扫描和重建，左右对比实时和离线渲染。切换到「轮廓＋深度」，看眼窝、口鼻和下颌怎样变化。'
  $('numbers').innerHTML=caption('当前机位　·　重建相对扫描原件')+
    values([[pct(g.iou),'','轮廓交并比'],[fmt(g.depthMeanMM),' mm','平均深度差'],[fmt(g.normalMeanDeg),'°','平均法线夹角']])+
    caption('当前机位　·　平均亮度差，越小越接近')+
    bars([['A → C　实时换模型',m.AC],['B → D　离线换模型',m.BD],['A → B　原件换渲染器',m.AB],['C → D　重建换渲染器',m.CD]])+
    note('同机位、同材质、同光源。亮度码值范围为 0 至 255。')
  $('lesson').innerHTML=angle==='front'?'<strong>正面是已见角度。</strong> 只用轮廓时，正面外形几乎重合，眼窝和面颊仍有明显误差。请切回斜前、侧面或俯视复核。':
    '<strong>三个留出机位的均值</strong>　只改变重建输入，实时画面与扫描原件的亮度差从 '+fmt(a.mask.real.AC)+' 降至 '+fmt(a.depth.real.AC)+'。两版面数相差不到 1%。'
 }else if(!body){
  const list=presets.map(([k,e,title],i)=>{
   const score=f[k][e].BC
   card([k,angle,e].join('-'),'ABCD'[i],title,fmt(score))
   return [title,score]
  })
  $('title').textContent='哪一步改变了画面？'
  $('about').textContent='四张都是实时画面。向下增加表面深度观测，向右加入自遮挡。统一与扫描原件的离线参考比较。'
  $('numbers').innerHTML=caption('当前机位　·　与离线原件的平均亮度差')+bars(list)+note('下方为三个留出机位的均值，正面不参与统计。')+
    values([[fmt(a.mask.real.BC),'','两项都未加'],[fmt(a.depth.real.BC),'','只加深度'],[fmt(a.depth.vis.BC),'','两项都加入']])
  $('lesson').innerHTML='<strong>两个环节都有限制。</strong> 只加自遮挡，均值为 '+fmt(a.mask.vis.BC)+'，缺失的五官结构没有恢复。只加几何信息，鼻下和下颌的遮挡仍然缺失。'
 }else{
  const b=t[subject],obs=b.views[angle],m=b.mean
  const who=subject==='human'?'行山者':'狰'
  for(const k of ['mask','depth']){
   const top=k==='mask'
   card([subject,source?'source':k,angle,'path'].join('-'),top?'A':'C',source?'原始基体':modes[k],'离线灰模')
   card([subject,k,angle,'error'].join('-'),top?'B':'D',modes[k],fmt(obs[k].depthMeanMM)+' mm')
  }
  $('title').textContent=who+'的形体能保留多少？'
  $('about').textContent='用现有基体当作已知目标，先投影再重建。'+(source?'左列均为原件。右列从上到下分别显示轮廓重建和深度重建的误差。':'上排只用轮廓，下排增加深度。右列标出与原始基体不吻合的部位。')
  const list=[['只用轮廓',obs.mask.depthMeanMM],['轮廓＋深度',obs.depth.depthMeanMM]]
  $('numbers').innerHTML=caption('当前机位　·　沿视线的平均深度差（毫米）')+
   bars(list,Math.max(...r.held.map(id=>b.views[id].mask.depthMeanMM))*1.05)+
   '<table><thead><tr><th>三机位均值</th><th>轮廓</th><th>轮廓＋深度</th></tr></thead><tbody>'+
   row(['深度差',fmt(m.mask.depthMeanMM)+' mm',fmt(m.depth.depthMeanMM)+' mm'])+
   row(['轮廓交并比',pct(m.mask.iou),pct(m.depth.iou)])+
   row(['法线夹角',fmt(m.mask.normalMeanDeg)+'°',fmt(m.depth.normalMeanDeg)+'°'])+'</tbody></table>'
  $('lesson').innerHTML='<strong>只用轮廓时出现 '+(b.meshes.mask.componentTriangles.length-1)+' 个独立碎片。</strong> 加入深度后，重建结果为一个闭合体。此处只检验结构保留能力，不评价基体与原画是否相符。'
 }
}
for(const id of Object.keys(view))$(id).addEventListener('click',event=>{
 const target=event.target.closest('[data-v]')
 if(!target)return
 view[id]=target.dataset.v
 if(view.tabs==='body'&&view.angle==='front')view.angle='oblique'
 if(id==='tabs'){
  source=zoom=false
  const hash='#'+view.tabs
  if(location.hash!==hash)location.hash=hash
 }
 render()
})
$('close').onclick=()=>$('large').close()
$('large').onclick=e=>{if(e.target===$('large'))$('large').close()}
$('zoom').onclick=()=>{if(view.tabs==='body')source=!source;else zoom=!zoom;render()}
$('jump').onclick=()=>{$('methods').open=true;$('methods').scrollIntoView({block:'start'})}
function onPage(){
 const page=location.hash.slice(1)
 view.tabs=['body','gain'].includes(page)?page:'study'
 if(view.tabs==='body'&&view.angle==='front')view.angle='oblique'
 source=zoom=false
 render()
}
window.addEventListener('hashchange',onPage)
onPage()
