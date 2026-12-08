// Attention on the web: signed-out shell (Continue with Apple / Google), AI consent, then the iPhone app's tabs
// (Home · Chat · Agents · Artifacts, avatar on the right) plus OS, which only the web has.
import { request, session, onUnauthorized, setTransport, explain } from './api.js';
import { signInWithApple, signInWithGoogle, googleButton, mountGoogleButton, googleAvailable, askConsent, preloadApple, CONSENT_VERSION } from './auth.js';
import { initChat, mountChat, resetChat } from './chat.js';
import { renderRecording, renderArtifacts, openAccount, initials } from './views.js';
import { renderHome, toChat } from './home.js';
import { renderAgents } from './agents.js';
import { renderOS } from './os.js';
import { h, icon, legalLinks, toast } from './ui.js';

const root = document.getElementById('root');
const qs = new URLSearchParams(location.search);
// ?mock=1 feeds sample API responses for local previews only; it never runs on attentionai.dev.
const MOCK = qs.has('mock') && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const DRAFT_KEY = 'attention.draft';
const DRAFT_SEND = 'attention.draft.send';
const TABS = [['home', 'Home', 'house'], ['chat', 'Chat', 'bubble'], ['agents', 'Agents', 'hexgrid'], ['artifacts', 'Artifacts', 'stack'], ['os', 'OS', 'os']];

let me = null;
let shell = null;

async function boot() {
  if (MOCK) {
    const m = await import('./mock.js');
    m.install({ setTransport, session, signedOut: qs.get('mock') === 'signedout' });
  }
  onUnauthorized(() => signOutLocal('Your session ended. Sign in again.'));
  window.addEventListener('hashchange', route);
  if (!session.token) return renderSignedOut();
  await start();
}

async function start() {
  root.replaceChildren(h('div', { class: 'boot', 'aria-busy': 'true' }, h('img', { src: '/assets/logo.png', alt: 'Loading Attention', width: '56', height: '56' })));
  try { me = await request('/account/me'); }
  catch (e) {
    if (e.status === 401) return;
    root.replaceChildren(h('div', { class: 'center-msg' },
      h('img', { src: '/assets/logo.png', alt: '', width: '48', height: '48' }),
      h('p', { text: explain(e) }),
      h('button', { class: 'btn', type: 'button', onclick: start }, 'Try again'),
      h('button', { class: 'text-link', type: 'button', onclick: () => signOut() }, 'Sign out')));
    return;
  }
  if (!me.ai_consent || String(me.ai_consent.version) !== String(CONSENT_VERSION)) {
    root.replaceChildren();
    if (!await askConsent()) return signOut();
    me.ai_consent = { version: String(CONSENT_VERSION) };
  }
  initChat(me, {
    navigate: target => navigate(target),
    connectionsChanged: () => {},
  });
  renderShell();
  // a message typed while signed out waits in Chat
  try { if (sessionStorage.getItem(DRAFT_KEY) && !location.hash) history.replaceState(null, '', '#/chat'); } catch { /* ignore */ }
  route();
}

/** Text left for Chat (typed while signed out, or from a Home widget): into the box, and sent when asked to. */
function applyDraft() {
  let draft = null, send = false;
  try { draft = sessionStorage.getItem(DRAFT_KEY); send = sessionStorage.getItem(DRAFT_SEND) === '1'; } catch { return; }
  if (!draft) return;
  const input = document.getElementById('composer-input');
  if (!input) return;
  try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem(DRAFT_SEND); } catch { /* ignore */ }
  input.value = draft; input.dispatchEvent(new Event('input')); input.focus();
  if (send) input.closest('form')?.requestSubmit();
}

