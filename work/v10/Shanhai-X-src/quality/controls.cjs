const fs=require('fs'),assert=require('assert'),vm=require('vm')
// Only simulate inputs and inspect interface state in our own offline build.
// No pixels are rendered and no native graphics driver is required here.
function createCanvas(width,height){
 const gradient=()=>({addColorStop(){}})
 const ctx=new Proxy({
  createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:gradient,createRadialGradient:gradient
 },{get(obj,k){return k in obj?obj[k]:()=>{}}})
 return {width,height,getContext:()=>ctx}
}
const page=fs.readFileSync(require('node:path').join(__dirname,'..','Shanhai-X.html'),'utf8')
const wnd=require('@mixmark-io/domino').createWindow(page)
const doc=wnd.document,$=id=>doc.getElementById(id)
const raf=[],handlers={},log={}
const constants={},defs={};let seq=1,draws=0,now=16,uid=0
const gl=new Proxy({
 canvas:$('world'), getExtension:()=>null,getContextAttributes:()=>({alpha:true}),
 getShaderPrecisionFormat:()=>({precision:23,rangeMax:127,rangeMin:127}),
 getParameter(a){
 let k=defs[a];if(k=='VERSION')return 'WebGL 2.0';if(['VIEWPORT','SCISSOR_BOX'].includes(k))return [0,0,1280,720]
 if(k=='MAX_TEXTURE_SIZE')return 16384;if(k=='MAX_VIEWPORT_DIMS')return [16384,16384]
 return 16
 },
 getShaderParameter:()=>true,getProgramParameter:(p,a)=>defs[a]==='LINK_STATUS'?true:0,
 getShaderInfoLog:()=>'',getProgramInfoLog:()=>'',getUniformLocation:()=>null,getAttribLocation:()=>-1,
 createShader:type=>({type}),shaderSource:(s,t)=>{s.shader=t},attachShader:(p,s)=>{p[defs[s.type]]=s.shader},
 linkProgram:p=>{log[uid++]=p},checkFramebufferStatus:()=>gl.FRAMEBUFFER_COMPLETE,
},{get(t,k){
 if(k in t)return t[k]
 if(/^[A-Z0-9_]+$/.test(k)){
 if(!constants[k]){constants[k]=seq;defs[seq++]=k}return constants[k]
 }
 return (...args)=>{if(k.startsWith('create'))return {};if(k.startsWith('draw'))draws++}
}})
const orig=doc.createElement.bind(doc)
doc.createElement=(k,...args)=>k==='canvas'?createCanvas(32,32):orig(k,...args)
Object.defineProperty($('film'),'getContext',{value:()=>createCanvas(1280,720).getContext('2d')})
Object.defineProperty($('world'),'getContext',{value:()=>gl})
$('world').focus=()=>{}
$('float').replaceChildren=()=>{$('float').innerHTML=''}
let storage={}
const env={console,innerWidth:1280,innerHeight:720,document:doc,localStorage:{getItem:k=>storage[k],setItem:(k,v)=>{storage[k]=v}},performance,requestAnimationFrame:f=>raf.push(f),cancelAnimationFrame:()=>{},setTimeout,clearTimeout,devicePixelRatio:1,addEventListener:(name,f)=>{(handlers[name]||=[]).push(f)},removeEventListener(){},URL,TextDecoder,TextEncoder,Blob,AbortController,fetch(){throw Error('offline')}}
env.window=env;env.self=env;env.navigator={userAgent:'Test'}
function key(code,pressed=true){for(let f of handlers[pressed?'keydown':'keyup'])f({code,target:$('world'),preventDefault(){}})}
function step(n=1){for(let i=0;i<n;i++){now+=1000/60;raf.shift()(now)}}
try{
 for(const script of Array.from(doc.querySelectorAll('script')))vm.runInNewContext(script.textContent,env)
 step(2);assert($('load').hidden);console.log('Title ok',draws,uid)
 const tapKey=k=>{key(k);key(k,false);step()}
 assert.equal($('garment').textContent,'练功服')
 tapKey('KeyG');assert.equal($('garment').textContent,'战甲')
 $('outfit').onclick();step();assert.equal($('garment').textContent,'练功服')
 tapKey('KeyY');assert(!$('drill').hidden)
 tapKey('KeyG');assert.equal($('garment').textContent,'战甲')
 tapKey('Digit4');tapKey('Digit1');assert.equal($('drill0').getAttribute('aria-pressed'),'true')
 tapKey('Escape');assert($('drill').hidden);assert.equal($('garment').textContent,'战甲')
 key('KeyI');step(34);assert(!$('frameMeter').hidden);assert($('frameMeter').textContent.includes('60 FPS'))
 key('KeyI');assert($('frameMeter').hidden);console.log('Frame statistics passed')
 $('study').onclick();step(3);assert(!$('observatory').hidden);assert($('intro').hidden)
 const canvas=$('world')
 function mouse(type,data){let ev=doc.createEvent('Event');ev.initEvent(type,true,true);Object.assign(ev,data);canvas.dispatchEvent(ev)}
 for(let j=0;j<8;j++){
  $('view'+j).onclick();step(3);assert.equal($('view'+j).getAttribute('aria-pressed'),'true')
  if(j>=4)assert.equal($('view'+j).textContent,['断岸','五尾','衣料','面容'][j-4])
  tapKey('Digit0');assert.equal($('clay').getAttribute('aria-pressed'),'true')
  $('clay').onclick();step(1);assert.equal($('clay').getAttribute('aria-pressed'),'false')
  if(j===1){
   assert.equal($('view1').textContent,'人物')
   tapKey('KeyG');assert.equal($('garment').textContent,'练功服')
   assert.equal($('view1').getAttribute('aria-pressed'),'true')
  }
  mouse('pointerdown',{button:0,pointerId:110,clientX:701,clientY:313})
  mouse('pointermove',{pointerId:110,clientX:251,clientY:212})
  mouse('pointerup',{pointerId:110,clientX:251,clientY:212})
  mouse('wheel',{deltaY:180});step(1)
  key('KeyQ');key('KeyQ',false);step(3);assert($('quality').textContent==='流畅画质')
  $('quality').onclick();step(2);assert($('quality').textContent==='高画质')
 }
 key('ArrowRight');key('ArrowRight',false);step(2);assert.equal($('view0').getAttribute('aria-pressed'),'true')
 key('ArrowLeft');key('ArrowLeft',false);step(2);assert.equal($('view7').getAttribute('aria-pressed'),'true')
 key('Escape');key('Escape',false);step(2);assert($('observatory').hidden);assert(!$('intro').hidden)
 key('KeyC');key('KeyC',false);step(2);assert(!$('observatory').hidden)
 $('unfold').onclick();step(1);assert($('observatory').hidden)
 console.log('Inspection, all eight views + clay, orbit, wheel, quality and menu transitions passed')
 $('help').onclick();assert(!$('guide').hidden);assert($('cameraPanel').hidden);$('primary').onclick()
 $('training').onclick();step(2)
 assert(!$('soloBanner').hidden&&$('boss').hidden&&$('offscreen').hidden)
 assert(!$('soloSelect').hidden)
 tapKey('Digit1');step(78)
 assert.equal($('clock').textContent,'00:00');assert($('soloBanner').textContent.includes('0.4×'))
 step(80);assert.equal($('clock').textContent,'00:01')
 tapKey('Digit1');assert.equal($('soloBanner').textContent,'自由练习')
 for(const angle of ['侧面跟拍','正面跟拍','背后跟拍','自由练习']){
  tapKey('KeyO');assert.equal($('soloBanner').textContent,angle)
 }
 tapKey('KeyO');tapKey('KeyV');assert.equal($('soloBanner').textContent,'自由练习')
 tapKey('KeyO');tapKey('KeyZ');assert.equal($('soloBanner').textContent,'自由练习')
 tapKey('KeyU');assert(doc.body.classList.contains('panorama'))
 tapKey('KeyU');assert(!doc.body.classList.contains('panorama'))
 const turn=()=>{for(let i=0;i<3;i++)for(const f of handlers.mousemove)f({target:canvas,movementX:180,movementY:34})
  mouse('wheel',{deltaY:120});step(14)}
 // In training the opponent marker remains hidden. Its angle is still
 // computed when the distant anchor would project outside the viewport.
 function pointedAway(){
  $('offscreen').style.transform=''
  step()
  return $('offscreen').style.transform.includes('rotate(')
 }
 assert.equal($('shotName').textContent,'标准镜头')
 for(const name of ['全身','近肩','标准','全身','近肩']){
  tapKey('KeyV')
  assert.equal($('shotName').textContent,name+'镜头')
  assert.equal($('shotSelect').textContent,'镜头 · '+name)
 }
 tapKey('KeyZ');assert.equal($('notice').textContent,'镜头回正');step(40)
 assert(!pointedAway())
 turn();assert(pointedAway())
 tapKey('KeyZ');step(50);assert(!pointedAway())
 tapKey('KeyN');assert.equal($('cameraShake').getAttribute('aria-pressed'),'false')
 assert.equal($('notice').textContent,'镜头震动已关闭')
 turn()
 assert(pointedAway())
 tapKey('KeyU')
 const beforePause=$('offscreen').style.transform
 tapKey('KeyP');assert(!doc.body.classList.contains('panorama'))
 assert(!$('cameraPanel').hidden&&!$('modal').hidden)
 $('frameSelect').onclick();assert(doc.body.classList.contains('frameStudy'))
 const clock=$('clock').textContent
 tapKey('Digit0');assert.equal($('clayLabel').textContent,'灰模中')
 tapKey('KeyG');step(10);tapKey('KeyG');assert.equal($('clock').textContent,clock)
 $('frameMenu').onclick();assert(!doc.body.classList.contains('frameStudy'))
 tapKey('KeyU');assert(doc.body.classList.contains('frameStudy'))
 tapKey('KeyU');assert(!doc.body.classList.contains('frameStudy'))
 tapKey('Digit0');assert.equal($('clayLabel').textContent,'灰模')
 $('shotSelect').onclick();assert.equal($('shotName').textContent,'标准镜头')
 $('cameraShake').onclick();assert.equal($('cameraShake').getAttribute('aria-pressed'),'true')
 $('centerShot').onclick();step(3);assert.equal($('offscreen').style.transform,beforePause)
 tapKey('KeyU');tapKey('KeyP');step(50);assert($('modal').hidden)
 assert(!doc.body.classList.contains('frameStudy'))
 console.log('Frame inspection on pause, clay switch, outfit, clock and resume passed')
 assert(!pointedAway())
 console.log('Camera presets, free recenter after mouse orbit, shake and all three pause controls passed')
 key('KeyC');key('KeyW');step(16);assert.equal($('posture').textContent,'步行'); key('KeyC',false)
 step(6);assert.equal($('posture').textContent,'跑动')
 key('ShiftLeft');step(8);assert.equal($('posture').textContent,'疾跑')
 key('KeyB');step(1);assert.equal($('focus').textContent,'关闭骨架');key('KeyB',false)
 key('KeyX');step(2);assert.equal($('posture').textContent,'起跳');key('KeyX',false)
 step(22);assert.equal($('posture').textContent,'腾空')
 key('KeyW',false);key('ShiftLeft',false);step(21);assert.equal($('posture').textContent,'落地')
 step(10);key('KeyJ');key('KeyJ',false);step(2);assert.equal($('posture').textContent,'起势');step(14)
 tapKey('KeyO');tapKey('Digit1');tapKey('KeyG');tapKey('KeyP')
 assert.equal($('outfitSelect').textContent,'衣着 · 战甲')
 assert.equal($('studySelect').textContent,'跟拍 · 侧面')
 assert.equal($('studySpeed').textContent,'慢放 0.4×')
 $('outfitSelect').onclick();$('studySelect').onclick();$('studySpeed').onclick()
 assert.equal($('garment').textContent,'练功服')
 assert.equal($('studySelect').textContent,'跟拍 · 正面')
 assert.equal($('studySpeed').textContent,'常速 1×')
 tapKey('Digit1');tapKey('KeyG')
 $('retry').onclick();step(1);assert(!$('soloBanner').hidden)
 assert.equal($('soloBanner').textContent,'自由练习');assert.equal($('garment').textContent,'战甲')
 assert.equal($('studySpeed').textContent,'常速 1×')
 console.log('Outfit, study camera, slow clock, pause, and practice reset passed')
 key('KeyP');$('home').onclick();assert(!$('intro').hidden);key('KeyT');step(1);assert(!$('soloBanner').hidden)
 key('KeyP');$('home').onclick()
 console.log('Solo: training button, C walk, run, sprint, B, jump, land, attack, retry, T hotkey passed')
 $('start').onclick();step(2);assert($('soloBanner').hidden);key('KeyP');step(2);assert(!$('modal').hidden)
 assert($('soloSelect').hidden);assert.equal($('garment').textContent,'战甲')
 $('primary').onclick();step(5);assert($('modal').hidden)
 tapKey('KeyO');tapKey('Digit1');assert.equal($('studySelect').textContent,'跟拍 · 关')
 assert.equal($('studySpeed').textContent,'常速 1×')
 tapKey('KeyG');assert.equal($('garment').textContent,'练功服')

 key('Tab');key('Tab',false);step(2);assert.equal($('focus').textContent,'锁定');
 tapKey('KeyZ');assert.equal($('notice').textContent,'恢复锁定距离与俯角')
 assert.equal($('focus').textContent,'锁定')
 key('Tab');key('Tab',false);step(2);assert.equal($('focus').textContent,'自由')
 mouse('mousedown',{button:1});step();assert.equal($('focus').textContent,'锁定')
 mouse('mousedown',{button:1});step();assert.equal($('focus').textContent,'自由')
 key('KeyH');step(1);assert(!$('boss').hidden)
 key('KeyK');step(10);assert.equal($('posture').textContent,'格挡');key('KeyK',false);step(14)
 key('KeyJ');step(20);key('KeyK');step(3);assert.equal($('posture').textContent,'铁肩')
 key('KeyK',false);step(40);key('KeyJ',false);step(5);console.log('Input route for targeting/guard/brace/HUD passed')
 key('KeyP');$('home').onclick()
 let btn=Array.from({length:17},()=>({pressed:false,value:0})),axes=[0,0,0,0]
 env.navigator.getGamepads=()=>[{mapping:'standard',buttons:btn,axes}]
 btn[0].pressed=true;step(2);btn[0].pressed=false;step(2);assert(!$('fight').hidden)
 btn[11].pressed=true;step(2);btn[11].pressed=false;step(2);assert.equal($('focus').textContent,'锁定')
 btn[12].pressed=true;step(5);btn[12].pressed=false;step(2)
 assert.equal($('shotName').textContent,'全身镜头')
 btn[13].pressed=true;step(2);btn[13].pressed=false;step()
 assert.equal($('notice').textContent,'恢复锁定距离与俯角')
 assert.equal($('focus').textContent,'锁定')
 assert.equal($('shotName').textContent,'全身镜头')
 console.log('Simulated gamepad directional up/down preset and lock recenter passed')
 btn[3].pressed=true;step(30);assert(!$('charging').hidden)
 btn[3].pressed=false;step(2);assert($('charging').hidden)
 console.log('Simulated gamepad inputs passed')
 key('KeyP');$('home').onclick();$('start').onclick();step(2)
 btn[6].pressed=true;step(20);assert.equal($('posture').textContent,'腾空')
 btn[6].pressed=false;step(44);assert.notEqual($('posture').textContent,'腾空')
 console.log('Gamepad jump and landing in main game passed')
}catch(e){console.log(e.stack.split('\n').map(l=>l.slice(0,330)).join('\n'));process.exitCode=1}
