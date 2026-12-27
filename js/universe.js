// COSMORA — Live 3D Interactive Scientific Universe (Silky 60fps spring-damped motion)
import { LAB_CATALOG } from './platform-store.js';

function vNorm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function vCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// Precompute 4D tesseract vertices & edges
const TESS_VERTS = [];
for (let i = 0; i < 16; i++) {
  TESS_VERTS.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
}
const TESS_EDGES = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    let diff = 0;
    for (let k = 0; k < 4; k++) if (TESS_VERTS[i][k] !== TESS_VERTS[j][k]) diff++;
    if (diff === 1) TESS_EDGES.push([i, j]);
  }
}

// Precompute full 3D Lorenz butterfly attractor (680 points for smooth racing comet trail)
const LORENZ_PTS = [];
{
  let x = 0.1, y = 0, z = 0;
  const sigma = 10, rho = 28, beta = 8 / 3, dt = 0.0068;
  for (let i = 0; i < 720; i++) {
    const dx = sigma * (y - x);
    const dy = x * (rho - z) - y;
    const dz = x * y - beta * z;
    x += dx * dt; y += dy * dt; z += dz * dt;
    if (i >= 40) LORENZ_PTS.push([x * 0.088, (z - 25) * 0.088, y * 0.088]);
  }
}

export class UniverseScene {
  constructor(canvas, onSelectLab) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectLab = onSelectLab;
    this.w = 1280;
    this.h = 720;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.t = 0;
    this.last = performance.now();
    this.selectedId = null;
    this.hoverId = null;

    // Camera with smooth spring-damped inertia + angular velocity
    this.yaw = 0.18; this.tYaw = 0.18; this.vYaw = 0;
    this.pitch = 0.24; this.tPitch = 0.24;
    this.dist = 18.8; this.tDist = 18.8;
    this.target = [0, 0.2, 0]; this.tTarget = [0, 0.2, 0];

    // Live cursor parallax (gives smooth alive feel even without dragging!)
    this.mouseX = 0; this.mouseY = 0;
    this.sMouseX = 0; this.sMouseY = 0;

    // Balanced diagonal constellation (leaves clean breathing room for hero text!)
    this.nodes = [
      { id: 'schrodinger', pos: [0.3, 0.9, 0.4], scale: 1.52, phase: 0.0, orbitR: 0.35, color: '#38bdf8' },
      { id: 'wormhole', pos: [-5.9, 2.3, -1.0], scale: 1.18, phase: 1.2, orbitR: 0.42, color: '#c084fc' },
      { id: 'geometry', pos: [1.6, 5.0, -2.8], scale: 1.1, phase: 2.3, orbitR: 0.38, color: '#34d399' },
      { id: 'string-theory', pos: [6.4, -0.8, 0.2], scale: 1.22, phase: 3.1, orbitR: 0.4, color: '#818cf8' },
      { id: 'chaos', pos: [6.8, 3.3, -2.2], scale: 1.15, phase: 4.5, orbitR: 0.32, color: '#2dd4bf' },
      { id: 'black-hole', pos: [-0.8, -2.7, 1.4], scale: 1.15, phase: 5.2, orbitR: 0.35, color: '#fb7185' },
    ];
    this.screenBounds = [];

    // Multi-depth drifting starfield + bokeh dust
    this.stars = Array.from({ length: 280 }, (_, i) => ({
      x: ((i * 73.91) % 1000) / 1000,
      y: ((i * 197.37) % 1000) / 1000,
      z: 0.25 + ((i * 37) % 100) / 110,
      r: i % 23 === 0 ? 2.6 + (i % 3) * 1.1 : 0.55 + ((i * 41) % 100) / 80,
      a: i % 23 === 0 ? 0.22 : 0.28 + ((i * 29) % 100) / 140,
      tint: i % 5 === 0 ? '#7dd3fc' : i % 7 === 0 ? '#fcd34d' : i % 11 === 0 ? '#c4b5fd' : '#f1f5f9',
      tw: (i % 9) * 0.7,
    }));

    // Floating accretion sparks for Black Hole miniature
    this.bhSparks = Array.from({ length: 34 }, (_, i) => ({
      ang: (i / 34) * Math.PI * 2,
      r: 0.75 + Math.random() * 1.35,
      spd: 0.9 + Math.random() * 1.4,
      y: (Math.random() - 0.5) * 0.16,
    }));

