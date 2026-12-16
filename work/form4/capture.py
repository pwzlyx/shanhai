"""Optional developer-only WebGL canvas recorder. Serve only the test build."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import re,struct
import urllib.parse
base=Path(__file__).resolve().parents[1]/'desk-test'/'f4'
dest=base/'captures'
dest.mkdir(exist_ok=True,parents=True)
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  if urllib.parse.urlsplit(self.path).path!='/review.html':return self.send_error(404)
  b=(base/'review.html').read_bytes()
  self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8")
  self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b)
 def do_POST(self):
  if not re.fullmatch('/capture/(encounter|beast|watch|human|rear|previous)(-clay|-rest)?[.]png',self.path):return self.send_error(404)
  if self.headers.get('Origin')!='http://127.0.0.1:57331':return self.send_error(403)
  n=int(self.headers.get('Content-Length','0'))
  if not 0<n<38000000:return self.send_error(413)
  b=self.rfile.read(n)
  if not b.startswith(b'\x89PNG\r\n\x1a\n') or len(b)!=n:return self.send_error(400)
  w,h=struct.unpack('>II',b[16:24])
  if 9*w!=16*h or not 320<=w<=3840:return self.send_error(400)
  out=dest/(str(w)+'-'+self.path.split('/')[-1])
  out.write_bytes(b);self.send_response(204);self.end_headers()
if __name__=='__main__':ThreadingHTTPServer(('127.0.0.1',57331),Handler).serve_forever()
