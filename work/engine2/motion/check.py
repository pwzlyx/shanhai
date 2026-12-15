#!/usr/bin/env python3
"""Velocity regression, using the shared offline ANGLE context from lab4."""
from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile

sys.dont_write_bytecode=True
if not __debug__:
    raise SystemExit("Run without -O for numerical verification")
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'lab4/check'))
import angle

def check(hdr):
    env=dict(os.environ,HDR='1' if hdr else '')
    env.pop('COLLECT',None)
    cmd=['node',str(HERE/'check.mjs')]
    Path('gldata.json').write_text(json.dumps([[],angle.defs]))
    Path('shaders.json').write_text('[]')
    subprocess.run(cmd,env=dict(env,COLLECT='1'),check=True)
    angle.compile_programs()
    subprocess.run(cmd,env=env,check=True)
    samples=[]
    colored=[]
    for idx,raw in enumerate(angle.replay()):
        pos=(365*1280+645)*4
        if idx<30 and idx%2:
            samples.append(tuple(raw[pos:pos+3]))
        if idx>=31:
            # Count distinct source texels, not the 10x10 display replicas.
            # Exclude reddish disocclusion markers by requiring a spread of
            # more than .08 in one direction and a green/blue component.
            n=0
            for y in range(5,720,10):
                for x in range(5,1280,10):
                    p=4*(y*1280+x)
                    r,g,b=raw[p:p+3]
                    if max(r,g,b)-min(r,g,b)>21 and max(g,b)>55:
                        n+=1
            colored.append(n)
    print('HDR' if hdr else 'LDR', 'samples',samples,'actor vectors',colored)
    assert len(samples)==15
    # The surface at x=64.5 used to be at x=74.5 (a .72 gray marker).
    # A same-coordinate tap sees .54 instead. Moving 10 pixels along X
    # also changes eye Z from 2 to 4, so previous Z must be reconstructed.
    x=9/41
    weight=.5*(1.-.35*x*x*(3-2*x))
    matched=255*(.40+(.72-.40)*weight)
    for k in [0,1,2,3,4,10,12,13]:
        assert abs(samples[k][0]-matched)<3,(k,matched,samples[k])
    assert abs(samples[5][0]-255*(.40+.14*.46))<3
    for k in [6,8,9]:
        assert abs(samples[k][0]-102)<3
    assert max(samples[7])-min(samples[7])==0,'occluder leaked velocity'
    assert max(samples[11])-min(samples[11])>60
    pan=.46*(1.-.61*x*x*(3-2*x))
    assert abs(samples[14][0]-255*(.40+(.72-.40)*pan))<3
    assert len(colored)==2 and min(colored)>12
    print('Motion vectors, depth rejection, fallback, jitter, V10 pose and disposal passed')

if __name__=='__main__':
    old=Path.cwd()
    with tempfile.TemporaryDirectory(prefix='motion-') as directory:
        try:
            os.chdir(directory)
            check(True)
            check(False)
        finally:
            os.chdir(old)
