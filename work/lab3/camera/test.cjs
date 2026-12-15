/* Offline read-only regression. Run node work/lab3/camera/test.cjs. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{createWindow}=require('@mixmark-io/domino');
const {createCanvas,Image}=require('@napi-rs/canvas');
const out=path.join(__dirname,'../../../outputs');
const read=f=>fs.readFileSync(path.join(out,f),'utf8');
const original=JSON.parse(read('Shanhai-X-study.html').split('const shots=')[1].split(']]')[0]+']]');
const page=read('Shanhai-Camera-Lab.html'),window=createWindow(page),document=window.document;
const $=id=>document.getElementById(id),panels=['map','c0','c1','c2'];
for(const id of panels){
 const node=$(id),c=createCanvas(node.width,node.height);
 Object.defineProperties(node,{
  width:{get:()=>c.width,set:v=>{c.width=v}},
  height:{get:()=>c.height,set:v=>{c.height=v}},
  getContext:{value:()=>c.getContext('2d')},
  getBoundingClientRect:{value:()=>({left:0,top:0,width:640,height:360})},
  clientWidth:{value:420},clientHeight:{value:210}
 });
}
const script=document.querySelector('script').textContent;
const api=vm.runInNewContext(script+'\n;({ready,views,SHOTS,show,stats:()=>({rect,frame,images,layer,diff})})',
 {Image,document,window,Math,Number,Object,Array,Uint8Array,Uint32Array});
const click=(id,i)=>$(id).children[i].onclick();
const rgb=(surface,x,y)=>Array.from(surface.getContext('2d').getImageData(x,y,1,1).data);
async function check(){
 await api.ready;
 assert.equal($('err').textContent,'');assert.equal($('views').children.length,12);
 assert.equal(original.length,12);
 assert.equal(document.querySelectorAll('[src],[href]').length,0);
 assert.equal($('dims').textContent,'157×79');
 assert.equal($('area').textContent,'1.35%');
 let windows=0;
 const src=createCanvas(1280,720),draw=src.getContext('2d');
 for(const [i,[name,values]] of Object.entries(api.views).entries()){
  await click('views',i);
  assert.equal($('err').textContent,'');
  assert.equal(api.stats().frame,name);
  const row=original.find(r=>r[5]===name);
  for(let k=0;k<3;k++)assert(api.SHOTS[name][k]===row[k+2],'image changed');
  const regs=Object.values(values[2]);
  for(const [j,[l,t,r,b]] of regs.entries()){
   click('regions',j);
   const {rect,images,diff}=api.stats();
   assert.deepEqual(Array.from(rect),[l,t,r-l,b-t]);
   assert(l>=0&&t>=0&&r<=1280&&b<=720&&r>l&&b>t);
   for(let k=0;k<3;k++){
    const c=$('c'+k);
    assert.equal(c.width,r-l);assert.equal(c.height,b-t);
    draw.drawImage(images[k],0,0);
    const x=(r-l)>>1,y=(b-t)>>1;
    assert.deepEqual(rgb(c,x,y),rgb(src,l+x,t+y));
   }
   let count=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)count+=(diff[y*1280+x]>=16);
   assert.equal($('amount').textContent,(100*count/((r-l)*(b-t))).toFixed(2)+'%');
   if(i<2 && !j)console.log(name,$('dims').textContent,$('amount').textContent);
   windows++;
  }
  for(const k of [0,1,2,3]){click('layers',k);assert.equal(api.stats().layer,k)}
  for(const k of [0,2,1])click('sizes',k);
  $('threshold').value='128';$('threshold').oninput();const high=parseFloat($('amount').textContent);
  $('threshold').value='1';$('threshold').oninput();assert(parseFloat($('amount').textContent)>=high);
  $('reset').onclick();assert.equal(api.stats().layer,1);assert.equal($('threshold').value,'16');
 }
 const map=$('map');
 await Promise.all([api.show('eye'),api.show('lock')]);
 assert.equal(api.stats().frame,'lock');assert.equal($('dims').textContent,'157×79');
 click('regions',3);assert.equal($('area').textContent,'2.46%');
 map.onclick({clientX:0,clientY:0});
 assert.deepEqual(Array.from(api.stats().rect),[0,0,87,261]);
 map.onkeydown({key:'ArrowRight',shiftKey:true,preventDefault(){}});
 assert.equal(api.stats().rect[0],12);
 map.onclick({clientX:640,clientY:360});
 assert.deepEqual(Array.from(api.stats().rect),[1193,459,87,261]);
 console.log('CAMERA_LAB_OK',original.length,'views,',windows,'sample windows, 36 original JPEGs, layer, threshold, zoom and edge checks');
}
check().catch(e=>{console.error(e.message.slice(0,250));console.error(e.stack.split('\n').slice(-5).join('\n').slice(-500));process.exitCode=1});
