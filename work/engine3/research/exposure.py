"""Scalar check of steady exposure targets. No GPU or third party modules needed."""
from math import exp, floor

RATES = (30, 60, 75, 120)
DURATION = 4
MODES = ('float', 'R8', 'RG8')


def stored(ev, mode):
    """Encode, quantize and decode after every update, including initial state."""
    if mode == 'float':
        return ev
    x = min(1.0, max(0.0, ev * .5 + .5))
    if mode == 'R8':
        return floor(x * 255 + .5) * (2 / 255) - 1
    if mode != 'RG8':
        raise ValueError(mode)
    code = floor(x * 65535 + .5)
    hi, lo = divmod(code, 256)
    # Two normalized bytes, fetched from the 1x1 target without filtering.
    r, g = hi / 255, lo / 255
    return (r * 256 + g) * (2 / 257) - 1


def run(target, fps, mode):
    ev = stored(0.0, mode)
    dt = min(0.12, 1 / fps)
    for _ in range(fps * DURATION):
        k = 1 - exp(-dt * (2.05 if target > ev else 4.15))
        ev = stored(ev + k * (target - ev), mode)
    return ev


def check():
    # Round-trip every high/low combination, including byte carries.
    for code in range(65536):
        ev = code * (2 / 65535) - 1
        assert abs(stored(ev, 'RG8') - ev) < 1e-12
    print('4 秒后曝光值。单位 EV。目标由 0 阶跃，初始状态也经过量化。')
    print('  目标   Hz      浮点        R8       RG8    R8 停滞阈值    RG8 绝对误差')
    for target in (.4, -.4):
        speed = 2.05 if target > 0 else 4.15
        for fps in RATES:
            exact, old, packed = (run(target, fps, mode) for mode in MODES)
            reference = target * (1 - exp(-speed * DURATION))
            assert abs(exact - reference) < 1e-12
            error = abs(packed - exact)
            threshold = 1 / (255 * (1 - exp(-speed / fps)))
            assert error < .001 and error < abs(old - exact)
            print(f'{target:+6.1f} {fps:4} {exact:9.6f} {old:9.6f} {packed:9.6f} {threshold:12.6f} {error:15.6f}')


if __name__ == '__main__':
    check()
