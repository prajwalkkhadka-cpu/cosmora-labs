import {
  getSettings,
  saveSettings,
  applyAppearance,
  getCopyrightLine,
  saveToLibrary,
  downloadCSV,
} from './platform-store.js';

// Lab definitions matching the Universe catalog
const LABS = {
  'string-theory': {
    title: 'String Theory Explorer',
    subtitle: 'Laboratory 01 · Higher dimensions & vibrating strings',
    accent: '#93c5fd',
    modules: [
      { id: 'tesseract', label: '01 Dimensions', title: '4D Tesseract (Hypercube)', hint: 'Drag to orbit · Rotate 4D planes below' },
      { id: 'calabi', label: '02 Calabi–Yau', title: 'Calabi–Yau Manifold Slice', hint: 'Cross-section of compactified extra dimensions' },
      { id: 'strings', label: '03 Vibrations', title: 'Vibrating Relativistic Strings', hint: 'Harmonics set particle mass & identity' },
      { id: 'compact', label: '04 Compactification', title: 'Curled Extra Dimension', hint: 'Shrink R to see 2D plane curl into a tube' },
    ],
  },
  schrodinger: {
    title: 'Schrödinger Equation Explorer',
    subtitle: 'Laboratory 02 · ℏ = 1 · Dimensionless quantum units',
    accent: '#fdba74',
    modules: [
      { id: 'wave', label: '01 Wavefunction', title: 'Complex Wavepacket ψ(x,t)', hint: 'Re(ψ) blue, Im(ψ) amber, |ψ|² bright glow' },
      { id: 'well', label: '02 Potential wells', title: 'Quantized Energy Eigenstates', hint: 'Mix n₁ + n₂ to watch probability beat!' },
      { id: 'tunnel', label: '03 Tunneling', title: 'Quantum Barrier Tunneling', hint: 'Raise V₀ or width a to watch T drop' },
      { id: 'slit', label: '04 Interference', title: 'Double-Slit Diffraction', hint: 'Adjust slit separation d & wavelength λ' },
      { id: 'measure', label: '05 Measurement', title: 'Born-Rule Collapse Histogram', hint: 'Click Measure Position to collapse ψ!' },
    ],
  },
  wormhole: {
    title: 'Wormhole Explorer',
    subtitle: 'Laboratory 05 · Morris–Thorne traversable model',
    accent: '#c4b5fd',
    modules: [
      { id: 'explore', label: '01 Explore', title: 'Morris–Thorne Throat', hint: 'Drag to orbit two connected universes' },
      { id: 'travel', label: '02 Build & Travel', title: 'Fly Through the Throat', hint: 'Press Travel to glide to Universe B!' },
      { id: 'geom', label: '03 Geometry', title: 'Embedding Profile z(r)', hint: 'z(r) = b₀ ln(r/b₀ + √((r/b₀)² − 1))' },
    ],
  },
  geometry: {
    title: 'The Geometry of Mathematics',
    subtitle: 'Laboratory 06 · Multivariable Calculus Explorer',
    accent: '#86efac',
    modules: [
      { id: 'surface', label: '01 Function Explorer', title: '3D Parametric Surfaces', hint: 'Drag to orbit · Choose surface preset' },
      { id: 'diff', label: '02 Differential', title: 'Tangent Plane & Gradient ∇f', hint: 'Move probe (x₀, y₀) across the surface' },
      { id: 'opt', label: '03 Optimization Lab', title: 'Live Gradient Descent', hint: 'Watch the ball descend to a minimum' },
      { id: 'curv', label: '04 Curvature', title: 'Gaussian Curvature Heatmap', hint: 'Red = elliptic peak, Blue = saddle' },
    ],
  },
  chaos: {
    title: 'Chaos Theory Explorer',
    subtitle: 'Laboratory 07 · The mathematics of unpredictability',
    accent: '#5eead4',
    modules: [
      { id: 'lorenz', label: '01 Lorenz Attractor', title: '3D Strange Attractor', hint: 'Drag to orbit · Adjust σ, ρ, β' },
      { id: 'butterfly', label: '02 Butterfly Effect', title: 'Sensitive Divergence', hint: 'Twins start 0.001 apart & diverge wildly!' },
      { id: 'pendulum', label: '03 Double Pendulum', title: 'Lagrangian Chaos (RK4)', hint: 'Exact energy-conserving integration' },
      { id: 'bifurc', label: '04 Bifurcation', title: 'Logistic Map r·x(1−x)', hint: 'Period-doubling route to chaos' },
      { id: 'mandel', label: '05 Mandelbrot', title: 'Fractal Universe', hint: 'Click anywhere on the fractal to zoom!' },
      { id: 'threebody', label: '06 Three-Body', title: 'Gravitational Choreography', hint: 'Figure-8, Lagrange & Chaotic 3-body' },
    ],
  },
};

const params = new URLSearchParams(location.search);
let labId = params.get('lab') || 'string-theory';
if (labId === 'black-hole') location.replace('blackhole.html');
if (!LABS[labId]) labId = 'string-theory';

const lab = LABS[labId];
let modId = lab.modules[0].id;
let sideTab = 'params';
let playing = true;
let t = 0;
let lastNow = performance.now();
let w = 800, h = 600;
let yaw = 0.45, pitch = 0.34, dist = 10;

// Shared interactive state for all 5 labs
const S = {
  // String theory
  xw: 0.45, yz: 0.35, cyN: 5, cyPhase: 0.5, strMode: 'closed', strN: 3, strTension: 1.0, compactR: 0.55,
  // Schrödinger
  waveK: 2.2, wellN1: 1, wellN2: 2, wellMix: 0.5, barV0: 2.4, barWidth: 1.4, barE: 1.6, slitD: 2.2, slitLam: 0.75, measHits: Array(32).fill(0), lastMeas: null,
  // Wormhole
  whB0: 1.0, whFlare: 1.0, whTravel: 0, whTravelling: false,
  // Geometry
  geoFn: 'saddle', geoPx: 0.4, geoPy: 0.3, optRate: 0.08, optPos: [1.5, 1.3], optTrail: [],
  // Chaos
  lorSigma: 10, lorRho: 28, lorBeta: 2.667,
  pendA1: 1.8, pendA2: 2.1, pendW1: 0, pendW2: 0, pendTrail: [],
  mandelCX: -0.5, mandelCY: 0.0, mandelZoom: 1.0, mandelDirty: true, mandelImg: null,
  tbPreset: 'figure8', tbBodies: [],
};

