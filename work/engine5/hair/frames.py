"""Replay the same portrait and three other lenses through ANGLE."""
from pathlib import Path
import json, os, sys, tempfile, subprocess, hashlib
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
work=here.parents[1]
shared=work/'lab4/check'
sys.path.insert(0,str(shared))
out=work/'desk-test/e5-hair'
cmd=['node',str(work/'engine2/check/frames.mjs'),(here/'frames.mjs').as_uri()]
def main():
    if not __debug__:
        raise RuntimeError('Enable assertions')
    import angle
    views=sys.argv[1:] or ['portrait','knot','hairline','path']
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    n=int(env.get('SAMPLES','2'))
    shots=[dict(view=lens,version=mode,samples=n) for lens in views for mode in 'ABA']
    out.mkdir(exist_ok=True,parents=True)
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
            report={}
            images=[]
            for i,buf in enumerate(angle.replay()):
                lens=views[i//3]
                assert stats[i]['capture']==stats[i-i%3]['capture']
                if i%3==0:
                    src=bytes(buf)
                if i%3==2:
                    assert src==bytes(buf),'Restored frame differs in '+lens
                    continue
                name=lens+('-A.png' if i%3==0 else '-B.png')
                Path(name+'.rgba').write_bytes(buf)
                images.append(name)
                if i%3==1:
                    d=[sum(abs(a-b) for a,b in zip(src[k:k+3],buf[k:k+3])) for k in range(0,len(buf),4)]
                    report[lens]=dict(different=sum(x>0 for x in d),over5=sum(x>15 for x in d),
                                      off=hashlib.sha256(src).hexdigest(),on=hashlib.sha256(buf).hexdigest())
                    print(lens,report[lens],flush=True)
                    assert report[lens]['over5']>5
            assert len(shots)==len(stats)==i+1
            subprocess.run(['node',str(shared/'png.mjs'),'2',*images],check=True)
            for name in images+['sheet.png']:
                Path(name).replace(out/name)
            (out/'results.json').write_text(json.dumps(report,indent=2)+'\n')
        finally:
            os.chdir(here)
if __name__=='__main__':
    main()
