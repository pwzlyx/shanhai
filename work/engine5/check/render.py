#!/usr/bin/env python3
"""Local ANGLE verification. Run gallery and controls in independent GL contexts."""
import argparse,hashlib,json,os,subprocess,sys,tempfile
from pathlib import Path

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
WORK=HERE.parents[1]
SHARED=WORK/'lab4/check'
DEST=WORK/'desk-test/e5-qa'
sys.path.insert(0,str(SHARED))
VIEWS=['gate','valley','bank','path','portrait','grove']
PROBES={'grove':['terrain','botany'],'portrait':['skin','hair'],'path':['economy']}

def take(view,label,version='B',samples=8,off=None):
    switches={off:False} if off else {}
    shot=dict(version=version,view=view,width=1280,height=720,fast=False,yaw=0,pitch=0,
              zoom=1,time=1.23,samples=samples,debug='',switches=switches)
    return dict(shot=shot,name=view+'-'+label)

def suite(mode):
    if mode=='reference':
        return [take(view,'04') for view in VIEWS]
    if mode=='gallery':
        return [take(view,v,v) for view in VIEWS for v in 'AB']
    if mode=='smoke':
        return [take(view,v,v,2) for view in ('gate','bank') for v in 'AB']
    shots=[]
    for view,flags in PROBES.items():
        shots.extend([take(view,'before','A',2),take(view,'full','B',2)])
        shots.extend(take(view,k,'B',2,k) for k in flags)
        shots.append(take(view,'return','A',2))
    return shots

def replay(mode,stage):
    import angle
    dest=DEST/mode
    dest.mkdir(parents=True,exist_ok=True)
    shots=suite(mode)
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    cmd=['node',str(HERE/'capture.mjs'),stage.as_uri()]
    print('Recording',stage.parent.name,mode,len(shots),'frames',flush=True)
    with tempfile.TemporaryDirectory(prefix='.qa-',dir=dest) as tmp:
        os.chdir(tmp)
        try:
            Path('shots.json').write_text(json.dumps(shots,allow_nan=False))
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,env=dict(env,COLLECT='1'),check=True)
            angle.compile_programs()
            subprocess.run(cmd,env=env,check=True)
            frames=json.loads(Path('counters.json').read_bytes())
            assert len(frames)==len(shots)
            files=[]
            for i,raw in enumerate(angle.replay()):
                f=frames[i]
                name=f['png']
                assert name==shots[i]['name']+'.png' and len(raw)==1280*720*4
                Path(name+'.rgba').write_bytes(raw)
                files.append(name)
                print(name,f['calls'],'calls',f['triangles'],'triangles',flush=True)
            assert len(files)==len(frames)
            subprocess.run(['node',str(SHARED/'png.mjs'),'2' if mode!='controls' else '4',*files],check=True)
            for f in frames:
                f['sha256']=hashlib.sha256(Path(f['png']).read_bytes()).hexdigest()
            stats=dict(stage=stage.name,device=angle.device,msaa=angle.samples.value,
                       hdr=True,programs=len(angle.programs),frames=frames)
            Path('stats.json').write_text(json.dumps(stats,indent=2)+'\n')
            for name in [*files,'sheet.png','stats.json']:
                Path(name).replace(dest/name)
        finally:
            os.chdir(HERE)

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('mode',nargs='?',default='all',choices=['reference','gallery','controls','smoke','all'])
    cli.add_argument('--stage',type=Path,default=HERE.parent/'stage.mjs',help='alternate entry for smoke only')
    cli.add_argument('--verify-only',action='store_true',help='reinspect the last raw PNGs without a new render')
    args=cli.parse_args()
    if not __debug__: cli.error('Use Python without -O')
    if args.mode=='all':
        for mode in ['reference','gallery','controls']:
            subprocess.run([sys.executable,'-B',str(Path(__file__).resolve()),mode]+
                           (['--verify-only'] if args.verify_only else []),check=True)
        return
    stage=args.stage.resolve()
    if args.mode!='smoke' and stage!=HERE.parent/'stage.mjs':
        cli.error('Only smoke allows alternative stages')
    if not args.verify_only:
        if not stage.is_file(): cli.error('Missing stage '+str(stage))
        replay(args.mode,HERE/'reference.mjs' if args.mode=='reference' else stage)
    subprocess.run(['node',str(HERE/'verify.mjs'),args.mode]+
                   (['--verify-only'] if args.verify_only else []),check=True)

if __name__=='__main__': main()
