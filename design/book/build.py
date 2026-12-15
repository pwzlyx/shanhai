"""Rebuild the independent single-file design book using only the Python standard library."""
from pathlib import Path
import re, base64, html, json

base=Path(__file__).resolve().parent
art=base.parent
output=art.parent/'outputs/Shanhai-Design-I.html'
esc=html.escape
def image(name):
    return 'data:image/png;base64,'+base64.b64encode((art/(name+'.png')).read_bytes()).decode('ascii')
def read(name):
    raw=(art/(name+'.md')).read_text()
    title,body=raw.split('\n',1)
    chunks=re.split(r'(?m)^## ',body)
    return re.split(r'[　｜]',title)[-1],chunks[0].strip(),[x.strip().split('\n',1) for x in chunks[1:]]
def inline(text):
    h=esc(text)
    h=re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)',r'<a href="\2" rel="noreferrer noopener" target="_blank">\1</a>',h)
    h=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',h)
    return re.sub(r'`(#[A-Fa-f0-9]{6})`',r'<code><i style="--swatch:\1" aria-hidden="true"></i>\1</code>',h)
def table(lines):
    cells=[[p.strip() for p in line.strip('|').split('|')] for line in lines]
    headings=cells[0]
    assert all(len(r)==len(headings) for r in cells)
    kind={'招式与时长':'moves','招式':'moves','游戏机位':'camera','地点':'paint','装备':'gear'}[headings[0]]
    tablehead=''.join(f'<th scope="col">{esc(x)}</th>' for x in headings)
    rows=[]
    for row in cells[2:]:
        first=inline(row[0])
        if kind=='moves' and '／' in first:
            first=first.replace('</strong> ','</strong> <small>')+'</small>'
        rest=''.join(f'<td data-col="{esc(k)}">{inline(v)}</td>' for k,v in zip(headings[1:],row[1:]))
        rows.append(f'<tr><th scope="row">{first}</th>{rest}</tr>')
    return f'<table class="{kind}"><thead><tr>{tablehead}</tr></thead><tbody>{"".join(rows)}</tbody></table>'
def blocks(body):
    for block in re.split(r'\n\s*\n',body.strip()):
        lines=block.splitlines()
        if not lines: continue
        if block.startswith('|'):
            yield 'table',table(lines)
        elif block.startswith('### '):
            yield 'h', '<h4>'+inline(block[4:])+'</h4>'
        elif block.startswith('- ') or block.startswith('1. '):
            tag='ul' if block.startswith('- ') else 'ol'
            lis=''.join('<li>'+inline(re.sub(r'^(?:-|\d+\.) ','',x))+'</li>' for x in lines)
            yield 'list',f'<{tag}>{lis}</{tag}>'
        else:
            cls=' class="source"' if block.startswith('[') else ''
            yield 'p',f'<p{cls}>'+inline(block)+'</p>'
def flow(body):
    return ''.join(x for _,x in blocks(body))
creatures,places,weapons=map(read,('Creatures','Environments','Arsenal'))
zh='一二三四五六七八九十'
ids=[['zheng','gudiao','creature-check'],['shore','marsh','colors','place-check'],['duanyue','huilan','tinglan','encounters','gear-check']]
names=['异兽','猎场','装备']
sections=['fauna','lands','relics']
meta=['雨后秋晨','芦苇与低雾','辨认与反制','岩岸与溪流','芦道与浅泽','色材与轮廓','灰模与机位','V8 原型与拟补表现','新装备提案','新装备提案','三类装备对照','试玩提纲']
def nav(c):
    return ''.join(f'<a href="#{key}">{t.replace("　"," · ")}</a>' for key,(t,_) in zip(ids[c],docs[c][2]))
docs=[creatures,places,weapons]
def fig(num):
    title=['狰　章莪山 · 洄水滩','蛊雕　鹿吴泽','断岳、回澜与听岚'][num]
    alt=['晨光照进洄水滩，独角五尾的狰伏身踏过湿岩。','鹿吴泽上，双角蛊雕张翼掠过芦苇。','左起为断岳巨剑、回澜双环与听岚编钟。'][num]
    aspect=['upper','lower','whole'][num]
    src=['id="original" src="'+image('Fauna')+'"','data-copy="original"','id="implements" src="'+image('Relics')+'"'][num]
    return f'''<figure class="plate {aspect}"><button type="button" class="show" aria-label="放大图版{zh[num]} · {title}"><img {src} alt="{alt}"></button>
    <figcaption><span><b>图版{zh[num]}</b>{title}</span><button class="expand" type="button" aria-label="放大{title}"><span class="enlarge" aria-hidden="true"></span>放大</button></figcaption></figure>'''
