// Panthera pardus. Independent calibrations. Read quadruped.md before fitting.
// Martins (2010), Table 3.4, 14 unprefixed records. Per-individual ratios,
// then type-7 quantiles. These are descriptive statistics, not tolerances.
const quartiles = (q1, median, q3) => Object.freeze({q1, median, q3})
export const leopard = Object.freeze({
  n: 14,
  chestPerHeadBody: quartiles(.495762712, .516666667, .529852941),
  neckPerHeadBody: quartiles(.298728814, .315591398, .325000000),
  headGirthPerHeadBody: quartiles(.362784630, .371915888, .382258065),
  headArcPerHeadBody: quartiles(.216666667, .219523810, .224824766),
  tailPerHeadBody: quartiles(.636214953, .669871795, .686134454),
  neckPerChest: quartiles(.608056266, .611678005, .616806723),
  headGirthPerChest: quartiles(.698584906, .730983773, .767116524),
  // A straight length minus a curved length. Never use as shoulder–hip span.
  chestPerTorsoProxy: quartiles(.625809436, .664794007, .680510093)
})

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError(label + ' must be positive metres')
}

// Straight nose–tail length minus sacrum–tail length, neck extended.
export function leopardTargets(headBodyM) {
  positive(headBodyM, 'headBodyM')
  const at = ratio => ratio.median * headBodyM
  return {
    chestM: at(leopard.chestPerHeadBody),
    neckM: at(leopard.neckPerHeadBody),
    headGirthM: at(leopard.headGirthPerHeadBody),
    headArcM: at(leopard.headArcPerHeadBody),
    tailM: at(leopard.tailPerHeadBody)
  }
}

// Day & Jayne (2007), Tables 1 and 3. n=1. Sagittal shoulder–hip distance,
// not spine length. Joint-to-joint projections estimated from walking video.
export function leopardLimbTargets(spanM) {
  positive(spanM, 'spanM')
  const fore = spanM * (57 / 74), hind = spanM * (76 / 74)
  return {
    humerusM: .344 * fore, forearmM: .376 * fore,
    metacarpusM: .160 * fore, foreDigitsM: .120 * fore,
    femurM: .315 * hind, tibiaM: .377 * hind,
    metatarsusM: .194 * hind, hindDigitsM: .114 * hind
  }
}

// Numerical ellipse perimeter. depthM is the FULL dorsoventral dimension,
// whereas halfWidthM is a single lateral radius, matching profile.sections.
export function ellipseGirth(halfWidthM, depthM) {
  positive(halfWidthM, 'halfWidthM')
  positive(depthM, 'depthM')
  const b = depthM / 2
  let sum = 0
  for (let i = 0; i < 128; i++) {
    const t = (i + .5) * Math.PI / 256
    sum += Math.hypot(halfWidthM * Math.sin(t), b * Math.cos(t))
  }
  return sum * (Math.PI / 64)
}

// Only an initial section estimate. An independently observed depth is required.
export function ellipticHalfWidth(girthM, depthM) {
  positive(girthM, 'girthM')
  positive(depthM, 'depthM')
  if (girthM <= 2 * depthM) throw new RangeError('Girth cannot enclose that depth')
  let lo = 0, hi = girthM / 4
  // Sub-resolution slivers are not meaningful torso sections.
  if (ellipseGirth(hi * 1e-8, depthM) >= girthM)
    throw new RangeError('Degenerate section at this integration resolution')
  for (let i = 0; i < 44; i++) {
    const w = (lo + hi) / 2
    if (ellipseGirth(w, depthM) < girthM) lo = w
    else hi = w
  }
  return (lo + hi) / 2
}
