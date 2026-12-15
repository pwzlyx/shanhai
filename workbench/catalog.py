"""Discover released builds and immutable team deliveries. No project-wide file server."""
from pathlib import Path
from datetime import datetime
from urllib.parse import quote
import hashlib
import json
import re

ROLE_FILE = Path(__file__).with_name('roles.json')
# The 12-role desk stores these three slots under lead. Keep the role set
# closed, but let the immutable research issue number grow independently.
RESEARCH_ROLES = frozenset(('research_tech', 'research_game', 'research_motion'))

def research_role(item_id):
    match = re.fullmatch(r'r[1-9][0-9]*-([a-z]+)', item_id)
    role = 'research_' + match[1] if match else None
    return role if role in RESEARCH_ROLES else None

SPECIES = {'zheng': '狰', 'gudiao': '蛊雕', 'kui': '夔', 'xuangui': '旋龟', 'changyou': '长右'}
WEAPONS = {'greatsword': '巨剑', 'tangdao': '唐刀', 'bow': '弓'}
# First-edition collective plates keep their original item and review keys.
# Only the selection of the latest card uses the successor's slot.
SUCCESSORS = {'v9-creatures': 'zheng', 'v9-relics': 'greatsword'}
BUILD_NAMES = {1:'初版狩猎', 2:'雾谷伏狰 · 贰', 3:'材质研究', 4:'动作与骨骼',
               5:'自由练习', 6:'摆臂与镜头', 7:'跑动与环境', 8:'练功服与跟拍', 9:'形体与蒙皮',
               10:'毛皮、衣料与岩面'}
TYPES = {'.html', '.md', '.txt', '.jpg', '.jpeg', '.png', '.webp', '.mp4', '.pdf', '.zip'}
IMAGES = {'.jpg', '.jpeg', '.png', '.webp'}
VERSION_RE = re.compile(r'Shanhai(?:-([IVXLCDM]+|V[1-9]\d*))?\.html$')
def roman(n):
    s = ''
    for val, name in [(1000,'M'),(900,'CM'),(500,'D'),(400,'CD'),(100,'C'),(90,'XC'),(50,'L'),(40,'XL'),(10,'X'),(9,'IX'),(5,'V'),(4,'IV'),(1,'I')]:
        k, n = divmod(n, val)
        s += name*k
    return s

def build_number(name):
    match = VERSION_RE.fullmatch(name)
    if not match: return 0
    label = match.group(1)
    if not label: return 1
    if label[1:].isdigit(): return int(label[1:])
    values = dict(I=1,V=5,X=10,L=50,C=100,D=500,M=1000)
    n = sum((-values[x] if i+1 < len(label) and values[x] < values[label[i+1]] else values[x])
            for i,x in enumerate(label))
    return n if 0 < n < 4000 and roman(n) == label else 0

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))

class RoleConfigError(RuntimeError):
    """Reject a broken registry before classifying submissions or writing the brief."""

def load_roles():
    # Read the same versioned file as the submission list on each refresh.
    try:
        roles=read_json(ROLE_FILE)
    except (OSError, ValueError) as exc:
        raise RoleConfigError('无法读取工作台岗位表，请检查 workbench/roles.json。') from exc
    if not isinstance(roles,dict) or 'lead' not in roles:
        raise RoleConfigError('workbench/roles.json 需要包含制作统筹岗位。')
    for key,entry in roles.items():
        if (not re.fullmatch('[a-z][a-z0-9_]{0,39}',key) or not isinstance(entry,dict)
            or entry.get('group') not in ('dev','design','creature','weapon','research')
            or any(not isinstance(entry.get(k),str) or not entry[k].strip()
                   for k in ('name','recheck','brief') if k!='brief' or k in entry)):
            raise RoleConfigError('workbench/roles.json 岗位定义无效 · '+key)
    return roles

def valid_asset(root, rel):
    if not isinstance(rel, str) or not rel or '\\' in rel: raise ValueError('无效文件名')
    p=Path(rel)
    if (not p.parts or p.parts[0] not in ('outputs','work','design','workbench')
        or any(x.startswith('.') for x in p.parts)
        or (p.parts[0]=='workbench' and p.parts[1:2]!=('media',))
        or p.suffix.lower() not in TYPES or p.as_posix()!=rel):
        raise ValueError('成果路径不在项目素材目录')
    target=root/p
    if target.resolve()!=target or not target.is_file(): raise ValueError('文件不存在或为软链接 · '+p.name)
    return target

