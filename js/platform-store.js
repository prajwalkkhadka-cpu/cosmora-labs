// Shared Platform Store: Auth (local salted SHA-256), Settings, Branding, Saved Library & CSV Export

const KEY_SETTINGS = 'aetheria_settings_v1';
const KEY_USERS = 'aetheria_users_v1';
const KEY_SESSION = 'aetheria_session_v1';
const KEY_LIBRARY = 'aetheria_library_v1';
const KEY_REQUESTS = 'aetheria_requests_v1';
const KEY_CONSENT = 'aetheria_consent_v1';

// Locked Site Branding & Owner Info (NOT editable by public visitors!)
export const SITE_INFO = {
  brandName: 'COSMORA',
  ownerName: 'prajwal',
  copyrightYear: '2026',
  githubProfile: 'https://github.com/prajwalkkhadka-cpu',
  githubRepo: 'https://github.com/prajwalkkhadka-cpu/cosmora-labs',
  contactEmail: 'poojakkhadka@gmail.com',
};

export const DEFAULT_SETTINGS = {
  appearance: 'dark', // 'dark' | 'light' | 'system'
  reduceMotion: false,
  defaultQuality: 'auto',
  audioVolume: 0.45,
  showTipsDefault: false,
  greetingDismissed: false,
};

export const LAB_CATALOG = [
  {
    id: 'string-theory',
    num: '01',
    name: 'String Theory Explorer',
    category: 'Theoretical physics',
    badge: 'LIVE',
    color: '#93c5fd',
    accent: '#60a5fa',
    desc: 'Explore higher dimensions, 4D tesseracts, Calabi–Yau manifolds, vibrating strings, and compactification.',
    modules: ['01 Dimensions', '02 Calabi–Yau', '03 Vibrations', '04 Compactification'],
    url: 'labs.html?lab=string-theory',
  },
  {
    id: 'schrodinger',
    num: '02',
    name: 'Schrödinger Equation Explorer',
    category: 'Quantum mechanics',
    badge: 'LIVE',
    color: '#fdba74',
    accent: '#f97316',
    desc: 'Explore complex wavefunctions, potential wells, quantum tunneling, double-slit interference, and measurement collapse.',
    modules: ['01 Wavefunction', '02 Potential wells', '03 Tunneling', '04 Interference', '05 Measurement'],
    url: 'labs.html?lab=schrodinger',
  },
  {
    id: 'black-hole',
    num: '03',
    name: 'Black Hole & Spacetime Explorer',
    category: 'Astrophysics',
    badge: 'LIVE',
    color: '#f87171',
    accent: '#ea5e56',
    desc: 'GPU-traced relativistic lensing, Kerr spin, Flamm curvature, time dilation, orbits, Hawking radiation, and spaghettification.',
    modules: ['01 Anatomy', '02 Curvature', '03 Lensing', '04 Time', '05 Orbits', '06 Extreme (NEW)'],
    url: 'blackhole.html',
  },
  {
    id: 'wormhole',
    num: '05',
    name: 'Wormhole Explorer',
    category: 'General relativity',
    badge: 'LIVE',
    color: '#c4b5fd',
    accent: '#a78bfa',
    desc: 'Explore a hypothetical Morris–Thorne traversable wormhole, reshape its throat, and fly through to another universe.',
    modules: ['01 Explore', '02 Build & Travel', '03 Spacetime Geometry', '04 Experiments'],
    url: 'labs.html?lab=wormhole',
  },
  {
    id: 'geometry',
    num: '06',
    name: 'The Geometry of Mathematics',
    category: 'Mathematics',
    badge: 'LIVE',
    color: '#86efac',
    accent: '#4ade80',
    desc: 'Explore 3D multivariable surfaces, tangent planes, gradients, live gradient descent optimization, and Gaussian curvature.',
    modules: ['01 Function Explorer', '02 Differential Explorer', '03 Optimization Lab', '04 Curvature & Geometry'],
    url: 'labs.html?lab=geometry',
  },
  {
    id: 'chaos',
    num: '07',
    name: 'Chaos Theory Explorer',
    category: 'Nonlinear dynamics',
    badge: 'LIVE',
    color: '#5eead4',
    accent: '#2dd4bf',
    desc: 'Explore Lorenz attractors, the butterfly effect, double pendulums, bifurcations, Mandelbrot fractals, and the three-body problem.',
    modules: ['01 Lorenz Attractor', '02 Butterfly Effect', '03 Double Pendulum', '04 Bifurcation', '05 Mandelbrot', '06 Three-Body'],
    url: 'labs.html?lab=chaos',
  },
];

export function getSettings() {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(next)); } catch {}
  applyAppearance(next);
  return next;
}

export function resetSettings() {
  try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(DEFAULT_SETTINGS)); } catch {}
  applyAppearance(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS };
}

