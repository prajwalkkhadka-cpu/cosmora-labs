// WebGL2 Relativistic Black Hole Ray-Marching Shader Engine
// Exact null-geodesic bending (r_s = 1 units), Kerr frame-dragging approximation,
// Doppler-beamed accretion disk, Einstein ring source, polar jets, and flat vs GR split compare.

export const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;       // In units of r_s
uniform mat3 uCamMat;       // Columns: right, up, forward
uniform float uFovY;        // Radians
uniform float uSpin;        // Kerr dimensionless spin a* in [0, 0.998]
uniform float uDiskAlpha;   // 0..1 accretion disk visibility
uniform float uDiskInner;   // In units of r_s
uniform float uDiskOuter;   // In units of r_s
uniform float uDoppler;     // 0..1 Doppler beaming intensity
uniform float uJetAlpha;    // 0..1 relativistic polar jets
uniform float uStarsAlpha;  // 0..1 starfield visibility
uniform float uLensingOn;   // 1.0 = exact GR, 0.0 = flat space
uniform float uCompareSplit;// -1 disabled, else [0..1] screen x divider
uniform vec2 uSourceDir;    // Background Einstein source offset (yaw, pitch)
uniform float uSourceOn;    // 0..1 draggable Einstein source visibility
uniform float uRingMark;    // 0..1 critical shadow edge highlight
uniform float uSteps;       // Ray-march max steps
uniform float uHorizonR;    // Event horizon radius in r_s (shrinks with Kerr spin)

const float PI = 3.14159265359;

// Hash & 2D/3D procedural value noise
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += amp * noise2(p);
    p = rot * p * 2.05;
    amp *= 0.5;
  }
  return v;
}

// Starfield + subtle Milky Way dust band + optional Einstein source
vec3 sampleSky(vec3 dir, bool showSource) {
  dir = normalize(dir);
  vec3 col = vec3(0.008, 0.008, 0.016);

  // Subtle galactic plane glow
  float galLat = dot(dir, normalize(vec3(0.28, 0.86, 0.42)));
  float band = exp(-galLat * galLat * 11.0);
  float u = atan(dir.z, dir.x);
  float v = asin(clamp(dir.y, -1.0, 1.0));
  float neb = fbm2(vec2(u * 2.2, v * 3.8));
  float dust = fbm2(vec2(u * 5.0 + 3.1, v * 6.5));
  vec3 nebCol = mix(vec3(0.08, 0.06, 0.16), vec3(0.22, 0.11, 0.12), neb);
  col += nebCol * band * (0.45 + 0.55 * neb) * (1.0 - 0.55 * smoothstep(0.42, 0.72, dust)) * 0.55;

  // Multi-layer crisp stars on spherical grid
  float lon = (u + PI) / (2.0 * PI);
  float lat = (v + PI * 0.5) / PI;

  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 115.0 : 210.0;
    vec2 g = vec2(lon * scale * 2.0, lat * scale);
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash21(cell + float(layer) * 71.7);
    if (h > (layer == 0 ? 0.945 : 0.958)) {
      vec2 jitter = (vec2(hash21(cell + 1.3), hash21(cell + 7.9)) - 0.5) * 0.72;
      float d = length(f - jitter);
      float bright = pow(smoothstep(0.26, 0.0, d), 2.4);
      float temp = hash21(cell + 19.4);
      vec3 starCol = mix(vec3(1.0, 0.76, 0.58), vec3(0.72, 0.85, 1.0), temp);
      starCol = mix(starCol, vec3(1.0, 0.96, 0.9), smoothstep(0.3, 0.7, temp));
      float mag = (layer == 0 ? 1.55 : 0.85) * (0.55 + 0.9 * fract(h * 113.0));
      col += starCol * bright * mag;
    }
  }

  // Draggable bright background galaxy/quasar behind the black hole (for Einstein Ring / Cross!)
  if (showSource) {
    // Base direction directly behind origin from camera
    vec3 backDir = normalize(-uCamPos);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), backDir));
    if (length(cross(vec3(0.0, 1.0, 0.0), backDir)) < 0.001) right = vec3(1.0, 0.0, 0.0);
    vec3 up = cross(backDir, right);
    vec3 srcDir = normalize(backDir + right * uSourceDir.x + up * uSourceDir.y);
    float ang = acos(clamp(dot(dir, srcDir), -1.0, 1.0));
    float core = exp(-ang * ang * 2600.0);
    float halo = exp(-ang * ang * 190.0) * 0.65;
    float outer = exp(-ang * ang * 40.0) * 0.22;
    vec3 srcCol = vec3(0.58, 0.86, 1.0) * (core * 4.5 + halo * 1.4) + vec3(0.95, 0.62, 0.36) * outer;
    col += srcCol;
  }

  return col;
}

