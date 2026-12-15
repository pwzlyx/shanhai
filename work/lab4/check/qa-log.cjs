// V10 review/qa-log.cjs adapted for a private per-run directory.
const fs=require('fs')
const [meta,constants]=JSON.parse(fs.readFileSync('gldata.json'))
const canon=s=>s.replace(/#define SHADER_NAME [^\n]*/g,"#define SHADER_NAME test")
const collect=process.env.COLLECT,bank=[];if(collect)process.on('exit',()=>fs.writeFileSync('shaders.json',JSON.stringify(bank)))
const src=Object.values(JSON.parse(fs.readFileSync('shaders.json')))
Object.assign(constants,{ONE:1,ZERO:0,NONE:0});let data=[],fd=fs.openSync('animation.bin','w'),offset=0,flip=false,objId=1000
let defs={};for(let k in constants)defs[constants[k]]=k
function pack(o){if(o==null)return 0;if(o.id!=null)return o.id
 if(o instanceof Object&&'getContext' in o){
 let pix=o.getContext('2d').getImageData(0,0,o.width,o.height).data
 if(!flip)return pack(pix)
 let t=new Uint8Array(pix.length);for(let i=0;i<o.height;i++)t.set(pix.subarray(i*o.width*4,(i+1)*o.width*4),(o.height-1-i)*o.width*4)
 return pack(t)}
 if(ArrayBuffer.isView(o)){let q=[offset,o.byteLength,o.BYTES_PER_ELEMENT];offset+=fs.writeSync(fd,o);return q}
 if(Array.isArray(o))return pack(o[0]>=36064||o[0]===1029?new Int32Array(o):new Float32Array(o))
 return +o}
let gl=new Proxy({
 getExtension:k=>process.env.HDR&&k==='EXT_color_buffer_float'?{}:null,getContextAttributes:()=>({alpha:false,antialias:true}),getShaderPrecisionFormat:()=>({precision:23,rangeMax:127,rangeMin:127}),
 getParameter(a){
 const k=defs[a];if(k==='VERSION')return 'WebGL 2.0';if(['SCISSOR_BOX','VIEWPORT'].includes(k))return [0,0,1280,720]
 return k==='MAX_TEXTURE_SIZE'?4096:16},
 getShaderParameter:()=>true,getProgramParameter:(p,a)=>a===constants.ACTIVE_UNIFORMS?p.Uniform.length:a===constants.ACTIVE_ATTRIBUTES?p.Attrib.length:a===constants.LINK_STATUS?true:0,
 getShaderInfoLog:()=>'',getProgramInfoLog:()=>'',getUniformLocation:(p,s)=>p.Uniform.find(k=>k.name===s).loc,
 getAttribLocation:(p,s)=>p.Attrib.find(k=>k.name===s).loc,getActiveAttrib:(p,i)=>p.Attrib[i],getActiveUniform:(p,i)=>p.Uniform[i],
 createShader:type=>({type}),createProgram:()=>({}),shaderSource:(s,t)=>s.shader=t,attachShader:(p,s)=>{p[defs[s.type]]=s.shader},
 linkProgram:p=>{if(collect){bank.push({VERTEX_SHADER:p.VERTEX_SHADER,FRAGMENT_SHADER:p.FRAGMENT_SHADER});Object.assign(p,{id:bank.length-1,Uniform:[],Attrib:[]});return}let n=src.findIndex(q=>canon(q.FRAGMENT_SHADER)===canon(p.FRAGMENT_SHADER)&&canon(q.VERTEX_SHADER)===canon(p.VERTEX_SHADER));if(n===-1){fs.writeFileSync("bad.json",JSON.stringify(p));throw Error("no shader")};Object.assign(p,meta[n],{id:n})},
 compileShader(){},deleteShader(){},detachShader(){},checkFramebufferStatus:()=>constants.FRAMEBUFFER_COMPLETE,getError:()=>0
},{get(t,k){if(k in t)return t[k];if(k in constants)return constants[k]
 if(/^[A-Z0-9_]+$/.test(k)){throw Error('Missing GL constant: '+k)}
 return (...args)=>{
 if(k.startsWith('create')){let id=objId++;data.push([k,id]);return {id}}
 if(k==='pixelStorei'&&args[0]>=0x9240){if(args[0]===0x9240)flip=args[1];return}
 if(k==='texSubImage2D'&&args.length===7){args.splice(4,0,args[6].width,args[6].height)}
 if(!collect)data.push([k,...args.map(pack)])
 }
}})
module.exports={gl,save:(first=false)=>{fs.writeFileSync('frames.jsonl',JSON.stringify(data)+'\n',{flag:first?'w':'a'});data=[]}}
