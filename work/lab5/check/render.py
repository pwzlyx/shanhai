#!/usr/bin/env python3
"""Reproduce the lab's Three.js calls with local ANGLE, bypassing video codecs."""
import argparse, hashlib, json, os, subprocess, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SHARED = HERE.parents[1] / 'lab4/check'
sys.path.insert(0,str(SHARED))
BASE = HERE.parents[1] / 'desk-test/r5/frames'
VIEWS = ['face','full','eye','side','paw','front','stride','lift','horn']
VERSIONS = ['A','B']

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--mock',action='store_true',help='verify with a dummy scene and V10 finish.js')
    cli.add_argument('--clay',action='store_true',help='capture clay override only')
    cli.add_argument('--views',choices=VIEWS,nargs='+',default=VIEWS)
    cli.add_argument('--versions',choices=VERSIONS,nargs='+',default=VERSIONS)
    cli.add_argument('--light-angle',type=float,default=0,help='fill light azimuth offset in radians')
    cli.add_argument('--fast',action='store_true',help='lower postprocessing quality')
    cli.add_argument('--plain-shore',action='store_true', help='disable only the new ground material')
    cli.add_argument('--ldr',action='store_true',help='skip EXT_color_buffer_float')
    cli.add_argument('--label',default='',help='optional subdirectory name')
    for key,val in [('time',1.3),('yaw',0),('pitch',0),('zoom',1)]:
        cli.add_argument('--'+key,type=float,default=val)
    args=cli.parse_args()
    if not __debug__: cli.error('Python -O is not supported. Compilation is verified with assertions.')
    if not args.zoom>0: cli.error('zoom must be positive')
    for values in (args.views,args.versions):
        if len(set(values))!=len(values): cli.error('repeated view or version')
    if args.label and not args.label.replace('-','').replace('_','').isalnum():
        cli.error('use a short name without path separators')
    stage=SHARED/'mock.mjs' if args.mock else HERE.parent/'stage.mjs'
    if not stage.is_file(): cli.error('Missing stage.mjs (use --mock to test the recorder)')
    dest=(BASE/'mock' if args.mock else BASE)/args.label
    if args.plain_shore: dest=dest/'plain'
    if args.ldr: dest=dest/'ldr'
    if args.clay: dest=dest/'clay'
    dest.mkdir(parents=True,exist_ok=True)
    shots=[dict(version=v,view=t,width=1280,height=720,yaw=args.yaw,pitch=args.pitch,
                time=args.time,zoom=args.zoom,clay=args.clay,lightAngle=args.light_angle,fast=args.fast,plainShore=args.plain_shore)
           for t in args.views for v in args.versions]
    import angle
    print(f"Preparing {len(shots)} shots in {dest.relative_to(HERE.parents[2])}",flush=True)
    env=os.environ.copy()
    env.pop('COLLECT',None)
    env['HDR']='' if args.ldr else '1'
    cmd=['node',str(SHARED/'frames.mjs'),stage.as_uri()]
    with tempfile.TemporaryDirectory(prefix='.qa-',dir=dest) as tmp:
        os.chdir(tmp)
        try:
            Path('shots.json').write_text(json.dumps(shots,allow_nan=False))
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,check=True,env=dict(env,COLLECT='1'))
            angle.compile_programs()
            subprocess.run(cmd,check=True,env=env)
            stats=json.loads(Path('counters.json').read_bytes())
            if len(stats)!=len(shots): raise RuntimeError('Incomplete draw list')
            files=[]
            for index,raw in enumerate(angle.replay()):
                meta=stats[index]
                shot=meta['shot']
                name=shot['view']+'-'+shot['version']+'.png'
                if args.mock and not args.clay:
                    x,y=640,460
                    pos=4*(1280*y+x)
                    r,_,b=raw[pos:pos+3]
                    assert (r>b if shot['version']=='A' else b>r),(name,r,b)
                Path(name+'.rgba').write_bytes(raw)
                meta['png']=name
                files.append(name)
            if len(files)!=len(shots): raise RuntimeError('Incomplete replay')
            subprocess.run(['node',str(SHARED/'png.mjs'),str(len(args.versions)),*files],check=True)
            for record,name in zip(stats,files):
                record['sha256']=hashlib.sha256(Path(name).read_bytes()).hexdigest()
                print(name, record['calls'],'draw calls',record['triangles'],'tris',record['sha256'][:12])
            report=dict(stage=stage.name,device=angle.device,msaa=angle.samples.value,
                        hdr=not args.ldr,programs=len(angle.programs),frames=stats)
            Path('stats.json').write_text(json.dumps(report,indent=2)+'\n')
            for name in [*files,'sheet.png','stats.json']:
                Path(name).replace(dest/name)
        finally:
            os.chdir(HERE)
    print('Output:',dest)
if __name__=='__main__': main()