export function resolveTheme(appearance) {
  if (appearance === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return appearance === 'light' ? 'light' : 'dark';
}

export function applyAppearance(settings = getSettings(), forceDarkUniverse = false) {
  const theme = forceDarkUniverse ? 'dark' : resolveTheme(settings.appearance);
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.classList.toggle('reduce-motion', !!settings.reduceMotion);
  return theme;
}

export function cycleAppearance() {
  const cur = getSettings().appearance;
  const next = cur === 'dark' ? 'light' : cur === 'light' ? 'system' : 'dark';
  return saveSettings({ appearance: next });
}

export function getCopyrightLine() {
  return `© ${SITE_INFO.copyrightYear} ${SITE_INFO.ownerName}. All rights reserved.`;
}

// Consent
export function getConsent() {
  try { return localStorage.getItem(KEY_CONSENT); } catch { return null; }
}
export function setConsent(val) {
  try { localStorage.setItem(KEY_CONSENT, val); } catch {}
}

// Web Crypto SHA-256 salted password hash (never stores plaintext passwords)
async function hashPassword(password, salt) {
  if (window.crypto && window.crypto.subtle) {
    const enc = new TextEncoder().encode(`${salt}:${password}`);
    const buf = await window.crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Simple fallback if non-secure context
  let h = 5381;
  const s = `${salt}:${password}`;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16);
}

function getUsers() {
  try { return JSON.parse(localStorage.getItem(KEY_USERS) || '[]'); } catch { return []; }
}
function setUsers(users) {
  try { localStorage.setItem(KEY_USERS, JSON.stringify(users)); } catch {}
}

export function getSession() {
  try {
    const raw = localStorage.getItem(KEY_SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function checkPasswordStrength(pw, name = '', email = '') {
  const lower = (pw || '').toLowerCase();
  const rules = {
    len: pw.length >= 10,
    notSimple: !['password', '1234567890', 'qwertyuiop', 'letmein123'].some((c) => lower.includes(c)),
    noPersonal:
      (!name || name.trim().length < 3 || !lower.includes(name.trim().toLowerCase())) &&
      (!email || email.split('@')[0].length < 3 || !lower.includes(email.split('@')[0].toLowerCase())),
    variety: (/[A-Z]/.test(pw) ? 1 : 0) + (/[0-9]/.test(pw) ? 1 : 0) + (/[^A-Za-z0-9]/.test(pw) ? 1 : 0) + (pw.split(/\s+/).filter(Boolean).length >= 3 ? 2 : 0) >= 1,
  };
  const score =
    (rules.len ? 1 : 0) +
    (pw.length >= 14 ? 1 : 0) +
    (rules.notSimple && rules.noPersonal ? 1 : 0) +
    (rules.variety ? 1 : 0);
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  return { score, label, rules, ok: rules.len && rules.notSimple && rules.noPersonal };
}

export async function signUp({ name, email, password, newsletter = false }) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();
  if (!cleanName) return { ok: false, error: 'Please enter your name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'Please enter a valid email address.' };
  const st = checkPasswordStrength(password, cleanName, cleanEmail);
  if (!st.ok) return { ok: false, error: 'Password must be at least 10 characters, avoid common phrases, and not contain your name or email.' };

  const users = getUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    return { ok: false, error: 'An account with this email already exists.' };
  }
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const hash = await hashPassword(password, salt);
  const user = {
    id: `usr_${Date.now().toString(36)}`,
    name: cleanName,
    email: cleanEmail,
    salt,
    hash,
    newsletter: !!newsletter,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  setUsers(users);
  const session = { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
  localStorage.setItem(KEY_SESSION, JSON.stringify(session));
  return { ok: true, user: session };
}

export async function signIn({ email, password }) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const users = getUsers();
  const user = users.find((u) => u.email === cleanEmail);
  if (!user) return { ok: false, error: 'No account found with that email.' };
  const hash = await hashPassword(password, user.salt);
  if (hash !== user.hash) return { ok: false, error: 'Incorrect password.' };
  const session = { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
  localStorage.setItem(KEY_SESSION, JSON.stringify(session));
  return { ok: true, user: session };
}

export function signOut() {
  localStorage.removeItem(KEY_SESSION);
}

// Saved simulation setups library
export function getLibrary() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY_LIBRARY) || '[]');
    const sess = getSession();
    return sess ? all.filter((item) => item.userId === sess.id || !item.userId) : all.filter((item) => !item.userId);
  } catch { return []; }
}

export function saveToLibrary({ labId, labName, title, url, params }) {
  const all = (() => { try { return JSON.parse(localStorage.getItem(KEY_LIBRARY) || '[]'); } catch { return []; } })();
  const sess = getSession();
  const item = {
    id: `lib_${Date.now().toString(36)}`,
    userId: sess ? sess.id : null,
    labId,
    labName,
    title: title || `${labName} Run`,
    url,
    params: params || {},
    savedAt: new Date().toISOString(),
  };
  all.unshift(item);
  try { localStorage.setItem(KEY_LIBRARY, JSON.stringify(all.slice(0, 60))); } catch {}
  return item;
}

export function removeFromLibrary(id) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY_LIBRARY) || '[]');
    localStorage.setItem(KEY_LIBRARY, JSON.stringify(all.filter((x) => x.id !== id)));
  } catch {}
}

export function saveRequest(payload) {
  try {
    const list = JSON.parse(localStorage.getItem(KEY_REQUESTS) || '[]');
    list.unshift({ ...payload, id: `req_${Date.now().toString(36)}`, at: new Date().toISOString() });
    localStorage.setItem(KEY_REQUESTS, JSON.stringify(list.slice(0, 50)));
  } catch {}
}

// Real CSV spreadsheet exporter (free for every lab!)
export function downloadCSV(filename, headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
}

export function exportAllDataJSON() {
  const dump = {
    settings: getSettings(),
    session: getSession(),
    library: getLibrary(),
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `aetheria-backup-${Date.now()}.json`;
  a.click();
}
