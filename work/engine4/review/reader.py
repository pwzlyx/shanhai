"""Build a standalone report from tracked captures and matched device runs."""
import base64,html,json,statistics
from pathlib import Path

here=Path(__file__).resolve().parent
captures={p.stem:'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
          for p in sorted((here.parent/'frames').glob('*.jpg')) if p.stem!='compare'}
assert len(captures)==14
page=(here/'reader.html').read_text()
data=json.loads((here/'device.json').read_text())
def row(r):
    return '<tr>'+''.join('<td>'+html.escape(str(c))+'</td>' for c in r)+'</tr>'
def route_row(name,res,first,second):
    assert len(first)==len(second)==5
    values=[' / '.join(format(x,spec) for x in pair)
            for pair,spec in zip(zip(first,second),['.2f','d','.2f','.1f','.1f'])]
    return row([name,res,*values])
def cost_rows(name,res,*runs):
    assert len(runs)==3 and all(len(r)==2 and min(r)>0 for r in runs)
    out=''
    for i,(a,b) in enumerate(runs,1):
        out+=row([name,f'{res} · {i}',f'{a:.4f}',f'{b:.4f}',f'{(b/a-1)*100:+.1f}%'])
    a,b=map(statistics.median,zip(*runs))
    return out+row([name,res+' · 中位',f'{a:.4f}',f'{b:.4f}',f'{(b/a-1)*100:+.1f}%'])
assert len(data['routes'])==len(set(tuple(r[:2]) for r in data['routes']))==8
assert len(data['micro'])==len(set(tuple(r[:2]) for r in data['micro']))==4
routes=''.join(route_row(*r) for r in data['routes'])
costs=''.join(cost_rows(*r) for r in data['micro'])
window=json.loads((here/'window.json').read_text())['runs']
assert len(window)==len(set(tuple(r[:3]) for r in window))==12
def sample_row(width):
    costs=[]
    for samples in [4,0]:
        rows=[r for r in window if r[1:3]==[width,samples]]
        assert sorted(r[0] for r in rows)==[1,2,3]
        costs.extend(statistics.median(r[i] for r in rows) for i in (5,6))
    print(width,costs,f'{(costs[3]/costs[0]-1)*100:+.1f}%')
    return row([str(width*9//16)+'p',*[f'{t:.4f}' for t in costs],f'{(costs[3]/costs[0]-1)*100:+.1f}%'])
window_rows=''.join(sample_row(w) for w in (1280,1920))
for name,value in [('WINDOW',window_rows),('GALLERY',json.dumps(captures)),('ROUTES',routes),('BATCH',costs),
                   ('COMMENT',html.escape(data['comment'])),('NOTE',html.escape(data['note']))]:
    page=page.replace('@@'+name+'@@',value)
assert '@@' not in page and '/Users/' not in page
target=here.parents[2]/'outputs'/'Shanhai-Research-V.html'
target.write_text(page)
print(target.name,target.stat().st_size)
