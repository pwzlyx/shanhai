#!/usr/bin/env python3
"""Render 05 / face LOD / 05 without touching published captures."""
from pathlib import Path
import sys,subprocess
sys.dont_write_bytecode=True
import render

HERE=Path(__file__).resolve().parent
OUTPUT=render.WORK/'desk-test/e5-detail-qa'

def takes(mode):
    assert mode=='e5-detail-qa'
    for view in ['portrait','path','valley']:
        for label in ['off','on','return']:
            shot=render.take(view,label,samples=4)
            shot['shot']['switches']={'detail':label=='on'}
            yield shot

if __name__=='__main__':
    if not __debug__: raise RuntimeError('Enable Python assertions')
    if sys.argv[1:] not in ([],['--verify-only']): raise SystemExit('usage: detail.py [--verify-only]')
    if len(sys.argv)==1:
        # Reuse only the physical ANGLE recorder in this private Python process.
        render.DEST=OUTPUT.parent
        render.suite=lambda mode:list(takes(mode))
        render.replay(OUTPUT.name,HERE.parent/'stage.mjs')
    subprocess.run(['node',str(HERE/'detail.mjs'),*sys.argv[1:]],check=True)
