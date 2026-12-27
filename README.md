# 🌌 COSMORA — Interactive Physics & Math Observatory

**Live Demo:** [https://prajwalkkhadka-cpu.github.io/cosmora-labs/](https://prajwalkkhadka-cpu.github.io/cosmora-labs/)  
**Author:** Prajwal (`prajwalkkhadka-cpu`) · **Contact:** [poojakkhadka@gmail.com](mailto:poojakkhadka@gmail.com)

> **Explore the fabric of reality.** An interactive, zero-dependency 3D scientific universe featuring **6 real-time physics and mathematics laboratories** computed directly in your browser.

---

## ✨ Highlights

- **Silky 60fps 3D Universe Start Menu** — Mouse parallax, spring-damped camera inertia, drifting aurora nebula clouds, shooting stars, orbiting quantum particles, pulsing wormhole energy waves, a racing neon Lorenz comet, spinning black-hole accretion sparks, and a breathing harmonic saddle surface.
- **Zero External Dependencies** — Built purely with HTML5, CSS3, ES Modules, Canvas2D 3D projection, and a custom **WebGL2 GLSL relativistic ray-marching shader**. Opens instantaneously and works offline.
- **Free Analysis Tables & CSV Exports** — Inspect live computed parameter tables inside every laboratory and download real `.csv` spreadsheets with one click.
- **Personal Account & Settings** — Split-screen **Sign In / Create Account** (salted SHA-256 hashing via Web Crypto API, live password strength meter), **Saved Laboratory Library** per profile, **Dark / Light / System** appearance, `Reduce motion`, and rendering quality presets.
- **Cosmic Sonification Audio** — Synthesized Web Audio soundscape in the Black Hole lab (mass-scaled hum, dual drifting time-dilation clock ticks, interaction chimes).

---

## 🧪 The 6 Interactive Laboratories

| Lab | Module | What You Can Explore |
| :--- | :--- | :--- |
| **01** | **String Theory Explorer** | 4D Tesseract (hypercube) dual-plane rotation, Calabi–Yau manifold cross-sections, vibrating open & closed strings, and extra-dimension compactification. |
| **02** | **Schrödinger Equation Explorer** | Complex Gaussian wavepackets (`Re ψ`, `Im ψ`, `\|ψ\|²`), quantized wells & superposition beats, quantum barrier tunneling with live transmission `T`, double-slit interference, and Born-rule measurement collapse histograms. |
| **03** | **Black Hole & Spacetime Explorer** | Custom **WebGL2 GPU ray-marcher** with relativistic lensing & Doppler beaming, **Kerr spin (`a*`)** ergosphere & shifted ISCO, relativistic polar jets, Flamm's paraboloid + gravitational waves, draggable **Einstein-ring** quasar & flat vs. GR split compare, drifting time-dilation clocks, click-to-launch orbits + `V_eff(r)` plot, and the **06 Extreme Lab** (Spaghettification, Hawking evaporation pair-production & Kerr Penrose process). |
| **05** | **Wormhole Explorer** | Rotatable 3D Morris–Thorne traversable throat connecting two universes, adjustable throat radius & flaring, animated fly-through travel, and embedding geometry cross-section. |
| **06** | **The Geometry of Mathematics** | 6 glowing 3D multivariable surfaces (`Saddle`, `Ripple`, `Gaussian`, `Monkey Saddle`, `Double Well`, `Wave`), tangent/gradient `∇f` probe, live **gradient descent optimization**, and Gaussian curvature heatmaps. |
| **07** | **Chaos Theory Explorer** | 3D Lorenz strange attractor, Butterfly Effect diverging twins (`Δ₀ = 0.001`), RK4 Lagrangian double pendulum, Logistic bifurcation map, **click-to-zoom Mandelbrot fractal**, and **Three-Body gravitational choreography** (`Figure-8`, `Lagrange`, `Chaos`). |

---

## ⌨️ Black Hole Lab Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `1` – `6` | Switch experiment tab (`Anatomy` → `Extreme`) |
| `Space` | Play / Pause simulation |
| `R` | Reset camera & simulation |
| `M` | Toggle cosmic sonification audio |
| `C` | Toggle presentation mode (`Esc` to exit) |
| `?` | Open Lab Guide modal |

---

## 🔬 Exact Physics & References

Quantitative calculations use standard SI / CODATA constants (`G = 6.67430×10⁻¹¹`, `c = 299 792 458 m/s`, `ħ = 1.05457×10⁻³⁴`, `k_B = 1.38065×10⁻²³`):
- Schwarzschild & Kerr metrics — Bardeen, Press & Teukolsky (1972)
- Morris–Thorne traversable wormholes — Morris & Thorne (1988)
- Hawking radiation & Bekenstein entropy — Hawking (1974), Bekenstein (1973)
- Lorenz attractor & bifurcation theory — Lorenz (1963), Feigenbaum (1978)

Illustrative procedural visuals (such as swirling accretion plasma textures and polar jet glow) are clearly distinguished from exact computed geodesics and formulas.

---

## 🚀 Run Locally

No build step or `npm install` required! Serve the folder with any static HTTP server:

```bash
# Using Node.js
npx serve .

# Or using Python
python -m http.server 8765
```

Then open `http://localhost:8765` in your browser.

---

## 📬 Contact & Copyright

- **Author:** Prajwal Khadka (`@prajwalkkhadka-cpu`)
- **GitHub:** [https://github.com/prajwalkkhadka-cpu/cosmora-labs](https://github.com/prajwalkkhadka-cpu/cosmora-labs)
- **Email:** [poojakkhadka@gmail.com](mailto:poojakkhadka@gmail.com)

### More Projects
- **[Weather AI Atomic](https://prajwalkkhadka-cpu.github.io/weather-app/)** — iOS-style Weather PWA & Android app ([Source](https://github.com/prajwalkkhadka-cpu/weather-app))
- **[Smart Library Management System](https://github.com/prajwalkkhadka-cpu/smart-library)** — Java 11 CLI app with Maven & Gson JSON storage

© 2026 Prajwal Khadka. All rights reserved.
