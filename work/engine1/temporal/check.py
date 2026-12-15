#!/usr/bin/env python3
"""Run from any directory with Python 3, Node and the lab4 ANGLE setup."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
if not __debug__:
    raise SystemExit("Use Python without -O for shader validation.")
sys.path.insert(0, str(HERE.parents[1] / "lab4/check"))
import angle


def check(hdr):
    mode = "HDR" if hdr else "LDR"
    env = dict(os.environ, HDR="1" if hdr else "")
    env.pop("COLLECT", None)
    recorder = ["node", str(HERE / "check.mjs")]
    # The shared recorder expects its files in the current working directory.
    Path("gldata.json").write_text(json.dumps([[], angle.defs]))
    Path("shaders.json").write_text("[]")
    subprocess.run(recorder, env=dict(env, COLLECT="1"), check=True)
    angle.compile_programs()
    subprocess.run(recorder, env=env, check=True)

    # The green output encodes scaled history depth. Red is linear radiance.
    # On a moving frame the maximum history weight is 0.46. Reprojection
    # shifts the old tap by 10 pixels from 0.55 to 0.72, with motion damping.
    x = (10 - 1) / (42 - 1)
    weight = .5 * (1 - .61 * x*x*(3 - 2*x))
    expected = [
        ("first", .60), ("average", .50), ("disocclusion", .40),
        ("reset", .65), ("moving", .42*.54 + .65*.46),
        ("cut", .62), ("marker", .55), ("pan", .45 + (.72-.45)*weight),
        ("reset after pan", .50), ("flat clamp", .26)
    ]
    hits = 0
    for index, covered in enumerate([0, 1, 0, 1, 0, 0, 1, 0]):
        hits += covered
        expected.append(("coverage " + str(index), hits/(index+1)))

    pos = (300*1280 + 685)*4
    actual = []
    for raw in angle.replay():
        r, g, b = raw[pos:pos+3]
        if not actual:
            assert abs(g - (128 if hdr else 10)) <= 2, (mode, "depth", g)
            assert abs(b - (153 if hdr else 76)) <= 2, (mode, "radiance", b)
        actual.append(r)
    assert len(actual) == len(expected)
    for (case, value), result in zip(expected, actual):
        assert abs(result - 255*value) <= 3, (mode, case, result, 255*value)
    print(mode, len(expected), "frames passed, red samples", actual)


if __name__ == "__main__":
    current = Path.cwd()
    with tempfile.TemporaryDirectory(prefix="temporal-") as directory:
        try:
            os.chdir(directory)
            check(True)
            check(False)
        finally:
            os.chdir(current)
