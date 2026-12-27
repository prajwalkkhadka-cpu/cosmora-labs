import {
  SITE_INFO,
  LAB_CATALOG,
  getSettings,
  saveSettings,
  resetSettings,
  applyAppearance,
  cycleAppearance,
  getCopyrightLine,
  getSession,
  signUp,
  signIn,
  signOut,
  checkPasswordStrength,
  getLibrary,
  removeFromLibrary,
  saveRequest,
  getConsent,
  setConsent,
  exportAllDataJSON,
} from './platform-store.js';
import { UniverseScene } from './universe.js';

let scene;
let toastTimer;

function toast(msg) {
  const el = document.getElementById('p-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function syncBranding() {
  const s = getSettings();
  document.title = `${SITE_INFO.brandName} — Interactive Physics & Math Observatory`;
  document.querySelectorAll('[data-brand]').forEach((el) => { el.textContent = SITE_INFO.brandName; });
  document.querySelectorAll('[data-copyright]').forEach((el) => { el.textContent = getCopyrightLine(); });
  const appLabel = s.appearance === 'dark' ? 'Dark' : s.appearance === 'light' ? 'Light' : 'System';
  const fa = document.getElementById('foot-appearance');
  if (fa) fa.textContent = `Appearance: ${appLabel}`;

  const authBtn = document.getElementById('btn-open-auth');
  const sess = getSession();
  if (authBtn) {
    if (sess) {
      const init = sess.name.trim()[0]?.toUpperCase() || 'U';
      authBtn.innerHTML = `<span class="u-avatar">${init}</span><span>${sess.name.split(' ')[0]}</span>`;
    } else {
      authBtn.textContent = 'Sign in';
    }
  }
  if (s.greetingDismissed) {
    document.getElementById('greeting-pill')?.classList.add('hidden');
  }
}

function renderDock() {
  const dock = document.getElementById('u-dock');
  if (!dock) return;
  dock.innerHTML =
    LAB_CATALOG.map(
      (lab) => `<button class="dock-pill" data-lab="${lab.id}"><span class="dock-dot" style="background:${lab.color};color:${lab.color}"></span>${lab.name}</button>`
    ).join('') +
    `<button class="dock-pill dock-pill-request" id="btn-request-lab">+ Request a laboratory</button>`;

  dock.querySelectorAll('[data-lab]').forEach((btn) => {
    btn.addEventListener('click', () => selectLab(btn.dataset.lab));
  });
  document.getElementById('btn-request-lab')?.addEventListener('click', () => openModal('request'));
}

function selectLab(id) {
  const preview = document.getElementById('u-preview');
  const hero = document.getElementById('u-hero');
  document.querySelectorAll('.dock-pill').forEach((p) => p.classList.toggle('active', p.dataset.lab === id));

  if (!id) {
    scene.focusLab(null);
    preview.classList.add('hidden');
    hero.style.opacity = '1';
    return;
  }

  const lab = LAB_CATALOG.find((l) => l.id === id);
  if (!lab) return;
  scene.focusLab(id);
  hero.style.opacity = '0';
  preview.classList.remove('hidden');
  preview.innerHTML = `
    <div class="u-preview-meta">
      <span>${lab.category}</span>
      <span>·</span>
      <span class="live-badge">${lab.badge}</span>
    </div>
    <h2>${lab.name}</h2>
    <p class="u-preview-desc">${lab.desc}</p>
    <div class="u-preview-modules">
      ${lab.modules.map((m) => `<span class="mod-chip">${m}</span>`).join('')}
    </div>
    <div class="u-preview-actions">
      <a href="${lab.url}" class="btn-ice">Enter Laboratory →</a>
      <button class="btn-ghost" id="btn-back-universe">← Back to the universe</button>
    </div>
    <p class="u-preview-note">Free &amp; interactive · Analysis tables &amp; CSV export included</p>
  `;
  document.getElementById('btn-back-universe')?.addEventListener('click', () => selectLab(null));
}

// ==================== AUTH VIEW (LOGIN / SIGNUP / FORGOT) ====================
function openAuth(mode = 'login') {
  const view = document.getElementById('auth-view');
  const card = document.getElementById('auth-card');
  const s = getSettings();
  view.classList.remove('hidden');

  if (mode === 'login') {
    card.innerHTML = `
      <h2>Welcome back</h2>
      <p class="auth-sub">Sign in to your ${SITE_INFO.brandName} account.</p>
      <div id="auth-msg"></div>
      <form id="auth-form">
        <div class="form-field"><label>Email</label><input id="a-email" class="form-input" type="email" placeholder="you@example.com" required /></div>
        <div class="form-field">
          <label>Password</label>
          <div class="pw-wrap">
            <input id="a-pw" class="form-input" type="password" placeholder="Your password" required />
            <button type="button" class="pw-toggle" id="pw-eye">Show</button>
          </div>
          <div style="text-align:right;margin-top:6px"><button type="button" id="go-forgot" style="border:none;background:none;color:#93c5fd;font-size:12px;text-decoration:underline;cursor:pointer">Forgot your password?</button></div>
        </div>
        <button type="submit" class="btn-ice">Sign in</button>
      </form>
      <div class="auth-or">OR</div>
      <button id="btn-magic" class="btn-ghost" style="width:100%">Email me a sign-in link</button>
      <div class="auth-links">New to ${SITE_INFO.brandName}? <button id="go-signup">Create an account</button></div>
    `;
    document.getElementById('pw-eye').onclick = () => togglePw('a-pw', 'pw-eye');
    document.getElementById('go-signup').onclick = () => openAuth('signup');
    document.getElementById('go-forgot').onclick = () => openAuth('forgot');
    document.getElementById('btn-magic').onclick = () => {
      const em = document.getElementById('a-email').value.trim();
      showAuthMsg('ok', em ? `Demo magic link prepared for ${em}. (Local accounts use password sign-in.)` : 'Enter your email above first.');
    };
    document.getElementById('auth-form').onsubmit = async (e) => {
      e.preventDefault();
      const res = await signIn({
        email: document.getElementById('a-email').value,
        password: document.getElementById('a-pw').value,
      });
      if (!res.ok) return showAuthMsg('error', res.error);
      closeAuth();
      syncBranding();
      toast(`Welcome back, ${res.user.name}!`);
    };
  } else if (mode === 'signup') {
    card.innerHTML = `
      <h2>Create your account</h2>
      <p class="auth-sub">Free. Every laboratory stays open without one.</p>
      <div id="auth-msg"></div>
      <form id="auth-form">
        <div class="form-field"><label>Name</label><input id="a-name" class="form-input" placeholder="Your name" required /></div>
        <div class="form-field"><label>Email</label><input id="a-email" class="form-input" type="email" placeholder="you@example.com" required /></div>
        <div class="form-field">
          <label>Password</label>
          <div class="pw-wrap">
            <input id="a-pw" class="form-input" type="password" placeholder="Choose a strong password" required />
            <button type="button" class="pw-toggle" id="pw-eye">Show</button>
          </div>
          <div class="pw-meter"><div id="pw-bar" class="pw-meter-bar"></div></div>
          <ul id="pw-rules" class="pw-rules">
            <li id="r-len">• Minimum 10 characters (use a passphrase or mix symbols)</li>
            <li id="r-simple">• Not a common/simple password</li>
            <li id="r-personal">• Doesn't contain your name or email</li>
          </ul>
        </div>
        <div class="form-field"><label>Repeat password</label><input id="a-pw2" class="form-input" type="password" placeholder="Repeat password" required /></div>
        <label class="check-line"><input id="a-terms" type="checkbox" required /><span>I accept the Terms of Use and Privacy Notice.</span></label>
        <label class="check-line"><input id="a-news" type="checkbox" /><span>Occasional updates about new laboratories (optional).</span></label>
        <button type="submit" class="btn-ice" style="margin-top:8px">Create account</button>
      </form>
      <div class="auth-links">Already have an account? <button id="go-login">Sign in</button></div>
    `;
    document.getElementById('pw-eye').onclick = () => togglePw('a-pw', 'pw-eye');
    document.getElementById('go-login').onclick = () => openAuth('login');
    const updateStrength = () => {
      const st = checkPasswordStrength(
        document.getElementById('a-pw').value,
        document.getElementById('a-name').value,
        document.getElementById('a-email').value
      );
      const bar = document.getElementById('pw-bar');
      bar.style.width = `${(st.score / 4) * 100}%`;
      bar.style.background = st.score <= 1 ? '#ea5e56' : st.score === 2 ? '#f59e0b' : st.score === 3 ? '#60a5fa' : '#4ade80';
      document.getElementById('r-len').classList.toggle('ok', st.rules.len);
      document.getElementById('r-simple').classList.toggle('ok', st.rules.notSimple);
      document.getElementById('r-personal').classList.toggle('ok', st.rules.noPersonal);
    };
    ['a-pw', 'a-name', 'a-email'].forEach((id) => document.getElementById(id).addEventListener('input', updateStrength));

    document.getElementById('auth-form').onsubmit = async (e) => {
      e.preventDefault();
      const pw = document.getElementById('a-pw').value;
      const pw2 = document.getElementById('a-pw2').value;
      if (pw !== pw2) return showAuthMsg('error', 'Passwords do not match.');
      const res = await signUp({
        name: document.getElementById('a-name').value,
        email: document.getElementById('a-email').value,
        password: pw,
        newsletter: document.getElementById('a-news').checked,
      });
      if (!res.ok) return showAuthMsg('error', res.error);
      closeAuth();
      syncBranding();
      toast(`Account created! Welcome, ${res.user.name}.`);
    };
  } else {
    card.innerHTML = `
      <h2>Reset your password</h2>
      <p class="auth-sub">Enter your email to receive a reset link.</p>
      <div id="auth-msg"></div>
      <form id="auth-form">
        <div class="form-field"><label>Email</label><input id="a-email" class="form-input" type="email" placeholder="you@example.com" required /></div>
        <button type="submit" class="btn-ice">Send reset link</button>
      </form>
      <div class="auth-links">Remembered it? <button id="go-login">Sign in</button></div>
    `;
    document.getElementById('go-login').onclick = () => openAuth('login');
    document.getElementById('auth-form').onsubmit = (e) => {
      e.preventDefault();
      const em = document.getElementById('a-email').value.trim();
      showAuthMsg('ok', `If an account exists for ${em}, a reset notice has been recorded (connect a cloud backend like Firebase Auth for real emails).`);
    };
  }
}

function togglePw(inputId, btnId) {
  const inp = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.textContent = show ? 'Hide' : 'Show';
}

function showAuthMsg(type, text) {
  const el = document.getElementById('auth-msg');
  if (!el) return;
  el.className = type === 'ok' ? 'form-ok' : 'form-error';
  el.textContent = text;
}

function closeAuth() {
  document.getElementById('auth-view').classList.add('hidden');
}

// ==================== SETTINGS VIEW ====================
function openSettings() {
  const view = document.getElementById('settings-view');
  const s = getSettings();
  applyAppearance(s, false);
  view.classList.remove('hidden');

  // Account block
  const acct = document.getElementById('s-account-block');
  const sess = getSession();
  if (sess) {
    acct.innerHTML = `
      <h2>Account</h2>
      <p>Signed in as <strong>${sess.name}</strong> (${sess.email}). Your saved library and preferences are linked to this profile.</p>
      <div class="settings-btn-row">
        <button id="s-signout" class="btn-s">Sign out</button>
      </div>`;
    document.getElementById('s-signout').onclick = () => {
      signOut();
      syncBranding();
      openSettings();
      toast('Signed out');
    };
  } else {
    acct.innerHTML = `
      <h2>Account</h2>
      <p>You don't need an account: every laboratory works without one. Create a free account to save and organize your favorite setups.</p>
      <div class="settings-btn-row">
        <button id="s-signin" class="btn-s-primary">Sign in</button>
        <button id="s-signup" class="btn-s">Create an account</button>
      </div>`;
    document.getElementById('s-signin').onclick = () => { closeSettings(); openAuth('login'); };
    document.getElementById('s-signup').onclick = () => { closeSettings(); openAuth('signup'); };
  }

  // Appearance cards
  document.querySelectorAll('#appearance-cards .radio-card').forEach((card) => {
    const val = card.dataset.app;
    const act = s.appearance === val;
    card.classList.toggle('active', act);
    card.querySelector('input').checked = act;
    card.onclick = () => {
      saveSettings({ appearance: val });
      applyAppearance(getSettings(), false);
      syncBranding();
      openSettings();
    };
  });

  // Motion & quality
  const rm = document.getElementById('set-reduce-motion');
  rm.checked = !!s.reduceMotion;
  rm.onchange = () => { saveSettings({ reduceMotion: rm.checked }); toast(rm.checked ? 'Reduced motion ON' : 'Full motion ON'); };

  const st = document.getElementById('set-show-tips');
  st.checked = !!s.showTipsDefault;
  st.onchange = () => saveSettings({ showTipsDefault: st.checked });

  const q = document.getElementById('set-quality');
  q.value = s.defaultQuality;
  q.onchange = () => saveSettings({ defaultQuality: q.value });

  // Saved Library
  const libEl = document.getElementById('s-library-list');
  const lib = getLibrary();
  if (!lib.length) {
    libEl.innerHTML = `<p style="color:var(--u-muted);font-size:12.5px">No saved runs yet. Inside any laboratory, click <strong>Save to Library</strong> to bookmark your configuration here!</p>`;
  } else {
    libEl.innerHTML = lib.map((item) => `
      <div class="lib-item">
        <div><strong>${item.title}</strong><small>${item.labName} · ${new Date(item.savedAt).toLocaleString()}</small></div>
        <div style="display:flex;gap:6px">
          <a class="btn-s" href="${item.url}">Open</a>
          <button class="btn-s" data-del="${item.id}">Remove</button>
        </div>
      </div>`).join('');
    libEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.onclick = () => { removeFromLibrary(btn.dataset.del); openSettings(); toast('Removed from library'); };
    });
  }
}

