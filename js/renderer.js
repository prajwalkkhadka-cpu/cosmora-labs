import { RelativisticShader } from './shaders.js';
import {
  CONST,
  computeBlackHoleProps,
  fmtLength,
  fmtSci,
  flammZ,
  properRadialDist,
  tidalForceG,
  timeDilation,
  orbitalTimeDilation,
  gravitationalRedshift,
  traceNullGeodesic,
  traceTimelikeOrbit,
  wavelengthToCSS,
} from './physics.js';

// Camera presets per experiment (distance in r_s, yaw rad, pitch rad)
export const CAMERA_PRESETS = {
  anatomy: [
    { id: 'overview', label: 'Overview', dist: 14.5, yaw: 0.45, pitch: 0.34 },
    { id: 'closeup', label: 'Close-up', dist: 7.4, yaw: 0.3, pitch: 0.22 },
    { id: 'disk', label: 'Disk overview', dist: 18.0, yaw: 0.85, pitch: 0.56 },
    { id: 'topdown', label: 'Top-down', dist: 19.5, yaw: 0.0, pitch: 1.48 },
  ],
  curvature: [
    { id: 'oblique', label: 'Oblique', dist: 24.0, yaw: 0.55, pitch: 0.48 },
    { id: 'side', label: 'Side', dist: 25.0, yaw: 0.0, pitch: 0.08 },
    { id: 'topdown', label: 'Top-down', dist: 27.0, yaw: 0.0, pitch: 1.5 },
  ],
  lensing: [
    { id: 'default', label: 'Default', dist: 14.0, yaw: 0.0, pitch: 0.24 },
    { id: 'near', label: 'Near', dist: 7.5, yaw: 0.25, pitch: 0.14 },
    { id: 'far', label: 'Far', dist: 24.0, yaw: -0.2, pitch: 0.34 },
  ],
  time: [
    { id: 'side', label: 'Side view', dist: 14, yaw: 0, pitch: 0.1 },
  ],
  orbits: [
    { id: 'topdown', label: 'Top-down', dist: 18, yaw: 0, pitch: 1.52 },
    { id: 'oblique', label: 'Oblique', dist: 20, yaw: 0.5, pitch: 0.72 },
  ],
  extreme: [
    { id: 'overview', label: 'Overview', dist: 12, yaw: 0.45, pitch: 0.3 },
    { id: 'closeup', label: 'Horizon', dist: 6.5, yaw: 0.2, pitch: 0.18 },
  ],
};

