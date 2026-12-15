# V10 ANGLE introspection and replay, adapted for four-sample RGBA captures.
# Validate captured GLSL ES source pairs with the local standalone ANGLE libraries.
import ctypes as C,os,glob,json
from pathlib import Path
search=sorted(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/libEGL.dylib')))
p=os.environ.get('ANGLE_EGL') or (search[-1] if search else '')
if not Path(p).is_file(): raise SystemExit('Need ANGLE for macOS. Set ANGLE_EGL to the full path of libEGL.dylib.')
v=C.c_void_p;i=C.c_int;ptr=C.POINTER(i);s=C.c_char_p
os.environ['VK_ICD_FILENAMES']=os.path.dirname(p)+'/vk_swiftshader_icd.json'
gl=C.CDLL(os.path.dirname(p)+'/libGLESv2.dylib',mode=C.RTLD_GLOBAL)
egl=C.CDLL(p)
def func(lib,name,ret,args):
 f=getattr(lib,name);f.restype=ret;f.argtypes=args;return f
def E(name,ret,*args):return func(egl,'egl'+name,ret,args)
def G(name,ret,*args):return func(gl,'gl'+name,ret,args)
def attrs(*a):return (i*(len(a)+1))(*a,0x3038)
get=E('GetPlatformDisplay',v,i,v,C.POINTER(C.c_long))
def lattrs(*a):return (C.c_long*(len(a)+1))(*a,0x3038)
display=get(0x3202,None,lattrs(0x3203,0x3450,0x3209,0x3487))
ok=E('Initialize',i,v,ptr,ptr)(display,None,None)
print('EGL init',ok,hex(E('GetError',i)()))
if not ok:exit(1)
config=v();n=i()
assert E('ChooseConfig',i,v,ptr,C.POINTER(v),i,ptr)(display,attrs(0x3033,1,0x3040,64,0x3025,24,0x3024,8,0x3022,8,0x3023,8,0x3031,4,0x3032,1),C.byref(config),1,C.byref(n)) and n.value
ctx=E('CreateContext',v,v,v,v,ptr)(display,config,None,attrs(0x3098,3))
surf=E('CreatePbufferSurface',v,v,v,ptr)(display,config,attrs(0x3057,1280,0x3056,720))
assert ctx and surf and E('MakeCurrent',i,v,v,v,v)(display,surf,surf,ctx)
device=G('GetString',s,i)(0x1F01).decode()
samples=i()
G('GetIntegerv',None,i,ptr)(0x80A9,C.byref(samples))
print(device,'samples',samples.value)
def check(kind,x,c):
 status=i()
 G('Get'+kind+'iv',None,i,i,ptr)(x,c,C.byref(status))
 if not status.value:
  msg=C.create_string_buffer(8096)
  G('Get'+kind+'InfoLog',None,i,i,ptr,s)(x,8096,None,msg);print('Issue in',k,msg.value);return 1
 return 0

import re
import subprocess
sdk=subprocess.check_output(['xcrun','--show-sdk-path'],text=True).strip()
h=(Path(sdk)/'System/Library/Frameworks/OpenGL.framework/Headers/gl3.h').read_text()
defs={a:int(b.rstrip("uUlL"),16) for a,b in re.findall(r'#define\s+GL_(\w+)\s+0x(\w+)',h)}
defs.update(MAX_VERTEX_UNIFORM_VECTORS=0x8DFB,MAX_FRAGMENT_UNIFORM_VECTORS=0x8DFD,MAX_VARYING_VECTORS=0x8DFC,UNPACK_FLIP_Y_WEBGL=0x9240,UNPACK_PREMULTIPLY_ALPHA_WEBGL=0x9241,UNPACK_COLORSPACE_CONVERSION_WEBGL=0x9243,HALF_FLOAT=0x140B)


programs=[]
meta=[]
def compile_programs():
 global k
 programs.clear()
 meta.clear()
 shaderdata=json.load(open('shaders.json'))
 for k,shaders in enumerate(shaderdata):
  pr=G('CreateProgram',i)()
  for name,t in shaders.items():
   sh=G('CreateShader',i,i)(0x8B31 if name=='VERTEX_SHADER' else 0x8B30)
   G('ShaderSource',None,i,i,C.POINTER(s),ptr)(sh,1,C.byref(s(t.encode())),None)
   G('CompileShader',None,i)(sh)
   assert not check('Shader',sh,0x8B81), (k,name)
   G('AttachShader',None,i,i)(pr,sh)
  if '#define USE_MORPHTARGETS' in shaders['VERTEX_SHADER']:G('BindAttribLocation',None,i,i,s)(pr,0,b'position')
  G('LinkProgram',None,i)(pr)
  assert not check('Program',pr,0x8B82), k
  programs.append(pr)
  item={}
  for code,typ in [(0x8B86,'Uniform'),(0x8B89,'Attrib')]:
   count=i()
   G('GetProgramiv',None,i,i,ptr)(pr,code,C.byref(count))
   fields=[]
   for idx in range(count.value):
    size=i();ty=i();name=C.create_string_buffer(512)
    G('GetActive'+typ,None,i,i,i,ptr,ptr,ptr,s)(pr,idx,512,None,C.byref(size),C.byref(ty),name)
    loc=G('Get'+typ+'Location',i,i,s)(pr,name)
    fields.append(dict(name=name.value.decode(),size=size.value,type=ty.value,loc=loc))
   item[typ]=fields
  meta.append(item)
 json.dump([meta,defs],open('gldata.json','w'))
 print('introspected',len(meta))

mapping={0:0}
def replay():
 global base
 import mmap
 with open('animation.bin','rb') as fp, mmap.mmap(fp.fileno(),0,access=mmap.ACCESS_COPY) as mm:
  base=C.addressof(C.c_char.from_buffer(mm))
  pix=C.create_string_buffer(1280*720*4)
  read=G('ReadPixels',None,i,i,i,i,i,i,v)
  error=G('GetError',i)
  for idx,line in enumerate(Path('frames.jsonl').read_text().splitlines()):
   for name,*args in json.loads(line):
    call(name,args)
    err=error()
    if err: raise RuntimeError(f'Frame {idx}, GLES error {err} at {name} {args[:4]}')
   read(0,0,1280,720,6408,5121,pix)
   err=error()
   if err: raise RuntimeError(f'Frame {idx}, glReadPixels error {err}')
   yield pix.raw

def call(name,args):
 if name.startswith('create'):
  q=i();G('Gen'+name[6:]+'s',None,i,ptr)(1,C.byref(q));mapping[args[0]]=q.value;return
 if name in ['bindTexture','bindVertexArray','bindBuffer','bindRenderbuffer','bindFramebuffer','framebufferRenderbuffer']:args[-1]=mapping[args[-1]]
 if name=='framebufferTexture2D':args[3]=mapping[args[3]]
 if name=='bindAttribLocation':return
 if name=='useProgram':args[0]=programs[args[0]]
 if name=='clearDepth':name='clearDepthf'
 if name=='bufferData':args.insert(1,args[1][1])
 if name=='bufferSubData':args.insert(2,args[2][1])
 if name=='drawBuffers':args.insert(0,args[0][1]//4)
 if name.startswith('uniformMatrix'):args.insert(1,1)
 elif name.startswith('uniform') and name.endswith(('fv','iv')):args.insert(1,args[-1][1]//(4*int(name[7])))
 types=[]
 for j,q in enumerate(args):
  if type(q)==list:types.append(v);args[j]=base+q[0]
  elif name in ['clearColor','clearDepthf','polygonOffset','lineWidth'] or name.startswith('uniform') and name.endswith('f') and j:types.append(C.c_float)
  elif name in ['vertexAttribPointer','drawElements'] and j==len(args)-1:types.append(v)
  else:types.append(i)
 try:
   G(name[0].upper()+name[1:],None,*types)(*args)
 except Exception:
  print(name,args,types)
  raise