function closeSettings() {
  document.getElementById('settings-view').classList.add('hidden');
  // Keep 3D universe homepage dark
  applyAppearance(getSettings(), true);
}

// ==================== GENERIC MODALS ====================
function openModal(kind) {
  const bd = document.getElementById('p-modal-backdrop');
  const title = document.getElementById('p-modal-title');
  const body = document.getElementById('p-modal-body');
  const s = getSettings();
  bd.classList.remove('hidden');

  if (kind === 'request') {
    title.textContent = 'Request a Laboratory';
    body.innerHTML = `
      <p style="color:#9aa4bc;font-size:12.5px;margin-top:0">Suggest a new interactive physics, math, or engineering simulation.</p>
      <form id="m-req-form">
        <div class="form-field"><label>Topic</label><input id="req-topic" class="form-input" placeholder="e.g., Double-slit delayed choice, Navier–Stokes fluid" required /></div>
        <div class="form-field"><label>What should it show?</label><textarea id="req-desc" class="form-input" rows="3" placeholder="Key concepts, controls, or equations..." required></textarea></div>
        <div class="form-field"><label>Who is it for?</label>
          <select id="req-aud" class="form-input">
            <option>Curious learners</option>
            <option>High school students</option>
            <option selected>University students</option>
            <option>Researchers &amp; educators</option>
          </select>
        </div>
        <div class="form-field"><label>Your email (optional)</label><input id="req-email" class="form-input" type="email" placeholder="you@example.com" /></div>
        <button type="submit" class="btn-ice">Send Request</button>
      </form>`;
    document.getElementById('m-req-form').onsubmit = (e) => {
      e.preventDefault();
      saveRequest({
        type: 'lab-request',
        topic: document.getElementById('req-topic').value,
        desc: document.getElementById('req-desc').value,
        audience: document.getElementById('req-aud').value,
        email: document.getElementById('req-email').value,
      });
      bd.classList.add('hidden');
      toast('Laboratory request saved! Thank you.');
    };
  } else if (kind === 'contact') {
    title.textContent = 'Contact Us';
    body.innerHTML = `
      ${SITE_INFO.contactEmail ? `<p style="color:#cbd5e1;font-size:12.5px;margin-top:0">Direct email: <a href="mailto:${SITE_INFO.contactEmail}" style="color:#38bdf8;text-decoration:underline">${SITE_INFO.contactEmail}</a></p>` : ''}
      <p style="color:#9aa4bc;font-size:12.5px;margin-top:0">GitHub: <a href="${SITE_INFO.githubRepo}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline">${SITE_INFO.githubRepo}</a></p>
      <form id="m-contact-form">
        <div class="form-field"><label>What is it about?</label>
          <select id="c-topic" class="form-input"><option>Question</option><option>Bug report</option><option>Feature suggestion</option><option>Education / Classroom</option></select>
        </div>
        <div class="form-field"><label>Your email</label><input id="c-email" class="form-input" type="email" required placeholder="you@example.com" /></div>
        <div class="form-field"><label>Message</label><textarea id="c-msg" class="form-input" rows="4" maxlength="4000" required placeholder="How can we help?"></textarea></div>
        <button type="submit" class="btn-ice">Send Message</button>
      </form>`;
    document.getElementById('m-contact-form').onsubmit = (e) => {
      e.preventDefault();
      saveRequest({ type: 'contact', topic: document.getElementById('c-topic').value, email: document.getElementById('c-email').value, msg: document.getElementById('c-msg').value });
      bd.classList.add('hidden');
      toast('Message recorded!');
    };
  } else if (kind === 'support') {
    title.textContent = `Support ${SITE_INFO.brandName}`;
    body.innerHTML = `
      <p style="color:#9aa4bc;font-size:13px;margin-top:0">Every laboratory stays completely free — including Analysis Tables &amp; CSV exports. Voluntary support helps keep development going.</p>
      <div class="donate-grid">
        <button class="donate-btn" data-amt="3">$3</button>
        <button class="donate-btn active" data-amt="5">$5</button>
        <button class="donate-btn" data-amt="10">$10</button>
      </div>
      <p style="color:#7c87a1;font-size:11px;margin:8px 0 14px">Connect Stripe or Buy Me a Coffee link here when publishing publicly.</p>
      <button class="btn-ice" id="m-sup-ok">Got it</button>`;
    body.querySelectorAll('.donate-btn').forEach((b) => {
      b.onclick = () => { body.querySelectorAll('.donate-btn').forEach((x) => x.classList.remove('active')); b.classList.add('active'); };
    });
    document.getElementById('m-sup-ok').onclick = () => { bd.classList.add('hidden'); toast('Thank you for your support!'); };
  } else if (kind === 'cookies') {
    title.textContent = 'Privacy & Storage Settings';
    body.innerHTML = `
      <p style="color:#9aa4bc;font-size:13px;margin-top:0">This site sets <strong>no tracking cookies</strong>. Your appearance, saved setups, and account profile are stored locally in your browser's <code>localStorage</code>.</p>
      <p style="color:#9aa4bc;font-size:12px">Current choice: <strong>${getConsent() || 'Not set'}</strong></p>
      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn-ghost" style="flex:1" id="m-c-dec">Decline analytics</button>
        <button class="btn-ice" style="flex:1" id="m-c-acc">Accept</button>
      </div>`;
    document.getElementById('m-c-dec').onclick = () => { setConsent('declined'); bd.classList.add('hidden'); toast('Analytics declined'); };
    document.getElementById('m-c-acc').onclick = () => { setConsent('accepted'); bd.classList.add('hidden'); toast('Preferences saved'); };
  } else if (kind === 'legal') {
    title.textContent = 'Legal Notice';
    body.innerHTML = `<p style="color:#cbd5e1;font-size:13px"><strong>${SITE_INFO.brandName}</strong><br/>Owner: <strong>${SITE_INFO.ownerName}</strong><br/>GitHub: <a href="${SITE_INFO.githubProfile}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline">${SITE_INFO.githubProfile}</a>${SITE_INFO.contactEmail ? `<br/>Email: <a href="mailto:${SITE_INFO.contactEmail}" style="color:#38bdf8;text-decoration:underline">${SITE_INFO.contactEmail}</a>` : ''}<br/>${getCopyrightLine()}</p>`;
  } else if (kind === 'privacy') {
    title.textContent = 'Privacy Notice';
    body.innerHTML = `<p style="color:#cbd5e1;font-size:13px">All physics calculations run directly in your browser. Passwords created in the local account system are salted and SHA-256 hashed via the Web Crypto API before saving to <code>localStorage</code>. Nothing is sent to third-party trackers.</p>`;
  } else if (kind === 'terms') {
    title.textContent = 'Terms of Use';
    body.innerHTML = `<p style="color:#cbd5e1;font-size:13px">All six interactive laboratories are provided free for educational, scientific, and exploratory use. Computed equations use exact SI/dimensionless physics models; illustrative shaders are clearly labeled. ${getCopyrightLine(s)}</p>`;
  } else if (kind === 'credits') {
    title.textContent = 'Credits & Scientific References';
    body.innerHTML = `<ul style="color:#cbd5e1;font-size:12.5px;padding-left:18px;line-height:1.7">
      <li><strong>Schwarzschild &amp; Kerr Metrics</strong> — Bardeen, Press &amp; Teukolsky (1972)</li>
      <li><strong>Flamm's Paraboloid &amp; Morris–Thorne Wormhole</strong> — Morris &amp; Thorne (1988)</li>
      <li><strong>Hawking Radiation</strong> — Hawking (1974), Bekenstein (1973)</li>
      <li><strong>4D Tesseract &amp; Calabi–Yau Geometry</strong> — Hanson (1994), Yau (1977)</li>
      <li><strong>Lorenz Chaos &amp; Feigenbaum Bifurcation</strong> — Lorenz (1963), Feigenbaum (1978)</li>
      <li><strong>Fundamental Constants</strong> — CODATA 2018/2022 SI values</li>
    </ul>`;
  }
}

