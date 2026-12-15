"""Compare E3 and E4 in local ANGLE, with no browser or network."""
from pathlib import Path
import sys,os,subprocess,tempfile,json
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
WORK=HERE.parents[1]
DEST=WORK/'desk-test/e4-perf'
sys.path.insert(0,str(WORK/'lab4/check'))
sys.path.insert(0,str(WORK/'engine3/check'))
import angle
import exposure

def capture(script,hdr,width,height):
    env=dict(os.environ,HDR='1' if hdr else '',WIDTH=str(width),HEIGHT=str(height))
    env.pop('COLLECT',None)
    command=['node',str(script)]
    Path('gldata.json').write_text(json.dumps([[],angle.defs]))
    Path('shaders.json').write_text('[]')
    subprocess.run(command,check=True,env=dict(env,COLLECT='1'))
    angle.compile_programs()
    subprocess.run(command,check=True,env=env)

def compare(hdr,w,h):
    capture(HERE/'probe.mjs',hdr,w,h)
    frames=json.loads(Path('probes.json').read_text())
    totals={k:dict(max=0,sum=0,n=0) for k in ('history','film')}
    sample={}
    for i,pixels in enumerate(angle.replay()):
        f=frames[i]
        raw=b''.join(pixels[y*1280*4:(y*1280+w)*4] for y in range(h))
        k=f['kind']
        if k=='derivatives':
            assert max(raw[2::4])==0,'wrong quad neighbour'
            taps=raw[0::4].count(255)+raw[1::4].count(255)
            continue
        if f['version']==0:
            assert max(raw[::4])-min(raw[::4])>50
            sample[k]=raw
        elif f['version'] in (1,3):
            assert sample[k]==raw,'E3 switch does not match the original'
        else:
            if k=='film':
                if f['version']==2: compact=raw
                elif f['version']==5: assert raw==compact,'exposure paths differ'
            if f['n']==9 and k=='film':
                assert max(abs(x-y) for x,y in zip(raw,sample[k]))<=1
            d=totals[k]
            delta=[abs(x-y) for x,y in zip(raw,sample[k])]
            d['max']=max(d['max'],max(delta));d['sum']+=sum(delta);d['n']+=w*h*3
    assert len(frames)==i+1==71
    result=dict(hdr=hdr,size=[w,h],savedTaps=taps,tapsPerCross=4-taps/(w*h))
    for k,d in totals.items():
        result[k]=dict(peak=d['max'],mean=d['sum']/d['n'])
    print(result,flush=True)
    assert result['history']['peak']<=2 and result['history']['mean']<.01
    assert result['film']['peak']<=4 and result['film']['mean']<.25
    return result

def adaptation(hdr):
    # Route E3's frozen 1204-step test through the E4 factory, using the
    # original E3 EV tolerances. Keep all generated files in scratch space.
    source=(WORK/'engine3/check/exposure.mjs').read_text()
    if not hdr:
        source=source.replace('type:T.HalfFloatType','type:T.UnsignedByteType')
        source=source.replace('makeOptics(renderer,true','makeOptics(renderer,false')
    source=source.replace('../../lab4/check/qa-log.cjs',(WORK/'lab4/check/qa-log.cjs').as_uri())
    script=Path('test-ev.mjs').resolve()
    def replay(entry):
        script.write_text(source.replace('../core/optics.mjs',entry.as_uri()))
        capture(script,hdr,32,32)
        return exposure.read_adaptation(angle)
    optimized=replay(HERE/'index.mjs')
    baseline=replay(WORK/'engine3/core/optics.mjs')
    assert len(optimized)==1204 and optimized==baseline,'packed EV differs from E3'
    print('HDR' if hdr else 'LDR',len(optimized),'exposures match byte for byte',flush=True)
    # E3 analytical grid is defined for half float inputs. Testing an 8-bit
    # input against the unquantized values would include input rounding.
    return exposure.verify(optimized) if hdr else dict(byteMatches=len(optimized))

def run():
    if not __debug__: raise RuntimeError('Run without -O to enforce assertions')
    DEST.mkdir(parents=True,exist_ok=True)
    before=Path.cwd()
    with tempfile.TemporaryDirectory(prefix='probe-',dir=DEST) as temp:
        os.chdir(temp)
        try:
            probes=[compare(hdr,w,h) for hdr in (True,False) for w,h in ((320,180),(321,181))]
            tests=dict(hdr=adaptation(True),ldr=adaptation(False))
            (DEST/'results.json').write_text(json.dumps(dict(probes=probes,exposure=tests),indent=2)+'\n')
        finally:
            os.chdir(before)

if __name__=='__main__':run()