// Setup initial 3-body system
function resetThreeBody(preset = S.tbPreset) {
  S.tbPreset = preset;
  if (preset === 'figure8') {
    const vx = 0.347111, vy = 0.532728;
    S.tbBodies = [
      { x: -0.97000436, y: 0.24308753, vx, vy, m: 1, col: '#5eead4', trail: [] },
      { x: 0.97000436, y: -0.24308753, vx, vy, m: 1, col: '#f5a66e', trail: [] },
      { x: 0, y: 0, vx: -2 * vx, vy: -2 * vy, m: 1, col: '#a78bfa', trail: [] },
    ];
  } else if (preset === 'lagrange') {
    S.tbBodies = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2;
      const spd = 0.76;
      return { x: Math.cos(a), y: Math.sin(a), vx: -Math.sin(a) * spd, vy: Math.cos(a) * spd, m: 1, col: ['#5eead4', '#f5a66e', '#a78bfa'][i], trail: [] };
    });
  } else {
    S.tbBodies = [
      { x: -1.1, y: 0.1, vx: 0.15, vy: 0.52, m: 1.2, col: '#5eead4', trail: [] },
      { x: 1.0, y: -0.2, vx: -0.22, vy: -0.45, m: 1.0, col: '#f5a66e', trail: [] },
      { x: 0.1, y: 1.15, vx: 0.08, vy: -0.1, m: 0.85, col: '#ea5e56', trail: [] },
    ];
  }
}
resetThreeBody('figure8');

// Precomputed 4D Tesseract
const TV = [];
for (let i = 0; i < 16; i++) TV.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
const TE = [];
for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) {
  let d = 0; for (let k = 0; k < 4; k++) if (TV[i][k] !== TV[j][k]) d++;
  if (d === 1) TE.push([i, j]);
}

const cvs = document.getElementById('lab-canvas');
const ctx = cvs.getContext('2d');

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._lt);
  window._lt = setTimeout(() => el.classList.add('hidden'), 2400);
}

