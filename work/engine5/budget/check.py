"""Mirror-only A/B/return captures on the two real E4 hosts using ANGLE."""
import json,os,sys,tempfile,subprocess
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
WORK=HERE.parents[1]
DEST=WORK/'desk-test/e5-budget'
sys.path.insert(0,str(WORK/'lab4/check'))
import angle
def run():
    if not __debug__: raise RuntimeError("Use python3 without -O")
    DEST.mkdir(exist_ok=True,parents=True)
    cmd=['node',str(HERE.parent/'check/capture.mjs'),(HERE.parent/'stage.mjs').as_uri()]
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    shots=[]
    for view in ('gate','valley','path'):
        # Let the daylight cache and the two E4 LOD streams settle before
        # comparing switch states. The warm frame is kept in the raw trace.
        for label in ('warm','original','budget','return'):
            on=label=='budget'
            switches=dict(economy=on,botany=False,terrain=False,skin=False,hair=False)
            s=dict(version='B',width=1280,height=720,samples=1,view=view,debug='',switches=switches)
            shots.append(dict(name=view+'-'+label,shot=s))
    start=Path.cwd()
    with tempfile.TemporaryDirectory(prefix='gl-',dir=DEST) as temp:
        os.chdir(temp)
        try:
            Path('shots.json').write_text(json.dumps(shots))
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,env=dict(env,COLLECT='1'),check=True)
            angle.compile_programs()
            subprocess.run(cmd,env=env,check=True)
            frames=json.loads(Path('counters.json').read_text())
            out=[]
            assert len(frames)==len(shots)
            for i,raw in enumerate(angle.replay()):
                frame=frames[i]
                mirror=frame['mirror']
                assert mirror['active'] and len(frame['mirrors'])==1
                actual=frame['mirrors'][0]
                for field in ('triangles','calls','width','height'):
                    assert mirror[field]==actual[field],(field,mirror,actual)
                if i%4<=1:
                    base=raw
                    prev=frame
                diff=0;total=0
                if base!=raw:
                    for a,b in zip(base,raw):
                        delta=abs(a-b);total+=delta;diff=max(delta,diff)
                row=dict(view=shots[i]['name'],mirror=mirror,triangles=frame['triangles'],calls=frame['calls'],peak=diff,mean=total/(1280*720*3))
                print(row,flush=True)
                out.append(row)
                assert prev['capture']==frame['capture'] and prev['poseHash']==frame['poseHash']
                if i%4==2:
                    assert mirror['coverage']<1 and mirror['triangles']<prev['mirror']['triangles']
                    assert frame['calls']<=prev['calls'] and frame['triangles']<prev['triangles']
                    assert diff==0
                if i%4==3:
                    assert raw==base and mirror==prev['mirror']
            assert len(out)==len(shots)
            (DEST/'results.json').write_text(json.dumps(out,indent=2)+'\n')
        finally:
            os.chdir(start)
if __name__=='__main__':run()
