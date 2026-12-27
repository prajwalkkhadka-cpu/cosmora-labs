import {
  CONST,
  BH_CATALOG,
  sliderToLogM,
  logMToSlider,
  fmtSci,
  fmtMassSolar,
  fmtLength,
  fmtTime,
  fmtTemp,
  computeBlackHoleProps,
  timeDilation,
  orbitalTimeDilation,
  gravitationalRedshift,
  properRadialDist,
  tidalForceG,
  effectivePotential,
  traceNullGeodesic,
  buildLensingLUT,
} from './physics.js';
import { CAMERA_PRESETS } from './renderer.js';

const EXP_META = {
  anatomy: {
    title: 'Black Hole Anatomy',
    tips: [
      ['Try:', 'Crank up Kerr Spin (a*) to see the oblate Ergosphere appear and the ISCO shrink inward!'],
      ['Toggle:', 'Switch the disk between Relativistic (Doppler + lensed) and Illustrative, or turn on Light trajectories.'],
      ['Ask:', 'Why does the left side of a spinning black hole disk glow brighter and bluer?'],
    ],
  },
  curvature: {
    title: 'Spacetime Curvature',
    tips: [
      ['Try:', 'Switch to Compare mode to see two Flamm paraboloids side by side, or enable Gravitational Waves!'],
      ['Drag:', 'Orbit to the Side view and toggle Probe mode to see why proper distance exceeds coordinate distance.'],
      ['Note:', 'Flamm’s paraboloid embeds curved equatorial space at one instant—not full 4D spacetime.'],
    ],
  },
  lensing: {
    title: 'Gravitational Lensing',
    tips: [
      ['Try:', 'Enable the Einstein Source and Shift+drag (or slide X/Y) directly behind the shadow to create an Einstein Ring!'],
      ['Compare:', 'Pick Compare mode and drag the vertical divider to contrast flat-space rays vs. exact General Relativity.'],
      ['Ask:', 'Why is the black hole shadow (~2.6 rₛ) larger than the event horizon (1.0 rₛ)?'],
    ],
  },
  time: {
    title: 'Time Dilation & Redshift',
    tips: [
      ['Try:', 'Drag the Probe radius toward 1.05 rₛ and watch the red clock almost freeze while the light wave shifts deep red!'],
      ['Listen:', 'Enable Audio (top right or press M) to hear both clocks tick out of sync in real time.'],
      ['Ask:', 'Does someone sitting near the horizon feel their own watch running slow?'],
    ],
  },
  orbits: {
    title: 'Relativistic Orbits',
    tips: [
      ['Click:', 'Click anywhere directly in the dark arena to launch your own test particle!'],
      ['Try:', 'Pick the Zoom-Whirl preset or toggle Swarm Mode to watch 12 particles simultaneously orbit, precess, or plunge.'],
      ['Watch:', 'Check the V_eff(r) potential curve in the panel to predict plunging vs. bound trajectories.'],
    ],
  },
  extreme: {
    title: 'Extreme Physics Lab',
    tips: [
      ['Try:', 'In Spaghettification, compare a 10 M☉ stellar hole vs. M87* at r = 1.05 rₛ—one shreds you, one is gentle!'],
      ['Switch:', 'Try Hawking Radiation with Primordial mass (10⁻¹⁸ M☉) to see a blazing gamma-ray evaporator.'],
      ['Explore:', 'In Frame-Dragging, watch the Penrose process extract rotational energy from the ergosphere.'],
    ],
  },
};

const QUIZZES = {
  anatomy: {
    q: 'For a non-rotating Schwarzschild black hole, where is the photon sphere located?',
    opts: ['At 1.0 rₛ (the event horizon)', 'At 1.5 rₛ (unstable circular light orbits)', 'At 3.0 rₛ (the ISCO)', 'At 2.6 rₛ (shadow edge)'],
    ans: 1,
    exp: 'Light can orbit unstably at r = 1.5 rₛ (3GM/c²). The black hole shadow appears larger (2.598 rₛ) because gravity bends grazing rays inward.',
  },
  curvature: {
    q: 'In Flamm’s paraboloid, what does the extra vertical depth represent?',
    opts: ['Actual physical direction down into hyperspace', 'A visualization of stretched proper radial distance', 'The gravitational potential well in Newton’s law', 'The path of time'],
    ans: 1,
    exp: 'The vertical axis is only an embedding dimension used to visualize that radial distance Δs along a spatial slice is longer than Δr.',
  },
  lensing: {
    q: 'When a distant star lies perfectly behind a Schwarzschild black hole, what image do we see?',
    opts: ['Nothing (it is completely blocked)', 'Two tiny dots', 'A complete glowing Einstein ring', 'A single magnified square'],
    ans: 2,
    exp: 'By spherical symmetry, light passes equally around every azimuth around the black hole, focusing into a bright ring called an Einstein ring.',
  },
  time: {
    q: 'As a photon climbs out from near the event horizon to a distant observer, what happens to its light?',
    opts: ['It speeds up above c', 'It slows down permanently', 'It loses energy and redshifts to longer wavelengths', 'It blueshifts to gamma rays'],
    ans: 2,
    exp: 'Light always travels locally at c, so losing energy against gravity stretches its wavelength (gravitational redshift) rather than slowing it down.',
  },
  orbits: {
    q: 'What is the closest stable circular orbit for massive matter around a non-rotating black hole?',
    opts: ['1.0 rₛ (horizon)', '1.5 rₛ (photon sphere)', '3.0 rₛ (ISCO)', '10.0 rₛ'],
    ans: 2,
    exp: 'Below the ISCO (3 rₛ = 6GM/c²), tiny perturbations cause massive particles to spiral straight into the event horizon.',
  },
  extreme: {
    q: 'At the event horizon itself, which black hole produces GENTLER tidal spaghettification on a human?',
    opts: ['A tiny 10 M☉ stellar black hole', 'A supermassive 6.5×10⁹ M☉ hole like M87*', 'Both are identical', 'Neither has tidal forces'],
    ans: 1,
    exp: 'Tidal force at the horizon scales as 1/M². You would be shredded thousands of km outside a stellar hole, yet glide intact across M87*’s horizon!',
  },
};

