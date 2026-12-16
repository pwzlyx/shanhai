"""Build the offline report with synchronized frames from two real captures."""
import base64, hashlib, html, json, statistics, subprocess, sys
from pathlib import Path

if not __debug__: raise RuntimeError('Run with assertions enabled')
here=Path(__file__).resolve().parent
work=here.parents[1]
out=work.parent/'outputs'
scratch=work/'desk-test/e5-review'
scratch.mkdir(parents=True,exist_ok=True)
pair=scratch/'two-runs.mp4'
movies=[out/('Shanhai-Render-'+name+'-River.mp4') for name in ['IV','V']]

def verify(f,w,h):
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-of','json',str(f)]))
    t,=info['streams']
    assert (t['width'],t['height'],t['avg_frame_rate'],t['nb_read_frames'])==(w,h,'30/1','180') and float(t['duration'])==6
def encode():
    for movie in movies: verify(movie,1280,720)
    # Both films contain 180 displayed frames after dropping the initial warmup.
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(movies[0]),'-i',str(movies[1]),
        '-filter_complex','[0:v]scale=960:540:flags=lanczos[a];[1:v]scale=960:540:flags=lanczos[b];[a][b]hstack=inputs=2:shortest=1',
        '-an','-c:v','libx264','-threads','3','-crf','17','-preset','fast','-pix_fmt','yuv420p',
        '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',str(pair)],check=True)
    verify(pair,1920,540)
    print('Synchronized movie',pair.stat().st_size)
if not pair.exists() or any(f.stat().st_mtime>pair.stat().st_mtime for f in movies):
    encode()
if sys.argv[1:]==['--film']:sys.exit(0)
verify(pair,1920,540)
captures={}
stats=json.loads((here.parent/'frames/stats.json').read_text())
for entry in stats['frames']:
    f=here.parent/'frames'/entry['jpeg']
    assert hashlib.sha256(f.read_bytes()).hexdigest()==entry['jpegHash']
    captures[f.stem]='data:image/jpeg;base64,'+base64.b64encode(f.read_bytes()).decode()
assert len(captures)==12
data=json.loads((here/'device.json').read_text())
def row(r):
    return '<tr>'+''.join('<td>'+html.escape(str(c))+'</td>' for c in r)+'</tr>'
def join(runs,k):
    spec=['.2f','d','.2f','.1f','.1f'][k]
    return ' / '.join('缺测' if r[k] is None else format(r[k],spec) for r in runs)
def route_row(name,res,a,b):
    return row([name,res,*[join([a,b],k) for k in range(5)]])
def costs():
    records={(name,res):rs for name,res,*rs in data['economy']}
    for res in ('720p','1080p'):
        for route in ('山门','洄水滩'):
            a,b=(records[(route+' '+flag,res)] for flag in ('关','开'))
            ma,mb=([r[0] for r in runs] for runs in (a,b))
            change='缺测' if None in ma+mb else f'{(statistics.mean(mb)/statistics.mean(ma)-1)*100:+.1f}%'
            yield row([route,res,join(a,0),join(b,0),join(a,2),join(b,2),change])
for series in ('routes','economy'):
    assert len(data[series])==len(set(tuple(r[:2]) for r in data[series]))==8
    for name,res,*runs in data[series]:
        assert len(runs)==2
        for run in runs:
            assert len(run)==5 and run[1]>=0 and run[-1]>=run[-2]>0
page=(here/'reader.html').read_text()
for key in ('environment','note','isolated','budget'):
    page=page.replace('@@'+('ENV' if key=='environment' else key.upper())+'@@',html.escape(data[key]))
page=page.replace('@@ROUTES@@',''.join(route_row(*r) for r in data['routes'])).replace('@@COSTS@@',''.join(costs()))
page=page.replace('@@GALLERY@@',json.dumps(captures,separators=(',',':')))
page=page.replace('@@FILM@@','data:video/mp4;base64,'+base64.b64encode(pair.read_bytes()).decode())
assert '@@' not in page
target=out/'Shanhai-Research-VI.html'
target.write_text(page)
print(target,target.stat().st_size)
