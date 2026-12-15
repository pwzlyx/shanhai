"""Run python3 -B work/engine1/indirect/probe.py from the project.

Requires the existing lab4 ANGLE setup, Node.js, Three.js and @napi-rs/canvas.
Only a temporary command stream is written. All readbacks stay in memory.
"""
from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SHARED = HERE.parents[1] / "lab4/check"
SHOTS = ["base", "colour", "debug", "gap", "ortho", "low", "repeat"]
WIDTH = 1280
PIXELS = WIDTH * 720


def measure(frames):
    # Raw RGBA readbacks are bottom up. The first 89 rows of the contact
    # scene are an unoccluded, neutral floor, far from the red box and ball.
    base, colour, debug, gap, ortho, low, repeat = frames
    assert debug == repeat, "Static camera output changed after switching modes"
    assert gap == b"\xff" * (PIXELS * 4), "False shadow at a 10 m discontinuity"
    for frame in (debug, ortho, low):
        assert frame[0::4] == frame[1::4] == frame[2::4], "Debug output is not grey"
    assert debug[:89 * WIDTH * 4] == b"\xff" * (89 * WIDTH * 4), "Flat floor was darkened"
    extrema = [min(image[0::4]) for image in (debug, ortho, low)]
    assert all(40 < x < 228 for x in extrema), ("Missing or clipped contact", extrema)
    # Only count pixels known to start neutral. Each colour must be returned
    # near its corresponding object, with the same light and fixed camera.
    red = blue = max_red = max_blue = 0
    for p in range(PIXELS):
        i = p * 4
        if not (base[i] == base[i + 1] == base[i + 2] and base[i] > 80):
            continue
        diff = colour[i] - colour[i + 2]
        if p % WIDTH < WIDTH // 2 and diff > 0:
            red += 1
            max_red = max(max_red, diff)
        if p % WIDTH >= WIDTH // 2 and diff < 0:
            blue += 1
            max_blue = max(max_blue, -diff)
    assert min(red, blue) > 500, ("Expected colour return on both sides", red, blue)
    assert max(max_red, max_blue) < 16, "Excessive colour leak"
    return dict(minVisibility=extrema, gapFalsePositives=0, flatFalsePositives=0,
                redPixels=red, bluePixels=blue, peakRed=max_red, peakBlue=max_blue)


def test(angle, hdr):
    shots = [dict(view=key, version="B") for key in SHOTS]
    env = dict(os.environ, HDR="1" if hdr else "")
    env.pop("COLLECT", None)
    command = ["node", str(SHARED / "frames.mjs"), (HERE / "probe.mjs").as_uri()]
    work = HERE.parents[1] / "desk-test/e1/ao"
    previous = Path.cwd()
    with tempfile.TemporaryDirectory(prefix=".contact-", dir=work if work.is_dir() else None) as temp:
        try:
            os.chdir(temp)
            Path("shots.json").write_text(json.dumps(shots))
            Path("gldata.json").write_text(json.dumps([[], angle.defs]))
            Path("shaders.json").write_text("[]")
            subprocess.run(command, check=True, env=dict(env, COLLECT="1"))
            angle.compile_programs()
            subprocess.run(command, check=True, env=env)
            counters = json.loads(Path("counters.json").read_bytes())
            assert len(counters) == len(shots)
            assert counters[1]["calls"] == counters[0]["calls"] + 3
            result = measure(list(angle.replay()))
        finally:
            os.chdir(previous)
    print("HDR" if hdr else "LDR", json.dumps(result))


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Do not disable assertions")
    sys.path.insert(0, str(SHARED))
    import angle
    for mode in (True, False):
        test(angle, mode)
    print("INDIRECT_PROBE_OK 14 frames")
