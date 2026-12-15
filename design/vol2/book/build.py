"""Generate the self-contained volume II art book. Python 3.9+, standard library only.

Run python3 -B design/vol2/book/build.py from anywhere in the project.
Use --preview to render a draft in this folder with explicit placeholders for missing work.
Normal builds check all sources before replacing the deliverable.
"""
from pathlib import Path
from html import escape
from html.parser import HTMLParser
from base64 import b64encode
import argparse
import re
import json
import struct
import zlib

HERE = Path(__file__).resolve().parent
VOL = HERE.parent
OUT = VOL.parent.parent / "outputs" / "Shanhai-Design-II.html"
ANIMALS = {"Zheng": "狰", "Gudiao": "蛊雕", "Kui": "夔", "Xuangui": "旋龟", "Changyou": "长右"}
GEAR = {"Greatsword": "巨剑", "Tangdao": "唐刀", "Bow": "弓箭"}
NAMES = {**ANIMALS, **GEAR}
CHAPTERS = {"Origin": "原型", "Art": "美术", "Moves": "招式"}
LABELS = {**CHAPTERS,"Weapon":"兵装"}
PAIRS = [(b,p) for b in ANIMALS for p in CHAPTERS] + [(b,"Weapon") for b in GEAR]
ART = {
    "zheng-origin": ("zheng-form.png", "狰 · 原型", "章莪山下，赤豹独角五尾"),
    "zheng-art": ("zheng-detail.png", "狰 · 细部", "额角与前掌，雨后毛绺和尾端墨环"),
    "zheng-moves": ("zheng-action.png", "狰 · 翻滩", "翻滩动作意向，试石、压石与卸重"),
    "gudiao-origin": ("gudiao-form.png", "蛊雕 · 原型", "鹿吴泽上，双角白喉的蛊雕"),
    "gudiao-art": ("gudiao-detail.png", "蛊雕 · 细部", "眉后双角、翼带与足部形态"),
    "gudiao-moves": ("gudiao-action.png", "蛊雕 · 跨汊", "跨汊动作意向，试探、腾跃与落足探喙"),
    **{name.lower()+"-origin":(name.lower()+"-form.png",cn+" · 形体与细部",cn+"的形体与局部结构概念原画")
       for name,cn in ANIMALS.items() if name not in ('Zheng','Gudiao')},
    "kui-moves": ("kui-action.png", "夔 · 落雷", "落雷动作意向，单足弹起和重落"),
    "xuangui-moves": ("xuangui-action.png", "旋龟 · 拂砾", "拂砾动作意向，缩颈定甲和长尾扫砾"),
    "changyou-moves": ("changyou-action.png", "长右 · 摆渡", "摆渡动作意向，攀枝飞摆与双足前伸"),
    **{name.lower()+"-weapon":(name.lower()+"-weapon.png",cn+" · 兵装",cn+"的兵装概念原画") for name,cn in GEAR.items()}
}
NOTES = {
    "zheng-origin": "图中部分尾环被前后交叠的长尾遮住。建模时五尾逐条核对，每尾一个墨环，中央一尾最长。",
    "zheng-art": "额角与前掌，雨后毛绺和尾端墨环。",
    "zheng-moves": "试石、压石与卸重。画面表现动作意向，各姿势的时刻见上方「翻滩」时间轴。",
    "gudiao-origin": "收翼侧面画出了完整的浅色翼带。制作时应压暗外侧，只在翼下露白。",
    "gudiao-art": "对照白喉与浅色翼带。转头时先见喉羽收窄，翻翼后才露出近侧浅带。",
    "gudiao-moves": "试探、腾跃与落足探喙。画面表现动作意向，各姿势的时刻见上方「跨汊」时间轴。",
    "kui-origin": "先看胸腹怎样收向一条腿，再看蹄底。两瓣蹄承重时向外分，潮退后只留一枚印。",
    "xuangui-origin": "沿甲缘找蛇尾的出口。右后方第三枚缘盾的缺角，是辨认这只旋龟的记号。",
    "changyou-origin": "两对耳朵各有朝向。长右自身右下耳的旧豁口，在正面视角落到画面左侧。",
    "kui-moves": "单足弹起，重落时蹄瓣张开。图中并列动作意向，先后顺序与判定以「落雷」时间轴为准。",
    "xuangui-moves": "缩颈定甲，长尾扫砾。图中并列动作意向，先后顺序与判定以「拂砾」时间轴为准。",
    "changyou-moves": "攀枝飞摆，双足前伸。图中并列动作意向，先后顺序与判定以「摆渡」时间轴为准。"
}
LETTERS="一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六 十七 十八".split()
def identifier(b,p): return f"{b}-{p}".lower()
PLATES = [identifier(*pair) for pair in PAIRS if identifier(*pair) in ART]
def require(test, message):
    if not test: raise ValueError(message)