// ---------- signed out ----------
function renderSignedOut(message) {
  me = null; shell = null;
  preloadApple();
  const err = h('p', { class: 'so-error', role: 'alert', text: message || '' });
  const btn = h('button', { class: 'btn apple', type: 'button' }, icon('apple'), h('span', { text: 'Continue with Apple' }));
  btn.addEventListener('click', async () => {
    err.textContent = '';
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      const r = await signInWithApple();
      if (r) { await start(); return; }
    } catch (e) { err.textContent = e.message || "Couldn't sign in."; }
    btn.disabled = false; btn.removeAttribute('aria-busy');
  });
  // Continue with Google: a stand-in until Google's own button (GIS) replaces it; same session + consent flow as Apple.
  const gStandIn = googleButton();
  const gSlot = h('div', { class: 'google-slot' }, gStandIn);
  gStandIn.addEventListener('click', () => {
    err.textContent = googleAvailable() ? 'Google sign-in is still loading. Try again in a moment.' : 'Continue with Google works on attentionai.dev.';
  });
  const onGoogle = async idToken => {
    err.textContent = '';
    btn.disabled = true; gSlot.setAttribute('aria-busy', 'true');
    try { await signInWithGoogle(idToken); await start(); return; }
    catch (e) { err.textContent = e.message || "Couldn't sign in with Google."; }
    btn.disabled = false; gSlot.removeAttribute('aria-busy');
  };
  requestAnimationFrame(() => mountGoogleButton(gSlot, { onIdToken: onGoogle, onError: e => { err.textContent = e.message; } }));
  const input = h('textarea', { rows: '1', placeholder: 'Message Attention', 'aria-label': 'Message Attention (sign in to send)', maxlength: '8000' });
  const nudge = () => {
    const v = input.value.trim();
    if (v) try { sessionStorage.setItem(DRAFT_KEY, v); } catch { /* ignore */ }
    err.textContent = 'Sign in to send your message.';
    btn.focus();
    btn.classList.remove('nudge'); void btn.offsetWidth; btn.classList.add('nudge');
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); nudge(); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 160)}px`; });
  root.replaceChildren(h('div', { class: 'signed-out' },
    h('header', { class: 'so-top' }, h('a', { class: 'brand', href: '/' }, h('img', { src: '/assets/logo.png', alt: '', width: '28', height: '28' }), h('span', { text: 'Attention' }))),
    h('main', { class: 'so-main' },
      h('div', { class: 'so-card' },
        h('img', { class: 'so-logo', src: '/assets/logo.png', alt: '', width: '64', height: '64' }),
        h('h1', { text: 'Attention' }),
        h('p', { class: 'so-lede', text: 'One place to talk to all your agents. They do the work; you approve.' }),
        btn,
        gSlot,
        err,
        h('p', { class: 'fine' }, 'By continuing, you agree to our ', h('a', { href: '/terms/' }, 'Terms'), ' and acknowledge our ', h('a', { href: '/privacy/' }, 'Privacy Policy'), '.'))),
    h('div', { class: 'so-composer' },
      h('form', { class: 'composer', onsubmit: e => { e.preventDefault(); nudge(); } },
        h('div', { class: 'composer-box' }, input, h('button', { class: 'send', type: 'submit', 'aria-label': 'Send' }, icon('send')))),
      legalLinks('legal'))));
}

// ---------- signed in ----------
function renderShell() {
  const tab = ([id, label, ic]) => h('a', { class: `tab${id === 'os' ? ' tab-os' : ''}`, href: `#/${id}`, 'data-tab': id, 'aria-label': label, title: label },
    icon(ic, 'icon tab-icon'), h('span', { class: 'tab-label', text: label }));
  const avatar = h('button', { class: 'avatar', type: 'button', 'aria-label': 'Account', title: 'Account', onclick: () => account() },
    initials(me.name) || icon('user'));
  const view = h('main', { class: 'view', id: 'view' });
  shell = { view };
  root.replaceChildren(h('div', { class: 'app' },
    h('header', { class: 'topbar' },
      h('a', { class: 'brand', href: '#/home', 'aria-label': 'Attention' }, h('img', { src: '/assets/logo.png', alt: '', width: '28', height: '28' })),
      h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(tab)),
      avatar),
    view));
}

function route() {
  if (!shell || !me) return;
  const [, section = 'home', a, b] = (location.hash || '#/home').split('/');
  const name = TABS.some(t => t[0] === section) ? section : 'home';
  document.querySelectorAll('.tab').forEach(t => { if (t.dataset.tab === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  shell.view.dataset.view = name;
  if (name === 'chat') { mountChat(shell.view, a ? decodeURIComponent(a) : null); applyDraft(); }
  else if (name === 'home') { if (a === 'rec' && b) renderRecording(shell.view, decodeURIComponent(b)); else renderHome(shell.view, { navigate, me }); }
  else if (name === 'agents') renderAgents(shell.view);
  else if (name === 'os') renderOS(shell.view, a ? decodeURIComponent(a) : null);
  else renderArtifacts(shell.view, { toChat });
  if (name !== 'chat') shell.view.scrollTop = 0;
  document.title = name === 'home' ? 'Attention' : name === 'os' ? 'Attention OS' : `${name[0].toUpperCase()}${name.slice(1)} · Attention`;
}

function navigate(target) {
  if (['account', 'subscription', 'connections'].includes(target)) return account(target === 'connections' ? 'connections' : target === 'subscription' ? 'plan' : null);
  if (target === 'chat') { location.hash = '#/chat'; return; }
  if (target === 'agents' || String(target).startsWith('agents:')) { location.hash = '#/agents'; return; }
  if (target === 'second_you' || target === 'home') { location.hash = '#/home'; return; }
  location.hash = '#/chat';
}

function account(focus) {
  return openAccount(me, { focus, signOut, deleted: () => signOutLocal('Your account was deleted.') });
}

async function signOut() {
  try { await request('/auth/logout', { method: 'POST', body: {} }); } catch { /* signing out locally anyway */ }
  signOutLocal();
}

function signOutLocal(message) {
  resetChat({ wipe: true });
  session.clear();
  document.querySelectorAll('dialog').forEach(d => { try { d.__done ? d.__done(null) : d.remove(); } catch { d.remove(); } });
  history.replaceState(null, '', location.pathname + location.search);
  renderSignedOut(message);
}

boot().catch(e => { console.error(e); toast('Something went wrong loading Attention.'); });
