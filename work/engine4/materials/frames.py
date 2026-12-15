"""Compare Engine III with the same scene plus IV surfaces. No browser required."""
import os, sys, json, tempfile, subprocess, hashlib
from pathlib import Path
sys.dont_write_bytecode = True
here=Path(__file__).resolve().parent
work=here.parents[1]
shared=work/'lab4/check'
sys.path.insert(0,str(shared))
out=work/'desk-test/e4-materials'
views=('stone','court','path','bank')
cmd=['node',str(work/'engine2/check/frames.mjs'),(here/'frames.mjs').as_uri()]

def main():
    if not __debug__: raise RuntimeError('Requires Python without -O')
    import angle
    out.mkdir(parents=True,exist_ok=True)
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    shots=[dict(view=v,version=m) for v in views for m in 'ABA']
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        os.chdir(tmp)
        try:
            Path('shots.json').write_text(json.dumps(shots))
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,check=True,env=dict(env,COLLECT='1'))
            angle.compile_programs()
            subprocess.run(cmd,check=True,env=env)
            stats=json.loads(Path('counters.json').read_bytes())
            files=[]
            report={}
            for i,raw in enumerate(angle.replay()):
                v=views[i//3]
                assert stats[i]['capture']==stats[3*(i//3)]['capture']
                if i%3==0:
                    before=bytes(raw)
                if i%3==2:
                    assert before==bytes(raw), (v,'A/B/A changed')
                    continue
                name=v+('-A.png' if i%3==0 else '-B.png')
                files.append(name)
                Path(name+'.rgba').write_bytes(raw)
                if i%3==1:
                    diff=[abs(x-y) for j,(x,y) in enumerate(zip(before,raw)) if j%4!=3]
                    report[v]=dict(mean=round(sum(diff)/len(diff),3),peak=max(diff),
                        over5=round(sum(x>5 for x in diff)/len(diff),4),
                        off=hashlib.sha256(before).hexdigest(),on=hashlib.sha256(raw).hexdigest())
                    assert report[v]['over5']>.0001,(v,report[v])
            assert len(files)==len(views)*2 and len(stats)==len(shots)
            subprocess.run(['node',str(shared/'png.mjs'),'2',*files],check=True)
            for name in files+['sheet.png']:
                Path(name).replace(out/name)
            (out/'surfaces.json').write_text(json.dumps(report,indent=2)+'\n')
            print(json.dumps(report,indent=2))
        finally:
            os.chdir(here)
if __name__=='__main__':main()
