// Exact SI constants and General Relativity solvers (Schwarzschild & Kerr)

export const CONST = {
  G: 6.67430e-11,          // m^3 kg^-1 s^-2
  c: 299792458,            // m s^-1
  hbar: 1.054571817e-34,   // J s
  kB: 1.380649e-23,        // J K^-1
  sigma: 5.670374419e-8,   // W m^-2 K^-4
  M_SUN: 1.98847e30,       // kg
  R_SUN: 6.957e8,          // m
  R_EARTH: 6.371e6,        // m
  R_NEUTRON: 1.2e4,        // m (typical 12 km neutron star)
  R_JUPITER: 6.9911e7,     // m
  R_MERCURY_ORBIT: 5.791e10, // m
  AU: 1.495978707e11,      // m
  YEAR: 31557600,          // s (Julian year)
  LY: 9.4607304725808e15,  // m
  B_CRIT_FACTOR: (3 * Math.sqrt(3)) / 2, // 2.59807621135...
};

// Catalog of famous real & theoretical black holes
export const BH_CATALOG = [
  { id: 'primordial', label: 'Primordial · 10⁻¹⁸ M☉', logM: -18, desc: 'Asteroid-mass Hawking radiator (~2×10¹² kg)' },
  { id: 'stellar', label: 'Stellar · 10 M☉', logM: 1, desc: 'Typical collapsed massive star' },
  { id: 'cygx1', label: 'Cygnus X-1 · 21 M☉', logM: Math.log10(21.2), desc: 'First widely accepted black hole candidate' },
  { id: 'gw150914', label: 'GW150914 · 62 M☉', logM: Math.log10(62), desc: 'Merger remnant from first LIGO detection' },
  { id: 'imbh', label: 'Intermediate · 10⁴ M☉', logM: 4, desc: 'Mid-mass black hole candidate' },
  { id: 'sgra', label: 'Sgr A* · 4.15×10⁶ M☉', logM: Math.log10(4.154e6), desc: 'Supermassive black hole at Milky Way center' },
  { id: 'm87', label: 'M87* · 6.5×10⁹ M☉', logM: Math.log10(6.5e9), desc: 'First black hole ever imaged by EHT (2019)' },
  { id: 'ton618', label: 'TON 618 · 6.6×10¹⁰ M☉', logM: Math.log10(6.6e10), desc: 'One of the largest known ultramassive holes' },
];

// Logarithmic slider [0, 1] <-> Solar masses [1 Msun, 10^11 Msun] (default range for UI)
export const SLIDER_LOG_MIN = 0;
export const SLIDER_LOG_MAX = 11;

export function sliderToLogM(t) {
  return SLIDER_LOG_MIN + t * (SLIDER_LOG_MAX - SLIDER_LOG_MIN);
}

export function logMToSlider(logM) {
  return Math.max(0, Math.min(1, (logM - SLIDER_LOG_MIN) / (SLIDER_LOG_MAX - SLIDER_LOG_MIN)));
}

export function solarMassFromLogM(logM) {
  return Math.pow(10, logM);
}

// Format scientific numbers cleanly with Unicode superscripts
const SUP_MAP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '' };
export function toSup(n) {
  return String(n).split('').map((ch) => SUP_MAP[ch] ?? ch).join('');
}

