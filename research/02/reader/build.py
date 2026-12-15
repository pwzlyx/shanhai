"""Build the second, portable research notebook. Python 3.9+, no network calls."""
from pathlib import Path
from urllib.parse import quote,unquote
import html,re,base64,argparse

D=Path(__file__).resolve().parent
R=D.parent
ROOT=R.parents[1]
OUT=ROOT/'outputs'
BOOK=ROOT/'design/vol3/book'
PLATE=R/'motion-design/Muybridge-716.jpg'
MODEL='Shanhai-Zheng-IV.html'
TARGET=OUT/'Shanhai-Research-II.html'
def read(p):return p.read_text(encoding='utf-8')
def esc(s):return html.escape(s,quote=True)
parts={'quality':('模型画质','quality/README.md'),'method':('研究方法','README.md'),
       'technology':('技术研究','technology/README.md'),'game':('游戏设计','game-design/README.md'),
       'motion':('专业动作','motion-design/README.md'),'lab':('收步试验','stop/README.md')}
local={(R/file).resolve():'#'+k for k,(_,file) in parts.items()}
links=set()
def image(p):
    assert p.is_file() and p.is_relative_to(ROOT)
    kind={'.jpg':'jpeg','.jpeg':'jpeg','.png':'png','.webp':'webp'}[p.suffix.lower()]
    return 'data:image/'+kind+';base64,'+base64.b64encode(p.read_bytes()).decode()
def link(label,url,base):
    if url.startswith(('https://','http://')):
        links.add(url)
    elif not url.startswith('#'):
        path,_,hashpart=url.partition('#')
        dest=(base/unquote(path)).resolve()
        assert dest.is_relative_to(ROOT),url
        if dest.is_dir() and (dest/'README.md').is_file():dest=dest/'README.md'
        if dest==PLATE:
            return '<button class="zoom" data-plate type="button">'+esc(label)+'</button>'
        if dest==TARGET:
            url='#'+(hashpart or 'quality')
        elif dest in local:
            url=local[dest]
        elif dest.parent==OUT and dest.suffix=='.html':
            return '<a data-neighbor href="'+esc(dest.name+('#'+hashpart if hashpart else ''))+'">'+esc(label)+'</a>'
        else:
            assert dest.is_file(),dest
            url='https://github.com/pwzlyx/shanhai/blob/main/'+quote(dest.relative_to(ROOT).as_posix())+('#'+hashpart if hashpart else '')
    attrs='' if url.startswith('#') else ' rel="noopener noreferrer" target="_blank"'
    return '<a href="'+esc(url)+'"'+attrs+'>'+esc(label)+'</a>'
def inline(t,base):
    chunks=[]
    def keep(m):
        chunks.append('<code>'+esc(m[1])+'</code>' if m[1] else link(m[2],m[3],base))
        return '⟦'+str(len(chunks)-1)+'⟧'
    rest=re.sub(r'`([^`]+)`|\[([^\]]+)\]\(((?:[^\s()]|\([^()\s]*\))*)\)',keep,t)
    rest=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',esc(rest))
    rest=re.sub(r'(?<!\*)\*([^*]+)\*(?!\*)',r'<em>\1</em>',rest)
    return re.sub(r'⟦(\d+)⟧',lambda m:chunks[int(m[1])],rest)
def render(path):
    title,*lines=read(path).splitlines()
    assert title.startswith('# '),path
    chunks=[];block='';first=True;code=False
    def end():
        if block:chunks.append('</table></div>' if block=='table' else '</'+block+'>')
    for line in lines+['']:
        t=line.strip()
        if t.startswith('```'):
            end();block='';chunks.append('</code></pre>' if code else '<pre><code>');code=not code;continue
        if code:chunks.append(esc(line)+'\n');continue
        kind='table' if t.startswith('|') else 'ul' if t.startswith('- ') else 'ol' if re.match(r'\d+\. ',t) else ''
        if kind!=block:
            end();block=kind
            if kind:chunks.append('<div class="scroll"><table>' if kind=='table' else '<'+kind+'>');first=True
        if not t or t.startswith('<!--'):continue
        photo=re.fullmatch(r'!\[([^\]]*)\]\(([^\s]+)\)',t)
        if photo:
            p=(path.parent/photo[2]).resolve()
            attrs='id="plate" ' if p==PLATE else ''
            chunks.append('<div class="illustration"><img '+attrs+'alt="'+esc(photo[1])+'" src="'+image(p)+'"></div>')
            continue
        if kind=='table':
            if re.match(r'^\|\s*:?-+',t):continue
            tag='th' if first else 'td';first=False
            cells=re.split(r'(?<!\\)\|',t.strip('|'))
            chunks.append('<tr>'+''.join('<'+tag+'>'+inline(c.strip().replace(r"\|","|"),path.parent)+'</'+tag+'>' for c in cells)+'</tr>');continue
        if kind:t=t.split(' ',1)[1];tag='li'
        elif t.startswith('##'):h,t=t.split(' ',1);tag='h'+str(len(h))
        elif t.startswith('> '):tag='blockquote';t=t[2:]
        else:tag='p'
        chunks.append('<'+tag+'>'+inline(t,path.parent)+'</'+tag+'>')
    assert not code
    return title[2:],''.join(chunks)
def rig():
    js=read(BOOK/'poses.js')
    for a,b in [('action, phase, override)','action, phase, override, targets)'),
                ('foot=paw(label,front,s)','foot=targets?.[label]??paw(label,front,s)')]:
        assert js.count(a)==1,a
        js=js.replace(a,b)
    return '\n'.join([js,read(BOOK/'signature.js'),read(BOOK/'figure.js'),read(R/'stop/study.js'),read(D/'viewer.js')])
def build(draft=False):
    links.clear()
    nav=pages=''
    stubs=[]
    fields={}
    for key,(label,file) in parts.items():
        nav+=f'<a href="#{key}">{label}</a>'
        path=R/file
        if path.is_file():
            title,prose=render(path)
        elif draft and key in ('quality','method','lab'):
            stubs.append(file)
            title='狰的模型与材质' if key=='quality' else label
            prose='<p>本节正在整理，暂供内部校对。</p>'
        else:raise FileNotFoundError(path)
        if key=='lab':
            fields.update(REPORT=prose,REPORT_TITLE=esc(title));continue
        if key=='quality':
            fields.update(QUALITY=prose,TITLE=esc(title));continue
        pages+=f'<section id="{key}" hidden><article><div class="kicker">研究手记　02　/　{label}</div><h1>{esc(title)}</h1>{prose}</article></section>'
    cover=ROOT/'work/lab4/frames/face-B.jpg'
    visual='<img alt="狰的模型画质研究预览" src="'+image(cover)+'">' if cover.is_file() else ''
    fields.update(NAV=nav,PAGES=pages,COVER=visual,MODEL=MODEL,SCRIPTS=rig())
    doc=read(D/'reader.html')
    for k,v in fields.items():doc=doc.replace('@@'+k+'@@',v)
    assert '@@' not in doc and not re.search(r'\]\(https?://',doc)
    assert doc.count('id="plate"')==1 and 'William A. Clark Fund' in doc
    TARGET.write_text(doc,encoding='utf-8')
    print('Built',TARGET.name,'·',len(links),'web sources ·',doc.count('<table'),'tables ·',len(doc.encode()),'bytes')
    if stubs:print('Internal preview only. Missing:',', '.join(stubs))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--draft',action='store_true',help='preview with missing reports')
    build(parser.parse_args().draft)