function init() {
  applyAppearance(getSettings(), true);
  syncBranding();
  renderDock();

  scene = new UniverseScene(document.getElementById('universe-canvas'), (id) => selectLab(id));
  scene.start();

  // Check URL hash shortcuts
  if (location.hash === '#/login') openAuth('login');
  else if (location.hash === '#/signup') openAuth('signup');
  else if (location.hash === '#/settings') openSettings();

  document.getElementById('u-logo-btn').onclick = () => selectLab(null);
  document.getElementById('greeting-close').onclick = () => {
    document.getElementById('greeting-pill').classList.add('hidden');
    saveSettings({ greetingDismissed: true });
  };

  document.getElementById('btn-open-auth').onclick = () => getSession() ? openSettings() : openAuth('login');
  document.getElementById('auth-back').onclick = closeAuth;
  document.getElementById('btn-open-settings').onclick = openSettings;
  document.getElementById('foot-settings').onclick = openSettings;
  document.getElementById('settings-back').onclick = closeSettings;
  document.getElementById('settings-logo').onclick = closeSettings;

  document.getElementById('foot-appearance').onclick = () => {
    const next = cycleAppearance();
    applyAppearance(next, true); // keep homepage cosmos dark
    syncBranding();
    toast(`Labs appearance: ${next}`);
  };

  document.getElementById('btn-export-all').onclick = () => { exportAllDataJSON(); toast('Backup JSON downloaded'); };
  document.getElementById('btn-restore-defaults').onclick = () => {
    resetSettings();
    applyAppearance(getSettings(), false);
    syncBranding();
    openSettings();
    toast('Defaults restored');
  };

  document.querySelectorAll('[data-modal]').forEach((el) => {
    el.addEventListener('click', () => openModal(el.dataset.modal));
  });
  document.getElementById('support-fab').onclick = () => openModal('support');
  document.getElementById('p-modal-close').onclick = () => document.getElementById('p-modal-backdrop').classList.add('hidden');
  document.getElementById('p-modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'p-modal-backdrop') e.target.classList.add('hidden');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('p-modal-backdrop').classList.add('hidden');
      closeAuth();
      if (!document.getElementById('settings-view').classList.contains('hidden')) closeSettings();
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