def rich(text):
    """Small deterministic Markdown subset used by the source manuscripts."""
    h=escape(text, quote=False)
    h=re.sub(r'\[([^\]]+)\]\((https://[^\s)]+)\)',
        lambda m:f'<a href="{m[2].replace(chr(34),"&quot;")}" target="_blank" rel="noopener noreferrer">{m[1]}</a>',h)
    h=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',h)
    h=re.sub(r'`(#[a-fA-F\d]{6})`',r'<code class="sample"><i style="--chip:\1" aria-hidden="true"></i>\1</code>',h)
    return re.sub(r'`([^`]+)`',r'<code>\1</code>',h)

def table(lines):
    rows=[[p.strip() for p in l.strip().strip('|').split('|')] for l in lines]
    heads=rows[0]
    n=len(heads)
    require(len(rows)>2 and all(len(r)==n for r in rows) and
        all(re.fullmatch(r':?-{3,}:?',x) for x in rows[1]),'表格列数或表头分隔不符 '+str(heads))
    style=' palette' if any('#' in s for s in lines) else ''
    out=[f'<table class="sheet c{n}{style}"><thead><tr>']
    out += [f'<th scope="col">{rich(t)}</th>' for t in heads]
    out.append('</tr></thead><tbody>')
    for row in rows[2:]:
        label=rich(row[0])
        if '</strong>　' in label:
            label=label.replace('</strong>　','</strong>　<small>',1)+'</small>'
        out.append(f'<tr><th scope="row" data-label="{escape(heads[0])}">{label}</th>')
        for k,v in zip(heads[1:],row[1:]):
            out.append(f'<td data-label="{escape(k)}">{rich(v)}</td>')
        out.append('</tr>')
    out.append('</tbody></table>')
    return ''.join(out)

def content(md,anchor):
    out=[]
    local=[]
    depth=0
    for raw in re.split(r'\n[ \t]*\n+',md.strip()):
        block=raw.strip()
        if not block:continue
        ls=block.splitlines()
        if block.startswith('|'):
            out.append(table(ls))
        elif block.startswith('## ') or block.startswith('### '):
            require(len(ls)==1,'标题与正文之间请留空行 '+ls[0])
            lev,t=block.split(' ',1)
            if lev=='##':
                if depth: out.append('</section>')
                depth+=1
                key=anchor+'-'+str(depth)
                local.append((key,t))
                out.append(f'<section id="{key}"><h3>{rich(t)}</h3>')
            else:
                out.append(f'<h4>{rich(t)}</h4>')
        elif block.startswith('- ') or re.match(r'^\d+\. ',block):
            tag='ul' if block.startswith('- ') else 'ol'
            items=''.join('<li>'+rich(re.sub(r'^(?:-|\d+\.) ','',x))+'</li>' for x in ls)
            out.append(f'<{tag}>{items}</{tag}>')
        elif block.startswith('> '):out.append('<blockquote>'+rich(block[2:])+'</blockquote>')
        else:
            cls=''
            if block.startswith('[') and 'https://' in block: cls=' class="citation"'
            if re.match(r'^(?:\*\*)?“.*”(?:\*\*)?$',block): cls=' class="speech"'
            out.append(f'<p{cls}>'+rich(block)+'</p>')
    if depth:out.append('</section>')
    return ''.join(out),local

def art(path,label,legend,alt,preview,note='',extra=''):
    if (not path.is_file() or not path.stat().st_size) and preview:
        return f'<div class="missing">{escape(path.name)}　原画待交</div>'
    data=path.read_bytes()
    require(data.startswith(b'\x89PNG\r\n\x1a\n') and data[12:16]==b'IHDR',f'{path} 需要 PNG 原图')
    w,h=struct.unpack('>II',data[16:24])
    pos=8
    while pos<len(data):
        n=int.from_bytes(data[pos:pos+4],'big')
        chunk=data[pos+4:pos+8+n]
        require(zlib.crc32(chunk)==int.from_bytes(data[pos+8+n:pos+12+n],'big'),f'{path} PNG 数据校验失败')
        pos+=n+12
    require(pos==len(data) and chunk==b'IEND' and w*h>0,f'{path} PNG 未写完')
    mode='loading="eager" fetchpriority="high"' if label=='卷首图' else 'loading="lazy"'
    return f'''<figure class="plate" id="fig-{path.stem}">
    <button type="button" class="frame" title="放大原画" aria-label="放大{label}　{legend}"><img width="{w}" height="{h}" alt="{alt}" {mode} decoding="async" src="data:image/png;base64,{b64encode(data).decode('ascii')}"></button>
    <figcaption><div><span><b>{label}</b>{legend}</span>{('<p>'+escape(note)+'</p>') if note else ''}{extra}</div><button class="full" type="button" aria-label="放大{label}">放大原画<span class="corner" aria-hidden="true"></span></button></figcaption></figure>'''