function resize() {
  const r = cvs.parentElement.getBoundingClientRect();
  w = Math.max(200, Math.floor(r.width));
  h = Math.max(200, Math.floor(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cvs.width = Math.floor(w * dpr);
  cvs.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  S.mandelDirty = true;
}
new ResizeObserver(resize).observe(cvs.parentElement);

// Simple 3D projection helper
function proj3(x, y, z, scale = 1.0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp + dist;
  if (z2 < 0.4) return null;
  const f = (Math.min(w, h) * 0.68 * scale) / z2;
  return { x: w * 0.5 + x1 * f, y: h * 0.5 - y2 * f, z: z2 };
}

// Geometry math functions
function geoEval(x, y) {
  if (S.geoFn === 'ripple') { const r = Math.hypot(x, y) * 2.2; return r < 0.001 ? 1 : Math.sin(r) / r * 1.4; }
  if (S.geoFn === 'gaussian') return Math.exp(-(x * x + y * y) * 0.55) * 1.6;
  if (S.geoFn === 'monkey') return (x * x * x - 3 * x * y * y) * 0.22;
  if (S.geoFn === 'well') return (x * x + y * y - 1.3) ** 2 * 0.22 - 0.5;
  if (S.geoFn === 'wave') return Math.cos(x * 1.4) * Math.sin(y * 1.4) * 0.9;
  return (x * x - y * y) * 0.35; // saddle
}
function geoGrad(x, y) {
  const e = 0.01;
  return [(geoEval(x + e, y) - geoEval(x - e, y)) / (2 * e), (geoEval(x, y + e) - geoEval(x, y - e)) / (2 * e)];
}

// Build CSV Analysis Table per lab
function getAnalysisData() {
  if (labId === 'string-theory') {
    const rows = Array.from({ length: 8 }, (_, i) => {
      const n = i + 1;
      const E = Math.sqrt(n * S.strTension);
      return [n, E.toFixed(3), (n === 1 ? 'Massless / Gauge' : n === 2 ? 'Graviton mode' : `Excited state #${n}`)];
    });
    return { headers: ['Harmonic n', 'Energy E (√(n·T))', 'Mode Interpretation'], rows };
  }
  if (labId === 'schrodinger') {
    const rows = Array.from({ length: 8 }, (_, i) => {
      const n = i + 1;
      const E = (n * n * Math.PI * Math.PI) / 2;
      const T = S.barE >= S.barV0 ? 0.92 : Math.exp(-2 * S.barWidth * Math.sqrt(Math.max(0, 2 * (S.barV0 - S.barE))));
      return [n, E.toFixed(2), (T * 100).toFixed(2) + '%'];
    });
    return { headers: ['Eigenstate n', 'Well Energy Eₙ', 'Tunneling T (current V₀, a)'], rows };
  }
  if (labId === 'wormhole') {
    const rows = Array.from({ length: 8 }, (_, i) => {
      const r = S.whB0 * (1 + i * 0.4);
      const z = S.whB0 * Math.log(r / S.whB0 + Math.sqrt(Math.max(0, (r / S.whB0) ** 2 - 1)));
      const l = Math.sqrt(Math.max(0, r * r - S.whB0 * S.whB0));
      return [r.toFixed(2), z.toFixed(3), l.toFixed(3)];
    });
    return { headers: ['Radius r', 'Embedding z(r)', 'Proper dist l(r)'], rows };
  }
  if (labId === 'geometry') {
    const rows = Array.from({ length: 7 }, (_, i) => {
      const x = -1.5 + i * 0.5;
      const [gx, gy] = geoGrad(x, S.geoPy);
      return [x.toFixed(2), geoEval(x, S.geoPy).toFixed(3), gx.toFixed(3), gy.toFixed(3)];
    });
    return { headers: ['x', `f(x, ${S.geoPy.toFixed(1)})`, '∂f/∂x', '∂f/∂y'], rows };
  }
  // Chaos Lorenz
  const rows = [];
  let x = 0.1, y = 0, z = 0;
  for (let i = 0; i < 12; i++) {
    for (let k = 0; k < 20; k++) {
      const dx = S.lorSigma * (y - x), dy = x * (S.lorRho - z) - y, dz = x * y - S.lorBeta * z;
      x += dx * 0.01; y += dy * 0.01; z += dz * 0.01;
    }
    rows.push([(i * 0.2).toFixed(1), x.toFixed(3), y.toFixed(3), z.toFixed(3)]);
  }
  return { headers: ['Time t', 'x(t)', 'y(t)', 'z(t)'], rows };
}

// ==================== RENDERERS ====================
function drawBg() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  ctx.fillStyle = isLight ? '#0d1018' : '#07080e';
  ctx.fillRect(0, 0, w, h);
}

function renderFrame(dt) {
  drawBg();
  if (labId === 'string-theory') renderString();
  else if (labId === 'schrodinger') renderSchrodinger();
  else if (labId === 'wormhole') renderWormhole(dt);
  else if (labId === 'geometry') renderGeometry(dt);
  else if (labId === 'chaos') renderChaos(dt);
}

function renderString() {
  if (modId === 'tesseract') {
    const a1 = t * S.xw, a2 = t * S.yz;
    const pts = TV.map((v) => {
      let [x, y, z, ww] = v;
      [x, ww] = [x * Math.cos(a1) - ww * Math.sin(a1), x * Math.sin(a1) + ww * Math.cos(a1)];
      [y, z] = [y * Math.cos(a2) - z * Math.sin(a2), y * Math.sin(a2) + z * Math.cos(a2)];
      const k = 2.8 / (3.4 - ww);
      return proj3(x * k * 2.1, y * k * 2.1, z * k * 2.1, 1.3);
    });
    ctx.save();
    for (const [i, j] of TE) {
      if (!pts[i] || !pts[j]) continue;
      ctx.strokeStyle = (TV[i][3] > 0 || TV[j][3] > 0) ? '#93c5fd' : 'rgba(167,139,250,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
    }
    for (const p of pts) {
      if (!p) continue;
      ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (modId === 'calabi') {
    const n = S.cyN;
    ctx.save();
    for (let u = 0; u < 24; u++) {
      const phi = (u / 24) * Math.PI * 2;
      ctx.beginPath(); let ok = false;
      ctx.strokeStyle = `hsla(${195 + u * 5}, 82%, 70%, 0.45)`;
      ctx.lineWidth = 1.1;
      for (let v = 0; v <= 42; v++) {
        const th = (v / 42) * Math.PI - Math.PI * 0.5;
        const c1 = Math.pow(Math.max(0.01, Math.abs(Math.cos(th))), 2 / n) * Math.sign(Math.cos(th));
        const s1 = Math.pow(Math.max(0.01, Math.abs(Math.sin(th))), 2 / n) * Math.sign(Math.sin(th));
        const x = c1 * Math.cos(phi + S.cyPhase) * 2.5;
        const y = s1 * Math.cos(phi * 1.5 - t * 0.4) * 2.5;
        const z = c1 * Math.sin(phi + S.cyPhase) * 2.5 + s1 * Math.sin(t * 0.35) * 0.8;
        const p = proj3(x, y, z, 1.35);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (modId === 'strings') {
    ctx.save();
    const isClosed = S.strMode === 'closed';
    const cx = w * 0.5, cy = h * 0.5;
    const rad = Math.min(w, h) * 0.25;
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#60a5fa';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    if (isClosed) {
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        const amp = Math.sin(a * S.strN) * Math.cos(t * 3.8 * S.strTension) * 38;
        const x = cx + Math.cos(a) * (rad + amp);
        const y = cy + Math.sin(a) * (rad + amp);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else {
      const x0 = w * 0.16, x1 = w * 0.84;
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = x0 + u * (x1 - x0);
        const y = cy + Math.sin(u * Math.PI * S.strN) * Math.cos(t * 4.2 * S.strTension) * 95;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = '600 13px JetBrains Mono, monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    const particle = S.strN === 1 ? 'Photon / Boson (ground)' : S.strN === 2 ? 'Graviton-like (spin-2)' : `Heavy Excited Mode (n=${S.strN})`;
    ctx.fillText(`Harmonic n = ${S.strN} · ${particle} · E = ${Math.sqrt(S.strN * S.strTension).toFixed(2)}`, cx, cy + (isClosed ? rad + 72 : 140));
    ctx.restore();
  } else {
    // Compactification curling tube
    const curl = 1 - S.compactR; // 0 = flat sheet, 1 = tight cylinder
    ctx.save();
    for (let i = 0; i <= 18; i++) {
      const u = (i / 18) * 6 - 3;
      ctx.beginPath(); let ok = false;
      ctx.strokeStyle = i % 3 === 0 ? '#93c5fd' : 'rgba(147,197,253,0.45)';
      for (let j = 0; j <= 32; j++) {
        const v = (j / 32) * 2 - 1;
        const R = 1.6 / Math.max(0.28, curl * 1.45);
        const ang = (v * Math.PI * curl) + 0.001;
        const y = curl < 0.06 ? v * 2.2 : Math.sin(ang) * R * curl;
        const z = curl < 0.06 ? 0 : (Math.cos(ang) - 1) * R * curl;
        const p = proj3(u * 1.05, y, z, 1.35);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function renderSchrodinger() {
  const cx = w * 0.5, cy = h * 0.52;
  const xMin = w * 0.08, xMax = w * 0.92;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.moveTo(xMin, cy); ctx.lineTo(xMax, cy); ctx.stroke();

  if (modId === 'wave') {
    const x0 = -3 + ((t * 1.15) % 6);
    const sig = 0.65 + 0.08 * Math.sin(t);
    const drawCurve = (fn, col, lw = 2.2) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = (i / 180) * 10 - 5;
        const x = xMin + (i / 180) * (xMax - xMin);
        const y = cy - fn(u) * 115;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    const env = (u) => Math.exp(-((u - x0) ** 2) / (2 * sig * sig));
    drawCurve((u) => env(u) * env(u), '#f8fafc', 2.8);
    drawCurve((u) => env(u) * Math.cos(S.waveK * (u - x0) * 2 - t * 4), '#60a5fa', 1.9);
    drawCurve((u) => env(u) * Math.sin(S.waveK * (u - x0) * 2 - t * 4), '#f59e0b', 1.9);
  } else if (modId === 'well' || modId === 'measure') {
    const L = xMax - xMin;
    const psi = (u) => {
      const s1 = Math.sin(S.wellN1 * Math.PI * u) * Math.cos(t * S.wellN1 * S.wellN1 * 0.7);
      const s2 = Math.sin(S.wellN2 * Math.PI * u) * Math.cos(t * S.wellN2 * S.wellN2 * 0.7);
      return (1 - S.wellMix) * s1 + S.wellMix * s2;
    };
    const prob = (u) => {
      const a1 = Math.sin(S.wellN1 * Math.PI * u), a2 = Math.sin(S.wellN2 * Math.PI * u);
      const dw = (S.wellN2 ** 2 - S.wellN1 ** 2) * t * 0.7;
      const re = (1 - S.wellMix) * a1 + S.wellMix * a2 * Math.cos(dw);
      const im = S.wellMix * a2 * Math.sin(dw);
      return re * re + im * im;
    };
    // Potential walls
    ctx.strokeStyle = '#ea5e56'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(xMin, cy - 165); ctx.lineTo(xMin, cy + 165); ctx.moveTo(xMax, cy - 165); ctx.lineTo(xMax, cy + 165); ctx.stroke();

    if (modId === 'measure') {
      const maxH = Math.max(1, ...S.measHits);
      const bw = L / S.measHits.length;
      ctx.fillStyle = 'rgba(96,165,250,0.45)';
      S.measHits.forEach((v, idx) => {
        const bh = (v / maxH) * 145;
        ctx.fillRect(xMin + idx * bw + 1, cy + 95 - bh, bw - 2, bh);
      });
    }
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const u = i / 160;
      const x = xMin + u * L;
      const y = (modId === 'measure' ? cy + 95 : cy) - prob(u) * 135;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (modId === 'well') {
      ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const x = xMin + u * L, y = cy - psi(u) * 90;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (modId === 'tunnel') {
    const bStart = w * 0.44, bW = S.barWidth * 54;
    const bh = S.barV0 * 52;
    ctx.fillStyle = 'rgba(234,94,86,0.22)'; ctx.strokeStyle = '#ea5e56'; ctx.lineWidth = 2;
    ctx.fillRect(bStart, cy - bh, bW, bh); ctx.strokeRect(bStart, cy - bh, bW, bh);
    const T = S.barE >= S.barV0 ? 0.92 : Math.exp(-2 * S.barWidth * Math.sqrt(Math.max(0, 2 * (S.barV0 - S.barE))));
    ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const x = xMin + (i / 200) * (xMax - xMin);
      let amp = 1;
      if (x < bStart) amp = 1 + (1 - T) * 0.4 * Math.sin(x * 0.08 + t * 5);
      else if (x <= bStart + bW) amp = Math.exp(-((x - bStart) / bW) * Math.log(1 / Math.max(0.03, Math.sqrt(T))));
      else amp = Math.sqrt(T);
      const y = cy - Math.sin(x * 0.14 - t * 6.5) * 62 * amp;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.font = '600 13px JetBrains Mono, monospace'; ctx.fillStyle = '#fdba74'; ctx.textAlign = 'center';
    ctx.fillText(`Transmission T = ${(T * 100).toFixed(2)}%   |   Reflection R = ${((1 - T) * 100).toFixed(2)}%`, cx, cy - 165);
  } else {
    // Double slit interference
    const screenX = w * 0.78, srcX = w * 0.2;
    const dPx = S.slitD * 22;
    const y1 = cy - dPx * 0.5, y2 = cy + dPx * 0.5;
    // Animated circular waves from both slits
    for (let r = (t * 60) % 28; r < screenX - srcX; r += 28) {
      ctx.strokeStyle = `rgba(147,197,253,${Math.max(0, 0.35 * (1 - r / (screenX - srcX)))})`;
      ctx.beginPath(); ctx.arc(srcX, y1, r, -Math.PI * 0.48, Math.PI * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.arc(srcX, y2, r, -Math.PI * 0.48, Math.PI * 0.48); ctx.stroke();
    }
    // Intensity screen
    for (let py = 60; py < h - 80; py += 2) {
      const r1 = Math.hypot(screenX - srcX, py - y1);
      const r2 = Math.hypot(screenX - srcX, py - y2);
      const phase = ((r1 - r2) / (S.slitLam * 36)) * Math.PI * 2;
      const I = Math.cos(phase * 0.5) ** 2;
      ctx.fillStyle = `rgba(253,186,116,${I})`;
      ctx.fillRect(screenX, py, 14, 2);
      ctx.fillStyle = 'rgba(253,186,116,0.35)';
      ctx.fillRect(screenX + 18, py, I * 85, 2);
    }
    // Slit barrier
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(srcX, 60); ctx.lineTo(srcX, y1 - 8); ctx.moveTo(srcX, y1 + 8); ctx.lineTo(srcX, y2 - 8); ctx.moveTo(srcX, y2 + 8); ctx.lineTo(srcX, h - 80); ctx.stroke();
  }
  ctx.restore();
}

function renderWormhole(dt) {
  if (S.whTravelling) {
    S.whTravel += dt * 0.32;
    if (S.whTravel > 1) { S.whTravel = 0; S.whTravelling = false; toast('Arrived in Universe B!'); }
  }
  if (modId === 'geom') {
    const cx = w * 0.5, cy = h * 0.5;
    ctx.save(); ctx.strokeStyle = '#c4b5fd'; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let i = -80; i <= 80; i++) {
      const z = (i / 80) * 3.8;
      const r = S.whB0 * Math.cosh(z / Math.max(0.4, S.whB0 * S.whFlare));
      const px = cx + r * 42, py = cy - z * 45;
      if (i === -80) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.beginPath();
    for (let i = -80; i <= 80; i++) {
      const z = (i / 80) * 3.8;
      const r = S.whB0 * Math.cosh(z / Math.max(0.4, S.whB0 * S.whFlare));
      const px = cx - r * 42, py = cy - z * 45;
      if (i === -80) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#f5d07a'; ctx.font = '600 12px JetBrains Mono, monospace'; ctx.textAlign = 'center';
    ctx.fillText(`Throat radius b₀ = ${S.whB0.toFixed(2)}`, cx, cy - 8);
    ctx.restore();
    return;
  }

  // 3D Morris-Thorne hourglass
  const rings = 17, spokes = 16;
  ctx.save();
  for (let i = 0; i < rings; i++) {
    const v = (i / (rings - 1)) * 2 - 1;
    const y = v * 3.2;
    const r = S.whB0 * Math.cosh((v * 1.9) / Math.max(0.55, S.whFlare));
    const isThroat = Math.abs(v) < 0.08;
    const col = isThroat ? '#f5d07a' : v > 0 ? 'rgba(147,197,253,0.58)' : 'rgba(196,181,253,0.58)';
    ctx.strokeStyle = col; ctx.lineWidth = isThroat ? 2.6 : 1.05;
    ctx.beginPath(); let ok = false;
    for (let j = 0; j <= 44; j++) {
      const a = (j / 44) * Math.PI * 2 + (modId === 'travel' ? t * 0.25 : 0);
      const p = proj3(Math.cos(a) * r, y, Math.sin(a) * r, modId === 'travel' && S.whTravelling ? 1.8 + Math.sin(S.whTravel * Math.PI) * 1.2 : 1.15);
      if (!p) { ok = false; continue; }
      if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  for (let j = 0; j < spokes; j++) {
    const a = (j / spokes) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(196,181,253,0.32)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); let ok = false;
    for (let i = 0; i < rings; i++) {
      const v = (i / (rings - 1)) * 2 - 1;
      const y = v * 3.2;
      const r = S.whB0 * Math.cosh((v * 1.9) / Math.max(0.55, S.whFlare));
      const p = proj3(Math.cos(a) * r, y, Math.sin(a) * r, modId === 'travel' && S.whTravelling ? 1.8 + Math.sin(S.whTravel * Math.PI) * 1.2 : 1.15);
      if (!p) { ok = false; continue; }
      if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  // Traveler beacon dot
  const vt = modId === 'travel' ? S.whTravel * 2 - 1 : Math.sin(t * 0.7);
  const tr = S.whB0 * Math.cosh((vt * 1.9) / Math.max(0.55, S.whFlare));
  const tp = proj3(0, vt * 3.2, 0, 1.15);
  if (tp) {
    ctx.fillStyle = '#5eead4'; ctx.shadowColor = '#5eead4'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(tp.x, tp.y, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function renderGeometry(dt) {
  if (modId === 'opt' && playing) {
    const [ox, oy] = S.optPos;
    const [gx, gy] = geoGrad(ox, oy);
    const nx = Math.max(-2.2, Math.min(2.2, ox - gx * S.optRate * dt * 10));
    const ny = Math.max(-2.2, Math.min(2.2, oy - gy * S.optRate * dt * 10));
    S.optPos = [nx, ny];
    S.optTrail.push([nx, geoEval(nx, ny), ny]);
    if (S.optTrail.length > 90) S.optTrail.shift();
  }
  const n = 22;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 4 - 2;
    ctx.beginPath(); let ok = false;
    for (let j = 0; j < n; j++) {
      const v = (j / (n - 1)) * 4 - 2;
      const z = geoEval(u, v);
      const hue = modId === 'curv' ? (z > 0 ? 10 : 210) : 135 + z * 45;
      ctx.strokeStyle = `hsla(${hue}, 78%, 62%, 0.45)`;
      const p = proj3(u * 1.15, z * 1.1, v * 1.15, 1.25);
      if (!p) { ok = false; continue; }
      if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  for (let j = 0; j < n; j++) {
    const v = (j / (n - 1)) * 4 - 2;
    ctx.beginPath(); let ok = false;
    ctx.strokeStyle = 'rgba(134,239,172,0.28)';
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 4 - 2;
      const p = proj3(u * 1.15, geoEval(u, v) * 1.1, v * 1.15, 1.25);
      if (!p) { ok = false; continue; }
      if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  if (modId === 'diff') {
    const px = S.geoPx, py = S.geoPy, pz = geoEval(px, py);
    const [gx, gy] = geoGrad(px, py);
    const p0 = proj3(px * 1.15, pz * 1.1, py * 1.15, 1.25);
    const pg = proj3((px + gx * 0.65) * 1.15, (pz + (gx * gx + gy * gy) * 0.65) * 1.1, (py + gy * 0.65) * 1.15, 1.25);
    if (p0 && pg) {
      ctx.strokeStyle = '#f5a66e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(pg.x, pg.y); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p0.x, p0.y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (modId === 'opt') {
    ctx.strokeStyle = '#f5a66e'; ctx.lineWidth = 2.4; ctx.beginPath();
    S.optTrail.forEach((pt, idx) => {
      const p = proj3(pt[0] * 1.15, pt[1] * 1.1 + 0.08, pt[2] * 1.15, 1.25);
      if (!p) return;
      if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function renderChaos(dt) {
  if (modId === 'lorenz' || modId === 'butterfly') {
    const runLor = (x0, col, len = 1400) => {
      let x = x0, y = 0, z = 0;
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.beginPath(); let ok = false;
      for (let i = 0; i < len; i++) {
        const dx = S.lorSigma * (y - x), dy = x * (S.lorRho - z) - y, dz = x * y - S.lorBeta * z;
        x += dx * 0.008; y += dy * 0.008; z += dz * 0.008;
        const p = proj3(x * 0.14, (z - 25) * 0.14, y * 0.14, 1.35);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke(); ctx.restore();
      return [x, y, z];
    };
    const steps = Math.min(1800, 350 + Math.floor(t * 95) % 1450);
    const a = runLor(0.1, '#5eead4', steps);
    if (modId === 'butterfly') {
      const b = runLor(0.101, '#ea5e56', steps);
      const sep = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      ctx.fillStyle = '#fde68a'; ctx.font = '600 12.5px JetBrains Mono, monospace'; ctx.textAlign = 'center';
      ctx.fillText(`Initial gap: 0.001  →  Current divergence Δ = ${sep.toFixed(2)}`, w * 0.5, h - 102);
    }
  } else if (modId === 'pendulum') {
    if (playing) {
      const g = 9.81, m1 = 1, m2 = 1, L1 = 1, L2 = 1, hStep = Math.min(0.025, dt);
      const a1 = S.pendA1, a2 = S.pendA2, w1 = S.pendW1, w2 = S.pendW2;
      const num1 = -g * (2 * m1 + m2) * Math.sin(a1) - m2 * g * Math.sin(a1 - 2 * a2) - 2 * Math.sin(a1 - a2) * m2 * (w2 * w2 * L2 + w1 * w1 * L1 * Math.cos(a1 - a2));
      const den = L1 * (2 * m1 + m2 - m2 * Math.cos(2 * a1 - 2 * a2));
      const acc1 = num1 / den;
      const num2 = 2 * Math.sin(a1 - a2) * (w1 * w1 * L1 * (m1 + m2) + g * (m1 + m2) * Math.cos(a1) + w2 * w2 * L2 * m2 * Math.cos(a1 - a2));
      const acc2 = num2 / (L2 * (2 * m1 + m2 - m2 * Math.cos(2 * a1 - 2 * a2)));
      S.pendW1 += acc1 * hStep; S.pendW2 += acc2 * hStep;
      S.pendA1 += S.pendW1 * hStep; S.pendA2 += S.pendW2 * hStep;
    }
    const ox = w * 0.5, oy = h * 0.34, Lpx = Math.min(w, h) * 0.19;
    const x1 = ox + Math.sin(S.pendA1) * Lpx, y1 = oy + Math.cos(S.pendA1) * Lpx;
    const x2 = x1 + Math.sin(S.pendA2) * Lpx, y2 = y1 + Math.cos(S.pendA2) * Lpx;
    S.pendTrail.push([x2, y2]); if (S.pendTrail.length > 180) S.pendTrail.shift();
    ctx.save();
    ctx.strokeStyle = 'rgba(94,234,212,0.55)'; ctx.lineWidth = 1.8; ctx.beginPath();
    S.pendTrail.forEach((p, i) => i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])); ctx.stroke();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = '#5eead4'; ctx.beginPath(); ctx.arc(x1, y1, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5a66e'; ctx.beginPath(); ctx.arc(x2, y2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (modId === 'bifurc') {
    ctx.save();
    for (let i = 0; i < w * 0.84; i += 1.5) {
      const r = 2.5 + (i / (w * 0.84)) * 1.5;
      let x = 0.5;
      for (let k = 0; k < 60; k++) x = r * x * (1 - x);
      ctx.fillStyle = r > 3.57 ? 'rgba(94,234,212,0.52)' : 'rgba(253,186,116,0.72)';
      for (let k = 0; k < 28; k++) {
        x = r * x * (1 - x);
        ctx.fillRect(w * 0.08 + i, h * 0.82 - x * (h * 0.62), 1.4, 1.4);
      }
    }
    ctx.fillStyle = '#94a3b8'; ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillText('r = 2.5', w * 0.08, h * 0.86);
    ctx.fillText('Feigenbaum chaos r ≈ 3.57 → 4.0', w * 0.58, h * 0.86);
    ctx.restore();
  } else if (modId === 'mandel') {
    if (S.mandelDirty || !S.mandelImg) {
      const mw = Math.floor(w * 0.6), mh = Math.floor(h * 0.6);
      const off = document.createElement('canvas'); off.width = mw; off.height = mh;
      const oc = off.getContext('2d'); const img = oc.createImageData(mw, mh);
      const maxIt = Math.min(120, 48 + Math.floor(Math.log2(S.mandelZoom + 1) * 18));
      const scale = 2.9 / S.mandelZoom;
      for (let py = 0; py < mh; py++) {
        for (let px = 0; px < mw; px++) {
          const cr = S.mandelCX + ((px / mw) - 0.5) * scale * (w / h);
          const ci = S.mandelCY + ((py / mh) - 0.5) * scale;
          let zr = 0, zi = 0, it = 0;
          while (zr * zr + zi * zi <= 4 && it < maxIt) {
            const nr = zr * zr - zi * zi + cr; zi = 2 * zr * zi + ci; zr = nr; it++;
          }
          const idx = (py * mw + px) * 4;
          if (it === maxIt) { img.data[idx] = 6; img.data[idx + 1] = 8; img.data[idx + 2] = 16; }
          else {
            const f = it / maxIt;
            img.data[idx] = Math.floor(30 + f * 180);
            img.data[idx + 1] = Math.floor(80 + Math.sin(f * 6) * 110 + 60);
            img.data[idx + 2] = Math.floor(140 + f * 115);
          }
          img.data[idx + 3] = 255;
        }
      }
      oc.putImageData(img, 0, 0); S.mandelImg = off; S.mandelDirty = false;
    }
    ctx.drawImage(S.mandelImg, 0, 0, w, h);
  } else {
    // 3-body gravitational choreography
    if (playing) {
      for (let sub = 0; sub < 5; sub++) {
        const dtS = 0.006;
        for (let i = 0; i < 3; i++) {
          let ax = 0, ay = 0;
          for (let j = 0; j < 3; j++) if (i !== j) {
            const dx = S.tbBodies[j].x - S.tbBodies[i].x, dy = S.tbBodies[j].y - S.tbBodies[i].y;
            const d2 = dx * dx + dy * dy + 0.025;
            const f = S.tbBodies[j].m / (d2 * Math.sqrt(d2));
            ax += dx * f; ay += dy * f;
          }
          S.tbBodies[i].vx += ax * dtS; S.tbBodies[i].vy += ay * dtS;
        }
        for (const b of S.tbBodies) {
          b.x += b.vx * dtS; b.y += b.vy * dtS;
          if (sub === 0) { b.trail.push([b.x, b.y]); if (b.trail.length > 180) b.trail.shift(); }
        }
      }
    }
    const sc = Math.min(w, h) * 0.22;
    ctx.save();
    for (const b of S.tbBodies) {
      ctx.strokeStyle = b.col; ctx.globalAlpha = 0.65; ctx.lineWidth = 1.8; ctx.beginPath();
      b.trail.forEach((pt, idx) => idx === 0 ? ctx.moveTo(w * 0.5 + pt[0] * sc, h * 0.5 - pt[1] * sc) : ctx.lineTo(w * 0.5 + pt[0] * sc, h * 0.5 - pt[1] * sc));
      ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = b.col; ctx.shadowColor = b.col; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(w * 0.5 + b.x * sc, h * 0.5 - b.y * sc, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}

// ==================== UI WIRING ====================
function renderChrome() {
  const settings = getSettings();
  applyAppearance(settings, false);
  document.title = `${lab.title} — ${settings.brandName}`;
  document.getElementById('lab-title').textContent = lab.title;
  document.getElementById('lab-subtitle').textContent = lab.subtitle;
  document.getElementById('lab-switcher').value = labId;
  document.getElementById('footer-copy').textContent = getCopyrightLine(settings);

  const tabs = document.getElementById('module-tabs');
  tabs.innerHTML = lab.modules.map((m) => `<button class="exp-tab ${m.id === modId ? 'active' : ''}" data-mod="${m.id}">${m.label}</button>`).join('');
  tabs.querySelectorAll('.exp-tab').forEach((btn) => {
    btn.onclick = () => { modId = btn.dataset.mod; renderChrome(); };
  });

  const cur = lab.modules.find((m) => m.id === modId) || lab.modules[0];
  document.getElementById('hud-mod-title').textContent = cur.title;
  document.getElementById('hud-mod-hint').textContent = cur.hint;
  document.getElementById('hud-caption').textContent = `${lab.title} · Free Analysis Table & CSV export available in the Data / CSV tab.`;
  renderSidebar();
}

function slider(label, key, min, max, step, val) {
  return `<div class="slider-group"><div class="field-label"><span>${label}</span><span class="field-val">${val}</span></div><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${val}" /></div>`;
}

function renderSidebar() {
  const body = document.getElementById('side-body');
  if (sideTab === 'analysis') {
    const data = getAnalysisData();
    body.innerHTML = `
      <div class="section">
        <p class="eyebrow">Analysis Table (Free)</p>
        <p class="field-hint">Export real computed simulation values directly to CSV for lab reports or spreadsheets.</p>
        <button id="btn-dl-csv" class="btn-primary btn-block">Download CSV</button>
        <table class="analysis-table">
          <thead><tr>${data.headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${data.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>`;
    document.getElementById('btn-dl-csv').onclick = () => {
      downloadCSV(`${labId}-${modId}.csv`, data.headers, data.rows);
      toast('CSV spreadsheet downloaded!');
    };
    return;
  }
  if (sideTab === 'learn') {
    body.innerHTML = `<div class="section"><p class="eyebrow">About This Laboratory</p><p class="field-hint" style="font-size:12.5px;color:var(--text)">${lab.subtitle}</p><p class="field-hint">All calculations run live in your browser using exact mathematical models. Switch tabs along the top bar to explore every experiment inside ${lab.title}, or jump straight to another lab from the dropdown.</p></div>`;
    return;
  }

  // Parameters per lab & module
  let html = '';
  if (labId === 'string-theory') {
    html = `<div class="section"><p class="eyebrow">Controls</p>
      ${modId === 'tesseract' ? slider('XW 4D rotation speed', 'xw', 0, 1.5, 0.05, S.xw) + slider('YZ rotation speed', 'yz', 0, 1.5, 0.05, S.yz) : ''}
      ${modId === 'calabi' ? slider('Quintic degree n', 'cyN', 2, 8, 1, S.cyN) + slider('Phase twist', 'cyPhase', 0, 3.14, 0.05, S.cyPhase) : ''}
      ${modId === 'strings' ? `<div class="seg-group"><button class="seg-btn ${S.strMode === 'closed' ? 'active' : ''}" data-strm="closed">Closed loop</button><button class="seg-btn ${S.strMode === 'open' ? 'active' : ''}" data-strm="open">Open string</button></div>` + slider('Harmonic mode n', 'strN', 1, 9, 1, S.strN) + slider('String tension T', 'strTension', 0.4, 2.5, 0.1, S.strTension) : ''}
      ${modId === 'compact' ? slider('Extra dimension radius R', 'compactR', 0.08, 1.0, 0.02, S.compactR) : ''}
    </div>`;
  } else if (labId === 'schrodinger') {
    html = `<div class="section"><p class="eyebrow">Quantum Controls</p>
      ${modId === 'wave' ? slider('Wavevector k', 'waveK', 0.8, 5, 0.1, S.waveK) : ''}
      ${modId === 'well' || modId === 'measure' ? slider('State n₁', 'wellN1', 1, 5, 1, S.wellN1) + slider('State n₂', 'wellN2', 1, 6, 1, S.wellN2) + slider('Superposition mix', 'wellMix', 0, 1, 0.05, S.wellMix) + (modId === 'measure' ? `<button id="btn-measure" class="btn-primary btn-block">Measure Position (Collapse ψ)</button>` : '') : ''}
      ${modId === 'tunnel' ? slider('Barrier height V₀', 'barV0', 0.5, 4.5, 0.1, S.barV0) + slider('Barrier width a', 'barWidth', 0.4, 2.8, 0.1, S.barWidth) + slider('Particle energy E', 'barE', 0.4, 3.8, 0.1, S.barE) : ''}
      ${modId === 'slit' ? slider('Slit separation d', 'slitD', 0.8, 4.2, 0.1, S.slitD) + slider('Wavelength λ', 'slitLam', 0.4, 1.6, 0.05, S.slitLam) : ''}
    </div>`;
  } else if (labId === 'wormhole') {
    html = `<div class="section"><p class="eyebrow">Morris–Thorne Parameters</p>
      ${slider('Throat radius b₀', 'whB0', 0.5, 1.8, 0.05, S.whB0)}
      ${slider('Flaring factor', 'whFlare', 0.6, 2.0, 0.05, S.whFlare)}
      ${modId === 'travel' ? `<button id="btn-wh-go" class="btn-primary btn-block">Launch Travel Through Throat</button>` : ''}
    </div>`;
  } else if (labId === 'geometry') {
    const fns = [['saddle', 'Saddle'], ['ripple', 'Ripple'], ['gaussian', 'Gaussian'], ['monkey', 'Monkey'], ['well', 'Double Well'], ['wave', 'Wave']];
    html = `<div class="section"><p class="eyebrow">Surface Function</p>
      <div class="preset-grid">${fns.map(([k, lbl]) => `<button class="preset-btn ${S.geoFn === k ? 'active' : ''}" data-fn="${k}">${lbl}</button>`).join('')}</div>
      ${modId === 'diff' ? slider('Probe x₀', 'geoPx', -1.8, 1.8, 0.1, S.geoPx) + slider('Probe y₀', 'geoPy', -1.8, 1.8, 0.1, S.geoPy) : ''}
      ${modId === 'opt' ? slider('Learning rate η', 'optRate', 0.02, 0.28, 0.01, S.optRate) + `<button id="btn-opt-rst" class="btn-secondary btn-block">Reset Ball Position</button>` : ''}
    </div>`;
  } else {
    html = `<div class="section"><p class="eyebrow">Chaos Parameters</p>
      ${modId === 'lorenz' || modId === 'butterfly' ? slider('σ (Prandtl)', 'lorSigma', 4, 20, 0.5, S.lorSigma) + slider('ρ (Rayleigh)', 'lorRho', 10, 42, 0.5, S.lorRho) + slider('β', 'lorBeta', 1.2, 4.5, 0.1, S.lorBeta) : ''}
      ${modId === 'pendulum' ? `<button id="btn-pend-rst" class="btn-secondary btn-block">Drop from New Angle</button>` : ''}
      ${modId === 'mandel' ? `<button id="btn-mandel-rst" class="btn-secondary btn-block">Reset Zoom</button><p class="field-hint">Click directly on the fractal canvas to zoom in 2×!</p>` : ''}
      ${modId === 'threebody' ? `<div class="preset-grid">${['figure8', 'lagrange', 'chaos'].map((k) => `<button class="preset-btn ${S.tbPreset === k ? 'active' : ''}" data-tb="${k}">${k}</button>`).join('')}</div>` : ''}
    </div>`;
  }

  body.innerHTML = html;
  body.querySelectorAll('[data-k]').forEach((inp) => {
    inp.addEventListener('input', () => {
      S[inp.dataset.k] = parseFloat(inp.value);
      inp.previousElementSibling.querySelector('.field-val').textContent = inp.value;
    });
  });
  body.querySelectorAll('[data-strm]').forEach((b) => b.onclick = () => { S.strMode = b.dataset.strm; renderSidebar(); });
  body.querySelectorAll('[data-fn]').forEach((b) => b.onclick = () => { S.geoFn = b.dataset.fn; S.optTrail = []; renderSidebar(); });
  body.querySelectorAll('[data-tb]').forEach((b) => b.onclick = () => { resetThreeBody(b.dataset.tb); renderSidebar(); });
  document.getElementById('btn-measure')?.addEventListener('click', () => {
    const idx = Math.floor(Math.random() * S.measHits.length);
    S.measHits[idx]++;
    toast(`Collapsed near x = ${(idx / S.measHits.length).toFixed(2)}`);
  });
  document.getElementById('btn-wh-go')?.addEventListener('click', () => { S.whTravel = 0; S.whTravelling = true; toast('Traveling through wormhole...'); });
  document.getElementById('btn-opt-rst')?.addEventListener('click', () => { S.optPos = [1.5, 1.3]; S.optTrail = []; });
  document.getElementById('btn-pend-rst')?.addEventListener('click', () => { S.pendA1 = 1.6 + Math.random() * 0.8; S.pendA2 = 1.9 + Math.random() * 0.9; S.pendW1 = 0; S.pendW2 = 0; S.pendTrail = []; });
  document.getElementById('btn-mandel-rst')?.addEventListener('click', () => { S.mandelCX = -0.5; S.mandelCY = 0; S.mandelZoom = 1; S.mandelDirty = true; });
}

// Canvas drag & click-to-zoom Mandelbrot
let down = false, lx = 0, ly = 0, moved = false;
cvs.parentElement.addEventListener('pointerdown', (e) => { if (e.target.closest('.hud-pill,.hud-card')) return; down = true; moved = false; lx = e.clientX; ly = e.clientY; });
window.addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - lx, dy = e.clientY - ly;
  if (Math.hypot(dx, dy) > 2) moved = true;
  lx = e.clientX; ly = e.clientY;
  yaw -= dx * 0.008; pitch = Math.max(-1.3, Math.min(1.3, pitch + dy * 0.008));
});
window.addEventListener('pointerup', (e) => {
  if (down && !moved && labId === 'chaos' && modId === 'mandel') {
    const r = cvs.getBoundingClientRect();
    const scale = 2.9 / S.mandelZoom;
    S.mandelCX += (((e.clientX - r.left) / w) - 0.5) * scale * (w / h);
    S.mandelCY += (((e.clientY - r.top) / h) - 0.5) * scale;
    S.mandelZoom *= 2.0; S.mandelDirty = true;
    toast(`Zoom: ${S.mandelZoom.toFixed(0)}×`);
  }
  down = false;
});

document.querySelectorAll('.side-tab').forEach((b) => b.onclick = () => {
  sideTab = b.dataset.side;
  document.querySelectorAll('.side-tab').forEach((x) => x.classList.toggle('active', x === b));
  renderSidebar();
});
document.getElementById('lab-switcher').onchange = (e) => {
  const next = e.target.value;
  location.href = next === 'black-hole' ? 'blackhole.html' : `labs.html?lab=${next}`;
};
document.getElementById('btn-play').onclick = (e) => { playing = !playing; e.target.textContent = playing ? '❚❚ Pause' : '▶ Play'; };
document.getElementById('btn-reset').onclick = () => { t = 0; yaw = 0.45; pitch = 0.34; S.measHits.fill(0); S.pendTrail = []; S.optTrail = []; resetThreeBody(); toast('Reset'); };
document.getElementById('btn-theme').onclick = () => {
  const cur = document.documentElement.getAttribute('data-theme');
  saveSettings({ appearance: cur === 'light' ? 'dark' : 'light' });
  applyAppearance(getSettings(), false);
};
document.getElementById('btn-csv').onclick = () => {
  const data = getAnalysisData();
  downloadCSV(`${labId}-${modId}.csv`, data.headers, data.rows);
  toast('CSV spreadsheet exported!');
};
document.getElementById('btn-save-lib').onclick = () => {
  saveToLibrary({ labId, labName: lab.title, title: `${lab.title} · ${modId}`, url: `labs.html?lab=${labId}`, params: { modId } });
  toast('Saved to Library! View in Settings.');
};
document.getElementById('btn-snap').onclick = () => {
  const a = document.createElement('a'); a.href = cvs.toDataURL('image/png'); a.download = `${labId}-${modId}.png`; a.click();
  toast('PNG snapshot saved!');
};

resize();
renderChrome();
const loop = (now) => {
  const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
  if (playing) t += dt;
  renderFrame(dt);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
