<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>山海行 · 同机位观察室</title>
<style>
:root{color-scheme:dark;--ink:#101516;--paper:#eae8db;--gold:#e6c183;--line:#354141;--dim:#abb6af;--teal:#96c8b9;--mono:ui-monospace,"SF Mono",Consolas,monospace}
*{box-sizing:border-box}
body{margin:0;background:var(--ink);color:var(--paper);font:15px/1.6 system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
main{max-width:1400px;margin:auto;padding:20px 3.8vw 40px}header,.row,.toolbar,nav,.switch,.choices{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
header,.row{justify-content:space-between}
header{border-bottom:1px solid var(--line);padding:0 0 16px}h1,h2,h3,p,figure,dl,dd{margin:0}
h1,h2,h3{font-family:"Songti SC","Noto Serif CJK SC",serif;font-weight:600;line-height:1.35}
h1{font-size:clamp(23px,2.3vw,34px);letter-spacing:.08em}h2{font-size:22px}h3{font-size:18px;margin-bottom:6px}
em{font-style:normal;color:var(--gold)}small,dt,.sub{font-size:13px;color:var(--dim)}
.num,.tag,dd{font-family:var(--mono);font-variant-numeric:tabular-nums}
.tag{letter-spacing:.08em;font-size:12px;color:var(--teal)}
.brand{display:flex;align-items:center;gap:14px}
.stamp{font:16px/1.05 "Songti SC",serif;background:#944d36;text-align:center;padding:5px 7px;color:#fff2d7;box-shadow:inset 0 0 0 2px #b77c66,inset 0 0 0 3px #91402e}
button{cursor:pointer;font:inherit;font-size:14px;border:1px solid var(--line);background:transparent;color:#d5dbd3;border-radius:3px;padding:5px 12px}
button:hover{background:#34443f}
button[aria-pressed=true]{background:#e2bc80;color:#201e18;border-color:transparent}
:focus-visible{outline:2px solid var(--teal);outline-offset:3px}
nav{gap:6px;margin:18px 0}nav button{flex:1 1 auto}
.viewer{display:grid;grid-template-columns:minmax(0,1.92fr) minmax(335px,1fr);gap:clamp(18px,2vw,32px)}
#map{width:100%;height:auto;aspect-ratio:16/9;display:block;background:#080d0e;cursor:crosshair;touch-action:manipulation}
#hints{margin-top:6px}
aside{display:flex;flex-direction:column;gap:13px;align-self:center}
.choices button,.switch button{padding:4px 9px;font-size:13px}
.switch{gap:4px}
dl{display:grid;grid-template-columns:repeat(3,1fr);padding:10px 0;border-block:1px solid var(--line);gap:5px}
dd{font-size:clamp(16px,1.6vw,24px);color:#fff4db}
input{flex:1 1 80px;min-width:40px;margin:0;accent-color:var(--gold)}
#focus{color:var(--teal)}
#guide{color:#d8dacf}
#amount{color:var(--gold);font-family:var(--mono)}
.crops,.notes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.crops figure{background:#0a0f10;border:1px solid #2e3938}
.crops canvas{display:block;width:100%;height:clamp(160px,16vw,260px);object-fit:contain;image-rendering:pixelated}
figcaption{background:#1f2929;color:#dddccd;display:flex;justify-content:space-between;align-items:center;padding:7px 12px}
.section{border-top:1px solid var(--line);margin:19px 0 12px;padding-top:15px}
.notes{gap:24px;margin-top:18px;color:#c9d0cc;font-size:14px}
.notes p,.text{max-width:74ch}strong{color:var(--paper)}
.legal{margin-top:18px;color:#a9b5af;font-size:13px}
#err{color:#ffb194}
@media(max-width:930px){.viewer{grid-template-columns:1fr}aside{gap:10px}.notes{grid-template-columns:1fr;gap:15px}.viewer{gap:14px}.crops{gap:6px}}
@media(max-width:590px){main{padding:14px}.crops{grid-template-columns:1fr}.crops canvas{height:195px}nav button{flex-basis:21%;padding:5px 8px}.sub,small{font-size:12px}h2{font-size:19px}body{font-size:14px}}
</style>
<main>
<header><div class="brand"><span class="stamp">山<br>海</span><h1>同机位观察室</h1></div>
<span class="tag">山海行　/　V9 · V10　 &nbsp; 1280 × 720</span></header>
<nav id="views" aria-label="选择机位"></nav>
<noscript>请在浏览器启用 JavaScript 后打开本页。全部图像均已内嵌。</noscript>
<p id="err" role="alert"></p>
<div class="viewer">
<section>
<canvas id="map" width="1280" height="720" tabindex="0" aria-label="整帧取样。点击定位，方向键微调，按住 Shift 快移。"></canvas>
<div class="row sub" id="hints"><span>点击画面移动样窗，方向键逐像素微调，Shift 加速。</span><span class="num" id="coords"></span></div>
</section>
<aside>
<div class="row"><h2 id="title"></h2><div id="layers" class="switch" role="group" aria-label="总览图层"></div></div>
<div class="choices" id="regions" role="group" aria-label="预设取样位置"></div>
<div class="row"><span id="focus"></span><div id="sizes" class="switch" role="group" aria-label="样窗范围"></div></div>
<dl>
<div><dt>样窗像素</dt><dd id="dims"></dd></div>
<div><dt>占整帧</dt><dd id="area"></dd></div>
<div><dt>窗内差异占比</dt><dd id="amount"></dd></div>
</dl>
<div>
<div class="toolbar"><label for="threshold">差异阈值</label><input type="range" id="threshold" min="1" max="128" value="16"><output for="threshold" id="level" class="num"></output><button id="reset">复位</button></div>
<p class="sub" id="counts"></p>
</div>
<p id="guide"></p>
</aside>
</div>
<div class="row section"><h2>同窗比对</h2><span class="sub" id="scale"></span></div>
<div class="crops">
<figure><figcaption>V9 <span class="tag">原材质</span></figcaption><canvas id="c0" aria-label="V9 局部"></canvas></figure>
<figure><figcaption>V10 <span class="tag">新材质</span></figcaption><canvas id="c1" aria-label="V10 局部"></canvas></figure>
<figure><figcaption>V10 <span class="tag">灰模</span></figcaption><canvas id="c2" aria-label="V10 灰模局部"></canvas></figure>
</div>
<p class="legal">差分图用金色标出两版彩色帧中，任一 RGB 通道绝对差达到阈值的像素。三窗使用相同原图坐标，放大采用最近邻采样。灰模保留部分环境材质，也隐藏了长毛，只用来辨认大形。镜头、光照和遮挡均沿用既有截图。</p>
<div class="row section"><h2>从整帧到局部</h2><small>离屏审计　/　工作帧 PNG · 阈值 16</small></div>
<div class="notes">
<div><h3><em>01</em>　交锋时还看得到什么</h3><p>猎人外接框在交锋时高 261 像素，占全屏 2.46%。背跑时高 496 像素，占 11.36%。按身高 1.8 米粗估，交锋中 1 毫米只投影约 0.15 像素。近看纱线，退回交锋看肩袖轮廓和成片明暗。姿态和透视会改变局部比例。</p></div>
<div><h3><em>02</em>　先看承重，再看花斑</h3><p>交锋里，狰近侧前臂有 82.44% 的像素越过阈值，整帧为 10.17%，远岸也有 16.64%。条纹已换成斑纹，灰模下腕掌仍连成厚块。先分清哪一掌着地，再评毛色。环境和压缩也会制造差异，这些数字不能衡量好坏。</p></div>
<div><h3><em>03</em>　实测与局限</h3><p>交锋每帧绘制调用从 217 减至 214，三角形提交从 1,381,329 减至 1,381,323。背跑为 70 至 68 次、829,049 至 829,029 个。计数含重复绘制，无法推断帧率。工作帧来自离屏回放经 H.264 后抽帧，本页再经 JPEG 压缩，数字会有差异。</p></div>
</div>
<div class="row section"><h2>下一轮怎样盲评</h2><small>待执行 · 当前仅有带版本标识的静帧</small></div>
<div class="notes">
<div><h3>只动一个因素</h3><p>保留 V10 相机、步序、背景和曝光。先只替换肩腕掌形体和蒙皮，灰模通过后另测毛皮。为两版各录三段同输入的交锋和背跑，随机隐藏版本和左右顺序。</p></div>
<div><h3>先答，再揭晓</h3><p>先放正常镜距、原速片段，落掌前停住。请玩家指出承重侧和预计落点，写下理由与误判时刻，允许选择无差别。随后用侧面和慢放核实。只在放大时看出改善，继续调整形体。</p></div>
<div><h3>单列性能</h3><p>同一台设备固定分辨率和画质，预热后各放三遍，记下帧时中位数、第 95 百分位和卡顿位置。单人偏好单独标记。静态截图不能验证脚底漂移、动作时序或真机帧时。</p></div>
</div>
</main>
<script>
'use strict';
const SHOTS=/*SHOTS*/;
const R=/*REGIONS*/;
const W=1280,H=720,$=id=>document.getElementById(id);
const views={
 lock:['交锋','先沿前臂找到腕和爪，再切到灰模，看提起与压地的两掌能否分开。',{'狰 · 近臂':R.lock['zheng-near-arm'],'肩腕全形':[686,189,939,368],'落掌':[590,359,716,451],'猎人':R.lock.hunter,'背心':R.lock.shirt,'远岸':R.lock['far-bank-control']}],
 back:['背跑','把背心和交锋的同部位分别取样。辨认肩部轮廓与腰侧暗褶，从全身退回正常视距。',{'猎人':R.back.hunter,'背心':R.back.shirt,'肩线':[530,207,734,294],'脚底':[549,513,726,638],'远岸':R.back['far-bank-control']}],
 hide:['肩斑','从肩胛沿近臂看向腕掌。灰模下找关节，再看斑纹能否跟随形体转向。',{'肩臂':[392,220,732,587],'腰胯':[738,245,1020,488],'腕掌':[349,485,622,715]}],
 beast:['兽首','先比较鼻梁、颊侧与嘴角的层次，再看胡须和露齿会不会融成一团。',{'口鼻':[422,343,818,613],'眼眶':[491,281,632,393],'额角':[551,0,754,259]}],
 eye:['狰眼','在眼眶转折处检查毛向。鼻端大块高光会掩盖鼻孔边界。',{'近眼':[470,286,704,450],'鼻镜':[678,421,943,611],'面颊':[264,356,510,544]}],
 tails:['五尾','沿尾根数到五条分叉，再看逆光下的浅色尾端。',{'尾根':[486,404,780,593],'尾梢':[342,87,552,215],'五尾全形':[54,97,1183,536]}],
 fabric:['衣料','在交襟和肩口比较走线与受力方向。回到交锋后，能否分清布料与手臂的边界？',{'交襟':[506,154,767,422],'肩口':[410,174,586,370],'腰褶':[506,380,764,540]}],
 face:['面容','检查颧骨到下颌的转折能否在灰模中辨认。单帧看不出表情变化。',{'眼窝':[538,242,723,355],'下颌':[547,335,759,483],'发髻':[560,75,780,260]}],
 front:['正跑','分辨迎面跑动时两只前臂与躯干之间的间隙，注意肤色与衣口的边界。',{'肩肘':[511,198,779,386],'腰腹':[547,289,734,426],'脚底':[517,484,757,624]}],
 side:['侧跑','沿肩、肘、腕的前后遮挡观察摆臂，在脚底查看接触影。',{'摆臂':[513,192,753,404],'屈膝':[527,377,754,569],'脚底':[467,515,751,645]}],
 bank:['断岸','先看整岸轮廓，再与岩面近景互证，避免用近景纹理替代远处的体积判断。',{'断层':[373,191,841,421],'水线':[556,389,962,533],'植被':[13,73,353,316]}],
 stone:['岩面','沿受光顶部看向潮湿下沿。对照灰模，检查裂缝是色阶变化还是实际的块体分界。',{'岩缝':[333,194,882,423],'湿边':[444,414,935,569],'顶面':[442,55,955,224]}]
};
const map=$('map'),ctx=map.getContext('2d',{willReadFrequently:true});
const pct=f=>(100*f).toFixed(2)+'%',clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
let frame,layer=1,preset,zoom=1,rect,images,diff,heatmap,hist,revision=0;
function menu(id,labels,fn){
 const holder=$(id);holder.textContent='';
 labels.forEach((text,i)=>{const b=document.createElement('button');b.textContent=text;b.onclick=()=>fn(i);holder.appendChild(b)});
}
function mark(id,n){Array.from($(id).children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)))}
function imageOf(src){return new Promise((resolve,reject)=>{
 const im=new Image();
 im.onload=()=>im.naturalWidth===W&&im.naturalHeight===H?resolve(im):reject(Error('尺寸不符'));
 im.onerror=()=>reject(Error('无法解码图像'));im.src=src;
})}
function prepare(){
 const read=im=>{ctx.drawImage(im,0,0);return ctx.getImageData(0,0,W,H).data};
 const old=read(images[0]),now=read(images[1]);
 hist=new Uint32Array(256);diff=new Uint8Array(W*H);heatmap=ctx.createImageData(W,H);
 for(let i=0,j=0;i<diff.length;i++,j+=4){
  const d=diff[i]=Math.max(Math.abs(old[j]-now[j]),Math.abs(old[j+1]-now[j+1]),Math.abs(old[j+2]-now[j+2]));
  hist[d]++;heatmap.data[j+3]=255;
 }
}
function paint(){
 if(!images||!rect)return;
 const [x,y,w,h]=rect,t=Number($('threshold').value);
 if(layer===3){
  const data=heatmap.data;
  for(let i=0,j=0;i<diff.length;i++,j+=4){
   const d=diff[i];
   if(d>=t){data[j]=235;data[j+1]=133+Math.min(115,d);data[j+2]=83}
   else{data[j]=15;data[j+1]=25;data[j+2]=27}
  }
  ctx.putImageData(heatmap,0,0);
 }else ctx.drawImage(images[layer],0,0);
 ctx.fillStyle='rgba(7,14,16,.24)';
 for(const box of [[0,0,W,y],[0,y+h,W,H-y-h],[0,y,x,h],[x+w,y,W-x-w,h]])ctx.fillRect(...box);
 ctx.lineWidth=6;ctx.strokeStyle='#10201e';ctx.strokeRect(x-3,y-3,w+6,h+6);
 ctx.lineWidth=3;ctx.strokeStyle='#fce3a1';ctx.strokeRect(x-2,y-2,w+4,h+4);
 let count=0,total=0;
 for(let k=t;k<256;k++)total+=hist[k];
 for(let v=y;v<y+h;v++)for(let i=v*W+x;i<v*W+x+w;i++)count+=Number(diff[i]>=t);
 $('dims').textContent=w+'×'+h;$('area').textContent=pct(w*h/(W*H));$('amount').textContent=pct(count/(w*h));
 $('level').textContent=t+' / 255';
 $('counts').textContent='窗内 '+count.toLocaleString('zh-CN')+' 像素越线，整帧有 '+pct(total/(W*H))+' 越线。';
 $('coords').textContent='('+x+', '+y+') → ('+(x+w)+', '+(y+h)+')';
}
function updateScale(){
 if(!rect)return;
 const [x,y,w,h]=rect,c=$('c0');
 const ratio=Math.min(c.clientWidth/w,c.clientHeight/h);
 $('scale').textContent='三窗同步 · '+(ratio?'每个源像素显示为 '+ratio.toFixed(2)+' 个 CSS 像素':'取样范围一致');
}
function position(cx,cy,changed){
 if(!images)return;
 const [a,b,c,d]=Object.values(views[frame][2])[preset];
 const w=clamp(Math.round((c-a)*zoom),1,W),h=clamp(Math.round((d-b)*zoom),1,H);
 const x=clamp(Math.round(cx-w/2),0,W-w),y=clamp(Math.round(cy-h/2),0,H-h);
 rect=[x,y,w,h];
 $('focus').textContent=changed?'自选区域':Object.keys(views[frame][2])[preset];
 mark('regions',changed?-1:preset);mark('sizes',[2,1,.5].indexOf(zoom));
 for(let i=0;i<3;i++){
  const c=$('c'+i);c.width=w;c.height=h;c.getContext('2d').drawImage(images[i],x,y,w,h,0,0,w,h);
 }
 updateScale();paint();
}
function region(i){
 if(!images)return;
 preset=i;zoom=1;
 const [x,y,r,b]=Object.values(views[frame][2])[i];
 position((x+r)/2,(y+b)/2,false);
}
function adjust(i){
 if(!rect||!images)return;
 const [x,y,w,h]=rect;zoom=[2,1,.5][i];
 position(x+w/2,y+h/2,$('focus').textContent==='自选区域');
}
function selectLayer(i){layer=i;mark('layers',i);paint()}
async function show(name){
 const turn=++revision;frame=name;images=null;rect=null;$('err').textContent='';
 const [title,guide,regions]=views[name];
 mark('views',Object.keys(views).indexOf(name));$('title').textContent=title;$('guide').textContent=guide;
 menu('regions',Object.keys(regions),region);
 ctx.clearRect(0,0,W,H);
 for(let i=0;i<3;i++)$('c'+i).width=1;
 ['dims','area','amount','counts','coords','scale','focus'].forEach(id=>$(id).textContent='…');
 try{
  const fresh=await Promise.all(SHOTS[name].map(imageOf));
  if(turn!==revision)return;
  images=fresh;prepare();region(0);
 }catch(e){if(turn===revision)$('err').textContent='该机位暂不可用。'+e.message}
}
map.onclick=e=>{
 if(!images)return;
 const a=map.getBoundingClientRect();
 position((e.clientX-a.left)*W/a.width,(e.clientY-a.top)*H/a.height,true);
};
map.onkeydown=e=>{
 const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(!step||!rect)return;
 e.preventDefault();const [x,y,w,h]=rect,n=e.shiftKey?12:1;
 position(x+w/2+n*step[0],y+h/2+n*step[1],true);
};
menu('views',Object.values(views).map(s=>s[0]),i=>show(Object.keys(views)[i]));
menu('layers',['V9','V10','灰模','差分'],selectLayer);
menu('sizes',['扩窗','原窗','缩窗'],adjust);
$('threshold').oninput=()=>selectLayer(3);
$('reset').onclick=()=>{$('threshold').value='16';selectLayer(1);region(0)};
window.addEventListener('resize',updateScale);
selectLayer(1);
const ready=show('lock');
</script>
</html>