    // Occasional shooting meteors
    this.meteors = [];
    this.nextMeteor = 1.6;

    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
    this.bindInput();
  }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.w = Math.max(200, Math.floor(r.width));
    this.h = Math.max(200, Math.floor(r.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  focusLab(id) {
    this.selectedId = id;
    if (!id) {
      this.tTarget = [0, 0.2, 0];
      this.tDist = 18.8;
      return;
    }
    const n = this.nodes.find((x) => x.id === id);
    if (!n) return;
    this.tTarget = [n.pos[0] + 1.9, n.pos[1] * 0.9, n.pos[2]];
    this.tDist = 10.6;
  }

  bindInput() {
    let down = false, moved = false, lx = 0, ly = 0;
    const el = this.canvas.parentElement;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, .u-preview, .u-dock, .u-footer, .u-chip-top, .u-header')) return;
      down = true; moved = false; lx = e.clientX; ly = e.clientY;
      this.vYaw = 0;
    });

    window.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      this.mouseX = (mx / Math.max(1, this.w)) * 2 - 1;
      this.mouseY = (my / Math.max(1, this.h)) * 2 - 1;

      if (down) {
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        if (Math.hypot(dx, dy) > 2) moved = true;
        lx = e.clientX; ly = e.clientY;
        this.tYaw -= dx * 0.0062;
        this.vYaw = -dx * 0.004;
        this.tPitch = Math.max(-0.85, Math.min(0.95, this.tPitch + dy * 0.005));
      } else {
        let hit = null;
        for (const b of this.screenBounds) {
          if (Math.hypot(mx - b.x, my - b.y) < b.r) { hit = b.id; break; }
        }
        this.hoverId = hit;
        el.style.cursor = hit ? 'pointer' : 'grab';
      }
    });

    window.addEventListener('pointerup', () => {
      if (down && !moved && this.hoverId) {
        this.focusLab(this.hoverId);
        this.onSelectLab?.(this.hoverId);
      }
      down = false;
    });

    el.addEventListener('wheel', (e) => {
      if (e.target.closest('.u-preview, .p-modal, .settings-view, .auth-view')) return;
      e.preventDefault();
      this.tDist = Math.max(7.5, Math.min(32, this.tDist * (e.deltaY > 0 ? 1.075 : 0.928)));
    }, { passive: false });
  }

  getBasis() {
    const yawNow = this.yaw + this.sMouseX * 0.16;
    const pitchNow = this.pitch - this.sMouseY * 0.09;
    const cp = Math.cos(pitchNow);
    const camPos = [
      this.target[0] + this.dist * cp * Math.sin(yawNow),
      this.target[1] + this.dist * Math.sin(pitchNow),
      this.target[2] + this.dist * cp * Math.cos(yawNow),
    ];
    const fwd = vNorm([this.target[0] - camPos[0], this.target[1] - camPos[1], this.target[2] - camPos[2]]);
    const right = vNorm(vCross(fwd, [0, 1, 0]));
    const up = vCross(right, fwd);
    return { camPos, fwd, right, up, f: this.h * 0.98 };
  }

  proj(p, b) {
    const dx = p[0] - b.camPos[0], dy = p[1] - b.camPos[1], dz = p[2] - b.camPos[2];
    const cx = dx * b.right[0] + dy * b.right[1] + dz * b.right[2];
    const cy = dx * b.up[0] + dy * b.up[1] + dz * b.up[2];
    const cz = dx * b.fwd[0] + dy * b.fwd[1] + dz * b.fwd[2];
    if (cz <= 0.3) return null;
    return { x: this.w * 0.5 + (cx / cz) * b.f, y: this.h * 0.5 - (cy / cz) * b.f, z: cz, s: b.f / cz };
  }

  nodeWorldPos(n) {
    // Gentle organic floating & breathing path
    return [
      n.pos[0] + Math.sin(this.t * 0.42 + n.phase) * n.orbitR,
      n.pos[1] + Math.cos(this.t * 0.55 + n.phase * 1.3) * (n.orbitR * 0.85),
      n.pos[2] + Math.sin(this.t * 0.34 + n.phase * 0.7) * (n.orbitR * 0.5),
    ];
  }

  start() {
    const frame = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const reduced = document.documentElement.classList.contains('reduce-motion');
      const speed = reduced ? 0.14 : 1.0;
      this.t += dt * speed;

      // Apply silky inertia decay + gentle autonomous cosmic drift
      if (!this.selectedId && !reduced) {
        this.tYaw += dt * 0.042;
      }
      this.tYaw += this.vYaw;
      this.vYaw *= Math.pow(0.04, dt);

      const sm = 1 - Math.exp(-5.0 * dt);
      const pm = 1 - Math.exp(-4.2 * dt);
      this.yaw += (this.tYaw - this.yaw) * sm;
      this.pitch += (this.tPitch - this.pitch) * sm;
      this.dist += (this.tDist - this.dist) * sm;
      this.sMouseX += (this.mouseX - this.sMouseX) * pm;
      this.sMouseY += (this.mouseY - this.sMouseY) * pm;
      for (let i = 0; i < 3; i++) this.target[i] += (this.tTarget[i] - this.target[i]) * sm;

      // Spawn shooting stars occasionally
      if (!reduced) {
        this.nextMeteor -= dt;
        if (this.nextMeteor <= 0) {
          this.meteors.push({
            x: Math.random() * this.w * 0.85,
            y: Math.random() * this.h * 0.45,
            vx: 420 + Math.random() * 260,
            vy: 145 + Math.random() * 95,
            life: 0,
            max: 0.75 + Math.random() * 0.4,
          });
          this.nextMeteor = 2.6 + Math.random() * 4.2;
        }
        for (const m of this.meteors) { m.x += m.vx * dt; m.y += m.vy * dt; m.life += dt; }
        this.meteors = this.meteors.filter((m) => m.life < m.max);
      }

      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    // Rich animated Aurora Nebula Backdrop
    const bg = ctx.createRadialGradient(this.w * 0.5, this.h * 0.45, 0, this.w * 0.5, this.h * 0.5, Math.max(this.w, this.h) * 0.75);
    bg.addColorStop(0, '#101530');
    bg.addColorStop(0.55, '#070914');
    bg.addColorStop(1, '#03040a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.w, this.h);

    // Drifting translucent aurora clouds
    const drawAurora = (cx, cy, r, col) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawAurora(this.w * (0.28 + Math.sin(this.t * 0.14) * 0.06) - this.sMouseX * 26, this.h * 0.36 - this.sMouseY * 18, this.w * 0.36, 'rgba(56, 189, 248, 0.075)');
    drawAurora(this.w * (0.72 + Math.cos(this.t * 0.11) * 0.07) - this.sMouseX * 32, this.h * 0.48 - this.sMouseY * 22, this.w * 0.38, 'rgba(139, 92, 246, 0.085)');
    drawAurora(this.w * (0.52 + Math.sin(this.t * 0.18) * 0.08), this.h * 0.78, this.w * 0.32, 'rgba(251, 113, 133, 0.055)');

    // Drifting parallax starfield
    for (const s of this.stars) {
      const px = ((s.x * this.w - this.sMouseX * 24 * s.z + this.t * 4 * s.z) % this.w + this.w) % this.w;
      const py = ((s.y * this.h - this.sMouseY * 16 * s.z) % this.h + this.h) % this.h;
      const tw = 0.6 + 0.4 * Math.sin(this.t * 2.1 + s.tw);
      ctx.save();
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shooting stars
    for (const m of this.meteors) {
      const fade = Math.sin((m.life / m.max) * Math.PI);
      const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.2, m.y - m.vy * 0.2);
      grad.addColorStop(0, `rgba(224,242,254,${fade * 0.9})`);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - m.vx * 0.2, m.y - m.vy * 0.2);
      ctx.stroke();
      ctx.restore();
    }

    const b = this.getBasis();

    // Sweeping illuminated orbital rings
    const drawOrbit = (rx, rz, tiltX, tiltZ, col, pulseSpeed) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      let ok = false;
      for (let i = 0; i <= 92; i++) {
        const a = (i / 92) * Math.PI * 2 + this.t * pulseSpeed;
        const x = Math.cos(a) * rx;
        const z = Math.sin(a) * rz;
        const p = this.proj([x, x * tiltX + z * tiltZ, z], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    };
    drawOrbit(9.4, 7.2, 0.14, 0.08, 'rgba(56,189,248,0.14)', 0.02);
    drawOrbit(11.8, 8.6, -0.16, 0.05, 'rgba(167,139,250,0.11)', -0.015);
    drawOrbit(5.0, 5.0, 0.34, -0.22, 'rgba(251,146,60,0.15)', 0.04);

    // Subtle energy filaments linking central core to outer labs
    const coreP = this.proj(this.nodeWorldPos(this.nodes[0]), b);
    if (coreP) {
      for (let i = 1; i < this.nodes.length; i++) {
        const np = this.proj(this.nodeWorldPos(this.nodes[i]), b);
        if (!np) continue;
        ctx.save();
        const lg = ctx.createLinearGradient(coreP.x, coreP.y, np.x, np.y);
        lg.addColorStop(0, 'rgba(56,189,248,0.12)');
        lg.addColorStop(0.5, 'rgba(255,255,255,0.03)');
        lg.addColorStop(1, this.nodes[i].color + '28');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(coreP.x, coreP.y);
        ctx.lineTo(np.x, np.y);
        ctx.stroke();

        // Tiny glowing signal pulse gliding along filament
        const f = (this.t * 0.25 + i * 0.33) % 1;
        const sx = coreP.x + (np.x - coreP.x) * f;
        const sy = coreP.y + (np.y - coreP.y) * f;
        ctx.fillStyle = this.nodes[i].color;
        ctx.globalAlpha = Math.sin(f * Math.PI) * 0.7;
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw all 6 animated sculptures back-to-front
    this.screenBounds = [];
    const sorted = this.nodes
      .map((node) => ({ node, wpos: this.nodeWorldPos(node) }))
      .map((x) => ({ ...x, center: this.proj(x.wpos, b) }))
      .filter((x) => x.center)
      .sort((a, c) => c.center.z - a.center.z);

    for (const { node, wpos, center } of sorted) {
      const active = node.id === this.selectedId || node.id === this.hoverId;
      const radPx = Math.max(40, Math.min(125, center.s * node.scale * 1.48));
      this.screenBounds.push({ id: node.id, x: center.x, y: center.y, r: radPx });

      if (node.id === 'schrodinger') this.drawSchrodinger(ctx, b, wpos, node, center, active);
      else if (node.id === 'wormhole') this.drawWormhole(ctx, b, wpos, node, active);
      else if (node.id === 'geometry') this.drawSaddle(ctx, b, wpos, node, active);
      else if (node.id === 'string-theory') this.drawTesseract(ctx, b, wpos, node, active);
      else if (node.id === 'chaos') this.drawChaos(ctx, b, wpos, node, active);
      else if (node.id === 'black-hole') this.drawBlackHole(ctx, b, wpos, node, center, active);

      if (active) {
        const meta = LAB_CATALOG.find((l) => l.id === node.id);
        if (meta) {
          ctx.save();
          ctx.font = '600 11px Inter, sans-serif';
          const tw = ctx.measureText(meta.name).width + 20;
          const ly = Math.min(this.h - 140, center.y + radPx * 0.65);
          ctx.fillStyle = 'rgba(7, 10, 22, 0.92)';
          ctx.strokeStyle = meta.color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(center.x - tw * 0.5, ly, tw, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.name, center.x, ly + 12);
          ctx.restore();
        }
      }
    }
  }

  rot3(v, ax, ay) {
    let [x, y, z] = v;
    const cx = Math.cos(ax), sx = Math.sin(ax);
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    const cy = Math.cos(ay), sy = Math.sin(ay);
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return [x, y, z];
  }

  // Luminous pulsing quantum core + counter-rotating orbitals + wave ribbon
  drawSchrodinger(ctx, b, wp, node, center, active) {
    const rPx = center.s * node.scale * 1.45;
    const pulse = 1 + 0.08 * Math.sin(this.t * 2.2);
    ctx.save();
    const g = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, rPx * 1.35 * pulse);
    g.addColorStop(0, active ? 'rgba(56,189,248,0.52)' : 'rgba(56,189,248,0.34)');
    g.addColorStop(0.45, 'rgba(99,102,241,0.16)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(center.x, center.y, rPx * 1.35 * pulse, 0, Math.PI * 2); ctx.fill();

    // Orbiting electron rings with glowing dots!
    for (let i = 0; i < 3; i++) {
      const spd = (i % 2 === 0 ? 1 : -1) * (0.65 + i * 0.18);
      ctx.strokeStyle = active ? 'rgba(125,211,252,0.8)' : 'rgba(125,211,252,0.42)';
      ctx.lineWidth = active ? 1.4 : 1.0;
      ctx.beginPath(); let ok = false;
      for (let j = 0; j <= 44; j++) {
        const a = (j / 44) * Math.PI * 2;
        const p3 = this.rot3([Math.cos(a) * 2.05, 0, Math.sin(a) * 2.05], this.t * 0.35 + i * 1.05, this.t * spd * 0.3 + i * 0.7);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      // Glowing orbiting quantum particle
      const ea = this.t * spd * 1.6 + i * 2.1;
      const ep3 = this.rot3([Math.cos(ea) * 2.05, 0, Math.sin(ea) * 2.05], this.t * 0.35 + i * 1.05, this.t * spd * 0.3 + i * 0.7);
      const ep = this.proj([wp[0] + ep3[0], wp[1] + ep3[1], wp[2] + ep3[2]], b);
      if (ep) {
        ctx.fillStyle = '#e0f2fe'; ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(ep.x, ep.y, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // Smooth undulating amber wave ribbon
    ctx.strokeStyle = active ? 'rgba(251,191,36,0.95)' : 'rgba(251,146,60,0.7)';
    ctx.lineWidth = 1.25;
    for (let row = 0; row < 5; row++) {
      ctx.beginPath(); let ok = false;
      const zOff = (row - 2) * 0.36;
      for (let i = 0; i <= 36; i++) {
        const u = (i / 36) * 4.4 - 2.2;
        const y = Math.sin(u * 2.1 + this.t * 2.9 + row * 0.4) * 0.56 * Math.exp(-u * u * 0.16) - 0.9;
        const p3 = this.rot3([u, y, zOff], 0.12, this.t * 0.2);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Morris–Thorne Purple Wormhole with traveling golden energy pulse
  drawWormhole(ctx, b, wp, node, active) {
    ctx.save();
    const s = node.scale;
    const pulseV = Math.sin(this.t * 1.45) * 0.9;
    const rings = 12;
    for (let i = 0; i < rings; i++) {
      const v = (i / (rings - 1)) * 2 - 1;
      const y = v * 1.75 * s;
      const r = (0.4 + v * v * 0.95) * s;
      const isPulse = Math.abs(v - pulseV) < 0.22;
      const isThroat = Math.abs(v) < 0.14;
      ctx.strokeStyle = isThroat ? '#fbbf24' : isPulse ? '#e879f9' : active ? 'rgba(192,132,252,0.9)' : 'rgba(167,139,250,0.5)';
      ctx.lineWidth = isThroat ? 2.2 : isPulse ? 1.8 : 0.85;
      ctx.beginPath(); let ok = false;
      for (let j = 0; j <= 32; j++) {
        const a = (j / 32) * Math.PI * 2 + this.t * 0.35;
        const p3 = this.rot3([Math.cos(a) * r, y, Math.sin(a) * r], 0.36, this.t * 0.32);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + this.t * 0.35;
      ctx.strokeStyle = active ? 'rgba(192,132,252,0.68)' : 'rgba(167,139,250,0.34)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); let ok = false;
      for (let i = 0; i <= 14; i++) {
        const v = (i / 14) * 2 - 1;
        const y = v * 1.75 * s;
        const r = (0.4 + v * v * 0.95) * s;
        const p3 = this.rot3([Math.cos(a) * r, y, Math.sin(a) * r], 0.36, this.t * 0.32);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Living breathing harmonic saddle surface
  drawSaddle(ctx, b, wp, node, active) {
    ctx.save();
    ctx.strokeStyle = active ? 'rgba(52,211,153,0.95)' : 'rgba(52,211,153,0.58)';
    ctx.lineWidth = active ? 1.25 : 0.9;
    const s = node.scale * 1.32;
    const n = 10;
    const zFn = (u, v) => (u * u - v * v) * 0.5 * s + Math.sin(u * 2.5 + this.t * 2.0) * Math.cos(v * 2.5 - this.t * 1.6) * 0.16 * s;
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1;
      ctx.beginPath(); let ok = false;
      for (let j = 0; j < n; j++) {
        const v = (j / (n - 1)) * 2 - 1;
        const p3 = this.rot3([u * s, zFn(u, v), v * s], 0.45, this.t * 0.42);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let j = 0; j < n; j++) {
      const v = (j / (n - 1)) * 2 - 1;
      ctx.beginPath(); let ok = false;
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1)) * 2 - 1;
        const p3 = this.rot3([u * s, zFn(u, v), v * s], 0.45, this.t * 0.42);
        const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
        if (!p) { ok = false; continue; }
        if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Smooth rotating 4D Tesseract with luminous vertices
  drawTesseract(ctx, b, wp, node, active) {
    ctx.save();
    const ang = this.t * 0.72;
    const pts = TESS_VERTS.map((v) => {
      let [x, y, z, w] = v;
      [x, w] = [x * Math.cos(ang) - w * Math.sin(ang), x * Math.sin(ang) + w * Math.cos(ang)];
      [y, z] = [y * Math.cos(ang * 0.68) - z * Math.sin(ang * 0.68), y * Math.sin(ang * 0.68) + z * Math.cos(ang * 0.68)];
      const persp = 2.6 / (3.3 - w);
      const p3 = this.rot3([x * persp * node.scale, y * persp * node.scale, z * persp * node.scale], 0.25, this.t * 0.25);
      return this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
    });
    for (const [i, j] of TE_SAFE()) {
      const a = pts[i], c = pts[j];
      if (!a || !c) continue;
      ctx.strokeStyle = active ? 'rgba(165,180,252,0.95)' : (TV_W(i) > 0 ? 'rgba(129,140,248,0.68)' : 'rgba(56,189,248,0.45)');
      ctx.lineWidth = active ? 1.45 : 1.0;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
    for (const p of pts) {
      if (!p) continue;
      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, active ? 3 : 2.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Live glowing comet racing through the 3D Lorenz Attractor!
  drawChaos(ctx, b, wp, node, active) {
    ctx.save();
    const len = LORENZ_PTS.length;
    ctx.strokeStyle = active ? 'rgba(45,212,191,0.48)' : 'rgba(45,212,191,0.28)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); let ok = false;
    for (let i = 0; i < len; i += 2) {
      const lp = LORENZ_PTS[i];
      const p3 = this.rot3([lp[0] * node.scale, lp[1] * node.scale, lp[2] * node.scale], 0.35, this.t * 0.45);
      const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
      if (!p) { ok = false; continue; }
      if (!ok) { ctx.moveTo(p.x, p.y); ok = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Bright racing neon trail head
    const headIdx = Math.floor((this.t * 82) % len);
    const tailLen = 95;
    for (let k = 0; k < tailLen; k++) {
      const idx = (headIdx - k + len) % len;
      const lp = LORENZ_PTS[idx];
      const p3 = this.rot3([lp[0] * node.scale, lp[1] * node.scale, lp[2] * node.scale], 0.35, this.t * 0.45);
      const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
      if (!p) continue;
      const f = 1 - k / tailLen;
      ctx.fillStyle = f > 0.85 ? '#f0fdfa' : '#2dd4bf';
      ctx.globalAlpha = f * 0.95;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.4 + f * 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Spinning Black Hole core with swirling accretion sparks!
  drawBlackHole(ctx, b, wp, node, center, active) {
    const s = node.scale;
    ctx.save();
    // Soft glowing horizon corona
    const g = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, center.s * s * 1.15);
    g.addColorStop(0, '#000');
    g.addColorStop(0.32, 'rgba(251,113,133,0.45)');
    g.addColorStop(0.65, 'rgba(251,146,60,0.16)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(center.x, center.y, center.s * s * 1.15, 0, Math.PI * 2); ctx.fill();

    // Tilted spinning glowing accretion sparks
    for (const sp of this.bhSparks) {
      const ang = sp.ang + this.t * sp.spd * 1.4;
      const p3 = this.rot3([Math.cos(ang) * sp.r * s, sp.y * s, Math.sin(ang) * sp.r * s], 0.34, this.t * 0.15);
      const p = this.proj([wp[0] + p3[0], wp[1] + p3[1], wp[2] + p3[2]], b);
      if (!p) continue;
      ctx.fillStyle = sp.r < 1.1 ? '#fef08a' : sp.r < 1.55 ? '#fb923c' : '#fb7185';
      ctx.globalAlpha = active ? 0.95 : 0.78;
      ctx.beginPath(); ctx.arc(p.x, p.y, sp.r < 1.1 ? 2.4 : 1.7, 0, Math.PI * 2); ctx.fill();
    }

    // Event horizon ring + dark center
    ctx.globalAlpha = 1;
    const hr = Math.max(12, center.s * s * 0.44);
    ctx.fillStyle = '#030307';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = active ? 2.2 : 1.5;
    ctx.beginPath(); ctx.arc(center.x, center.y, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function TE_SAFE() { return TESS_EDGES; }
function TV_W(i) { return TESS_VERTS[i][3]; }