def entry(num,animal,kind,md,preview,moves):
    ident=identifier(animal,kind)
    cname,pname=NAMES[animal],LABELS[kind]
    first,rest=md.strip().split('\n',1)
    require(first.startswith('# '),'稿件必须以一级标题开头 '+ident)
    title=first[2:].strip()
    lead,sep,body=rest.strip().partition('\n## ')
    header=content(lead,ident)[0]
    if sep: body,local=content('## '+body,ident)
    else: body,local='',[]
    require((body and local) or preview,'正文缺少二级标题 '+ident)
    peer=[*GEAR] if animal in GEAR else [*ANIMALS]
    peer=peer[(peer.index(animal)+1)%len(peer)]
    fragment=extra=''
    if kind=='Moves':
        if moves.get(animal):
            widget=f'<div class="timing" data-beast="{animal}"></div>'
        else:widget='<div class="missing">招式数据待交</div>'
        fragment=f'<div id="{ident}-timeline" class="times">{widget}</div>'
        local.insert(0,(ident+'-timeline','招式时间轴'))
        refs=[]
        for i,move in enumerate(moves.get(animal,[])):
            name=escape(move['name'])
            key=f"{ident}-note-{i+1}"
            ref=f'<a class="cue" href="#{ident}-timeline" data-track="{name}">看{name}时间轴 ↑</a>'
            pattern=rf'<(h[34])>([^<]{{0,8}}?{re.escape(name)}[^<]*)</\1>'
            body,count=re.subn(pattern,lambda m:f'<{m[1]} id="{key}">{m[2]}{ref}</{m[1]}>',body,count=1)
            if not count and not preview:print('提示，招式详解未单独设标题 '+name)
            if count:refs.append(f'<a href="#{key}">{name} ↓</a>')
            if ART[ident][1].endswith(' · '+name):extra=ref
        if refs:fragment+='<nav class="readmove"><span>查阅招式详解</span>'+''.join(refs)+'</nav>'
    if ident in ART:
        fn,cap,alt=ART[ident]
        if kind=='Weapon':
            cap=escape(title.split('｜',1)[0])
            alt=cap+' · 兵装概念原画'
        fragment+=art(VOL/'art'/fn,'图版'+LETTERS[PLATES.index(ident)],cap,alt,preview,NOTES.get(ident,''),extra)
    elif kind=='Art':
        original=identifier(animal,'Origin')
        fragment+=f'<div class="again"><a href="#{original}" data-reopen="{original}">放大{cname}形体与细部合图　↗</a></div>'
    links=''.join(f'<a href="#{key}">{rich(t)}</a>' for key,t in local)
    if num+1 < len(PAIRS):
        nxt,topic=PAIRS[num+1]
        nextlink=f'<a href="#{identifier(nxt,topic)}">下一章　{NAMES[nxt]} · {LABELS[topic]}　→</a>'
    else:nextlink='<a href="#start">回到卷首　↑</a>'
    return f'''<article id="{ident}" class="chapter {kind.lower()}" aria-labelledby="{ident}-heading">
    <header class="head">
      <div class="article-line"><span class="eyebrow">第{LETTERS[num]}章　{pname}</span>
        <a href="#{identifier(peer,kind)}" class="peer">对读{NAMES[peer]} · {pname}　↗</a>
      </div>
      <h2 id="{ident}-heading">{rich(title)}</h2><div class="deck">{header}</div>
    </header>
    {fragment}
    <div class="spread">
       <aside><details open><summary>{cname} · {pname}目录</summary><nav aria-label="{cname} · {pname}章节内导航">{links}</nav></details></aside>
       <div class="bodycopy">{body}</div>
    </div>
    <footer class="next"><a href="#{ident}">回到章首 ↑</a>{nextlink}</footer>
    </article>'''

def menu(group,cover=False):
    weapons=group=='gear'
    cn='兵装' if weapons else ANIMALS[group]
    choices=[(identifier(key,'Weapon'),title) for key,title in GEAR.items()] if weapons else [
        (identifier(group,key),label) for key,label in zip(CHAPTERS,['原型故事','细部美术','招式动作'])]
    if cover:
        links=''.join(f'<a href="#{key}">{label}</a>' for key,label in choices)
        return f'<div class="subjects"><strong>{cn}</strong>{links}</div>'
    links=''.join(f'<a href="#{key}" data-go="{key}" aria-label="{cn} · {t}">{t}</a>' for key,t in choices)
    return f'<details class="jump" name="sections"><summary>{cn}</summary><div>{links}</div></details>'