class Catalog:
    def __init__(self, root):
        self.root=Path(root).resolve()
        self.registry=load_roles()
        self.compat_research={}
        self.roles={key:r['name'] for key,r in self.registry.items()}
        self.files={}
        self.items={}
        self.alerts=[]
        self.builds=[]
        self.cover=''
        try:
            if (self.root/'design/Fauna.png').is_file():self.cover=self.asset('design/Fauna.png')
        except (ValueError,OSError):
            self.alerts.append('概念画缺失或不可用，已切换至纯色封面。')
        self.load_builds()
        ordered=[]
        natural=lambda p:[(1,int(n)) if n.isdigit() else (0,n) for n in re.split(r'(\d+)',p.stem.lower())]
        for path in sorted((self.root/'workbench/submissions').glob('*.json'),key=natural,reverse=True):
            try:
                if path.resolve()!=path: raise ValueError('请使用普通文件')
                data=read_json(path)
                if not isinstance(data,list) or not data:raise ValueError('需要非空提交列表')
            except (OSError,ValueError) as e:
                self.alerts.append(path.name+' · '+str(e))
                continue
            for i,obj in enumerate(data):
                try:
                    item=self.make_item(obj,path)
                    if item['id'] in self.items:raise ValueError('提交编号重复')
                    self.items[item['id']]=item
                    if 'researchRole' in obj:
                        self.compat_research[item['id']]=item['role']
                    ordered.append(item)
                except (ValueError,OSError,TypeError) as e:
                    self.alerts.append(f'{path.name} 第 {i+1} 条 · {e}')
        def delivery_order(item):
            m=re.fullmatch('V([0-9]+)',item['version'])
            return (item['date'], int(m[1]) if m else 0)
        self.ordered=sorted(ordered,key=delivery_order,reverse=True)
        seen=set()
        for item in self.ordered:
            slot=(item['role'],SUCCESSORS.get(item['id'],item['slot']))
            item['latest']=slot not in seen
            seen.add(slot)
        self.project={'id':'project','role':'lead','title':'全局方向','version':self.builds[0]['version'] if self.builds else '项目'}
        if self.builds and not any(i['version']==self.project['version'] for i in self.ordered):
            self.alerts.append(self.project['version']+' 试玩已就绪，尚未收到该版分组交付。下方保留各组最近提交。')

    def asset(self, rel):
        if not isinstance(rel,str): raise ValueError('文件路径必须是文本')
        rel,_,anchor=rel.partition('#')
        if anchor and not re.fullmatch('[a-zA-Z0-9_-]{1,80}',anchor): raise ValueError('无效章节')
        p=valid_asset(self.root,rel)
        st=p.stat()
        tag=hashlib.blake2b(f'{rel}:{st.st_size}:{st.st_mtime_ns}'.encode(),digest_size=10).hexdigest()
        self.files[tag]=p
        return '/media/'+tag+'/'+quote(p.name)+('#'+anchor if anchor else '')

    def load_builds(self):
        known=set()
        for path in sorted((self.root/'outputs').glob('Shanhai*.html')):
            n=build_number(path.name)
            if not n: continue
            if n in known:
                self.alerts.append(f'存在重复版本 V{n}');continue
            try:
                rec={'number':n,'version':'V'+str(n),'name':BUILD_NAMES.get(n,'雾谷伏狰'),
                     'play':self.asset('outputs/'+path.name),
                     'date':datetime.fromtimestamp(path.stat().st_mtime).strftime('%Y-%m-%d')}
                for key,suffix in [('video','preview.mp4'),('video','motion.mp4'),('compare','study.html'),
                                   ('compare','compare.html'),('report','Quality.md'),('manual','Team.md'),
                                   ('motion','motion.md'),('source','source.zip')]:
                    p=path.with_name(path.stem+'-'+suffix)
                    if p.is_file() and key not in rec: rec[key]=self.asset('outputs/'+p.name)
                known.add(n);self.builds.append(rec)
            except (OSError, ValueError) as e: self.alerts.append(f'版本 V{n} · {e}')
        self.builds.sort(key=lambda b:b['number'],reverse=True)

    def make_item(self,x,path):
        if not isinstance(x,dict):raise ValueError('提交必须为对象')
        item={}
        for k,limit in [('role',40),('id',72),('version',26),('title',64),('summary',360),('ask',240)]:
            val=x.get(k)
            if not isinstance(val,str) or not 0<len(val.strip())<=limit:raise ValueError('请检查 '+k)
            item[k]=val.strip()
        if item['role'] not in self.roles:raise ValueError('未知岗位')
        slot=x.get('slot',item['role'])
        if (not isinstance(slot,str) or not re.fullmatch('[A-Za-z0-9_-]{1,60}',slot) or
            not re.fullmatch('[a-zA-Z0-9_-]{1,72}',item['id']) or item['id']=='project'):
            raise ValueError('无效编号')
        item['slot']=slot
        expected=research_role(item['id'])
        if 'researchRole' in x or (item['role']=='lead' and slot in RESEARCH_ROLES):
            if not expected or item['role']!='lead' or x.get('researchRole')!=expected:
                raise ValueError('研究岗位与编号不符')
            if expected not in self.roles:raise ValueError('未知岗位')
            item['role']=expected
        group=self.registry[item['role']]['group']
        if expected and (item['role']!=expected or slot!=expected or group!='research'):
            raise ValueError('研究岗位与编号或专题不符')
        item['group']='design' if group in ('creature','weapon') else group
        if group=='creature' and slot in SPECIES:
            item['species']=SPECIES[slot]
        if group=='weapon' and slot in WEAPONS:
            item['weapon']=WEAPONS[slot]
        dt=x.get('date',path.name[:10])
        item['date']=datetime.strptime(dt,'%Y-%m-%d').strftime('%Y-%m-%d')
        cover=x.get('cover','')
        if not isinstance(cover,str) or Path(cover).suffix.lower() not in IMAGES:raise ValueError('需要封面图片')
        item['cover']=self.asset(cover)
        links=x.get('links')
        if not isinstance(links,list) or not links:raise ValueError('缺少可查看的交付物')
        item['links']=[]
        for link in links:
            if (not isinstance(link,dict) or not isinstance(link.get('label'),str) or
                not 0<len(link['label'])<=38):raise ValueError('缺少链接名称')
            item['links'].append({'label':link['label'],'url':self.asset(link.get('path'))})
        return item