const FAQS = {
  anatomy: [
    ['What is the event horizon?', 'The one-way causal boundary where escape velocity reaches c. For Schwarzschild it sits at rₛ = 2GM/c²; spinning Kerr holes shrink r₊ down toward 0.5 rₛ.'],
    ['Why does spinning change the ISCO?', 'Frame-dragging sweeps spacetime forward. Matter orbiting WITH the spin (prograde) can survive stably as close as 0.5 rₛ at extremal spin!'],
    ['What is computed vs. illustrative?', 'Radii, geodesics, horizons, Doppler factors, and Hawking/tidal numbers use exact SI/GR formulas. Procedural plasma swirls and polar jets are illustrative visualizations.'],
  ],
  curvature: [
    ['Is spacetime really shaped like a funnel?', 'No. Flamm’s paraboloid embeds only the curved 2D equatorial spatial slice at one instant in time. Full gravity curves time far more strongly for slow-moving objects!'],
    ['What are gravitational waves?', 'Ripples in spacetime curvature traveling at c, stretching space along one axis while compressing the perpendicular axis (quadrupole pattern h₊).'],
  ],
  lensing: [
    ['How accurate is the ray tracer?', 'Every pixel integrates exact null geodesics in curved Schwarzschild geometry (with optional Kerr frame-dragging). The Outputs tab compares exact deflection against the weak-field 2rₛ/b formula.'],
    ['Why does the shadow look bigger than rₛ?', 'Because any photon arriving with impact parameter b < (3√3/2) rₛ ≈ 2.598 rₛ is captured!'],
  ],
  time: [
    ['Is GPS affected by this?', 'Yes! Earth’s weaker gravity at GPS altitude makes satellite clocks tick faster (+45 µs/day) while orbital speed slows them (−7 µs/day): net +38 µs/day corrected constantly.'],
    ['What about proper time?', 'An observer holding still near rₛ feels their own heartbeat and clock normally; they only see the rest of the universe fast-forwarding overhead.'],
  ],
  orbits: [
    ['Why do orbits precess into rosettes?', 'In Newton’s 1/r potential ellipses stay closed forever. GR adds an extra −1/r³ effective term that rotates the perihelion forward each orbit (famously explaining Mercury!).'],
    ['What is a zoom-whirl orbit?', 'When E sits just below the unstable peak of V_eff(r), a particle dives in, whips multiple tight loops near the photon sphere, then zooms back out.'],
  ],
  extreme: [
    ['How does Hawking radiation work?', 'Quantum field fluctuations near the horizon separate virtual modes: one carries negative energy inward (shrinking M), while its partner escapes as thermal radiation at T_H ∝ 1/M.'],
    ['What is the Penrose process?', 'Inside a spinning black hole’s ergosphere, no observer can stand still. Splitting an object lets one piece fall in with negative total energy while the survivor exits with MORE energy than before!'],
  ],
};

export function createInitialState() {
  return {
    experiment: 'anatomy',
    sideTab: 'parameters',
    playing: true,
    quality: 'auto',
    logM: 1.0,       // Default 10 M☉
    spin: 0.0,       // Kerr dimensionless a* [0..0.998]
    tipsOpen: false,
    presentMode: false,
    anatomy: {
      displayMode: 'cinematic',
      horizon: true,
      photonSphere: true,
      isco: true,
      ergosphere: true,
      disk: true,
      diskStyle: 'relativistic',
      doppler: true,
      jets: false,
      cutaway: false,
      rays: false,
      selectedB: 2.68,
      labels: true,
      scaleCompare: 'none',
    },
    curvature: {
      mode: 'geometry',
      radialExtent: 14,
      gridDensity: 24,
      exaggeration: 1.0,
      showRings: true,
      gravWave: false,
      compareRatio: 2.2,
      probeR: 3.5,
    },
    lensing: {
      mode: 'cinematic',
      camDist: 14.0,
      fov: 58,
      inclination: 14,
      sourceOn: false,
      sourceX: 0.0,
      sourceY: 0.0,
      showDisk: false,
      showDoppler: true,
      showJets: false,
      markShadow: true,
      splitPos: 0.5,
      testB: 3.2,
    },
    time: {
      probeR: 1.6,
      clockType: 'static',
      timeSpeed: 1.0,
      emitLambdaNm: 450,
    },
    orbits: {
      preset: 'rosette',
      r0: 8.5,
      L: 2.05,
      E: 0.96,
      signDr: -1,
      swarm: false,
    },
    extreme: {
      submode: 'spaghettification',
      probeR: 3.8,
    },
  };
}

export class LabUI {
  constructor(state, renderer, audio) {
    this.state = state;
    this.renderer = renderer;
    this.audio = audio;
    this.lutDiag = null;
    this.quizAnswered = {};
    this.bindStatic();
    this.loadFromHash();
    this.renderAll();
  }

  toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  bindStatic() {
    // Experiment tabs
    document.querySelectorAll('.exp-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchExperiment(btn.dataset.exp));
    });