def verify_timing(moves,md):
    for b in ANIMALS:
        total=5 if b=='Zheng' else 4
        require(len(moves.get(b,[]))==total,'招式数量异常 '+b)
        for record in moves[b]:
            title=record['name']
            require(title in md[b,'Moves'],title+' 缺少对应原文')
            stages=record['stages']
            start,end=record['hit']
            keys=[k[0] for k in record['keys']]
            require(len(stages)==3 and min(stages)>0 and 0<=start<end<=sum(stages)+1e-8 and
                    keys==sorted(keys) and 0<=keys[0]<=keys[-1]<=sum(stages)+1e-8 and record['source'],
                    '时间轴记录异常 '+title)

class Inspect(HTMLParser):
    def __init__(self):
        super().__init__()
        self.anchors=set()
        self.targets=[]
        self.chapters={}
        self.current=None
        self.tabs=0
        self.pictures=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:
            require(a['id'] not in self.anchors,'重复锚点 '+a['id'])
            self.anchors.add(a['id'])
        if tag=='article': self.current=a['id'];self.chapters[self.current]=[]
        if tag=='a' and a['href'].startswith('#'):self.targets.append(a['href'][1:])
        if tag=='table':self.tabs+=1
        if tag=='img':
            require(a['src'].startswith('data:image/png;base64,'),'外部图像')
            self.pictures+=1
        if tag in ['link','script']:require('src' not in a and 'href' not in a,'外部依赖')
    def handle_endtag(self,tag):
        if tag=='article':self.current=None
    def handle_data(self,data):
        if self.current:self.chapters[self.current].append(data)

def validate(book,notes,preview):
    audit=Inspect()
    audit.feed(book)
    audit.close()
    require(set(audit.targets)<=audit.anchors,'无效锚点 '+str(set(audit.targets)-audit.anchors))
    total=0
    for pair,md in notes.items():
        text=re.sub(r'\s+','',''.join(audit.chapters[identifier(*pair)]))
        for line in md.strip().splitlines():
            if not line.strip() or re.match(r'^\|[- :|]+\|$',line):continue
            plain=re.sub(r'^([#]+ |\d+\. |[->] )','',line.strip())
            plain=re.sub(r'\[([^\]]+)\]\(https://[^)]*\)',r'\1',plain)
            plain=re.sub(r'[\s`*|]','',plain)
            require(plain in text,'原文缺失 '+plain[:60])
            total+=1
    print(f"已核对 {len(notes)} 章 / {total} 个非空原文行 / {audit.tabs} 张表 / {audit.pictures} 张原图 / {len(audit.targets)} 个页内链接")
    if not preview:
        require(audit.pictures==len(ART)+1 and book.count('<div class="timing" data-beast=')==len(ANIMALS),'图版或时间轴缺失')

def build(preview=False):
    files={(b,k):VOL/f'{b}-{k}.md' for b,k in PAIRS}
    timing_src=HERE/'timing.js'
    data_src=VOL/'moves.json'
    cover=VOL.parent/'Fauna.png'
    wanted=list(files.values())+[VOL/'art'/v[0] for v in ART.values()]+[timing_src,data_src,cover]
    missing=[x.name for x in wanted if not x.exists() or not x.stat().st_size]
    if missing:
        if not preview:raise SystemExit('未生成正式版，尚缺 '+', '.join(missing))
        print('临时预览，缺少 '+', '.join(missing))
    notes={p:f.read_text(encoding='utf-8') if f.name not in missing else f'# {f.stem}\n\n文稿待交' for p,f in files.items()}
    moves=json.loads(data_src.read_text(encoding='utf-8')) if data_src.name not in missing else {}
    if not preview:verify_timing(moves,notes)
    timing=timing_src.read_text(encoding='utf-8') if timing_src.name not in missing and moves else ''
    require('</script' not in timing.lower(),'时间轴脚本含结束标签')
    params={
        'NAV':''.join(menu(b) for b in [*ANIMALS,'gear']),
        'NAVCOVER':''.join(menu(b,True) for b in [*ANIMALS,'gear']),
        'COVER':art(cover,'卷首图','狰与蛊雕 · 卷一原画','狰穿过洄水滩，蛊雕掠过鹿吴泽。',preview),
        'CHAPTERS':'\n'.join(entry(i,*pair,notes[pair],preview,moves) for i,pair in enumerate(PAIRS)),
        'MOVES':json.dumps(moves,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c'),
        'SCRIPT':timing
    }
    template=(HERE/'layout.html').read_text(encoding='utf-8')
    book=re.sub(r'@@([A-Z]+)@@',lambda m:params[m[1]],template)
    require('@@' not in book,'模板未完成')
    validate(book,notes,preview)
    output=HERE/'draft.html' if preview else OUT
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_text(book,encoding='utf-8')
    print(output,output.stat().st_size)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview',action='store_true')
    build(parser.parse_args().preview)
