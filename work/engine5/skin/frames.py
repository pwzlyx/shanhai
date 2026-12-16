"""Record E4/Hunter shader inspection frames without launching a browser."""
import os, sys, json, tempfile, subprocess, hashlib
from pathlib import Path
sys.dont_write_bytecode = True
here=Path(__file__).resolve().parent
work=here.parents[1]
shared=work/'lab4/check'
sys.path.insert(0,str(shared))
out=work/'desk-test/e5-skin'
views=sys.argv[1:] or ['face','iris','upper','back','path']
cmd=['node',str(work/'engine2/check/frames.mjs'),(here/'frames.mjs').as_uri()]

def main():
    if not __debug__: raise RuntimeError('Requires Python without -O')
    import angle
    out.mkdir(parents=True,exist_ok=True)
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    versions='A' if os.getenv('ORIGINAL') else os.getenv('MODES','ABA')
    shots=[dict(view=v,version=m,samples=int(os.getenv('SAMPLES','1'))) for v in views for m in versions]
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
            files={}
            baseline=json.loads((out/'original.json').read_text()) if os.getenv('VERIFY_ORIGINAL') else {}
            differences={}
            for i,raw in enumerate(angle.replay()):
                shot=shots[i];v=shot['view']
                assert stats[i]['capture']==stats[len(versions)*(i//len(versions))]['capture']
                mode='original' if env.get('ORIGINAL') else shot['version']
                name=v+'-'+mode+'.png'
                digest=hashlib.sha256(raw).hexdigest()
                if name in files:
                    assert files[name]==digest, (v,'A/B/A changed')
                    continue
                if mode=='A' and baseline:
                    assert baseline[v+'-original.png']==digest,(v,'changed compared with unmodified E4')
                if mode=='B' and v+'-A.png' in files:
                    original=Path(v+'-A.png.rgba').read_bytes()
                    count=sum(abs(raw[k]-original[k])+abs(raw[k+1]-original[k+1])+abs(raw[k+2]-original[k+2])>15
                              for k in range(0,len(raw),4))
                    differences[v]=count
                    assert count>5,(v,'no visible changes')
                files[name]=digest
                Path(name+'.rgba').write_bytes(raw)
            assert len(stats)==len(shots) and len(files)==len(views)*len(set(versions))
            subprocess.run(['node',str(shared/'png.mjs'),str(len(set(versions))),*files],check=True)
            for name in list(files)+['sheet.png']:
                Path(name).replace(out/name)
            (out/('original.json' if env.get('ORIGINAL') else 'frames.json')).write_text(json.dumps(files,indent=2)+'\n')
            if differences:
                print('Pixels with average absolute RGB delta >5',differences)
                (out/'difference.json').write_text(json.dumps(differences,indent=2)+'\n')
            print(json.dumps(files,indent=2))
        finally:
            os.chdir(here)
if __name__=='__main__':main()