export function fmtSci(val, sig = 3) {
  if (!Number.isFinite(val)) return '∞';
  if (val === 0) return '0';
  const abs = Math.abs(val);
  if (abs >= 0.01 && abs < 1e4) {
    return val.toPrecision(sig).replace(/\.?0+$/, '');
  }
  const exp = Math.floor(Math.log10(abs));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(Math.max(0, sig - 1))}×10${toSup(exp)}`;
}

export function fmtMassSolar(logM) {
  const m = Math.pow(10, logM);
  if (m >= 1 && m < 1000) return `${m.toPrecision(m < 10 ? 2 : 3).replace(/\.?0+$/, '')} M☉`;
  if (m >= 1000 && m < 1e5) return `${Math.round(m).toLocaleString('en-US')} M☉`;
  return `${fmtSci(m, 3)} M☉`;
}

export function fmtLength(meters) {
  if (!Number.isFinite(meters)) return '∞';
  const abs = Math.abs(meters);
  if (abs === 0) return '0 m';
  if (abs < 1e-12) return `${fmtSci(meters * 1e15, 3)} fm`;
  if (abs < 1e-9) return `${fmtSci(meters * 1e12, 3)} pm`;
  if (abs < 1e-6) return `${fmtSci(meters * 1e9, 3)} nm`;
  if (abs < 1e-3) return `${fmtSci(meters * 1e6, 3)} µm`;
  if (abs < 1) return `${fmtSci(meters * 1e3, 3)} mm`;
  if (abs < 1e3) return `${fmtSci(meters, 3)} m`;
  if (abs < 1e7) return `${fmtSci(meters / 1e3, 4)} km`;
  if (abs < CONST.AU * 0.2) return `${fmtSci(meters / 1e3, 3)} km`;
  if (abs < CONST.LY * 0.05) return `${fmtSci(meters / CONST.AU, 3)} AU`;
  return `${fmtSci(meters / CONST.LY, 3)} ly`;
}

export function fmtTime(seconds) {
  if (!Number.isFinite(seconds) || seconds > 1e120) return '> 10¹¹² yr';
  const abs = Math.abs(seconds);
  if (abs === 0) return '0 s';
  if (abs < 1e-9) return `${fmtSci(seconds * 1e12, 3)} ps`;
  if (abs < 1e-6) return `${fmtSci(seconds * 1e9, 3)} ns`;
  if (abs < 1e-3) return `${fmtSci(seconds * 1e6, 3)} µs`;
  if (abs < 1) return `${fmtSci(seconds * 1e3, 3)} ms`;
  if (abs < 60) return `${fmtSci(seconds, 3)} s`;
  if (abs < 3600) return `${(seconds / 60).toFixed(2)} min`;
  if (abs < 86400) return `${(seconds / 3600).toFixed(2)} hr`;
  if (abs < CONST.YEAR) return `${(seconds / 86400).toFixed(2)} days`;
  return `${fmtSci(seconds / CONST.YEAR, 3)} yr`;
}

export function fmtTemp(kelvin) {
  if (kelvin >= 1e9) return `${fmtSci(kelvin, 3)} K`;
  if (kelvin >= 1e-3 && kelvin < 1e5) return `${kelvin.toPrecision(3)} K`;
  return `${fmtSci(kelvin, 3)} K`;
}

// Compute full Schwarzschild + Kerr + Hawking + Tidal physical properties
// spin = dimensionless a* in [0, 0.998]
export function computeBlackHoleProps(logM, spin = 0) {
  const M_solar = Math.pow(10, logM);
  const M_kg = M_solar * CONST.M_SUN;
  const r_g = (CONST.G * M_kg) / (CONST.c * CONST.c); // GM/c^2
  const r_s = 2 * r_g;                                  // Schwarzschild radius 2GM/c^2
  const a = Math.max(0, Math.min(0.998, spin));

  // Kerr horizons in units of r_s
  const sqrtTerm = Math.sqrt(Math.max(0, 1 - a * a));
  const rPlusOverRs = 0.5 * (1 + sqrtTerm);             // 1.0 when a=0, ~0.53 when a=0.998
  const rMinusOverRs = 0.5 * (1 - sqrtTerm);            // 0.0 when a=0, ~0.47 when a=0.998
  const rErgoEqOverRs = 1.0;                            // Equatorial ergosphere always = r_s (2GM/c^2)
  const rErgoPoleOverRs = rPlusOverRs;

  // Kerr equatorial photon orbits (Bardeen-Press-Teukolsky) in units of r_s
  const rPhProOverRs = (2 * (1 + Math.cos((2 / 3) * Math.acos(-a)))) * 0.5;
  const rPhRetroOverRs = (2 * (1 + Math.cos((2 / 3) * Math.acos(a)))) * 0.5;

  // Kerr equatorial ISCO in units of r_s
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  const rIscoProOverRs = (3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2))) * 0.5;
  const rIscoRetroOverRs = (3 + z2 + Math.sqrt((3 - z1) * (3 + z1 + 2 * z2))) * 0.5;

  // Frame-dragging angular velocity of horizon (Omega_H) in rad/s
  const omegaH = (a * CONST.c) / (2 * rPlusOverRs * r_s);

  // Critical impact parameter (Schwarzschild shadow radius)
  const bCritOverRs = CONST.B_CRIT_FACTOR;
  const bCrit = bCritOverRs * r_s;

  // Light-crossing time of r_s
  const tLight = r_s / CONST.c;

  // Schwarzschild density (effective M / (4/3 pi r_s^3))
  const effDensity = M_kg / ((4 / 3) * Math.PI * Math.pow(r_s, 3));

  // Hawking radiation (Schwarzschild approximation, adjusted for Kerr surface gravity)
  const kappaFactor = (2 * sqrtTerm) / (1 + sqrtTerm); // -> 1 at a=0, -> 0 at extremal a=1
  const T_H = ((CONST.hbar * Math.pow(CONST.c, 3)) / (8 * Math.PI * CONST.G * M_kg * CONST.kB)) * kappaFactor;
  const horizonArea = 4 * Math.PI * r_s * r_s * (2 * rPlusOverRs); // 8 pi r_g r_+
  const entropyJK = (CONST.kB * Math.pow(CONST.c, 3) * horizonArea) / (4 * CONST.G * CONST.hbar);
  const entropyBits = entropyJK / (CONST.kB * Math.LN2);
  const hawkingPower = (CONST.hbar * Math.pow(CONST.c, 6)) / (15360 * Math.PI * CONST.G * CONST.G * M_kg * M_kg);
  const evapTime = (5120 * Math.PI * CONST.G * CONST.G * Math.pow(M_kg, 3)) / (CONST.hbar * Math.pow(CONST.c, 4));
  const peakLambda = T_H > 0 ? 2.897771955e-3 / T_H : Infinity; // Wien's displacement law

  // Surface gravity & tidal acceleration across a 1.8m human at the event horizon
  const humanLen = 1.8;
  const rHor = rPlusOverRs * r_s;
  const tidalAtHorizon = (2 * CONST.G * M_kg * humanLen) / Math.pow(rHor, 3); // m/s^2
  const tidalGAtHorizon = tidalAtHorizon / 9.80665;
  // Radius where tidal stretch reaches 10g (lethal limit)
  const rShred = Math.cbrt((2 * CONST.G * M_kg * humanLen) / (10 * 9.80665));
  const rShredOverRs = rShred / r_s;

  // Rotational energy extractable via Penrose process (up to ~29% of Mc^2 for extremal Kerr!)
  const irreducibleMassRatio = Math.sqrt(0.5 * (1 + sqrtTerm));
  const maxExtractableFrac = 1 - irreducibleMassRatio;

  return {
    logM,
    M_solar,
    M_kg,
    r_g,
    r_s,
    a,
    rPlusOverRs,
    rMinusOverRs,
    rErgoEqOverRs,
    rErgoPoleOverRs,
    rPhProOverRs,
    rPhRetroOverRs,
    rIscoProOverRs,
    rIscoRetroOverRs,
    omegaH,
    bCritOverRs,
    bCrit,
    tLight,
    effDensity,
    T_H,
    horizonArea,
    entropyBits,
    hawkingPower,
    evapTime,
    peakLambda,
    tidalAtHorizon,
    tidalGAtHorizon,
    rShred,
    rShredOverRs,
    maxExtractableFrac,
  };
}

// Gravitational time dilation (units: r in multiples of r_s)
export function timeDilation(rOverRs) {
  if (rOverRs <= 1.0) return 0;
  return Math.sqrt(1 - 1 / rOverRs);
}

export function orbitalTimeDilation(rOverRs) {
  if (rOverRs <= 1.5) return 0;
  return Math.sqrt(1 - 1.5 / rOverRs);
}

export function gravitationalRedshift(rOverRs) {
  if (rOverRs <= 1.0001) return Infinity;
  return 1 / Math.sqrt(1 - 1 / rOverRs) - 1;
}

// Flamm's paraboloid embedding height z(r) in units of r_s
export function flammZ(rOverRs) {
  if (rOverRs <= 1) return 0;
  return 2 * Math.sqrt(rOverRs - 1);
}

// Proper radial distance between r1 and r2 (in units of r_s)
export function properRadialDist(r1, r2) {
  const F = (r) => {
    const s = Math.sqrt(Math.max(0, r * (r - 1)));
    return s + Math.log(Math.sqrt(r) + Math.sqrt(Math.max(0, r - 1)));
  };
  return F(Math.max(1, r2)) - F(Math.max(1, r1));
}

// Tidal acceleration in g across 1.8m body at radius r/r_s
export function tidalForceG(M_kg, r_s, rOverRs, bodyLen = 1.8) {
  const r = Math.max(0.1, rOverRs) * r_s;
  return ((2 * CONST.G * M_kg * bodyLen) / (r * r * r)) / 9.80665;
}

// Exact RK4 Schwarzschild null geodesic (light ray) in units where r_s = 1
// Integrates from impact parameter b coming from +x toward -x at y = b
export function traceNullGeodesic(bOverRs, rStart = 18, maxSteps = 1600, dPhi = 0.016) {
  const b = Math.max(0.05, Math.abs(bOverRs));
  const ySign = bOverRs >= 0 ? 1 : -1;
  // Track last two points to compute true tangent deflection
  const sinPhi0 = Math.min(0.999, b / rStart);
  let phi = Math.asin(sinPhi0);
  const r0 = rStart;
  let u = 1 / r0;
  // Exact initial du/dphi for straight ray approaching from +x with impact parameter b
  let v = Math.sqrt(Math.max(0, 1 / (b * b) - u * u * (1 - u)));

  // ODE: du/dphi = v, dv/dphi = -u + 1.5 * u^2 (since r_s = 1)
  const f = (uu, vv) => [vv, -uu + 1.5 * uu * uu];
  const points = [];
  let captured = false;
  let minR = r0;
  let totalPhi = phi;

  for (let i = 0; i < maxSteps; i++) {
    const r = 1 / Math.max(1e-6, u);
    if (r < minR) minR = r;
    const x = r * Math.cos(phi);
    const y = ySign * r * Math.sin(phi);
    points.push({ x, y, r, phi });

    if (r <= 1.005) {
      captured = true;
      break;
    }
    if (i > 15 && r > 60 && v < 0) {
      break;
    }
    if (phi > Math.PI * 5.2) {
      break;
    }

    const h = r < 2.2 ? dPhi * 0.35 : r < 4.5 ? dPhi * 0.65 : r > 22 ? dPhi * 1.4 : dPhi;
    const [k1u, k1v] = f(u, v);
    const [k2u, k2v] = f(u + 0.5 * h * k1u, v + 0.5 * h * k1v);
    const [k3u, k3v] = f(u + 0.5 * h * k2u, v + 0.5 * h * k2v);
    const [k4u, k4v] = f(u + h * k3u, v + h * k3v);
    u += (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    phi += h;
    totalPhi = phi;

    if (u <= 0) break;
  }

  // Exact asymptotic deflection angle for escaping ray: Δφ_total + outgoing asin(b/r_end) - π
  let deflectionRad = NaN;
  if (!captured && points.length >= 2) {
    const p1 = points[points.length - 2];
    const p2 = points[points.length - 1];
    const outAng = Math.atan2(ySign * (p2.y - p1.y), p2.x - p1.x);
    // Incoming ray was traveling along -x (angle = pi); normalize wrapped deflection
    let delta = Math.abs(Math.PI - outAng);
    if (totalPhi > Math.PI * 1.9) {
      delta = totalPhi + Math.asin(Math.min(1, b / Math.max(b, p2.r))) - Math.PI;
    } else {
      delta = totalPhi - Math.PI;
      if (p2.r > b) delta += Math.asin(Math.min(1, b / p2.r));
    }
    deflectionRad = Math.max(0, delta);
  }
  const weakFieldRad = 2 / b; // 4GM / (b c^2) = 2 r_s / b

  return {
    b: bOverRs,
    points,
    captured,
    minR,
    deflectionRad,
    deflectionDeg: (deflectionRad * 180) / Math.PI,
    weakFieldDeg: (weakFieldRad * 180) / Math.PI,
  };
}

// Compute effective potential V_eff(r) for massive particle with specific angular momentum L (in units of r_s * c)
// Using r_s = 1: V_eff = sqrt((1 - 1/r) * (1 + L^2 / r^2))
export function effectivePotential(rOverRs, L) {
  if (rOverRs <= 1.0) return 0;
  return Math.sqrt(Math.max(0, (1 - 1 / rOverRs) * (1 + (L * L) / (rOverRs * rOverRs))));
}

// RK4 Schwarzschild timelike geodesic (massive particle) in units where r_s = 1
// L in units of r_s * c, E = specific energy (dimensionless, rest mass = 1)
// State: u = 1/r, v = du/dphi; d^2u/dphi^2 + u = 1/(2 L^2) + 1.5 u^2
export function traceTimelikeOrbit(r0, L, E, signDr = 0, maxSteps = 2800, dPhi = 0.025) {
  const safeL = Math.max(0.1, L);
  let u = 1 / Math.max(1.05, r0);
  // Radial momentum squared: (dr/dτ)^2 = E^2 - V_eff^2
  // v = du/dphi = -(dr/dτ) / L
  const veff2 = (1 - u) * (1 + safeL * safeL * u * u);
  const dr2 = Math.max(0, E * E - veff2);
  let v = signDr === 0 ? 0 : -signDr * (Math.sqrt(dr2) / safeL);
  let phi = 0;

  const f = (uu, vv) => [vv, -uu + 0.5 / (safeL * safeL) + 1.5 * uu * uu];
  const points = [];
  let outcome = 'orbit';
  let minR = r0;
  let maxR = r0;

  for (let i = 0; i < maxSteps; i++) {
    const r = 1 / Math.max(1e-6, u);
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    points.push({ x: r * Math.cos(phi), y: r * Math.sin(phi), r, phi });

    if (r <= 1.01) {
      outcome = 'plunge';
      break;
    }
    if (r > 32 && v < 0) {
      outcome = 'escape';
      break;
    }

    const h = r < 2.2 ? dPhi * 0.35 : r < 4.5 ? dPhi * 0.65 : dPhi;
    const [k1u, k1v] = f(u, v);
    const [k2u, k2v] = f(u + 0.5 * h * k1u, v + 0.5 * h * k1v);
    const [k3u, k3v] = f(u + 0.5 * h * k2u, v + 0.5 * h * k2v);
    const [k4u, k4v] = f(u + h * k3u, v + h * k3v);
    u += (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    phi += h;

    if (u <= 0) {
      outcome = 'escape';
      break;
    }
  }

  return { points, outcome, minR, maxR, totalPhi: phi };
}

// Compute Schwarzschild lensing deflection lookup table (returns build time in ms for Diagnostics!)
export function buildLensingLUT(count = 512) {
  const t0 = performance.now();
  const table = new Float32Array(count);
  let unresolved = 0;
  for (let i = 0; i < count; i++) {
    const b = CONST.B_CRIT_FACTOR + 0.01 + (i / (count - 1)) * 22;
    const ray = traceNullGeodesic(b, 20, 900, 0.028);
    if (!Number.isFinite(ray.deflectionRad) && !ray.captured) unresolved++;
    table[i] = ray.captured ? -1 : ray.deflectionRad;
  }
  const buildMs = performance.now() - t0;
  return { table, count, buildMs, unresolved };
}

// Wavelength (nm) to approximate visible RGB hex for gravitational redshift visualizer
export function wavelengthToCSS(nm) {
  if (nm < 380) return '#7c5cff'; // UV shown as deep violet
  if (nm > 750) return '#7f1d1d'; // IR shown as deep dark red
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; g = 0; b = 1; }
  else if (nm < 490) { r = 0; g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { r = 0; g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; b = 0; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; b = 0; }
  else { r = 1; g = 0; b = 0; }
  const f = (v) => Math.round(Math.max(0, Math.min(255, v * 255)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}
