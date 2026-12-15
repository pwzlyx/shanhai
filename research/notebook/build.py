"""Build the portable research reader from local Markdown and the original articulated rig."""
from pathlib import Path
import html,json,re
from urllib.parse import quote
D=Path(__file__).resolve().parent
R=D.parent
ROOT=R.parent
OUT=ROOT/'outputs'
B=ROOT/'design/vol3/book'
def read(p):return p.read_text(encoding='utf-8')
def esc(s):return html.escape(s,quote=True)
summary=json.loads(read(R/'continuity/results.json'))
parts={'lab':('衔接试验','continuity/README.md'),'team':('研究章程','README.md'),
       'technology':('技术研究','technology/README.md'),'game':('游戏设计','game-design/README.md'),
       'motion':('专业动作','motion-design/README.md'),'observe':('观察推演','game-design/observe.html'),
       'sources':('素材库','library/README.md')}
local={(R/file).resolve():'#'+k for k,(_,file) in parts.items()}
local.update({OUT/'Shanhai-Research-I.html':'#lab',OUT/'Shanhai-Observation.html':'#observe'})
links=set()
def link(label,url,base):
    if not url.startswith(('https://','http://','#')):
        dest=(base/url.split('#')[0]).resolve()
        assert dest.is_relative_to(ROOT),url
        if dest not in local:assert dest.is_file(),dest
        url=local.get(dest,'https://github.com/pwzlyx/shanhai/blob/main/'+quote(dest.relative_to(ROOT).as_posix())+('#'+url.split('#')[1] if '#' in url else ''))
    elif not url.startswith('#'):links.add(url)
    attrs='' if url.startswith('#') else ' rel="noopener noreferrer" target="_blank"'
    return '<a href="'+esc(url)+'"'+attrs+'>'+esc(label)+'</a>'
def inline(t,base):
    chunks=[]
    def keep(m):
        chunks.append('<code>'+esc(m[1])+'</code>' if m[1] else link(m[2],m[3],base))
        return '⟦'+str(len(chunks)-1)+'⟧'
    rest=re.sub(r'`([^`]+)`|\[([^\]]+)\]\(([^\s()]*)\)',keep,t)
    rest=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',esc(rest))
    return re.sub(r'⟦(\d+)⟧',lambda m:chunks[int(m[1])],rest)
def matrix():
    names=['四拍走','奔跑','挥掌','撕咬','拍地','上挑','蛇探']
    ret='<div class="scroll"><table class="matrix"><tr><th>末　/　首</th>'+''.join('<th>'+n+'</th>' for n in names)+'</tr>'
    for name,values in zip(names,summary['endpointMaxCm']):
        ret+='<tr><th>'+name+'</th>'+''.join(f'<td class="far">{n:.1f}</td>' if n else '<td class="near">0</td>' for n in values)+'</tr>'
    return ret+'</table></div>'
def render(path):
    title,*lines=read(path).splitlines()
    assert title.startswith('# ')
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
        if not t:continue
        if t=='[[MATRIX]]':chunks.append(matrix());continue
        if kind=='table':
            if re.match(r'^\|\s*:?-+',t):continue
            tag='th' if first else 'td';first=False
            chunks.append('<tr>'+''.join(f'<{tag}>'+inline(c.strip(),path.parent)+f'</{tag}>' for c in t.strip('|').split('|'))+'</tr>');continue
        if kind:t=t.split(' ',1)[1];tag='li'
        elif t.startswith('##'):h,t=t.split(' ',1);tag='h'+str(len(h))
        elif t.startswith('> '):tag='blockquote';t=t[2:]
        else:tag='p'
        chunks.append('<'+tag+'>'+inline(t,path.parent)+'</'+tag+'>')
    assert not code
    return title[2:],''.join(chunks)
nav=pages=''
for index,(key,(label,file)) in enumerate(parts.items()):
    nav+=f'<a href="#{key}">{label}</a>'
    if key=='observe':continue
    title,prose=render(R/file)
    if key=='lab':report=prose;continue
    pages+=f'<section id="{key}" hidden><article><div class="kicker">研究手记　01　/　{label}</div><h1>{esc(title)}</h1>{prose}</article></section>'
scripts='\n'.join(read(B/f) for f in ['poses.js','signature.js','figure.js'])+'\n'+read(R/'continuity/bridge.js')+'\n'+read(D/'viewer.js').replace('@@RESULTS@@',json.dumps(summary))
doc=read(D/'reader.html')
observe=read(R/'game-design/observe.html')
for k,v in dict(NAV=nav,PAGES=pages,REPORT=report,OBS=esc(observe),SCRIPTS=scripts).items():
    doc=doc.replace('@@'+k+'@@',v)
assert '@@' not in doc and not re.search(r'\]\(https?://',doc)
(OUT/'Shanhai-Research-I.html').write_text(doc,encoding='utf-8')
(OUT/'Shanhai-Observation.html').write_text(observe,encoding='utf-8')
print('Built',len(doc),'characters,',len(links),'distinct external URLs,',doc.count('<table'),'tables')