// Physically-inspired blackbody ramp with optional Doppler shift
vec3 blackbody(float t) {
  t = clamp(t, 0.0, 1.5);
  vec3 c1 = vec3(0.28, 0.03, 0.05);   // cool dark ruby
  vec3 c2 = vec3(0.86, 0.25, 0.14);   // deep crimson-orange
  vec3 c3 = vec3(1.00, 0.65, 0.28);   // golden amber
  vec3 c4 = vec3(1.00, 0.94, 0.82);   // incandescent white-gold
  vec3 c5 = vec3(0.76, 0.90, 1.00);   // Doppler blue-white
  if (t < 0.30) return mix(c1, c2, t / 0.30);
  if (t < 0.65) return mix(c2, c3, (t - 0.30) / 0.35);
  if (t < 1.00) return mix(c3, c4, (t - 0.65) / 0.35);
  return mix(c4, c5, (t - 1.00) / 0.50);
}

// Evaluate accretion disk emission & opacity at equatorial hit point p
vec4 evalDisk(vec3 p, vec3 rayDir) {
  float r = length(p.xz);
  if (r < uDiskInner || r > uDiskOuter) return vec4(0.0);

  float normR = (r - uDiskInner) / max(0.001, uDiskOuter - uDiskInner);
  float innerFade = smoothstep(0.0, 0.08, normR);
  float outerFade = 1.0 - smoothstep(0.42, 1.0, normR);
  float radial = innerFade * outerFade;

  // Keplerian angular velocity ω ∝ r^(-3/2)
  float phi = atan(p.z, p.x);
  float omega = 1.75 / pow(max(0.8, r), 1.35);
  float swirlAngle = phi + uTime * omega * 0.55 - log(max(0.5, r)) * 4.4;

  float streak1 = fbm2(vec2(r * 2.6, swirlAngle * 2.0));
  float streak2 = fbm2(vec2(r * 5.8 - uTime * 0.05, swirlAngle * 3.0 + 4.1));
  float rings = 0.5 + 0.5 * sin(r * 9.5 + streak1 * 3.2 - uTime * 0.4);
  float density = radial * (0.42 + 0.58 * streak1) * (0.62 + 0.38 * streak2) * (0.72 + 0.28 * rings);

  // Temperature profile T ∝ r^(-3/4)
  float temp = pow(uDiskInner / r, 0.72);

  // Relativistic Doppler beaming: prograde tangent velocity v_phi
  vec3 tang = normalize(vec3(-p.z, 0.0, p.x));
  float beta = clamp(sqrt(0.5 / max(1.0, r)) + uSpin * 0.14 / max(0.9, r), 0.0, 0.68);
  // Ray marches from camera into scene, so photon travels along -rayDir
  float cosTheta = dot(tang, -rayDir);
  float gamma = 1.0 / sqrt(1.0 - beta * beta);
  float dopplerFactor = 1.0 / (gamma * (1.0 - beta * cosTheta));
  // Gravitational redshift sqrt(1 - r_s/r)
  float gravRed = sqrt(max(0.08, 1.0 - uHorizonR / max(uHorizonR + 0.02, r)));
  float gFactor = mix(1.0, clamp(dopplerFactor * gravRed, 0.35, 2.2), uDoppler);

  vec3 col = blackbody(temp * pow(gFactor, 0.78));
  float intensity = density * pow(gFactor, 2.3) * (1.55 + 1.15 * temp);

  return vec4(col * intensity, clamp(density * 1.15, 0.0, 0.92));
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  float aspect = uRes.x / max(1.0, uRes.y);
  float tanHalfFov = tan(uFovY * 0.5);

  vec3 rd = normalize(
    uCamMat[0] * (ndc.x * aspect * tanHalfFov) +
    uCamMat[1] * (ndc.y * tanHalfFov) +
    uCamMat[2]
  );
  vec3 ro = uCamPos;

  // Determine GR vs Flat-space mode (supports split-screen wipe)
  float useGR = uLensingOn;
  if (uCompareSplit >= 0.0) {
    useGR = vUv.x >= uCompareSplit ? 1.0 : 0.0;
  }

  vec3 col = vec3(0.0);
  float alphaLeft = 1.0;
  bool captured = false;
  float minDist = 1e6;
  int maxSteps = int(uSteps);

  vec3 pos = ro;
  vec3 vel = rd;
  // Specific angular momentum squared h^2 = |r x v|^2 for exact Schwarzschild null-geodesic
  vec3 angMom = cross(pos, vel);
  float h2 = dot(angMom, angMom);
  float bImpact = sqrt(h2);

  float diskAccum = 0.0;
  float jetGlow = 0.0;

  // Fast escape if flat-space
  if (useGR < 0.5) {
    // Simple analytic sphere check for flat horizon & plane check for disk
    float b = dot(ro, rd);
    float c = dot(ro, ro) - uHorizonR * uHorizonR;
    float disc = b * b - c;
    float tHit = (disc >= 0.0 && (-b - sqrt(disc)) > 0.0) ? (-b - sqrt(disc)) : 1e6;

    if (uDiskAlpha > 0.01 && abs(rd.y) > 0.0005) {
      float tDisk = -ro.y / rd.y;
      if (tDisk > 0.0 && tDisk < tHit) {
        vec4 d = evalDisk(ro + rd * tDisk, rd);
        col += d.rgb * d.a * uDiskAlpha;
        alphaLeft *= (1.0 - d.a * uDiskAlpha);
      }
    }
    if (tHit < 1e5) {
      col += vec3(0.01) * alphaLeft;
    } else {
      col += sampleSky(rd, uSourceOn > 0.5) * uStarsAlpha * alphaLeft;
    }
    fragColor = vec4(col / (1.0 + col * 0.45), 1.0);
    return;
  }

  // Exact curved-space ray march (Schwarzschild + Kerr frame-dragging term)
  for (int i = 0; i < 240; i++) {
    if (i >= maxSteps) break;

    float r = length(pos);
    if (r < minDist) minDist = r;

    // Event horizon capture
    if (r <= uHorizonR * 1.01) {
      captured = true;
      break;
    }

    // Far escape
    if (r > 65.0 && dot(pos, vel) > 0.0) {
      break;
    }

    // Adaptive step size: tight near photon sphere (1.5 r_s) and equatorial plane
    float dt = clamp(0.065 * (r - uHorizonR * 0.65), 0.025, 1.35);
    float planeDist = abs(pos.y);
    if (uDiskAlpha > 0.01 && r > uDiskInner * 0.85 && r < uDiskOuter * 1.15 && planeDist < 1.2) {
      dt = min(dt, max(0.028, planeDist * 0.55));
    }

    // Exact Schwarzschild null geodesic acceleration: a = -1.5 * r_s * h^2 * r / |r|^5 (with r_s = 1)
    vec3 prevPos = pos;
    float r2 = r * r;
    float r5 = r2 * r2 * r;
    vec3 acc = -1.5 * h2 * pos / max(0.01, r5);

    // Kerr frame-dragging gravitomagnetic deflection: bends prograde & retrograde asymmetrically
    if (uSpin > 0.001) {
      vec3 spinVec = vec3(0.0, uSpin * 0.65, 0.0);
      vec3 drag = cross(spinVec, vel) / max(0.25, r2 * r);
      acc += drag * 0.85;
    }

    // Leapfrog / midpoint step for improved accuracy
    vec3 midVel = normalize(vel + acc * (dt * 0.5));
    vec3 midPos = pos + midVel * (dt * 0.5);
    float mr = length(midPos);
    float mr5 = max(0.01, mr * mr * mr * mr * mr);
    vec3 mAcc = -1.5 * h2 * midPos / mr5;
    if (uSpin > 0.001) {
      vec3 spinVec = vec3(0.0, uSpin * 0.65, 0.0);
      mAcc += cross(spinVec, midVel) / max(0.25, mr * mr * mr) * 0.85;
    }

    vel = normalize(vel + mAcc * dt);
    pos = pos + midVel * dt;

    // Relativistic polar jets (volumetric glow along +-Y axis)
    if (uJetAlpha > 0.01 && abs(pos.y) > uHorizonR * 1.1 && abs(pos.y) < 18.0) {
      float axial = abs(pos.y);
      float coneR = 0.24 + axial * 0.14;
      float radialDist = length(pos.xz);
      if (radialDist < coneR * 2.2) {
        float beam = exp(-(radialDist * radialDist) / (coneR * coneR));
        float helix = 0.55 + 0.45 * sin(axial * 2.8 - uTime * 3.8 + atan(pos.z, pos.x) * 2.0);
        float fade = smoothstep(uHorizonR * 1.05, uHorizonR * 2.2, axial) * exp(-axial * 0.16);
        jetGlow += beam * helix * fade * dt * 0.42 * uJetAlpha;
      }
    }

    // Equatorial accretion disk crossing check (linear interpolation)
    if (uDiskAlpha > 0.01 && (prevPos.y * pos.y <= 0.0) && abs(pos.y - prevPos.y) > 1e-6) {
      float frac = prevPos.y / (prevPos.y - pos.y);
      vec3 hit = mix(prevPos, pos, frac);
      vec4 d = evalDisk(hit, vel);
      if (d.a > 0.001) {
        float a = d.a * uDiskAlpha;
        col += d.rgb * a * alphaLeft;
        alphaLeft *= (1.0 - a * 0.88);
        diskAccum += a;
        if (alphaLeft < 0.02) break;
      }
    }
  }

  // Subtle photon ring glow for rays grazing near critical sphere
  float photonProximity = exp(-pow((minDist - 1.5) * 4.8, 2.0));
  if (!captured && uDiskAlpha > 0.01) {
    col += vec3(1.0, 0.72, 0.42) * photonProximity * 0.42 * uDiskAlpha * alphaLeft;
  }

  // Background sky for escaping rays
  if (!captured) {
    col += sampleSky(vel, uSourceOn > 0.5) * uStarsAlpha * alphaLeft;
  } else {
    // Pure black event horizon core
    col += vec3(0.0) * alphaLeft;
  }

  // Add polar jet emission on top (ionized sapphire-violet relativistic plasma)
  vec3 jetCol = mix(vec3(0.32, 0.72, 1.0), vec3(0.72, 0.45, 1.0), clamp(jetGlow * 0.6, 0.0, 1.0));
  col += jetCol * jetGlow;

  // Optional shadow-edge marker ring (critical impact parameter b_c = 2.598 r_s)
  if (uRingMark > 0.01) {
    float bCrit = 2.598076;
    float edgeDist = abs(bImpact - bCrit);
    float ring = smoothstep(0.075, 0.015, edgeDist);
    col = mix(col, vec3(1.0, 0.44, 0.36), ring * 0.9 * uRingMark);
  }

  // Filmic ACES-like tone mapping + slight gamma lift for crisp contrast
  col = col / (1.0 + col * 0.42);
  col = pow(max(col, vec3(0.0)), vec3(0.92));

  fragColor = vec4(col, 1.0);
}
`;

export class RelativisticShader {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    this.ok = false;
    if (!this.gl) return;

    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    this.prog = gl.createProgram();
    gl.attachShader(this.prog, vs);
    gl.attachShader(this.prog, fs);
    gl.linkProgram(this.prog);
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) {
      console.error('Shader link failed:', gl.getProgramInfoLog(this.prog));
      return;
    }

    this.vao = gl.createVertexArray();
    this.uniforms = {};
    const names = [
      'uRes', 'uTime', 'uCamPos', 'uCamMat', 'uFovY', 'uSpin',
      'uDiskAlpha', 'uDiskInner', 'uDiskOuter', 'uDoppler', 'uJetAlpha',
      'uStarsAlpha', 'uLensingOn', 'uCompareSplit', 'uSourceDir',
      'uSourceOn', 'uRingMark', 'uSteps', 'uHorizonR',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(this.prog, n);
    }
    this.ok = true;
  }

  compile(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  resize(w, h, scale = 1.0) {
    if (!this.ok) return;
    const rw = Math.max(2, Math.floor(w * scale));
    const rh = Math.max(2, Math.floor(h * scale));
    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }
    this.gl.viewport(0, 0, rw, rh);
  }

  clear() {
    if (!this.ok) return;
    const gl = this.gl;
    gl.clearColor(0.025, 0.025, 0.043, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  render(params) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    const u = this.uniforms;
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, params.time);
    gl.uniform3f(u.uCamPos, params.camPos[0], params.camPos[1], params.camPos[2]);
    gl.uniformMatrix3fv(u.uCamMat, false, params.camMat);
    gl.uniform1f(u.uFovY, params.fovY);
    gl.uniform1f(u.uSpin, params.spin ?? 0);
    gl.uniform1f(u.uDiskAlpha, params.diskAlpha ?? 0);
    gl.uniform1f(u.uDiskInner, params.diskInner ?? 2.6);
    gl.uniform1f(u.uDiskOuter, params.diskOuter ?? 8.2);
    gl.uniform1f(u.uDoppler, params.doppler ?? 1.0);
    gl.uniform1f(u.uJetAlpha, params.jetAlpha ?? 0);
    gl.uniform1f(u.uStarsAlpha, params.starsAlpha ?? 1.0);
    gl.uniform1f(u.uLensingOn, params.lensingOn ?? 1.0);
    gl.uniform1f(u.uCompareSplit, params.compareSplit ?? -1.0);
    gl.uniform2f(u.uSourceDir, params.sourceDir?.[0] ?? 0, params.sourceDir?.[1] ?? 0);
    gl.uniform1f(u.uSourceOn, params.sourceOn ?? 0);
    gl.uniform1f(u.uRingMark, params.ringMark ?? 0);
    gl.uniform1f(u.uSteps, params.steps ?? 130);
    gl.uniform1f(u.uHorizonR, params.horizonR ?? 1.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