function vec3Norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export class BlackHoleRenderer {
  constructor(glCanvas, ovCanvas, state, audio) {
    this.glCanvas = glCanvas;
    this.ovCanvas = ovCanvas;
    this.ctx = ovCanvas.getContext('2d');
    this.shader = new RelativisticShader(glCanvas);
    this.state = state;
    this.audio = audio;

    this.width = 800;
    this.height = 600;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    // Smooth camera state
    this.cam = { dist: 14.5, yaw: 0.45, pitch: 0.34, tDist: 14.5, tYaw: 0.45, tPitch: 0.34 };
    this.simTime = 0;
    this.farClock = 0;
    this.nearClock = 0;
    this.lastFrame = performance.now();
    this.lastTickFar = 0;
    this.lastTickNear = 0;

    // Precomputed starfield for Canvas2D scenes
    this.stars = Array.from({ length: 220 }, (_, i) => ({
      x: ((i * 73.13) % 1000) / 1000,
      y: ((i * 191.71) % 1000) / 1000,
      r: 0.5 + ((i * 37) % 100) / 80,
      a: 0.2 + ((i * 53) % 100) / 130,
      tint: i % 5 === 0 ? '#a8d1ff' : i % 7 === 0 ? '#ffd2a6' : '#f2f3f8',
    }));

    // Cached geodesics
    this.cachedRays = [];
    this.lastRaySig = '';
    this.orbitData = null;
    this.swarmData = [];
    this.customParticles = [];
    this.lastOrbitSig = '';

    // Hawking virtual particle pairs pool
    this.hawkingPairs = Array.from({ length: 28 }, (_, i) => this.spawnHawkingPair(i / 28));

    // Resize observer
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(ovCanvas.parentElement);

    // Pointer interaction
    this.bindPointer();
  }

  spawnHawkingPair(phase = 0) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.7 + Math.random() * 0.6;
    return { angle, phase, speed, hueJitter: Math.random() };
  }

  resize() {
    const rect = this.ovCanvas.parentElement.getBoundingClientRect();
    this.width = Math.max(200, Math.floor(rect.width));
    this.height = Math.max(200, Math.floor(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.ovCanvas.width = Math.floor(this.width * this.dpr);
    this.ovCanvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const q = this.state.quality;
    const scale = q === 'low' ? 0.52 : q === 'medium' ? 0.72 : q === 'high' ? 1.0 : this.width > 1200 ? 0.68 : 0.8;
    this.shader.resize(this.width, this.height, scale);
  }

  setCameraPreset(preset) {
    this.cam.tDist = preset.dist;
    this.cam.tYaw = preset.yaw;
    this.cam.tPitch = preset.pitch;
  }

  resetCameraAndSim() {
    const list = CAMERA_PRESETS[this.state.experiment] || CAMERA_PRESETS.anatomy;
    this.setCameraPreset(list[0]);
    this.farClock = 0;
    this.nearClock = 0;
    this.simTime = 0;
    this.customParticles = [];
  }

  getCamBasis(fovDeg = 52) {
    const cosP = Math.cos(this.cam.pitch);
    const camPos = [
      this.cam.dist * cosP * Math.sin(this.cam.yaw),
      this.cam.dist * Math.sin(this.cam.pitch),
      this.cam.dist * cosP * Math.cos(this.cam.yaw),
    ];
    const forward = vec3Norm([-camPos[0], -camPos[1], -camPos[2]]);
    let upRef = [0, 1, 0];
    if (Math.abs(vec3Dot(forward, upRef)) > 0.985) upRef = [0, 0, -1];
    const right = vec3Norm(vec3Cross(forward, upRef));
    const up = vec3Cross(right, forward);
    const camMat = new Float32Array([
      right[0], right[1], right[2],
      up[0], up[1], up[2],
      forward[0], forward[1], forward[2],
    ]);
    return { camPos, right, up, forward, camMat, fovY: (fovDeg * Math.PI) / 180 };
  }

  project(p, basis) {
    const dx = p[0] - basis.camPos[0];
    const dy = p[1] - basis.camPos[1];
    const dz = p[2] - basis.camPos[2];
    const cx = dx * basis.right[0] + dy * basis.right[1] + dz * basis.right[2];
    const cy = dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2];
    const cz = dx * basis.forward[0] + dy * basis.forward[1] + dz * basis.forward[2];
    if (cz <= 0.05) return null;
    const f = (this.height * 0.5) / Math.tan(basis.fovY * 0.5);
    return {
      x: this.width * 0.5 + (cx / cz) * f,
      y: this.height * 0.5 - (cy / cz) * f,
      z: cz,
      scale: f / cz,
    };
  }

  bindPointer() {
    let dragging = false;
    let lx = 0, ly = 0;
    let moved = false;

    const down = (e) => {
      if (e.target.closest('.hud-pill, .hud-card, .compare-divider, .exit-present')) return;
      dragging = true;
      moved = false;
      lx = e.clientX;
      ly = e.clientY;
    };

    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      if (Math.hypot(dx, dy) > 2) moved = true;
      lx = e.clientX;
      ly = e.clientY;

      // Shift+drag in Lensing mode moves the Einstein ring source!
      if (e.shiftKey && this.state.experiment === 'lensing') {
        this.state.lensing.sourceOn = true;
        this.state.lensing.sourceX = Math.max(-0.55, Math.min(0.55, this.state.lensing.sourceX + dx * 0.002));
        this.state.lensing.sourceY = Math.max(-0.55, Math.min(0.55, this.state.lensing.sourceY - dy * 0.002));
        return;
      }

      this.cam.tYaw -= dx * 0.0075;
      this.cam.tPitch = Math.max(-1.45, Math.min(1.52, this.cam.tPitch + dy * 0.0075));
    };

    const up = (e) => {
      if (dragging && !moved && this.state.experiment === 'orbits') {
        this.spawnClickOrbit(e);
      }
      dragging = false;
    };

    const wheel = (e) => {
      if (e.target.closest('.sidebar, .modal-card')) return;
      e.preventDefault();
      this.cam.tDist = Math.max(4.5, Math.min(40, this.cam.tDist * (e.deltaY > 0 ? 1.08 : 0.925)));
    };

    this.ovCanvas.parentElement.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    this.ovCanvas.parentElement.addEventListener('wheel', wheel, { passive: false });
  }

  // Click directly inside Orbits view to launch a test particle!
  spawnClickOrbit(e) {
    const rect = this.ovCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const basis = this.getCamBasis(48);
    // Intersect ray with equatorial plane y=0
    const nx = ((sx - this.width * 0.5) / (this.height * 0.5)) * Math.tan(basis.fovY * 0.5);
    const ny = -((sy - this.height * 0.5) / (this.height * 0.5)) * Math.tan(basis.fovY * 0.5);
    const rd = vec3Norm([
      basis.right[0] * nx + basis.up[0] * ny + basis.forward[0],
      basis.right[1] * nx + basis.up[1] * ny + basis.forward[1],
      basis.right[2] * nx + basis.up[2] * ny + basis.forward[2],
    ]);
    if (Math.abs(rd[1]) < 0.02) return;
    const t = -basis.camPos[1] / rd[1];
    if (t <= 0) return;
    const hx = basis.camPos[0] + rd[0] * t;
    const hz = basis.camPos[2] + rd[2] * t;
    const r = Math.hypot(hx, hz);
    if (r < 1.5 || r > 22) return;
    const ang = Math.atan2(hz, hx);
    // Launch with near-circular angular momentum scaled by slight jitter
    const L = Math.max(1.75, Math.sqrt(r / 2) * (0.94 + Math.random() * 0.14));
    const E = Math.sqrt(Math.max(0.75, (1 - 1 / r) * (1 + (L * L) / (r * r)))) + 0.01;
    const traj = traceTimelikeOrbit(r, L, E, Math.random() > 0.5 ? 1 : -1, 1800, 0.028);
    this.customParticles.push({
      traj,
      angle0: ang,
      color: ['#57d6e6', '#f5c16c', '#a78bfa', '#4ade80', '#ff8b8b'][this.customParticles.length % 5],
      birth: this.simTime,
    });
    if (this.customParticles.length > 8) this.customParticles.shift();
    if (this.audio?.enabled) this.audio.playChime(320 + r * 28, 0.18, 0.09);
  }

  getQualitySteps() {
    const q = this.state.quality;
    if (q === 'low') return 78;
    if (q === 'medium') return 118;
    if (q === 'high') return 175;
    return this.width > 1200 ? 128 : 112;
  }

  start() {
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      if (this.state.playing) {
        this.simTime += dt;
      }
      // Smooth camera interpolation
      const k = 1 - Math.exp(-8 * dt);
      this.cam.dist += (this.cam.tDist - this.cam.dist) * k;
      this.cam.yaw += (this.cam.tYaw - this.cam.yaw) * k;
      this.cam.pitch += (this.cam.tPitch - this.cam.pitch) * k;

      this.renderFrame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  renderFrame(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    const props = computeBlackHoleProps(this.state.logM, this.state.spin);

    switch (this.state.experiment) {
      case 'anatomy':
        this.renderAnatomy(ctx, props);
        break;
      case 'curvature':
        this.shader.clear();
        this.renderCurvature(ctx, props);
        break;
      case 'lensing':
        this.renderLensing(ctx, props);
        break;
      case 'time':
        this.shader.clear();
        this.renderTime(ctx, props, dt);
        break;
      case 'orbits':
        this.shader.clear();
        this.renderOrbits(ctx, props);
        break;
      case 'extreme':
        this.renderExtreme(ctx, props, dt);
        break;
    }

    if (this.audio?.enabled) {
      this.audio.updateDrone(this.state.logM, this.state.spin, this.state.experiment);
    }
  }

  // Helper: draw 3D circle in plane (y = height)
  drawCircle3D(ctx, basis, radius, y, color, lineWidth = 1.5, dash = [], segs = 96) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const p = this.project([Math.cos(a) * radius, y, Math.sin(a) * radius], basis);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Helper: draw 3D geodesic oblate sphere wireframe (for Photon sphere / Ergosphere)
  drawWireSphere(ctx, basis, rx, ry, color, alpha = 0.45, latCount = 7, lonCount = 12) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.05;
    // Latitude rings
    for (let i = 1; i < latCount; i++) {
      const theta = (i / latCount) * Math.PI;
      const y = Math.cos(theta) * ry;
      const rr = Math.sin(theta) * rx;
      ctx.beginPath();
      let started = false;
      for (let j = 0; j <= 48; j++) {
        const phi = (j / 48) * Math.PI * 2 + this.simTime * 0.04;
        const p = this.project([Math.cos(phi) * rr, y, Math.sin(phi) * rr], basis);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    // Longitude arcs
    for (let j = 0; j < lonCount; j++) {
      const phi = (j / lonCount) * Math.PI * 2 + this.simTime * 0.04;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 32; i++) {
        const theta = (i / 32) * Math.PI;
        const rr = Math.sin(theta) * rx;
        const y = Math.cos(theta) * ry;
        const p = this.project([cp * rr, y, sp * rr], basis);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Helper: floating rounded pill callout with optional leader line
  drawCallout(ctx, anchor, text, offsetX, offsetY, accentColor = '#ea5e56') {
    if (!anchor) return;
    const lx = Math.max(88, Math.min(this.width - 88, anchor.x + offsetX));
    const ly = Math.max(80, Math.min(this.height - 96, anchor.y + offsetY));

    ctx.save();
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = tw + 18;
    const ph = 24;

    // Leader line
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();

    // Pill background
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(13, 11, 18, 0.88)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;
    const rx = lx - pw * 0.5;
    const ry = ly - ph * 0.5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eef0f6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx, ly + 0.5);
    ctx.restore();
  }

  drawStarfield2D(ctx, alpha = 0.8) {
    ctx.save();
    ctx.fillStyle = '#07070c';
    ctx.fillRect(0, 0, this.width, this.height);
    for (const s of this.stars) {
      ctx.globalAlpha = s.a * alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ==================== 01 ANATOMY ====================
  renderAnatomy(ctx, props) {
    const st = this.state.anatomy;
    const basis = this.getCamBasis(46);
    const useLensedDisk = st.disk && st.diskStyle === 'relativistic' && st.displayMode !== 'geometry';

    // Background WebGL2 shader (always runs when cinematic/scientific + relativistic disk or starfield)
    if (this.shader.ok && st.displayMode !== 'geometry') {
      this.shader.render({
        time: this.simTime,
        camPos: basis.camPos,
        camMat: basis.camMat,
        fovY: basis.fovY,
        spin: this.state.spin,
        diskAlpha: useLensedDisk ? 0.96 : 0.0,
        diskInner: Math.max(1.2, props.rIscoProOverRs),
        diskOuter: 8.6,
        doppler: st.doppler ? 1.0 : 0.0,
        jetAlpha: st.jets ? 1.0 : 0.0,
        starsAlpha: st.displayMode === 'cinematic' ? 1.0 : 0.35,
        lensingOn: 1.0,
        compareSplit: -1.0,
        sourceOn: 0.0,
        ringMark: 0.0,
        steps: this.getQualitySteps(),
        horizonR: props.rPlusOverRs,
      });
    } else {
      this.shader.clear();
      if (st.displayMode === 'geometry') {
        ctx.fillStyle = '#07070c';
        ctx.fillRect(0, 0, this.width, this.height);
      }
    }

    // Scientific / Geometry polar measuring grid
    if (st.displayMode === 'scientific' || st.displayMode === 'geometry') {
      const gridAlpha = st.displayMode === 'geometry' ? 0.28 : 0.16;
      for (let r = 2; r <= 12; r += 2) {
        this.drawCircle3D(ctx, basis, r, 0, `rgba(234,94,86,${gridAlpha})`, 0.9, r % 4 === 0 ? [] : [4, 4]);
      }
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const p1 = this.project([Math.cos(ang) * props.rPlusOverRs, 0, Math.sin(ang) * props.rPlusOverRs], basis);
        const p2 = this.project([Math.cos(ang) * 12, 0, Math.sin(ang) * 12], basis);
        if (p1 && p2) {
          ctx.save();
          ctx.strokeStyle = `rgba(255,255,255,${gridAlpha * 0.6})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Illustrative unlensed accretion disk (optional classic flat spiral)
    if (st.disk && st.diskStyle === 'illustrative') {
      const rIn = Math.max(1.3, props.rIscoProOverRs);
      for (let ring = 0; ring < 18; ring++) {
        const t = ring / 17;
        const r = rIn + t * (8.4 - rIn);
        const hue = 42 - t * 38;
        const alpha = (1 - t * 0.72) * 0.42;
        this.drawCircle3D(ctx, basis, r, 0, `hsla(${hue}, 88%, ${64 - t * 32}%, ${alpha})`, 4.8);
      }
    }

    // Inner Cauchy horizon & Singularity cutaway
    if (st.cutaway) {
      const center = this.project([0, 0, 0], basis);
      if (center) {
        if (this.state.spin > 0.05) {
          this.drawWireSphere(ctx, basis, props.rMinusOverRs, props.rMinusOverRs, '#57d6e6', 0.65, 5, 8);
          // Kerr Ring Singularity
          this.drawCircle3D(ctx, basis, Math.max(0.18, this.state.spin * 0.42), 0, '#72f2ff', 2.4);
        } else {
          ctx.save();
          const g = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, 12);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, '#57d6e6');
          g.addColorStop(1, 'transparent');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(center.x, center.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Physical black hole sphere when shader is off (Geometry mode)
    if (st.displayMode === 'geometry') {
      const c = this.project([0, 0, 0], basis);
      const e = this.project([basis.right[0] * props.rPlusOverRs, basis.right[1] * props.rPlusOverRs, basis.right[2] * props.rPlusOverRs], basis);
      if (c && e) {
        const rad = Math.hypot(e.x - c.x, e.y - c.y);
        ctx.save();
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Event-horizon boundary ring
    if (st.horizon) {
      this.drawCircle3D(ctx, basis, props.rPlusOverRs, 0, '#ea5e56', 2.0);
      const c = this.project([0, 0, 0], basis);
      const e = this.project([basis.right[0] * props.rPlusOverRs, basis.right[1] * props.rPlusOverRs, basis.right[2] * props.rPlusOverRs], basis);
      if (c && e) {
        ctx.save();
        ctx.strokeStyle = 'rgba(234,94,86,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.hypot(e.x - c.x, e.y - c.y), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Ergosphere wireframe (appears when Kerr spin > 0.05)
    if (st.ergosphere && this.state.spin > 0.02) {
      this.drawWireSphere(ctx, basis, props.rErgoEqOverRs, props.rErgoPoleOverRs, '#a78bfa', 0.55, 7, 14);
    }

    // Photon sphere wireframe
    if (st.photonSphere) {
      const rPh = this.state.spin > 0.02 ? props.rPhProOverRs : 1.5;
      this.drawWireSphere(ctx, basis, rPh, rPh, '#f5c16c', 0.42, 7, 12);
      if (this.state.spin > 0.1) {
        this.drawCircle3D(ctx, basis, props.rPhRetroOverRs, 0, 'rgba(245,193,108,0.4)', 1.1, [3, 3]);
      }
    }

    // ISCO ring
    if (st.isco) {
      this.drawCircle3D(ctx, basis, props.rIscoProOverRs, 0, 'rgba(245,166,110,0.85)', 1.6, [6, 5]);
      if (this.state.spin > 0.15) {
        this.drawCircle3D(ctx, basis, props.rIscoRetroOverRs, 0, 'rgba(167,139,250,0.55)', 1.1, [4, 4]);
      }
    }

    // Exact RK4 Light trajectories (equatorial plane)
    if (st.rays) {
      const raySig = `${st.selectedB.toFixed(2)}-${st.displayMode}`;
      if (raySig !== this.lastRaySig) {
        this.lastRaySig = raySig;
        const bs = [1.4, 2.0, 2.45, 2.65, 3.1, 3.8, 4.7, 5.8, -2.1, -2.85, -3.9, -5.2];
        this.cachedRays = bs.map((b) => traceNullGeodesic(b, 14, 900, 0.025));
        this.selectedRay = traceNullGeodesic(st.selectedB, 14, 1200, 0.02);
      }

      const drawRay = (ray, isSelected = false) => {
        if (st.displayMode === 'geometry') {
          // Straight-line unlensed reference ray
          const pA = this.project([14, 0, ray.b], basis);
          const pB = this.project([-14, 0, ray.b], basis);
          if (pA && pB) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.13)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pA.x, pA.y);
            ctx.lineTo(pB.x, pB.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.save();
        ctx.strokeStyle = isSelected ? '#ffffff' : ray.captured ? '#ea5e56' : '#f4a26b';
        ctx.lineWidth = isSelected ? 2.4 : 1.3;
        ctx.globalAlpha = isSelected ? 1.0 : 0.78;
        ctx.setLineDash(!isSelected && !ray.captured ? [5, 4] : []);
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < ray.points.length; i += 2) {
          const pt = ray.points[i];
          const p = this.project([pt.x, 0, pt.y], basis);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        // Animated traveling photon pulse
        if (ray.points.length > 4) {
          const idx = Math.floor(((this.simTime * (isSelected ? 180 : 120)) % ray.points.length));
          const pt = ray.points[idx];
          const p = this.project([pt.x, 0, pt.y], basis);
          if (p) {
            ctx.setLineDash([]);
            ctx.fillStyle = isSelected ? '#fff' : ray.captured ? '#ff8b8b' : '#ffd29d';
            ctx.beginPath();
            ctx.arc(p.x, p.y, isSelected ? 4 : 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      };

      for (const r of this.cachedRays) drawRay(r, false);
      if (this.selectedRay) drawRay(this.selectedRay, true);
    }

    // Physical Scale Comparison Silhouette (Earth / Neutron Star / Sun / Mercury orbit)
    if (st.scaleCompare !== 'none') {
      const refMap = {
        neutron: { label: 'Neutron star (24 km)', r: CONST.R_NEUTRON, color: '#57d6e6' },
        earth: { label: 'Earth radius', r: CONST.R_EARTH, color: '#5da9ff' },
        sun: { label: 'Sun radius', r: CONST.R_SUN, color: '#f5c16c' },
        mercury: { label: "Mercury's orbit", r: CONST.R_MERCURY_ORBIT, color: '#a78bfa' },
      };
      const ref = refMap[st.scaleCompare];
      if (ref) {
        const ratio = ref.r / props.r_s;
        const clampedRatio = Math.max(0.08, Math.min(9.5, ratio));
        const anchor = this.project([props.rPlusOverRs + clampedRatio + 1.8, 0, 0], basis);
        const edge = this.project([props.rPlusOverRs + clampedRatio * 2 + 1.8, 0, 0], basis);
        if (anchor && edge) {
          const px = Math.max(3, Math.hypot(edge.x - anchor.x, edge.y - anchor.y));
          ctx.save();
          ctx.strokeStyle = ref.color;
          ctx.fillStyle = ref.color;
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.arc(anchor.x, anchor.y, px, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
          this.drawCallout(
            ctx,
            anchor,
            `${ref.label} (${fmtSci(ratio, 2)} rₛ${ratio > 9.5 || ratio < 0.08 ? ' · clamped' : ''})`,
            0,
            -px - 22,
            ref.color
          );
        }
      }
    }

    // Floating Labels & Measurements
    if (st.labels) {
      if (st.photonSphere) {
        const rPh = this.state.spin > 0.02 ? props.rPhProOverRs : 1.5;
        this.drawCallout(
          ctx,
          this.project([-rPh * 0.5, rPh * 0.85, 0], basis),
          `Photon sphere · ${rPh.toFixed(2)} rₛ = ${fmtLength(rPh * props.r_s)}`,
          -45,
          -42,
          '#f5c16c'
        );
      }
      if (st.isco) {
        this.drawCallout(
          ctx,
          this.project([props.rIscoProOverRs, 0, 0], basis),
          `ISCO · ${props.rIscoProOverRs.toFixed(2)} rₛ = ${fmtLength(props.rIscoProOverRs * props.r_s)}`,
          68,
          -14,
          '#f5a66e'
        );
      }
      if (st.horizon) {
        this.drawCallout(
          ctx,
          this.project([0, -props.rPlusOverRs, 0], basis),
          `Event horizon · r₊ = ${fmtLength(props.rPlusOverRs * props.r_s)}`,
          0,
          46,
          '#ea5e56'
        );
      }
      if (st.ergosphere && this.state.spin > 0.05) {
        this.drawCallout(
          ctx,
          this.project([-props.rErgoEqOverRs * 0.9, 0.35, 0], basis),
          `Ergosphere · a* = ${this.state.spin.toFixed(2)}`,
          -95,
          12,
          '#a78bfa'
        );
      }
      if (st.rays) {
        this.drawCallout(
          ctx,
          this.project([-5.8, 0, st.selectedB], basis),
          `Critical edge bᶜ = 2.598 rₛ`,
          -30,
          36,
          '#e2e8f0'
        );
      }
    }
  }

  // ==================== 02 CURVATURE ====================
  renderCurvature(ctx, props) {
    this.drawStarfield2D(ctx, 0.65);
    const st = this.state.curvature;
    const basis = this.getCamBasis(46);

    const drawParaboloid = (offsetX, scaleMass, colorHue, label) => {
      const rMax = st.radialExtent;
      const rings = Math.max(8, Math.round(st.gridDensity * 0.75));
      const spokes = Math.max(12, st.gridDensity);
      const exag = st.exaggeration;
      const rs = scaleMass; // relative to primary r_s = 1
      const zMax = 2 * Math.sqrt(Math.max(0.01, rs * (rMax - rs)));
      const gwAmp = st.gravWave ? 0.24 : 0;

      const getZ = (r, phi) => {
        const base = (2 * Math.sqrt(Math.max(0, rs * (r - rs))) - zMax * 0.68) * exag * 0.62;
        const ripple = gwAmp > 0
          ? gwAmp * Math.cos(2 * phi) * Math.sin(r * 1.35 - this.simTime * 3.8) * Math.exp(-r * 0.04)
          : 0;
        return base + ripple;
      };

      // Radial rings
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        const r = rs + t * t * (rMax - rs);
        const heat = 1 - t;
        ctx.save();
        ctx.strokeStyle = `hsla(${colorHue - heat * 18}, 82%, ${38 + heat * 32}%, ${0.28 + heat * 0.62})`;
        ctx.lineWidth = i === 0 ? 2.0 : 1.0;
        ctx.beginPath();
        let started = false;
        for (let j = 0; j <= 64; j++) {
          const phi = (j / 64) * Math.PI * 2;
          const p = this.project([offsetX + Math.cos(phi) * r, getZ(r, phi), Math.sin(phi) * r], basis);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Meridional spokes
      for (let j = 0; j < spokes; j++) {
        const phi = (j / spokes) * Math.PI * 2;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        ctx.save();
        ctx.strokeStyle = `hsla(${colorHue + 10}, 72%, 62%, 0.25)`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= 28; i++) {
          const t = i / 28;
          const r = rs + t * t * (rMax - rs);
          const p = this.project([offsetX + cp * r, getZ(r, phi), sp * r], basis);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (st.showRings) {
        const drawOnFunnel = (rr, col) => {
          if (rr < rs || rr > rMax) return;
          ctx.save();
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          let started = false;
          for (let j = 0; j <= 64; j++) {
            const phi = (j / 64) * Math.PI * 2;
            const p = this.project([offsetX + Math.cos(phi) * rr, getZ(rr, phi), Math.sin(phi) * rr], basis);
            if (!p) { started = false; continue; }
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
          ctx.restore();
        };
        drawOnFunnel(rs, '#ea5e56');
        drawOnFunnel(1.5 * rs, '#f5c16c');
        drawOnFunnel(3 * rs, '#f5a66e');
      }

      // Rolling marble geodesics on the surface
      if (st.mode === 'geometry' || st.mode === 'probe') {
        const angle = this.simTime * 0.9;
        const rOrbit = st.mode === 'probe' ? st.probeR : 4.2 * rs;
        const mx = offsetX + Math.cos(angle) * rOrbit;
        const mz = Math.sin(angle) * rOrbit;
        const my = getZ(Math.max(rs, rOrbit), angle);
        const mp = this.project([mx, my + 0.18, mz], basis);
        if (mp) {
          ctx.save();
          ctx.fillStyle = st.mode === 'probe' ? '#57d6e6' : '#ffd29d';
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (label) {
        this.drawCallout(ctx, this.project([offsetX, getZ(rs, 0), 0], basis), label, 0, 32, `hsl(${colorHue}, 82%, 66%)`);
      }
    };

    if (st.mode === 'compare') {
      drawParaboloid(-8.0, 1.0, 22, `Primary · r₊ = ${fmtLength(props.rPlusOverRs * props.r_s)}`);
      drawParaboloid(8.0, st.compareRatio, 200, `Comparison · ${st.compareRatio.toFixed(1)}× rₛ`);
    } else {
      drawParaboloid(0, 1.0, 22, `Horizon · r₊ = ${fmtLength(props.rPlusOverRs * props.r_s)}`);
      if (st.showRings) {
        const zMax = 2 * Math.sqrt(Math.max(0.01, st.radialExtent - 1));
        const rIscoDraw = Math.max(1.05, props.rIscoProOverRs);
        const zIsco = (2 * Math.sqrt(Math.max(0, rIscoDraw - 1)) - zMax * 0.68) * st.exaggeration * 0.62;
        this.drawCallout(ctx, this.project([-rIscoDraw, zIsco, 0], basis), `ISCO · ${props.rIscoProOverRs.toFixed(2)} rₛ`, -48, -18, '#f5a66e');
      }
      if (st.mode === 'probe') {
        const sProper = properRadialDist(1.0, st.probeR);
        const coordD = st.probeR - 1.0;
        const probeEl = document.getElementById('probe-badge');
        if (probeEl) {
          probeEl.classList.remove('hidden');
          probeEl.textContent = `Probe r = ${st.probeR.toFixed(1)} rₛ | Δr = ${coordD.toFixed(2)} rₛ | Proper Δs = ${sProper.toFixed(2)} rₛ (${((sProper / Math.max(0.01, coordD) - 1) * 100).toFixed(0)}% longer!)`;
        }
      }
    }
  }

  // ==================== 03 LENSING ====================
  renderLensing(ctx, props) {
    const st = this.state.lensing;
    this.cam.tDist = st.camDist;
    this.cam.tPitch = (st.inclination * Math.PI) / 180;
    const basis = this.getCamBasis(st.fov);

    const compareSplit = st.mode === 'compare' ? st.splitPos : -1.0;
    const lensingOn = 1.0;

    if (this.shader.ok) {
      this.shader.render({
        time: this.simTime,
        camPos: basis.camPos,
        camMat: basis.camMat,
        fovY: basis.fovY,
        spin: this.state.spin,
        diskAlpha: st.showDisk ? 0.92 : 0.0,
        diskInner: Math.max(1.2, props.rIscoProOverRs),
        diskOuter: 8.5,
        doppler: st.showDoppler ? 1.0 : 0.0,
        jetAlpha: st.showJets ? 0.95 : 0.0,
        starsAlpha: 1.0,
        lensingOn,
        compareSplit,
        sourceDir: [st.sourceX, st.sourceY],
        sourceOn: st.sourceOn ? 1.0 : 0.0,
        ringMark: st.markShadow ? 1.0 : 0.0,
        steps: this.getQualitySteps() + (st.mode === 'raytracing' ? 35 : 0),
        horizonR: props.rPlusOverRs,
      });
    } else {
      this.drawStarfield2D(ctx, 1);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(this.width / 2, this.height / 2, 70, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle scientific overlay in Ray tracing mode
    if (st.mode === 'raytracing') {
      const ray = traceNullGeodesic(st.testB, 60, 2000, 0.018);
      const badge = document.getElementById('probe-badge');
      if (badge) {
        badge.classList.remove('hidden');
        badge.textContent = ray.captured
          ? `Ray b = ${st.testB.toFixed(2)} rₛ → CAPTURED by horizon`
          : `Ray b = ${st.testB.toFixed(2)} rₛ → Exact GR: ${ray.deflectionDeg.toFixed(1)}° | Weak-field: ${ray.weakFieldDeg.toFixed(1)}°`;
      }
    }
  }

  // ==================== 04 TIME ====================
  renderTime(ctx, props, dt) {
    this.drawStarfield2D(ctx, 0.72);
    const st = this.state.time;
    const rProbe = st.probeR;
    const factor = st.clockType === 'orbital' ? orbitalTimeDilation(rProbe) : timeDilation(rProbe);
    const zShift = gravitationalRedshift(rProbe);

    if (this.state.playing) {
      const speed = st.timeSpeed;
      this.farClock += dt * speed;
      this.nearClock += dt * speed * factor;
    }

    // Audio dual ticking comparison!
    if (this.audio?.enabled && this.state.playing) {
      if (Math.floor(this.farClock) > this.lastTickFar) {
        this.lastTickFar = Math.floor(this.farClock);
        this.audio.playTick(false);
      }
      if (Math.floor(this.nearClock) > this.lastTickNear) {
        this.lastTickNear = Math.floor(this.nearClock);
        this.audio.playTick(true);
      }
    }

    const w = this.width, h = this.height;
    const bhX = w * 0.14;
    const cy = h * 0.43;
    const maxScaleX = w * 0.85;
    const rToX = (r) => bhX + ((r - 0.5) / 19.5) * (maxScaleX - bhX);
    const bhR = Math.max(32, Math.min(62, w * 0.062));

    // Ambient gravitational well glow
    const wellGrad = ctx.createRadialGradient(bhX, cy, bhR * 0.8, bhX, cy, w * 0.45);
    wellGrad.addColorStop(0, 'rgba(234,94,86,0.28)');
    wellGrad.addColorStop(0.28, 'rgba(245,166,110,0.08)');
    wellGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = wellGrad;
    ctx.fillRect(0, 0, w, h);

    // Distance axis ruler
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bhX, cy);
    ctx.lineTo(maxScaleX + 25, cy);
    ctx.stroke();

    ctx.font = '10.5px JetBrains Mono, monospace';
    ctx.fillStyle = '#9298ac';
    ctx.textAlign = 'center';
    for (const tick of [1, 1.5, 3, 5, 10, 15, 20]) {
      const tx = rToX(tick);
      ctx.beginPath();
      ctx.moveTo(tx, cy - 6);
      ctx.lineTo(tx, cy + 6);
      ctx.stroke();
      ctx.fillText(tick === 1.5 ? '1.5rₛ' : `${tick}rₛ`, tx, cy + 20);
    }
    ctx.restore();

    // Black hole circle
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#ea5e56';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(bhX, cy, bhR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillStyle = '#ea5e56';
    ctx.textAlign = 'center';
    ctx.fillText('Horizon', bhX, cy + bhR + 18);
    ctx.restore();

    // Outgoing photon wave stretching continuously (gravitational redshift!)
    const probeX = rToX(rProbe);
    const farX = maxScaleX;
    const emitNm = st.emitLambdaNm;
    const obsNm = Number.isFinite(zShift) ? emitNm * (1 + zShift) : 9999;

    ctx.save();
    ctx.lineWidth = 3;
    let prevX = probeX, prevY = cy - 68;
    for (let i = 0; i <= 140; i++) {
      const t = i / 140;
      const x = probeX + t * (farX - probeX);
      const localR = rProbe + t * (20 - rProbe);
      const localStretch = 1 / Math.max(0.15, timeDilation(localR) / Math.max(0.08, factor));
      const localNm = emitNm * Math.min(2.5, Math.max(1, 1 + zShift * t));
      const phase = t * 26 / Math.pow(localStretch, 0.55) - this.simTime * 5.2;
      const y = cy - 68 + Math.sin(phase) * 18;
      if (i > 0) {
        ctx.strokeStyle = wavelengthToCSS(localNm);
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      prevX = x;
      prevY = y;
    }
    ctx.font = '500 11px JetBrains Mono, monospace';
    ctx.fillStyle = '#e5e7ef';
    ctx.textAlign = 'center';
    ctx.fillText(
      `λ emitted: ${emitNm} nm  →  λ observed: ${obsNm > 9000 ? '∞' : Math.round(obsNm) + ' nm'}  (z = ${Number.isFinite(zShift) ? zShift.toFixed(3) : '∞'})`,
      (probeX + farX) * 0.5,
      cy - 104
    );
    ctx.restore();

    // Draw dual animated analog/digital clock faces
    const drawClock = (x, y, radius, timeSec, title, sub, accent) => {
      ctx.save();
      ctx.fillStyle = 'rgba(13, 11, 20, 0.9)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tick marks
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = i % 3 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * (radius - 9), y + Math.sin(a) * (radius - 9));
        ctx.lineTo(x + Math.cos(a) * (radius - 3), y + Math.sin(a) * (radius - 3));
        ctx.stroke();
      }

      // Second hand
      const sAng = ((timeSec % 60) / 60) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(sAng) * (radius - 13), y + Math.sin(sAng) * (radius - 13));
      ctx.stroke();

      // Minute hand
      const mAng = (((timeSec / 60) % 60) / 60) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(mAng) * (radius - 21), y + Math.sin(mAng) * (radius - 21));
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Labels & digital readout
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.fillText(title, x, y + radius + 20);
      ctx.font = '600 13px JetBrains Mono, monospace';
      ctx.fillStyle = '#f0f2f7';
      ctx.fillText(`${timeSec.toFixed(2)} s`, x, y + radius + 38);
      ctx.font = '11px Inter, sans-serif';
      ctx.fillStyle = '#9298ac';
      ctx.fillText(sub, x, y + radius + 54);
      ctx.restore();
    };

    const cR = Math.min(42, Math.max(32, h * 0.062));
    const clockY = Math.min(h - cR - 134, cy + 92);
    drawClock(
      Math.max(bhX + 110, Math.min(w * 0.42, probeX)),
      clockY,
      cR,
      this.nearClock,
      `Probe Clock (${rProbe.toFixed(2)} rₛ)`,
      `Rate: ${(factor * 100).toFixed(1)}% of distant`,
      '#ea5e56'
    );
    drawClock(
      Math.min(w - 92, farX - 20),
      clockY,
      cR,
      this.farClock,
      'Distant Observer (r = ∞)',
      'Rate: 100.0% reference',
      '#57d6e6'
    );

    // Connector line from probe position on ruler
    ctx.save();
    ctx.strokeStyle = 'rgba(234,94,86,0.65)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(probeX, cy - 68);
    ctx.lineTo(probeX, cy);
    ctx.stroke();
    ctx.fillStyle = '#ea5e56';
    ctx.beginPath();
    ctx.arc(probeX, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ==================== 05 ORBITS ====================
  renderOrbits(ctx, props) {
    this.drawStarfield2D(ctx, 0.72);
    const st = this.state.orbits;
    const basis = this.getCamBasis(46);

    const sig = `${st.r0.toFixed(2)}-${st.L.toFixed(2)}-${st.E.toFixed(3)}-${st.swarm}`;
    if (sig !== this.lastOrbitSig) {
      this.lastOrbitSig = sig;
      this.orbitData = traceTimelikeOrbit(st.r0, st.L, st.E, st.signDr || 0, 2600, 0.025);
      if (st.swarm) {
        this.swarmData = Array.from({ length: 12 }, (_, i) => {
          const L = 1.65 + (i / 11) * 1.45;
          const E = 0.94 + (i % 3) * 0.032;
          return {
            traj: traceTimelikeOrbit(9.5, L, E, -1, 1800, 0.028),
            angle0: (i / 12) * Math.PI * 2,
            color: `hsl(${18 + (i / 11) * 195}, 88%, 64%)`,
          };
        });
      }
    }

    // Polar rings
    for (let r = 2; r <= 14; r += 2) {
      this.drawCircle3D(ctx, basis, r, 0, 'rgba(255,255,255,0.08)', 0.9);
    }
    this.drawCircle3D(ctx, basis, 1.5, 0, 'rgba(245,193,108,0.55)', 1.2, [4, 4]);
    this.drawCircle3D(ctx, basis, 3.0, 0, 'rgba(245,166,110,0.75)', 1.4, [6, 4]);

    // Central event horizon
    const c = this.project([0, 0, 0], basis);
    const e = this.project([basis.right[0], basis.right[1], basis.right[2]], basis);
    if (c && e) {
      const rad = Math.hypot(e.x - c.x, e.y - c.y);
      ctx.save();
      const glow = ctx.createRadialGradient(c.x, c.y, rad * 0.8, c.x, c.y, rad * 2.1);
      glow.addColorStop(0, 'rgba(234,94,86,0.4)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000';
      ctx.strokeStyle = '#ea5e56';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const drawTraj = (traj, angle0, color, speed = 120) => {
      if (!traj || traj.points.length < 2) return;
      const ca = Math.cos(angle0), sa = Math.sin(angle0);
      const rot = (pt) => [pt.x * ca - pt.y * sa, 0, pt.x * sa + pt.y * ca];

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < traj.points.length; i += 2) {
        const p = this.project(rot(traj.points[i]), basis);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      // Animated particle head
      const idx = Math.floor((this.simTime * speed) % traj.points.length);
      const head = this.project(rot(traj.points[idx]), basis);
      if (head) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const mainCol =
      this.orbitData.outcome === 'plunge' ? '#ea5e56' :
      this.orbitData.outcome === 'escape' ? '#57d6e6' : '#f5c16c';
    drawTraj(this.orbitData, 0, mainCol, 145);

    if (st.swarm) {
      for (const s of this.swarmData) drawTraj(s.traj, s.angle0, s.color, 110);
    }

    for (const cp of this.customParticles) {
      drawTraj(cp.traj, cp.angle0, cp.color, 130);
    }

    const badge = document.getElementById('probe-badge');
    if (badge) {
      badge.classList.remove('hidden');
      badge.textContent = `Outcome: ${this.orbitData.outcome.toUpperCase()} | rₘᵢₙ = ${this.orbitData.minR.toFixed(2)} rₛ | Click anywhere to launch!`;
    }
  }

  // ==================== 06 EXTREME (ORIGINAL LAB!) ====================
  renderExtreme(ctx, props, dt) {
    const st = this.state.extreme;
    const basis = this.getCamBasis(46);

    if (st.submode === 'spaghettification') {
      this.drawStarfield2D(ctx, 0.78);
      const w = this.width, h = this.height;
      const bhX = w * 0.2;
      const cy = h * 0.52;
      const bhR = Math.min(95, w * 0.11);

      // Tidal stress gradient background
      const g = ctx.createRadialGradient(bhX, cy, bhR, bhX, cy, w * 0.72);
      g.addColorStop(0, 'rgba(234,94,86,0.34)');
      g.addColorStop(0.5, 'rgba(167,139,250,0.08)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Event Horizon
      ctx.fillStyle = '#000';
      ctx.strokeStyle = '#ea5e56';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bhX, cy, bhR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const rProbe = st.probeR;
      const tidalG = tidalForceG(props.M_kg, props.r_s, rProbe, 1.8);
      const stretch = Math.min(4.8, 1 + Math.log10(Math.max(1, tidalG)) * 0.78);
      const squeeze = 1 / Math.sqrt(stretch);
      const minClearX = bhX + bhR + 22 * stretch + 32;
      const px = Math.max(minClearX, Math.min(w - 22 * stretch - 40, bhX + bhR + 80 + ((rProbe - 1.0) / 11.0) * (w * 0.56)));

      // Draw tidal force arrows
      const arrowLen = Math.min(54, 16 + stretch * 6);
      ctx.save();
      ctx.strokeStyle = tidalG > 10 ? '#ff6b6b' : '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 20 * stretch - 6, cy);
      ctx.lineTo(Math.max(bhX + bhR + 8, px - 20 * stretch - arrowLen), cy);
      ctx.moveTo(px + 20 * stretch + 6, cy);
      ctx.lineTo(Math.min(w - 18, px + 20 * stretch + arrowLen), cy);
      ctx.stroke();
      ctx.restore();

      // Draw astronaut / probe silhouette dynamically stretched!
      const color = tidalG > 100 ? '#ff4d4f' : tidalG > 10 ? '#f59e0b' : tidalG > 2 ? '#f5c16c' : '#57d6e6';
      ctx.save();
      ctx.translate(px, cy);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = tidalG > 10 ? 20 : 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 * stretch, 16 * squeeze, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(-6 * stretch, -3 * squeeze, 4.5 * stretch, 3.8 * squeeze, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const labelX = Math.max(bhX + bhR + 125, Math.min(w - 180, px));
      ctx.save();
      ctx.font = '600 13px JetBrains Mono, monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(
        `Tidal stretch (1.8 m body): ${fmtSci(tidalG, 3)} g`,
        labelX,
        cy - 78
      );
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = tidalG > 10 ? '#ff8b8b' : '#4ade80';
      ctx.fillText(
        tidalG > 10
          ? 'LETHAL SPAGHETTIFICATION — Shredded before horizon!'
          : 'SURVIVABLE — Tidal forces are gentle here!',
        labelX,
        cy + 78
      );
      ctx.restore();
      return;
    }

    if (st.submode === 'hawking') {
      this.drawStarfield2D(ctx, 0.85);
      const cx = this.width * 0.5;
      const cy = this.height * 0.5;
      const bhR = Math.min(115, Math.min(this.width, this.height) * 0.2);

      // Temperature-driven glow color (blazing blue-white gamma for primordial, dim ruby for stellar)
      const logT = Math.log10(Math.max(1e-20, props.T_H));
      const hotFrac = Math.max(0, Math.min(1, (logT + 12) / 23));
      const radCol = hotFrac > 0.7 ? 'rgba(130,200,255,' : hotFrac > 0.35 ? 'rgba(245,180,100,' : 'rgba(234,94,86,';

      const halo = ctx.createRadialGradient(cx, cy, bhR * 0.9, cx, cy, bhR * 2.2);
      halo.addColorStop(0, `${radCol}${0.18 + hotFrac * 0.52})`);
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, bhR * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Update & draw virtual particle-antiparticle pairs splitting at the horizon
      for (let i = 0; i < this.hawkingPairs.length; i++) {
        const p = this.hawkingPairs[i];
        if (this.state.playing) {
          p.phase += dt * (0.28 + hotFrac * 0.9) * p.speed;
          if (p.phase > 1) this.hawkingPairs[i] = this.spawnHawkingPair(0);
        }
        const t = p.phase;
        const ang = p.angle;
        // Outgoing real Hawking quantum
        const rOut = bhR + 5 + t * (bhR * 2.0);
        const ox = cx + Math.cos(ang + t * 0.2) * rOut;
        const oy = cy + Math.sin(ang + t * 0.2) * rOut;
        // Infalling negative-energy partner
        const rIn = bhR + 5 - t * (bhR * 0.75);
        const ix = cx + Math.cos(ang - t * 0.15) * rIn;
        const iy = cy + Math.sin(ang - t * 0.15) * rIn;

        const alpha = (1 - t) * (0.45 + hotFrac * 0.55);
        // Entanglement tether near birth
        if (t < 0.22) {
          ctx.save();
          ctx.strokeStyle = `rgba(255,255,255,${(1 - t / 0.22) * 0.5})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ix, iy);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = hotFrac > 0.7 ? '#8ce0ff' : '#ffd29d';
        ctx.beginPath();
        ctx.arc(ox, oy, 3 + hotFrac * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ea5e56';
        ctx.beginPath();
        ctx.arc(ix, iy, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Event horizon sphere
      ctx.fillStyle = '#000';
      ctx.strokeStyle = `${radCol}0.9)`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, bhR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.font = '600 12px JetBrains Mono, monospace';
      ctx.fillStyle = '#eceef4';
      ctx.textAlign = 'center';
      ctx.fillText(`Tₕ = ${fmtSci(props.T_H, 3)} K`, cx, cy - 8);
      ctx.font = '11px Inter, sans-serif';
      ctx.fillStyle = '#9298ac';
      ctx.fillText(hotFrac > 0.7 ? 'Gamma-ray flare!' : 'Quantum glow (far colder than CMB)', cx, cy + 12);
      ctx.restore();
      return;
    }

    // Submode: Kerr Frame-Dragging & Penrose Process
    this.drawStarfield2D(ctx, 0.72);
    const spin = Math.max(0.2, this.state.spin);

    // Subtle swirling dragged spacetime grid lines (clean, non-cluttered)
    for (let ring = 0; ring < 5; ring++) {
      const r = props.rErgoEqOverRs * 1.3 + ring * 1.25;
      this.drawCircle3D(ctx, basis, r, 0, `rgba(167,139,250,${0.18 - ring * 0.025})`, 0.85);
    }
    for (let s = 0; s < 12; s++) {
      const a0 = (s / 12) * Math.PI * 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(167,139,250,0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 22; i++) {
        const r = props.rPlusOverRs + (i / 22) * 6.0;
        const drag = (spin * 1.8) / Math.pow(r, 1.3) + this.simTime * (0.22 + spin * 0.35);
        const p = this.project([Math.cos(a0 + drag) * r, 0, Math.sin(a0 + drag) * r], basis);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Opaque black Event Horizon core (occludes rear grid/stars!)
    const hc = this.project([0, 0, 0], basis);
    const he = this.project([basis.right[0] * props.rPlusOverRs, basis.right[1] * props.rPlusOverRs, basis.right[2] * props.rPlusOverRs], basis);
    if (hc && he) {
      const rad = Math.hypot(he.x - hc.x, he.y - hc.y);
      ctx.save();
      ctx.fillStyle = '#040408';
      ctx.beginPath();
      ctx.arc(hc.x, hc.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ergosphere wireframe
    this.drawWireSphere(ctx, basis, props.rErgoEqOverRs * 1.15, props.rErgoPoleOverRs * 1.05, '#a78bfa', 0.52, 6, 10);
    // Horizon boundary
    this.drawCircle3D(ctx, basis, props.rPlusOverRs, 0, '#ea5e56', 2.2);

    // Animated Penrose Process energy extraction!
    const tPen = (this.simTime * 0.32) % 1;
    const drawDot = (pt, col, size = 5, lbl = '') => {
      const p = this.project(pt, basis);
      if (!p) return;
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
      if (lbl) {
        ctx.shadowBlur = 0;
        ctx.font = '600 10.5px JetBrains Mono, monospace';
        const tw = ctx.measureText(lbl).width + 12;
        const lx = Math.max(8, Math.min(this.width - tw - 8, p.x + 10));
        const ly = Math.max(66, Math.min(this.height - 96, p.y - 10));
        ctx.fillStyle = 'rgba(13,11,20,0.9)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(lx, ly - 9, tw, 18, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, lx + 6, ly);
      }
      ctx.restore();
    };
    if (tPen < 0.42) {
      const f = tPen / 0.42;
      const r = 4.9 - f * 4.0;
      const a = -0.8 + f * 1.3;
      drawDot([Math.cos(a) * r, 0, Math.sin(a) * r], '#57d6e6', 5, 'E₀ = 1.00');
    } else {
      const f = (tPen - 0.42) / 0.58;
      // Negative-energy fragment plunges
      const rIn = 0.9 - f * 0.42;
      const aIn = 0.5 + f * 2.1;
      drawDot([Math.cos(aIn) * rIn, 0, Math.sin(aIn) * rIn], '#ea5e56', 4.5, 'E₁ < 0');
      // Escaping fragment flies out with MORE energy!
      const rOut = 0.9 + f * 4.4;
      const aOut = 0.5 + f * 1.15;
      drawDot([Math.cos(aOut) * rOut, 0, Math.sin(aOut) * rOut], '#4ade80', 6, `E₂ = +${(1 + props.maxExtractableFrac * 0.7).toFixed(2)}`);
    }

    this.drawCallout(
      ctx,
      this.project([props.rErgoEqOverRs, 0.3, 0], basis),
      `Ergosphere · Max extractable: ${(props.maxExtractableFrac * 100).toFixed(1)}% Mc²`,
      45,
      -34,
      '#a78bfa'
    );
  }
}
