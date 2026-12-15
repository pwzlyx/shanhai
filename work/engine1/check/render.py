#!/usr/bin/env python3
"""Reproduce the lab's Three.js calls with local ANGLE, bypassing video codecs."""
import argparse, hashlib, json, os, subprocess, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SHARED = HERE.parents[1] / 'lab4/check'
sys.path.insert(0,str(SHARED))
BASE = HERE.parents[1] / 'desk-test/e1/frames'
VIEWS = ['valley','bank','water','path','figure']
VERSIONS = ['A','B']

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--swap',action='store_true',help='regression for shader caches when B is the first program')
    cli.add_argument('--walk',action='store_true',help='moving third-person samples with and without history')
    cli.add_argument('--current',action='store_true',help=argparse.SUPPRESS)
    cli.add_argument('--original',action='store_true',help='V10 with no plugin at all')
    cli.add_argument('--mock',action='store_true',help='verify with a dummy scene and V10 finish.js')
    cli.add_argument('--debug',choices=['ao','sun',''],default='')
    cli.add_argument('--off',choices=['sun','gi','ibl','air','taa','ao'],nargs='*',default=[])
    cli.add_argument('--samples',type=int,choices=range(1,9),default=1)
    cli.add_argument('--views',choices=VIEWS,nargs='+',default=VIEWS)
    cli.add_argument('--versions',choices=VERSIONS,nargs='+',default=VERSIONS)
    cli.add_argument('--fast',action='store_true',help='lower postprocessing quality')
    cli.add_argument('--ldr',action='store_true',help='skip EXT_color_buffer_float')
    cli.add_argument('--label',default='',help='optional subdirectory name')
    args=cli.parse_args()
    if args.current and not args.walk: cli.error('--current needs --walk')
    if not __debug__: cli.error('Python -O is not supported. Compilation is verified with assertions.')
    for values in (args.views,args.versions):
        if len(set(values))!=len(values): cli.error('repeated view or version')
    if args.label and not args.label.replace('-','').replace('_','').isalnum():
        cli.error('use a short name without path separators')
    stage=SHARED/'mock.mjs' if args.mock else HERE.parent/'stage.mjs'
    if not stage.is_file(): cli.error('Missing stage.mjs (use --mock to test the recorder)')
    dest=(BASE/'mock' if args.mock else BASE)/args.label
    if args.ldr: dest=dest/'ldr'
    dest.mkdir(parents=True,exist_ok=True)
    shots=[dict(version=v,view=t,width=1280,height=720,fast=args.fast,yaw=0,pitch=0,zoom=1,time=1.23,
                samples=args.samples,debug=args.debug,switches={k:False for k in args.off})
           for t in args.views for v in args.versions]
    if args.swap:
        if args.walk or args.mock or args.original or not args.label:
            cli.error('Use --swap with an independent --label')
        shots=[dict(version=v,view='bank',width=1280,height=720,samples=1,fresh=i==0)
               for i,v in enumerate('BABAB')]
    if args.walk:
        if args.mock or args.original or args.debug or args.off or args.fast or args.ldr or not args.label:
            cli.error('Use --walk with an independent --label and default pipeline')
        # Fresh processes avoid reusing a moving water field between take 1 and take 2.
        if not args.current:
            subprocess.run([sys.executable,'-B',str(Path(__file__).resolve()),*sys.argv[1:],'--current'],check=True)
        shots=[dict(view='path',version='B',step=i,history=not args.current,width=1280,height=720)
               for i in range(8)]
        dest=dest/('current' if args.current else 'temporal')
        dest.mkdir(exist_ok=True)
    import angle
    print(f"Preparing {len(shots)} shots in {dest.relative_to(HERE.parents[2])}",flush=True)
    env=os.environ.copy()
    env.pop('COLLECT',None)
    env['UNMODIFIED']='1' if args.original else ''
    env['HDR']='' if args.ldr else '1'
    cmd=['node',str((SHARED if args.mock else HERE)/'frames.mjs'),stage.as_uri()]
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
                if args.swap: name=f'bank-{index}-{shot["version"]}.png'
                if args.walk:
                    name=('temporal' if shot['history'] else 'current')+'-'+str(shot['step'])+'.png'
                    assert meta['history']==(1 if args.current else index+1)
                    assert meta['capture']['p']=='run'
                if args.mock:
                    x,y=640,460
                    pos=4*(1280*y+x)
                    r,_,b=raw[pos:pos+3]
                    assert (r>b if shot['version']=='A' else b>r),(name,r,b)
                Path(name+'.rgba').write_bytes(raw)
                meta['png']=name
                files.append(name)
            if len(files)!=len(shots): raise RuntimeError('Incomplete replay')
            subprocess.run(['node',str(SHARED/'png.mjs'),str(4 if args.walk else len(args.versions)),*files],check=True)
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
    if args.swap:
        assert all(f['capture']==stats[0]['capture'] for f in stats)
        assert stats[0]['sha256']!=stats[1]['sha256']
        assert all(f['sha256']==stats[i%2]['sha256'] for i,f in enumerate(stats)), 'Changed after switching programs'
        print('B/A/B/A/B identical within each pipeline')
    if args.walk and not args.current:
        control=json.loads((dest.parent/'current'/'stats.json').read_bytes())['frames']
        assert len(control)==len(stats)==8
        for i,(a,b) in enumerate(zip(control,stats)):
            assert a['capture']==b['capture'] and a['pos']==b['pos']
            assert (a['sha256']==b['sha256'])==(i==0)
        print('Movement matched in 8 pairs. The first pair is identical, followed by 7 history responses.')
    print('Output:',dest)
if __name__=='__main__': main()
