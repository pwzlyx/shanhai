"""Bundle an example without a CDN, local server or package install at playback."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import os,subprocess
root=Path(__file__).resolve().parent
modules=root.parent/'node_modules'
exe=Path(os.getenv('ESBUILD_BINARY_PATH',str(modules/'.bin/esbuild')))
if not exe.exists():exe=modules/'darwin-arm64/bin/esbuild'
sdk=root/'dist/shanhai-renderer.mjs'
js=subprocess.check_output([str(exe),'--bundle','--minify','--target=es2020','--format=iife','--legal-comments=inline','--sourcefile=example.mjs'],
  input=(root.parent/'engine2/example.mjs').read_bytes(),cwd=sdk.parent).decode()
lic=(modules/'three/LICENSE').read_bytes()
html="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>山海渲染器 03 · 粗糙度阶梯</title>
<style>body{margin:0;background:#19201f;color:white;font:14px system-ui}canvas{display:block;width:100vw;height:100vh}p{position:fixed;top:4%;left:4%;background:#132423cc;padding:12px 20px}</style>
<body><p>山海渲染器 03　/　相同金属，粗糙度从左到右递增</p><script>"""+js.replace('</script','<\\/script')+'</script></body></html>'
out=root.parents[1]/'outputs/Shanhai-Renderer-III-SDK.zip'
with ZipFile(out,'w') as archive:
 for name,data in [('shanhai-renderer.mjs',sdk.read_bytes()),('README.md',(root/'SDK.md').read_bytes()),
  ('example.mjs',(root.parent/'engine2/example.mjs').read_bytes()),('example.html',html.encode()),('LICENSE-three.txt',lic)]:
  archive.writestr(ZipInfo(name,(2026,12,15,0,0,0)),data,compress_type=ZIP_DEFLATED,compresslevel=9)
with ZipFile(out) as archive:
 assert archive.testzip() is None and archive.read('shanhai-renderer.mjs')==sdk.read_bytes()
 print(out.name,out.stat().st_size,'bytes')