    // Sidebar tabs
    document.querySelectorAll('.side-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.sideTab = btn.dataset.side;
        document.querySelectorAll('.side-tab').forEach((b) => {
          const active = b.dataset.side === this.state.sideTab;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.renderSidebar();
      });
    });

    // Play / Pause / Reset / Quality
    document.getElementById('btn-play').addEventListener('click', () => this.togglePlay());
    document.getElementById('btn-reset').addEventListener('click', () => {
      this.renderer.resetCameraAndSim();
      this.toast('View and simulation reset');
    });
    document.getElementById('sel-quality').addEventListener('change', (e) => {
      this.state.quality = e.target.value;
      this.renderer.resize();
      this.toast(`Quality: ${e.target.value}`);
    });

    // Tips toggle
    document.getElementById('btn-tips').addEventListener('click', () => {
      this.state.tipsOpen = !this.state.tipsOpen;
      this.renderTips();
    });

    // Header actions
    document.getElementById('btn-audio').addEventListener('click', () => {
      const on = this.audio.toggle();
      document.getElementById('btn-audio').setAttribute('aria-pressed', String(on));
      this.toast(on ? 'Cosmic sonification ON' : 'Audio muted');
    });

    document.getElementById('btn-theme').addEventListener('click', () => {
      const html = document.documentElement;
      const next = html.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      html.setAttribute('data-theme', next);
      this.toast(`Theme: ${next}`);
    });

    document.getElementById('btn-toggle-panel').addEventListener('click', () => {
      const sb = document.getElementById('sidebar');
      const collapsed = sb.classList.toggle('collapsed');
      document.getElementById('btn-toggle-panel').setAttribute('aria-expanded', String(!collapsed));
      setTimeout(() => this.renderer.resize(), 220);
    });

    document.getElementById('btn-present').addEventListener('click', () => this.togglePresent());
    document.getElementById('btn-exit-present').addEventListener('click', () => this.togglePresent(false));

    // Guide modal
    const guide = document.getElementById('guide-modal');
    document.getElementById('btn-guide').addEventListener('click', () => guide.classList.remove('hidden'));
    document.getElementById('btn-close-guide').addEventListener('click', () => guide.classList.add('hidden'));
    document.getElementById('btn-start-exploring').addEventListener('click', () => guide.classList.add('hidden'));
    guide.addEventListener('click', (e) => { if (e.target === guide) guide.classList.add('hidden'); });

    // Share modal
    const share = document.getElementById('share-modal');
    document.getElementById('btn-share').addEventListener('click', () => {
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(this.state))));
      const url = `${location.origin}${location.pathname}#s=${encoded}`;
      document.getElementById('share-url-input').value = url;
      share.classList.remove('hidden');
    });
    document.getElementById('btn-close-share').addEventListener('click', () => share.classList.add('hidden'));
    share.addEventListener('click', (e) => { if (e.target === share) share.classList.add('hidden'); });
    document.getElementById('btn-copy-url').addEventListener('click', async () => {
      const input = document.getElementById('share-url-input');
      input.select();
      try { await navigator.clipboard.writeText(input.value); } catch {}
      this.toast('Share link copied!');
    });
    document.getElementById('btn-download-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `black-hole-setup-${this.state.experiment}.json`;
      a.click();
      this.toast('Setup JSON downloaded');
    });
    document.getElementById('input-load-json').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          Object.assign(this.state, parsed);
          this.renderAll();
          share.classList.add('hidden');
          this.toast('Setup loaded!');
        } catch {
          this.toast('Invalid JSON file');
        }
      };
      reader.readAsText(file);
    });

    // High-res Snapshot PNG export (composites WebGL2 + Canvas2D overlay!)
    document.getElementById('btn-snapshot').addEventListener('click', () => this.saveSnapshot());

    // Split comparison divider drag
    const divider = document.getElementById('compare-divider');
    let dragDiv = false;
    divider.addEventListener('pointerdown', (e) => { dragDiv = true; e.stopPropagation(); });
    window.addEventListener('pointermove', (e) => {
      if (!dragDiv) return;
      const rect = this.renderer.ovCanvas.parentElement.getBoundingClientRect();
      const pos = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
      this.state.lensing.splitPos = pos;
      divider.style.left = `${pos * 100}%`;
    });
    window.addEventListener('pointerup', () => { dragDiv = false; });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, select, textarea')) return;
      const keys = { '1': 'anatomy', '2': 'curvature', '3': 'lensing', '4': 'time', '5': 'orbits', '6': 'extreme' };
      if (keys[e.key]) { this.switchExperiment(keys[e.key]); return; }
      if (e.key === ' ') { e.preventDefault(); this.togglePlay(); }
      else if (e.key.toLowerCase() === 'r') { this.renderer.resetCameraAndSim(); this.toast('Reset'); }
      else if (e.key.toLowerCase() === 'm') { document.getElementById('btn-audio').click(); }
      else if (e.key.toLowerCase() === 'c') { this.togglePresent(); }
      else if (e.key === '?') { guide.classList.toggle('hidden'); }
      else if (e.key === 'Escape') {
        guide.classList.add('hidden');
        share.classList.add('hidden');
        if (this.state.presentMode) this.togglePresent(false);
      }
    });
  }

  loadFromHash() {
    if (!location.hash.startsWith('#s=')) return;
    try {
      const json = decodeURIComponent(escape(atob(location.hash.slice(3))));
      const parsed = JSON.parse(json);
      Object.assign(this.state, parsed);
    } catch {}
  }

  saveSnapshot() {
    const out = document.createElement('canvas');
    out.width = this.renderer.ovCanvas.width;
    out.height = this.renderer.ovCanvas.height;
    const c = out.getContext('2d');
    if (this.renderer.shader.ok) {
      c.drawImage(this.renderer.glCanvas, 0, 0, out.width, out.height);
    } else {
      c.fillStyle = '#07070c';
      c.fillRect(0, 0, out.width, out.height);
    }
    c.drawImage(this.renderer.ovCanvas, 0, 0, out.width, out.height);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `black-hole-${this.state.experiment}-${Date.now()}.png`;
    a.click();
    this.toast('Snapshot saved!');
  }

  togglePlay() {
    this.state.playing = !this.state.playing;
    document.getElementById('play-icon').textContent = this.state.playing ? '❚❚' : '▶';
    document.getElementById('play-label').textContent = this.state.playing ? 'Pause' : 'Play';
  }

  togglePresent(force) {
    this.state.presentMode = force !== undefined ? force : !this.state.presentMode;
    document.getElementById('app').classList.toggle('present-mode', this.state.presentMode);
    document.getElementById('btn-exit-present').classList.toggle('hidden', !this.state.presentMode);
    document.getElementById('btn-present').setAttribute('aria-pressed', String(this.state.presentMode));
    setTimeout(() => this.renderer.resize(), 60);
  }

  switchExperiment(exp) {
    this.state.experiment = exp;
    document.querySelectorAll('.exp-tab').forEach((b) => {
      const active = b.dataset.exp === exp;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    const list = CAMERA_PRESETS[exp] || CAMERA_PRESETS.anatomy;
    this.renderer.setCameraPreset(list[0]);
    document.getElementById('probe-badge').classList.add('hidden');
    if (exp === 'lensing' && !this.lutDiag) {
      this.lutDiag = buildLensingLUT(512);
    }
    if (exp === 'extreme' && this.state.extreme.submode === 'kerr' && this.state.spin < 0.2) {
      this.state.spin = 0.85;
    }
    this.renderAll();
  }

  renderAll() {
    this.renderMetricBadge();
    this.renderTips();
    this.renderCameraBar();
    this.renderLegend();
    this.renderCompareDivider();
    this.renderSidebar();
  }

  renderMetricBadge() {
    const el = document.getElementById('metric-badge');
    if (!el) return;
    el.textContent = this.state.spin > 0.02
      ? `Kerr · Rotating (a* = ${this.state.spin.toFixed(2)})`
      : 'Schwarzschild · Non-rotating';
  }

  renderTips() {
    const meta = EXP_META[this.state.experiment];
    document.getElementById('hud-exp-title').textContent = meta.title;
    const btn = document.getElementById('btn-tips');
    const card = document.getElementById('tips-card');
    btn.textContent = this.state.tipsOpen ? 'Hide tips' : 'Show tips';
    btn.setAttribute('aria-expanded', String(this.state.tipsOpen));
    card.classList.toggle('hidden', !this.state.tipsOpen);
    card.innerHTML = meta.tips.map(([k, v]) => `<p><strong>${k}</strong> ${v}</p>`).join('');
  }

  renderCameraBar() {
    const bar = document.getElementById('camera-bar');
    const list = CAMERA_PRESETS[this.state.experiment] || [];
    if (list.length <= 1) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = list.map((p, i) => `<button class="cam-btn ${i === 0 ? 'active' : ''}" data-id="${p.id}">${p.label}</button>`).join('');
    bar.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        bar.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const preset = list.find((p) => p.id === btn.dataset.id);
        if (preset) {
          this.renderer.setCameraPreset(preset);
          if (this.state.experiment === 'lensing') {
            this.state.lensing.camDist = preset.dist;
            this.state.lensing.inclination = Math.round((preset.pitch * 180) / Math.PI);
          }
        }
      });
    });
  }

  renderCompareDivider() {
    const show = this.state.experiment === 'lensing' && this.state.lensing.mode === 'compare';
    const d = document.getElementById('compare-divider');
    d.classList.toggle('hidden', !show);
    if (show) d.style.left = `${this.state.lensing.splitPos * 100}%`;
  }

  renderLegend() {
    const leg = document.getElementById('hud-legend');
    const exp = this.state.experiment;
    if (exp === 'anatomy' && this.state.anatomy.rays) {
      leg.innerHTML = `<div class="legend-lines">
        <span class="legend-line-item"><span class="swatch-line" style="background:#ea5e56"></span>Captured</span>
        <span class="legend-line-item"><span class="swatch-line swatch-dashed"></span>Escapes</span>
        <span class="legend-line-item"><span class="swatch-line" style="background:#fff"></span>Selected ray (b = ${this.state.anatomy.selectedB.toFixed(2)} rₛ)</span>
      </div>`;
    } else if (exp === 'anatomy') {
      const dop = this.state.anatomy.diskStyle === 'relativistic' && this.state.anatomy.doppler;
      leg.innerHTML = `
        <span class="legend-gradient ${dop ? 'legend-gradient-doppler' : ''}"></span>
        <span>${dop ? 'Relativistic Doppler disk: approaching blue-shifted &amp; brighter, receding red-shifted.' : 'Accretion disk temperature profile T ∝ r⁻³/⁴ (hotter inner edge).'}</span>`;
    } else if (exp === 'curvature') {
      leg.innerHTML = `<span>Flamm’s paraboloid: z = 2√(rₛ(r − rₛ)). Shows spatial curvature at one instant in time.</span>`;
    } else if (exp === 'lensing') {
      leg.innerHTML = `<span>GPU exact null-geodesic ray marcher. Shift+drag on canvas to steer the Einstein source.</span>`;
    } else if (exp === 'time') {
      leg.innerHTML = `<span>Gravitational time dilation dτ/dt = √(1 − rₛ/r) &amp; photon redshift z = (1 − rₛ/r)⁻¹/² − 1.</span>`;
    } else if (exp === 'orbits') {
      leg.innerHTML = `<div class="legend-lines">
        <span class="legend-line-item"><span class="swatch-line" style="background:#f5c16c"></span>Bound</span>
        <span class="legend-line-item"><span class="swatch-line" style="background:#ea5e56"></span>Plunge</span>
        <span class="legend-line-item"><span class="swatch-line" style="background:#57d6e6"></span>Escape</span>
      </div>`;
    } else {
      leg.innerHTML = `<span>Extreme physics: tidal spaghettification, Hawking quantum evaporation &amp; Kerr energy extraction.</span>`;
    }
  }

  renderSidebar() {
    const body = document.getElementById('side-body');
    const props = computeBlackHoleProps(this.state.logM, this.state.spin);

    if (this.state.sideTab === 'outputs') {
      this.renderOutputs(body, props);
      return;
    }
    if (this.state.sideTab === 'learn') {
      this.renderLearn(body);
      return;
    }

    // Shared Mass + Kerr Spin section
    const massSliderVal = logMToSlider(this.state.logM);
    const catalogPills = BH_CATALOG.slice(1).map((c) => {
      const act = Math.abs(this.state.logM - c.logM) < 0.08;
      return `<button class="preset-btn ${act ? 'active' : ''}" data-logm="${c.logM}" title="${c.desc}">${c.label.split(' · ')[0]}</button>`;
    }).join('');

    let html = `
      <div class="section">
        <p class="eyebrow">Mass &amp; Spin (Kerr Metric)</p>
        <div class="slider-group">
          <div class="field-label"><span>Black hole mass</span><span class="field-val" id="val-mass">${fmtMassSolar(this.state.logM)}</span></div>
          <input id="sl-mass" type="range" min="0" max="1" step="0.001" value="${massSliderVal}" />
          <p class="field-hint">${fmtSci(props.M_kg, 3)} kg · rₛ = ${fmtLength(props.r_s)}</p>
          <div class="preset-grid">${catalogPills}</div>
        </div>
        <div class="slider-group" style="margin-top:12px">
          <div class="field-label"><span>Kerr spin parameter (a*)</span><span class="field-val" id="val-spin">${this.state.spin.toFixed(2)}</span></div>
          <input id="sl-spin" type="range" min="0" max="0.998" step="0.002" value="${this.state.spin}" />
          <p class="field-hint">${this.state.spin > 0.02 ? 'Frame-dragging active: ergosphere &amp; prograde ISCO shift inward!' : '0.00 = Schwarzschild (non-rotating). Raise to spin up!'}</p>
        </div>
      </div>`;

    // Experiment-specific controls
    const exp = this.state.experiment;
    if (exp === 'anatomy') html += this.anatomyControls();
    else if (exp === 'curvature') html += this.curvatureControls();
    else if (exp === 'lensing') html += this.lensingControls();
    else if (exp === 'time') html += this.timeControls(props);
    else if (exp === 'orbits') html += this.orbitsControls();
    else if (exp === 'extreme') html += this.extremeControls(props);

    body.innerHTML = html;
    this.wireControls(body);
    if (exp === 'orbits') this.drawVeffPlot();
  }

  anatomyControls() {
    const s = this.state.anatomy;
    return `
      <div class="section">
        <p class="eyebrow">Display Mode</p>
        <div class="seg-group" data-bind="anatomy.displayMode">
          <button class="seg-btn ${s.displayMode === 'cinematic' ? 'active' : ''}" data-val="cinematic">Cinematic</button>
          <button class="seg-btn ${s.displayMode === 'scientific' ? 'active' : ''}" data-val="scientific">Scientific</button>
          <button class="seg-btn ${s.displayMode === 'geometry' ? 'active' : ''}" data-val="geometry">Geometry</button>
        </div>
        <div class="seg-group" data-bind="anatomy.diskStyle">
          <button class="seg-btn ${s.diskStyle === 'relativistic' ? 'active' : ''}" data-val="relativistic">Relativistic Disk</button>
          <button class="seg-btn ${s.diskStyle === 'illustrative' ? 'active' : ''}" data-val="illustrative">Illustrative Disk</button>
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Scale comparison silhouette</span></div>
          <select class="field-select" data-select="anatomy.scaleCompare">
            <option value="none" ${s.scaleCompare === 'none' ? 'selected' : ''}>None</option>
            <option value="neutron" ${s.scaleCompare === 'neutron' ? 'selected' : ''}>Neutron Star (r = 12 km)</option>
            <option value="earth" ${s.scaleCompare === 'earth' ? 'selected' : ''}>Earth (r = 6,371 km)</option>
            <option value="sun" ${s.scaleCompare === 'sun' ? 'selected' : ''}>Sun (r = 695,700 km)</option>
            <option value="mercury" ${s.scaleCompare === 'mercury' ? 'selected' : ''}>Mercury’s Orbit (0.39 AU)</option>
          </select>
        </div>
      </div>
      <div class="section">
        <p class="eyebrow">Layers &amp; Physics</p>
        ${this.toggleHTML('anatomy.horizon', 'Event-horizon boundary', 'Outer causal boundary r₊', s.horizon)}
        ${this.toggleHTML('anatomy.photonSphere', 'Photon sphere', 'Unstable light orbit wireframe', s.photonSphere)}
        ${this.toggleHTML('anatomy.isco', 'ISCO ring', 'Innermost stable circular orbit', s.isco)}
        ${this.toggleHTML('anatomy.ergosphere', 'Ergosphere (Kerr)', 'Frame-dragging static limit (a* > 0)', s.ergosphere)}
        ${this.toggleHTML('anatomy.disk', 'Accretion disk', 'Swirling hot plasma torus', s.disk)}
        ${this.toggleHTML('anatomy.doppler', 'Doppler beaming &amp; redshift', 'Bright blue approaching, dim red receding', s.doppler)}
        ${this.toggleHTML('anatomy.jets', 'Relativistic polar jets', 'Blandford-Znajek ionized plasma beams', s.jets)}
        ${this.toggleHTML('anatomy.cutaway', 'Singularity cutaway', 'Inner Cauchy horizon &amp; ring/point singularity', s.cutaway)}
        ${this.toggleHTML('anatomy.rays', 'Light trajectories (RK4)', 'Exact equatorial null geodesics', s.rays)}
        ${s.rays ? `<div class="slider-group" style="margin-top:8px">
          <div class="field-label"><span>Selected ray impact b</span><span class="field-val">${s.selectedB.toFixed(2)} rₛ</span></div>
          <input type="range" min="1.2" max="6.0" step="0.02" value="${s.selectedB}" data-slider="anatomy.selectedB" />
        </div>` : ''}
        ${this.toggleHTML('anatomy.labels', 'Labels and measurements', 'Live SI readouts on canvas', s.labels)}
      </div>`;
  }

  curvatureControls() {
    const s = this.state.curvature;
    return `
      <div class="section">
        <p class="eyebrow">Embedding Mode</p>
        <div class="seg-group" data-bind="curvature.mode">
          <button class="seg-btn ${s.mode === 'geometry' ? 'active' : ''}" data-val="geometry">Geometry</button>
          <button class="seg-btn ${s.mode === 'compare' ? 'active' : ''}" data-val="compare">Compare</button>
          <button class="seg-btn ${s.mode === 'probe' ? 'active' : ''}" data-val="probe">Probe</button>
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Radial extent</span><span class="field-val">${s.radialExtent} rₛ</span></div>
          <input type="range" min="6" max="20" step="1" value="${s.radialExtent}" data-slider="curvature.radialExtent" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Grid density</span><span class="field-val">${s.gridDensity}</span></div>
          <input type="range" min="12" max="36" step="2" value="${s.gridDensity}" data-slider="curvature.gridDensity" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Vertical exaggeration</span><span class="field-val">×${s.exaggeration.toFixed(2)}</span></div>
          <input type="range" min="0.4" max="2.2" step="0.05" value="${s.exaggeration}" data-slider="curvature.exaggeration" />
        </div>
        ${s.mode === 'compare' ? `<div class="slider-group">
          <div class="field-label"><span>Second mass ratio</span><span class="field-val">${s.compareRatio.toFixed(1)}×</span></div>
          <input type="range" min="0.4" max="3.5" step="0.1" value="${s.compareRatio}" data-slider="curvature.compareRatio" />
        </div>` : ''}
        ${s.mode === 'probe' ? `<div class="slider-group">
          <div class="field-label"><span>Probe radius r</span><span class="field-val">${s.probeR.toFixed(1)} rₛ</span></div>
          <input type="range" min="1.1" max="12" step="0.1" value="${s.probeR}" data-slider="curvature.probeR" />
        </div>` : ''}
        ${this.toggleHTML('curvature.showRings', 'Horizon, photon sphere &amp; ISCO', 'Highlight key radii on the funnel', s.showRings)}
        ${this.toggleHTML('curvature.gravWave', 'Gravitational wave ripples', 'Animated quadrupole h₊ spacetime wave', s.gravWave)}
      </div>`;
  }

  lensingControls() {
    const s = this.state.lensing;
    return `
      <div class="section">
        <p class="eyebrow">Lensing Mode</p>
        <div class="seg-group" data-bind="lensing.mode">
          <button class="seg-btn ${s.mode === 'cinematic' ? 'active' : ''}" data-val="cinematic">Cinematic</button>
          <button class="seg-btn ${s.mode === 'raytracing' ? 'active' : ''}" data-val="raytracing">Ray tracing</button>
          <button class="seg-btn ${s.mode === 'compare' ? 'active' : ''}" data-val="compare">Compare</button>
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Camera distance</span><span class="field-val">${s.camDist.toFixed(1)} rₛ</span></div>
          <input type="range" min="5" max="32" step="0.5" value="${s.camDist}" data-slider="lensing.camDist" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Field of view</span><span class="field-val">${s.fov}°</span></div>
          <input type="range" min="32" max="90" step="1" value="${s.fov}" data-slider="lensing.fov" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Inclination</span><span class="field-val">${s.inclination}°</span></div>
          <input type="range" min="-60" max="60" step="1" value="${s.inclination}" data-slider="lensing.inclination" />
        </div>
      </div>
      <div class="section">
        <p class="eyebrow">Einstein Ring Source</p>
        ${this.toggleHTML('lensing.sourceOn', 'Show background quasar', 'Center it for an Einstein ring!', s.sourceOn)}
        ${s.sourceOn ? `
        <div class="slider-group">
          <div class="field-label"><span>Source X offset</span><span class="field-val">${s.sourceX.toFixed(2)}</span></div>
          <input type="range" min="-0.45" max="0.45" step="0.01" value="${s.sourceX}" data-slider="lensing.sourceX" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Source Y offset</span><span class="field-val">${s.sourceY.toFixed(2)}</span></div>
          <input type="range" min="-0.45" max="0.45" step="0.01" value="${s.sourceY}" data-slider="lensing.sourceY" />
        </div>` : ''}
        ${this.toggleHTML('lensing.showDisk', 'Add lensed accretion disk', 'Combine stars + Doppler plasma', s.showDisk)}
        ${this.toggleHTML('lensing.showJets', 'Add relativistic jets', 'Polar plasma beams', s.showJets)}
        ${this.toggleHTML('lensing.markShadow', 'Mark shadow edge (bᶜ)', '2.598 rₛ critical boundary', s.markShadow)}
        ${s.mode === 'raytracing' ? `<div class="slider-group" style="margin-top:8px">
          <div class="field-label"><span>Deflection probe ray b</span><span class="field-val">${s.testB.toFixed(2)} rₛ</span></div>
          <input type="range" min="1.5" max="10" step="0.05" value="${s.testB}" data-slider="lensing.testB" />
        </div>` : ''}
      </div>`;
  }

  timeControls(props) {
    const s = this.state.time;
    const f = s.clockType === 'orbital' ? orbitalTimeDilation(s.probeR) : timeDilation(s.probeR);
    const earthPerHour = f > 0.0001 ? 1 / f : Infinity;
    return `
      <div class="section">
        <p class="eyebrow">Clock &amp; Redshift</p>
        <div class="seg-group" data-bind="time.clockType">
          <button class="seg-btn ${s.clockType === 'static' ? 'active' : ''}" data-val="static">Hovering (static)</button>
          <button class="seg-btn ${s.clockType === 'orbital' ? 'active' : ''}" data-val="orbital">Circular orbit</button>
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Probe radius r</span><span class="field-val">${s.probeR.toFixed(2)} rₛ</span></div>
          <input type="range" min="${s.clockType === 'orbital' ? 1.55 : 1.02}" max="18" step="0.02" value="${s.probeR}" data-slider="time.probeR" />
          <p class="field-hint">1 hour at the probe = <strong>${Number.isFinite(earthPerHour) ? earthPerHour.toFixed(2) : '∞'} hours</strong> for a distant observer!</p>
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Emitted wavelength λ₀</span><span class="field-val">${s.emitLambdaNm} nm</span></div>
          <input type="range" min="390" max="680" step="5" value="${s.emitLambdaNm}" data-slider="time.emitLambdaNm" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Simulation clock speed</span><span class="field-val">×${s.timeSpeed.toFixed(1)}</span></div>
          <input type="range" min="0.5" max="6" step="0.5" value="${s.timeSpeed}" data-slider="time.timeSpeed" />
        </div>
      </div>`;
  }

  orbitsControls() {
    const s = this.state.orbits;
    return `
      <div class="section">
        <p class="eyebrow">Trajectory Presets</p>
        <div class="preset-grid">
          <button class="preset-btn ${s.preset === 'circular' ? 'active' : ''}" data-orbit-preset="circular">Circular</button>
          <button class="preset-btn ${s.preset === 'rosette' ? 'active' : ''}" data-orbit-preset="rosette">Precession</button>
          <button class="preset-btn ${s.preset === 'zoomwhirl' ? 'active' : ''}" data-orbit-preset="zoomwhirl">Zoom-Whirl</button>
          <button class="preset-btn ${s.preset === 'plunge' ? 'active' : ''}" data-orbit-preset="plunge">Plunge</button>
          <button class="preset-btn ${s.preset === 'escape' ? 'active' : ''}" data-orbit-preset="escape">Escape</button>
        </div>
        <div class="slider-group" style="margin-top:12px">
          <div class="field-label"><span>Start radius r₀</span><span class="field-val">${s.r0.toFixed(1)} rₛ</span></div>
          <input type="range" min="2.5" max="14" step="0.1" value="${s.r0}" data-slider="orbits.r0" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Angular momentum L</span><span class="field-val">${s.L.toFixed(2)} rₛc</span></div>
          <input type="range" min="1.2" max="3.4" step="0.02" value="${s.L}" data-slider="orbits.L" />
        </div>
        <div class="slider-group">
          <div class="field-label"><span>Specific energy E</span><span class="field-val">${s.E.toFixed(3)}</span></div>
          <input type="range" min="0.88" max="1.15" step="0.002" value="${s.E}" data-slider="orbits.E" />
        </div>
        ${this.toggleHTML('orbits.swarm', 'Swarm mode (12 particles)', 'Compare diverging fates at once', s.swarm)}
        <button class="btn-secondary btn-block" id="btn-clear-custom">Clear clicked particles</button>
      </div>
      <div class="section">
        <p class="eyebrow">Effective Potential <span style="text-transform:none">V<sub>eff</sub>(r)</span></p>
        <div class="mini-plot-wrap"><canvas id="veff-canvas" width="320" height="128"></canvas></div>
        <p class="field-hint">Dashed coral line = particle energy E. Orbits bounce between walls where E = V<sub>eff</sub>.</p>
      </div>`;
  }

  extremeControls(props) {
    const s = this.state.extreme;
    return `
      <div class="section">
        <p class="eyebrow">Extreme Phenomena</p>
        <div class="seg-group" data-bind="extreme.submode">
          <button class="seg-btn ${s.submode === 'spaghettification' ? 'active' : ''}" data-val="spaghettification">Tidal</button>
          <button class="seg-btn ${s.submode === 'hawking' ? 'active' : ''}" data-val="hawking">Hawking</button>
          <button class="seg-btn ${s.submode === 'kerr' ? 'active' : ''}" data-val="kerr">Penrose</button>
        </div>
        ${s.submode === 'spaghettification' ? `
          <div class="slider-group">
            <div class="field-label"><span>Astronaut radius r</span><span class="field-val">${s.probeR.toFixed(2)} rₛ</span></div>
            <input type="range" min="1.05" max="12" step="0.05" value="${s.probeR}" data-slider="extreme.probeR" />
          </div>
          <p class="field-hint">Try clicking <strong>M87*</strong> or <strong>TON 618</strong> above, then drag to r = 1.05 rₛ!</p>` : ''}
        ${s.submode === 'hawking' ? `
          <p class="field-hint">Standard stellar holes are far colder than the 2.7 K cosmic microwave background. Try a tiny primordial mass below:</p>
          <div class="preset-grid">
            <button class="preset-btn ${this.state.logM < -15 ? 'active' : ''}" data-logm="-18">Primordial (10⁻¹⁸ M☉)</button>
            <button class="preset-btn ${Math.abs(this.state.logM + 10) < 0.5 ? 'active' : ''}" data-logm="-10">Moon-mass</button>
            <button class="preset-btn ${Math.abs(this.state.logM - 1) < 0.2 ? 'active' : ''}" data-logm="1">Stellar (10 M☉)</button>
          </div>
          <div class="metric-list" style="margin-top:10px">
            <div class="metric-row"><span class="metric-name">Temperature T<sub>H</sub></span><span class="metric-val highlight">${fmtTemp(props.T_H)}</span></div>
            <div class="metric-row"><span class="metric-name">Luminosity P<sub>H</sub></span><span class="metric-val cyan">${fmtSci(props.hawkingPower, 3)} W</span></div>
            <div class="metric-row"><span class="metric-name">Evaporation time</span><span class="metric-val gold">${fmtTime(props.evapTime)}</span></div>
          </div>` : ''}
        ${s.submode === 'kerr' ? `
          <p class="field-hint">Inside the purple <strong>ergosphere</strong>, space is dragged faster than c relative to distant observers. A particle splitting here can eject more energy than it brought in!</p>
          <div class="metric-list" style="margin-top:10px">
            <div class="metric-row"><span class="metric-name">Spin parameter a*</span><span class="metric-val highlight">${this.state.spin.toFixed(3)}</span></div>
            <div class="metric-row"><span class="metric-name">Max extractable energy</span><span class="metric-val green">${(props.maxExtractableFrac * 100).toFixed(2)}% Mc²</span></div>
            <div class="metric-row"><span class="metric-name">Prograde ISCO</span><span class="metric-val cyan">${props.rIscoProOverRs.toFixed(2)} rₛ</span></div>
          </div>` : ''}
      </div>`;
  }

  toggleHTML(path, title, desc, checked) {
    return `
      <label class="toggle-row">
        <span class="toggle-text">
          <span class="toggle-title">${title}</span>
          <span class="toggle-desc">${desc}</span>
        </span>
        <input class="toggle-input" type="checkbox" data-toggle="${path}" ${checked ? 'checked' : ''} />
      </label>`;
  }

  setPath(path, value) {
    const parts = path.split('.');
    let obj = this.state;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
  }

  wireControls(body) {
    // Mass slider & presets
    const slMass = body.querySelector('#sl-mass');
    if (slMass) {
      slMass.addEventListener('input', (e) => {
        this.state.logM = sliderToLogM(parseFloat(e.target.value));
        body.querySelector('#val-mass').textContent = fmtMassSolar(this.state.logM);
        const p = computeBlackHoleProps(this.state.logM, this.state.spin);
        slMass.nextElementSibling.textContent = `${fmtSci(p.M_kg, 3)} kg · rₛ = ${fmtLength(p.r_s)}`;
      });
      slMass.addEventListener('change', () => this.renderSidebar());
    }

    const slSpin = body.querySelector('#sl-spin');
    if (slSpin) {
      slSpin.addEventListener('input', (e) => {
        this.state.spin = parseFloat(e.target.value);
        body.querySelector('#val-spin').textContent = this.state.spin.toFixed(2);
        this.renderMetricBadge();
      });
      slSpin.addEventListener('change', () => this.renderSidebar());
    }

    body.querySelectorAll('[data-logm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.logM = parseFloat(btn.dataset.logm);
        this.renderAll();
      });
    });

    // Segmented controls
    body.querySelectorAll('.seg-group').forEach((grp) => {
      const path = grp.dataset.bind;
      grp.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setPath(path, btn.dataset.val);
          if (path === 'extreme.submode' && btn.dataset.val === 'kerr' && this.state.spin < 0.25) {
            this.state.spin = 0.85;
          }
          if (path === 'curvature.mode' && btn.dataset.val === 'compare') {
            this.renderer.cam.tDist = 33.5;
            this.renderer.cam.tPitch = 0.56;
          }
          this.renderAll();
        });
      });
    });

    // Toggles
    body.querySelectorAll('[data-toggle]').forEach((inp) => {
      inp.addEventListener('change', () => {
        this.setPath(inp.dataset.toggle, inp.checked);
        this.renderLegend();
        this.renderSidebar();
      });
    });

    // Selects
    body.querySelectorAll('[data-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        this.setPath(sel.dataset.select, sel.value);
      });
    });

    // Sliders
    body.querySelectorAll('[data-slider]').forEach((sl) => {
      sl.addEventListener('input', () => {
        const val = parseFloat(sl.value);
        this.setPath(sl.dataset.slider, val);
        const span = sl.previousElementSibling?.querySelector('.field-val');
        if (span) {
          span.textContent = sl.dataset.slider === 'lensing.fov' || sl.dataset.slider === 'lensing.inclination'
            ? `${val}°`
            : sl.dataset.slider === 'time.emitLambdaNm' ? `${val} nm`
            : sl.dataset.slider === 'orbits.E' ? val.toFixed(3)
            : sl.dataset.slider === 'curvature.exaggeration' || sl.dataset.slider === 'time.timeSpeed' ? `×${val.toFixed(2)}`
            : sl.dataset.slider === 'curvature.radialExtent' ? `${val} rₛ`
            : sl.dataset.slider === 'curvature.gridDensity' ? `${val}`
            : sl.dataset.slider.includes('source') ? val.toFixed(2)
            : `${val.toFixed(2)} rₛ`;
        }
        if (sl.dataset.slider.startsWith('orbits.')) this.drawVeffPlot();
        this.renderLegend();
      });
    });

    // Orbit presets
    const orbitPresets = {
      circular: { r0: 6.0, L: 1.84, E: 0.949, signDr: 0 },
      rosette: { r0: 8.5, L: 2.05, E: 0.96, signDr: -1 },
      zoomwhirl: { r0: 10.0, L: 1.90, E: 0.972, signDr: -1 },
      plunge: { r0: 8.0, L: 1.55, E: 0.97, signDr: -1 },
      escape: { r0: 10.0, L: 2.35, E: 1.05, signDr: -1 },
    };
    body.querySelectorAll('[data-orbit-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.orbitPreset;
        Object.assign(this.state.orbits, orbitPresets[key], { preset: key });
        this.renderSidebar();
      });
    });

    const clrBtn = body.querySelector('#btn-clear-custom');
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        this.renderer.customParticles = [];
        this.toast('Cleared custom particles');
      });
    }
  }

  drawVeffPlot() {
    const cvs = document.getElementById('veff-canvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    ctx.clearRect(0, 0, w, h);

    const { L, E, r0 } = this.state.orbits;
    const rMin = 1.05, rMax = 16;
    const vMin = 0.72, vMax = 1.25;
    const xOf = (r) => 20 + ((r - rMin) / (rMax - rMin)) * (w - 30);
    const yOf = (v) => h - 18 - ((v - vMin) / (vMax - vMin)) * (h - 28);

    // Axes
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, 8);
    ctx.lineTo(20, h - 18);
    ctx.lineTo(w - 8, h - 18);
    ctx.stroke();

    // Effective potential curve
    ctx.strokeStyle = '#f5c16c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const r = rMin + (i / 100) * (rMax - rMin);
      const v = effectivePotential(r, L);
      const x = xOf(r), y = Math.max(4, Math.min(h - 18, yOf(v)));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Particle energy E line
    const ey = yOf(E);
    ctx.strokeStyle = '#ea5e56';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(20, ey);
    ctx.lineTo(w - 8, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    // Current particle start marker
    const px = xOf(r0);
    ctx.fillStyle = '#57d6e6';
    ctx.beginPath();
    ctx.arc(px, Math.max(6, Math.min(h - 18, ey)), 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9298ac';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText('1rₛ', 16, h - 5);
    ctx.fillText('16rₛ', w - 34, h - 5);
    ctx.fillStyle = '#ea5e56';
    ctx.fillText(`E=${E.toFixed(3)}`, 26, Math.max(12, ey - 4));
  }

  renderOutputs(body, props) {
    const comp = [
      ['Earth radius', props.r_s / CONST.R_EARTH],
      ['Sun radius', props.r_s / CONST.R_SUN],
      ['1 Astronomical Unit', props.r_s / CONST.AU],
    ];
    const testRay = traceNullGeodesic(this.state.lensing.testB, 60, 2000, 0.018);

    body.innerHTML = `
      <div class="section">
        <p class="eyebrow">Calculated From Mass &amp; Spin</p>
        <div class="metric-list">
          <div class="metric-row"><span class="metric-name">Mass M</span><span class="metric-val highlight">${fmtMassSolar(props.logM)}</span></div>
          <div class="metric-row"><span class="metric-name">Schwarzschild rₛ = 2GM/c²</span><span class="metric-val">${fmtLength(props.r_s)}</span></div>
          <div class="metric-row"><span class="metric-name">Outer horizon r₊</span><span class="metric-val">${fmtLength(props.rPlusOverRs * props.r_s)} (${props.rPlusOverRs.toFixed(3)} rₛ)</span></div>
          <div class="metric-row"><span class="metric-name">Photon sphere (prograde)</span><span class="metric-val gold">${fmtLength(props.rPhProOverRs * props.r_s)} (${props.rPhProOverRs.toFixed(2)} rₛ)</span></div>
          <div class="metric-row"><span class="metric-name">ISCO (prograde / retro)</span><span class="metric-val cyan">${props.rIscoProOverRs.toFixed(2)} / ${props.rIscoRetroOverRs.toFixed(2)} rₛ</span></div>
          <div class="metric-row"><span class="metric-name">Shadow edge (Schwarzschild bᶜ)</span><span class="metric-val">${fmtLength(props.bCrit)}</span></div>
          <div class="metric-row"><span class="metric-name">Light-crossing time (rₛ/c)</span><span class="metric-val">${fmtTime(props.tLight)}</span></div>
        </div>
      </div>

      <div class="section">
        <p class="eyebrow">Thermodynamics &amp; Tidal Forces</p>
        <div class="metric-list">
          <div class="metric-row"><span class="metric-name">Hawking Temp T<sub>H</sub></span><span class="metric-val highlight">${fmtTemp(props.T_H)}</span></div>
          <div class="metric-row"><span class="metric-name">Bekenstein Entropy</span><span class="metric-val">${fmtSci(props.entropyBits, 3)} bits</span></div>
          <div class="metric-row"><span class="metric-name">Evaporation time</span><span class="metric-val">${fmtTime(props.evapTime)}</span></div>
          <div class="metric-row"><span class="metric-name">Tidal pull at horizon (1.8m)</span><span class="metric-val ${props.tidalGAtHorizon > 10 ? 'red' : 'green'}">${fmtSci(props.tidalGAtHorizon, 3)} g</span></div>
          <div class="metric-row"><span class="metric-name">Penrose extractable max</span><span class="metric-val green">${(props.maxExtractableFrac * 100).toFixed(1)}% Mc²</span></div>
        </div>
      </div>

      <div class="section">
        <p class="eyebrow">Scale of <span style="text-transform:none">rₛ</span> Compared With…</p>
        ${comp.map(([lbl, ratio]) => {
          const pct = Math.max(2, Math.min(100, (Math.log10(Math.max(1e-8, ratio)) + 8) * 10));
          return `<div class="scale-bar-row">
            <div class="field-label"><span>${lbl}</span><span class="field-val">${fmtSci(ratio, 3)}×</span></div>
            <div class="scale-bar-track"><div class="scale-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
        }).join('')}
      </div>

      <div class="section">
        <p class="eyebrow">Solver Diagnostics</p>
        <div class="metric-list">
          <div class="metric-row"><span class="metric-name">Exact deflection (b=${this.state.lensing.testB.toFixed(2)}rₛ)</span><span class="metric-val">${testRay.captured ? 'Captured' : testRay.deflectionDeg.toFixed(2) + '°'}</span></div>
          <div class="metric-row"><span class="metric-name">Weak-field estimate 2rₛ/b</span><span class="metric-val">${testRay.weakFieldDeg.toFixed(2)}°</span></div>
          ${this.lutDiag ? `<div class="metric-row"><span class="metric-name">LUT build (${this.lutDiag.count} rays)</span><span class="metric-val cyan">${this.lutDiag.buildMs.toFixed(1)} ms</span></div>` : ''}
          <div class="metric-row"><span class="metric-name">WebGL2 ray-marcher</span><span class="metric-val ${this.renderer.shader.ok ? 'green' : 'red'}">${this.renderer.shader.ok ? 'Active (GPU)' : 'Fallback 2D'}</span></div>
        </div>
      </div>`;
  }

  renderLearn(body) {
    const exp = this.state.experiment;
    const faqs = FAQS[exp] || [];
    const quiz = QUIZZES[exp];
    const picked = this.quizAnswered[exp];

    body.innerHTML = `
      <div class="section">
        <p class="eyebrow">Quick Challenge Quiz</p>
        <div class="quiz-card">
          <p class="quiz-q">${quiz.q}</p>
          <div class="quiz-opts">
            ${quiz.opts.map((opt, idx) => {
              let cls = '';
              if (picked !== undefined) {
                if (idx === quiz.ans) cls = 'correct';
                else if (idx === picked) cls = 'wrong';
              }
              return `<button class="quiz-opt ${cls}" data-qidx="${idx}">${opt}</button>`;
            }).join('')}
          </div>
          ${picked !== undefined ? `<p class="quiz-feedback">${picked === quiz.ans ? '✓ Correct! ' : '✗ Not quite. '}${quiz.exp}</p>` : ''}
        </div>
      </div>

      <div class="section">
        <p class="eyebrow">Frequently Asked Questions</p>
        ${faqs.map(([q, a]) => `<details class="faq-item"><summary>${q}</summary><div class="faq-body">${a}</div></details>`).join('')}
      </div>

      <div class="section">
        <p class="eyebrow">Physical Constants Used</p>
        <p class="field-hint" style="font-family:var(--mono)">
          G = 6.67430×10⁻¹¹ m³kg⁻¹s⁻²<br/>
          c = 299 792 458 m/s<br/>
          ħ = 1.05457×10⁻³⁴ J·s<br/>
          k<sub>B</sub> = 1.38065×10⁻²³ J/K<br/>
          M☉ = 1.98847×10³⁰ kg
        </p>
      </div>`;

    body.querySelectorAll('.quiz-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.qidx, 10);
        this.quizAnswered[exp] = idx;
        if (this.audio?.enabled) {
          this.audio.playChime(idx === quiz.ans ? 660 : 220, 0.2, 0.08);
        }
        this.renderLearn(body);
      });
    });
  }
}
