"""Run python3 -B work/engine2/check/sdk.py [--entry path/to/distribution.mjs].

Uses the existing lab4 ANGLE toolchain for raw framebuffer readback. Node.js
imports Three r180 without V10 or game content. A --entry distribution is
copied to an isolated scratch dir containing just the module and the Three
peer dependency. Add --compare for a frame-by-frame source comparison.
"""
import argparse
import hashlib
import json
import os
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SOURCE = (HERE.parent / 'core/index.mjs').resolve()
SHARED = HERE.parents[1] / 'lab4/check'
sys.path.insert(0, str(SHARED))


def replay(entry, hdr, cold):
    import angle
    previous = Path.cwd()
    with tempfile.TemporaryDirectory(prefix='sdk-') as tmp:
        try:
            os.chdir(tmp)
            Path('shaders.json').write_text('[]')
            Path('gldata.json').write_text(json.dumps([[], angle.defs]))
            env = dict(os.environ, HDR='1' if hdr else '', SDK_COLD=str(int(cold)),
                       SDK_ENTRY=entry.as_uri(), SDK_SCRATCH='1')
            env.pop('COLLECT', None)
            cmd = ['node', str(HERE / 'sdk.mjs'), '--record']
            subprocess.run(cmd, check=True, env=dict(env, COLLECT='1'))
            angle.compile_programs()
            subprocess.run(cmd, check=True, env=env)
            summary = json.loads(Path('sdk.json').read_text())
            w, h = summary['width'], summary['height']
            digests = []
            for pix in angle.replay():
                # The shared readback is 1280x720. Only test our 480x270 viewport.
                rgba = b''.join(pix[4*1280*y:4*(1280*y+w)] for y in range(h))
                assert max(rgba[0::4])-min(rgba[0::4]) > 12, 'Empty viewport'
                digests.append(hashlib.sha256(rgba).digest())
            assert len(digests) == summary['frames']
            print('HDR' if hdr else 'LDR', 'B first' if cold else 'Three first',
                  [d.hex()[:12] for d in digests], flush=True)
            return digests
        finally:
            os.chdir(previous)


def check(entry, hdr):
    host, *warm = replay(entry, hdr, False)
    cold = replay(entry, hdr, True)
    assert warm == cold, 'Image depends on whether a native draw warmed the Three shader cache'
    b1, a1, b2, still, restarted, moved, a2 = warm
    assert host == a1 == a2, 'A diverged from stock Three.js'
    assert b1 == b2 == restarted, 'B changed after switching or reset'
    assert b1 != a1, 'Missing B pass'
    assert still != moved, 'No response to motion on the same second history sample'
    return [host, *warm, *cold]


def verify(entry, compare):
    for mode in (True, False):
        actual = check(entry, mode)
        if compare:
            assert actual == check(SOURCE, mode), 'ESM and source differ'
    print('SDK_OK 30 frames. HDR/LDR and both shader cache orders passed.')
    if compare:
        print('SDK_PARITY_OK Every RGBA digest matched the source.')


def check_distribution(entry, compare):
    # Resolve the exact peer used by the host and expose only that package.
    js = "import {fileURLToPath} from 'node:url';console.log(fileURLToPath(import.meta.resolve('three')))"
    module = subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=HERE, text=True)
    package = Path(module.strip()).parents[1]
    assert json.loads((package / 'package.json').read_text())['name'] == 'three'
    with tempfile.TemporaryDirectory(prefix='sdk-distribution-') as temp:
        destination = Path(temp) / 'renderer.mjs'
        shutil.copyfile(entry, destination)
        deps = Path(temp) / 'node_modules'
        deps.mkdir()
        (deps / 'three').symlink_to(package, target_is_directory=True)
        print('Isolated ESM SHA256', hashlib.sha256(destination.read_bytes()).hexdigest(), flush=True)
        verify(destination, compare)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=SOURCE, help='Source entry for the comparison')
    parser.add_argument('--entry', type=Path, default=SOURCE, help='Single ESM distribution to isolate')
    parser.add_argument('--compare', action='store_true', help='Compare every ESM frame to source')
    args = parser.parse_args()
    if not __debug__:
        parser.error('Do not disable assertions')
    SOURCE = args.source.resolve(strict=True)
    entry = args.entry.resolve(strict=True)
    if not entry.is_file():
        parser.error('Select a local ESM file')
    print('Testing', entry, flush=True)
    if entry == SOURCE:
        if args.compare:
            parser.error('--compare requires a distribution via --entry')
        verify(entry, False)
    else:
        check_distribution(entry, args.compare)
