#!/usr/bin/env python3
"""Read the real optics shader's 1x1 RG bytes after each frame, with local ANGLE."""
import ctypes as C
import json,math,mmap,os,subprocess,sys,tempfile
from pathlib import Path

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
WORK=HERE.parents[1]
DEST=WORK/'desk-test/e3-exposure'
sys.path.insert(0,str(WORK/'lab4/check'))

def read_adaptation(angle):
    # Same replay as lab4/check/angle.py but one RGBA texel, not a viewport.
    gl_read=angle.G('ReadPixels',None,*([C.c_int]*6),C.c_void_p)
    gl_error=angle.G('GetError',C.c_int)
    pixel=(C.c_ubyte*4)()
    frames=json.loads(Path('inputs.json').read_bytes())
    with open('animation.bin','rb') as fp,mmap.mmap(fp.fileno(),0,access=mmap.ACCESS_COPY) as mem:
        angle.base=C.addressof(C.c_char.from_buffer(mem))
        with open('frames.jsonl') as recorded:
            for f in frames:
                for name,*args in json.loads(next(recorded)):
                    angle.call(name,args)
                    error=gl_error()
                    if error: raise RuntimeError(f'{name}: {hex(error)}')
                gl_read(0,0,1,1,6408,5121,pixel)
                assert gl_error()==0 and pixel[2:]==[0,255]
                r,g=pixel[:2]
                f.update(r=r,g=g,ev=2*(256*r+g)/65535-1)
            assert not recorded.read()
    return frames

def verify(frames):
    traces={}
    for f in frames:
        values=traces.setdefault((f['hz'],f['start'],f['end']),[])
        assert f['index']==len(values)
        values.append(f['ev'])
    results=[]
    assert len(traces)==4 and len(frames)==1204
    for start,end in ((.05,.16),(.16,.05)):
        a,b=[traces[(hz,start,end)] for hz in (30,120)]
        assert len(a)==121 and len(b)==481 and a[0]==b[0]
        # Reset to the final light level in the reverse trace measures the
        # static target independently of the temporal recurrence and rounding.
        goal=traces[(30,end,start)][0]
        analytical=(-3.37-math.log2(end))*.55
        assert abs(goal-analytical)<.005,(goal,analytical)
        rate=2.05 if goal>a[0] else 4.15
        gap=max(abs(x-y) for x,y in zip(a,b[::4]))
        assert gap<.001,gap
        result=dict(fromY=start,toY=end,startEV=a[0],goalEV=goal,maxGapEV=gap)
        for hz,x in ((30,a),(120,b)):
            assert all(abs(y-goal)<=abs(z-goal)+1e-9 for z,y in zip(x,x[1:]))
            error=max(abs(v-goal-(x[0]-goal)*math.exp(-rate*i/hz)) for i,v in enumerate(x))
            assert error<.001 and abs(x[-1]-goal)<.001,(hz,error,x[-1],goal)
            result[hz]=dict(halfSecond=x[hz//2],oneSecond=x[hz],fourSeconds=x[-1],maxCurveErrorEV=error)
        results.append(result)
    return results

def main():
    if not __debug__: raise RuntimeError('Run without -O to enforce assertions')
    import angle
    DEST.mkdir(parents=True,exist_ok=True)
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    cmd=['node',str(HERE/'exposure.mjs')]
    with tempfile.TemporaryDirectory(prefix='.qa-',dir=DEST) as tmp:
        os.chdir(tmp)
        try:
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,check=True,env=dict(env,COLLECT='1'))
            angle.compile_programs()
            subprocess.run(cmd,check=True,env=env)
            frames=read_adaptation(angle)
            tests=verify(frames)
        finally:
            os.chdir(HERE)
    report=dict(device=angle.device,tests=tests,frames=frames)
    (DEST/'exposure.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(tests,indent=2))

if __name__=='__main__':main()