def intro(c):
    title,body,_=docs[c]
    p=body.split('\n\n',1)
    return f'''<header class="chapter-head"><div><div class="kicker">第{zh[c]}章　{names[c]}</div><h2>{title}</h2></div><div class="chapter-copy">{flow(p[0])}</div></header>'''+(flow(p[1]) if len(p)>1 else '')
def entry(c,i):
    ident=ids[c][i]
    title,body=docs[c][2][i]
    no=sum(map(len,ids[:c]))+i
    note=meta[no]
    is_beast=c==0 and i<2
    is_scene=c==1 and i<2
    if is_beast: 
        headline,loc=title.split('　')
        title_html=f'<h3>{headline}</h3><div class="place">{loc}</div>'
    elif c==2 and i<3:
        kind,label=title.split(' · ')
        title_html=f'<h3><small>{kind} · </small>{label}</h3>'
    else:
        title_html=f'<h3>{title}</h3>'
    back=''
    if is_beast or is_scene:
        ref=ids[1 if is_beast else 0][i]
        key=['洄水滩','鹿吴泽'][i] if is_beast else ['狰','蛊雕'][i]
        back=f'<a class="cross" href="#{ref}">参见{("猎场" if is_beast else "异兽")} · {key} <span aria-hidden="true">↗</span></a>'
    side=f'<div class="margin"><div class="rubric">{names[c]}　{str(i+1).zfill(2)}</div>{title_html}{back}</div>'
    if i==1 and is_beast:
        top=fig(1)
    else: top=''
    group=[]
    parts=[]
    def flush():
        nonlocal side
        if not group: return
        parts.append('<div class="spread">'+(side or '<div class="blank"></div>')+'<div class="copy">'+''.join(group)+'</div></div>')
        side=''
        group.clear()
    for kind,content in blocks(body):
        if kind=='table':
            flush()
            parts.append(content)
        else: group.append(content)
    flush()
    cls='beast' if is_beast else 'site' if is_scene else 'object' if c==2 and i<3 else 'review'
    if cls=='object':
        parts[0]=parts[0].replace('</h3>',f'</h3><div class="status">{note}</div>',1)
    return f'<article id="{ident}" class="{cls}">{top}'+''.join(parts)+'</article>'
def group(c):
    return ''.join(entry(c,i) for i in range(len(ids[c])))
def places_intro():
    p=places[1].strip().split('\n\n')
    out=['<div class="sitepair">']
    for i,orient in enumerate(['upper','lower']):
        out.append(f'<a href="#{ids[1][i]}" class="{orient}"><img data-copy="original" alt=""><span>{places[2][i][0]} <i aria-hidden="true">↘</i></span></a>')
    return intro(1).replace(flow(p[1]),'<p class="lead">'+p[1]+'</p>')+''.join(out)+'</div>'
def weapon_intro():
    before,tab=weapons[1].split('\n\n',1)
    return intro(2).replace(flow(tab),'')+fig(2)+flow(tab)
def directory():
    return ''.join(f'<div><a class="dirhead" href="#{key}">{zh[c]}　{names[c]}</a>{nav(c)}</div>' for c,key in enumerate(sections))
def chapter_nav():
    return ''.join(f'<a href="#{key}" data-section="{key}"><span>{zh[c]}</span>{names[c]}</a>' for c,key in enumerate(sections))
template=(base/'layout.html').read_text()
params={'NAV':chapter_nav(),'LIST':directory(),'OPENING_ART':fig(0),'CREATURES':intro(0)+group(0),'PLACES':places_intro()+group(1),'WEAPONS':weapon_intro()+group(2)}
book=re.sub(r'@@([A-Z_]+)@@',lambda m:params[m[1]],template)
assert '@@' not in book
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(book)
print(output,output.stat().st_size)
