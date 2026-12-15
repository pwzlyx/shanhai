"""Local-only, single-project review desk. Python 3.9+, no pip dependencies."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
from datetime import datetime
from html import escape
import argparse, hashlib, http.client, json, mimetypes, os, re, secrets, subprocess, sys, threading, time, traceback
if __package__:
    from .catalog import Catalog, RoleConfigError, RESEARCH_ROLES, read_json, valid_asset
    from .feedback import FeedbackStore, Conflict, StorageError
else:
    from catalog import Catalog, RoleConfigError, RESEARCH_ROLES, read_json, valid_asset
    from feedback import FeedbackStore, Conflict, StorageError

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
HOST='127.0.0.1'
DEFAULT_PORT=57320
PUBLIC={'/':'index.html','/desk.css':'desk.css','/desk.js':'desk.js','/logo.svg':'logo.svg'}
STUDY_SCRIPT="""<script>
(function(){
const scenes=['lock','beast','front','back','side','hold','attack','bank','title'];
const select=()=>{let i=scenes.indexOf(location.hash.slice(1)); if(i>=0)document.querySelectorAll('nav button')[i]?.click()};
select();window.addEventListener('hashchange',select);
})();
</script>"""
def identity(root):
    return hashlib.sha256(str(root).encode()).hexdigest()[:18]

def markdown_doc(name,raw):
    # Only headings, emphasis, lists and tables. Never interpret raw HTML or
    # user-supplied URLs as active content.
    def inline(s):
        txt=escape(s)
        txt=re.sub(r'\[([^\]]+)\]\([^)]+\)',r'\1',txt)
        txt=re.sub(r'`([^`]+)`',r'<code>\1</code>',txt)
        return re.sub(r'\*\*([^*]+)\*\*',r'<b>\1</b>',txt)
    rows=[]
    table=False
    for line in raw.splitlines()+['']:
        line=line.strip()
        if line.startswith('|') and line.endswith('|'):
            if re.fullmatch(r'[|: \-]+',line):continue
            tag='td' if table else 'th'
            if not table:rows.append('<div class="table"><table>');table=True
            rows.append('<tr>'+''.join(f'<{tag}>{inline(c.strip())}</{tag}>' for c in line[1:-1].split('|'))+'</tr>')
            continue
        if table:rows.append('</table></div>');table=False
        if not line or line=='---':continue
        depth=len(line)-len(line.lstrip('#'))
        tag=f'h{min(depth,4)}' if depth else 'p'
        rows.append(f'<{tag}>'+inline(re.sub('^- ','• ',line[depth:].strip()))+f'</{tag}>')
    return ('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(name)+
            '</title><link rel="stylesheet" href="/desk.css"><body class="paper"><main><a href="/">山海行　/　制作工作台</a>'+
            ''.join(rows)+'</main></body></html>').encode()

class Desk(ThreadingHTTPServer):
    daemon_threads=True
    allow_reuse_address=True
    def __init__(self,port=DEFAULT_PORT,root=ROOT,data=None):
        self.root=Path(root).resolve()
        self.folder=Path(data) if data else self.root/'workbench/data'
        self.mutex=threading.RLock()
        self.secret=secrets.token_hex(24)
        self.last_seen=time.monotonic()
        self.catalog=Catalog(self.root)
        self.reviews=FeedbackStore(self.folder)
        self.pinfile=self.folder/'stable.json'
        super().__init__((HOST,port),Handler)
        self.authority=f'{HOST}:{self.server_port}'
        self.url='http://'+self.authority
        self.pin=self._read_pin()
    def _read_pin(self):
        if not self.pinfile.exists():return {'version':None,'revision':0}
        try:
            x=read_json(self.pinfile)
            if not (isinstance(x,dict) and type(x['revision']) is int and
                    (x['version'] is None or isinstance(x['version'],str))): raise ValueError
            return x
        except (ValueError,KeyError,OSError):
            raise StorageError('稳定版标记损坏，请保留原文件后核对 stable.json。')
    def state(self):
        with self.mutex:
            self.catalog=c=Catalog(self.root)
            self.pin=self._read_pin()
            alerts=list(c.alerts)
            if self.pin['version'] and not any(b['version']==self.pin['version'] for b in c.builds):
                alerts.append('已标记的稳定版文件缺失，请核对版本库。')
            return dict(self.reviews.snapshot(),items=c.ordered,roles=c.roles,builds=c.builds,
                        project=c.project,cover=c.cover,alerts=alerts,pin=self.pin,token=self.secret)
    def change(self,path,payload):
        with self.mutex:
            if path=='/api/save':
                key=payload.get('itemId')
                if not isinstance(key,str):raise ValueError('请指定评审对象。')
                self.catalog=c=Catalog(self.root)
                item=c.project if key=='project' else c.items.get(key)
                if not item:raise Conflict('这份成果已移动，请刷新核对。')
                if payload.get('version',item['version'])!=item['version'] and not payload.get('id'):
                    raise Conflict('试玩版本已更新，请刷新后核对版本。')
                return self.reviews.save(payload,item)
            if path=='/api/status':return self.reviews.transition(payload)
            if path=='/api/stable':
                self.pin=self._read_pin()
                if type(payload.get('revision')) is not int or payload['revision']!=self.pin['revision']:
                    raise Conflict('版本标记已更新，请刷新。')
                if 'version' not in payload:raise ValueError('缺少版本。')
                v=payload['version']
                if v is not None and not any(v==b['version'] for b in Catalog(self.root).builds):
                    raise ValueError('找不到该试玩文件。')
                updated={'version':v,'revision':self.pin['revision']+1,'time':datetime.now().astimezone().isoformat()}
                temp=self.pinfile.with_suffix('.tmp')
                temp.write_text(json.dumps(updated),encoding='utf-8')
                os.replace(temp,self.pinfile)
                self.pin=updated
                return {'pin':updated}
            raise ValueError('未知操作。')

class Handler(BaseHTTPRequestHandler):
    server_version='ShanhaiDesk/1'
    def setup(self):
        super().setup()
        self.connection.settimeout(20)
    def log_message(self,*args): pass
    def headers_for(self,kind,length,status=200,extra=None):
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(length))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','SAMEORIGIN')
        for k,v in (extra or {}).items(): self.send_header(k,v)
        if not extra or 'Cache-Control' not in extra:self.send_header('Cache-Control','no-store')
        self.end_headers()
    def reply(self,body,kind='application/json; charset=utf-8',status=200,extra=None):
        if isinstance(body,dict):body=json.dumps(body,ensure_ascii=False).encode()
        self.headers_for(kind,len(body),status,extra)
        if self.command!='HEAD':self.wfile.write(body)
    def error(self,status,msg): self.reply({'error':msg},status=status)
    def dispatch(self):
        try:
            s=self.server
            if self.headers.get('Host')!=s.authority or self.headers.get('Sec-Fetch-Site')=='cross-site' and self.headers.get('Sec-Fetch-Mode')!='navigate':
                return self.error(403,'只允许从本机工作台访问。')
            path=urlsplit(self.path).path
            s.last_seen=time.monotonic()
            if self.command=='POST':
                if self.headers.get('Origin')!=s.url or self.headers.get('X-Desk-Token')!=s.secret:
                    return self.error(403,'页面连接已过期，请刷新后重试。')
                length=int(self.headers.get('Content-Length','-1'))
                if not 0<length<=65536 or self.headers.get_content_type()!='application/json':
                    return self.error(400,'请求格式不正确。')
                payload=json.loads(self.rfile.read(length))
                if not isinstance(payload,dict):return self.error(400,'请求格式不正确。')
                return self.reply(s.change(path,payload))
            if path=='/health':return self.reply({'project':identity(s.root),'app':'shanhai-desk'})
            if path=='/api/state':return self.reply(s.state())
            if path=='/api/next':
                with s.mutex:
                    s.reviews.snapshot()
                    return self.reply(s.reviews.brief.read_bytes(),'text/plain; charset=utf-8',extra={'Content-Disposition':'attachment; filename="Shanhai-NEXT.md"'})
            if path in PUBLIC:
                p=HERE/'public'/PUBLIC[path]
                kind={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'}[p.suffix]
                return self.reply(p.read_bytes(),kind+'; charset=utf-8',extra={'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'"})
            if path.startswith('/media/'):
                parts=path.split('/')
                if len(parts)==4:
                    p=s.catalog.files.get(parts[2])
                    if p and p.name==unquote(parts[3]):
                        return self.media(valid_asset(s.root,p.relative_to(s.root).as_posix()))
            self.error(404,'未找到该成果，请刷新工作台。')
        except (BrokenPipeError, ConnectionResetError, TimeoutError):pass
        except Conflict as e:self.error(409,str(e))
        except (ValueError,TypeError,UnicodeError):self.error(400,'输入不完整，请核对评分、评价和优先级。')
        except (StorageError, RoleConfigError) as e:self.error(503,str(e))
        except Exception:
            traceback.print_exc()
            self.error(500,'无法读写项目文件，请检查本机工作目录。')
    do_GET=do_HEAD=do_POST=dispatch
    def media(self,p):
        if p.suffix.lower()=='.md':
            return self.reply(markdown_doc(p.stem,p.read_text(encoding='utf-8')),'text/html; charset=utf-8')
        if p.name=='Shanhai-IX-study.html':
            return self.reply(p.read_bytes().replace(b'</body>',STUDY_SCRIPT.encode()+b'</body>'),'text/html; charset=utf-8')
        mime=mimetypes.guess_type(str(p))[0] or 'application/octet-stream'
        if p.suffix=='.html':mime='text/html; charset=utf-8'
        hdr={'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600'}
        if p.suffix=='.zip':hdr['Content-Disposition']='attachment'
        with p.open('rb') as f:
            size=os.fstat(f.fileno()).st_size
            a,b,code=0,size-1,200
            r=self.headers.get('Range')
            if r:
                m=re.fullmatch(r'bytes=(\d*)-(\d*)',r)
                if m and (m[1] or m[2]):
                    a=int(m[1]) if m[1] else max(0,size-int(m[2]))
                    b=min(b,int(m[2])) if m[1] and m[2] else b
                    if a>b or a>=size:
                        return self.reply(b'',status=416,extra={'Content-Range':f'bytes */{size}'})
                    code=206;hdr['Content-Range']=f'bytes {a}-{b}/{size}'
            count=b-a+1
            self.headers_for(mime,count,code,hdr)
            if self.command=='HEAD':return
            f.seek(a)
            while count:
                chunk=f.read(min(count,256*1024))
                if not chunk:break
                self.wfile.write(chunk);count-=len(chunk)

def active(port):
    conn=http.client.HTTPConnection(HOST,port,timeout=1)
    try:
        conn.request('GET','/health')
        data=json.loads(conn.getresponse().read(2048))
        if data!={'project':identity(ROOT),'app':'shanhai-desk'}:raise RuntimeError('端口已被其他项目占用。')
        return True
    except OSError:return False
    finally:conn.close()

def check_live(port,catalog):
    """Compare the running desk with disk, without printing player data or tokens."""
    if not active(port):
        raise RuntimeError(f'端口 {port} 没有本项目的工作台，请先启动。')
    conn=http.client.HTTPConnection(HOST,port,timeout=5)
    try:
        conn.request('GET','/api/state')
        response=conn.getresponse()
        if response.status!=200:
            raise RuntimeError(f'工作台状态读取失败（HTTP {response.status}）。')
        state=json.loads(response.read())
    finally:
        conn.close()
    return compare_live(port,catalog,state)

def compare_live(port,catalog,state):
    missing=catalog.roles.keys()-state['roles'].keys()
    extra=state['roles'].keys()-catalog.roles.keys()
    live={item['id']:item for item in state['items']}
    ids=live.keys()
    # Only adjust the two transport fields of explicitly validated bridge
    # submissions. Old issues still have to match their own links and status.
    aliases=catalog.compat_research
    bridge=(port==57320 and missing==RESEARCH_ROLES and set(aliases.values())==RESEARCH_ROLES)
    mismatch=[]
    for key in ids & catalog.items.keys():
        expected=catalog.items[key]
        fields=('role','slot','group','latest')
        if expected['group']=='research':
            fields+=('version','links','cover')
        if bridge and key in aliases:
            expected=dict(expected,role='lead',group='dev')
        if any(live[key].get(field)!=expected[field] for field in fields):
            mismatch.append(key)
    if ((missing and not bridge) or extra or ids!=catalog.items.keys() or state['alerts']
            or mismatch or len(live)!=len(state['items'])):
        reason='缺少岗位 '+', '.join(sorted(missing))+'，' if missing else ''
        if extra:reason+='多出岗位 '+', '.join(sorted(extra))+'，'
        if mismatch:reason+='交付信息不符 '+', '.join(sorted(mismatch))+'，'
        if len(live)!=len(state['items']):reason+='交付编号重复，'
        raise RuntimeError(f"端口 {port} · {reason}缺少 {len(catalog.items.keys()-ids)} 份交付，"
                           f"多出 {len(ids-catalog.items.keys())} 份交付，{len(state['alerts'])} 条告警。")
    mode=f'（兼容模式，网页分列 3 个研究岗的 {len(aliases)} 份稿件）' if bridge else ''
    return f"端口 {port} · {len(state['roles'])} 个岗位{mode}，{len(ids)} 份交付，0 条告警"

def launch(port,open_tab):
    if not active(port):
        logdir=HERE/'data'
        logdir.mkdir(exist_ok=True)
        with (logdir/'desk.log').open('ab') as log:
            child=subprocess.Popen([sys.executable,'-B',str(HERE/'server.py'),'--port',str(port),'--idle','21600'],
                cwd=ROOT,start_new_session=True,stdin=subprocess.DEVNULL,stdout=log,stderr=log,close_fds=True)
        for _ in range(65):
            time.sleep(.12)
            if active(port):break
            if child.poll() is not None:raise RuntimeError('工作台启动失败，详见 workbench/data/desk.log。')
        else:raise RuntimeError('工作台未能及时启动。')
    url=f'http://{HOST}:{port}/'
    print('山海行工作台 · '+url,flush=True)
    if open_tab:subprocess.run(['/usr/bin/open',url],check=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=DEFAULT_PORT)
    parser.add_argument('--idle',type=int,default=0)
    parser.add_argument('--open',action='store_true')
    parser.add_argument('--start',action='store_true')
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--live',action='store_true',help='配合 --check 核对正在运行的工作台')
    args=parser.parse_args()
    if args.live and not args.check:parser.error('--live 需配合 --check 使用')
    if args.check:
        try:c=Catalog(ROOT)
        except RoleConfigError as exc:sys.exit(str(exc))
        print(len(c.builds),'个可玩版本，',len(c.items),'份交付，',len(c.files),'个文件')
        for alert in c.alerts:print(alert)
        if c.alerts or not c.items or not c.builds:sys.exit(1)
        if args.live:
            try:print(check_live(args.port,c))
            except (RuntimeError,OSError,ValueError,KeyError,http.client.HTTPException) as exc:
                sys.exit(f'在线核对未通过 · {exc}')
        return
    if args.open or args.start:return launch(args.port,args.open)
    with Desk(args.port) as server:
        print('山海行工作台 · '+server.url,flush=True)
        server.timeout=2
        while not args.idle or time.monotonic()-server.last_seen<args.idle:server.handle_request()

if __name__=='__main__':main()

