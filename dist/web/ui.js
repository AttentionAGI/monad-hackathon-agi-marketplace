// DOM helpers, icons, dialogs and toasts. Text always goes in as text nodes; `html` is only ever md() output.
export const CONFIG = {
  appleClientId: 'dev.attentionai.web',
  appleRedirectURI: 'https://attentionai.dev/auth/apple/',
  // Continue with Google (Google Identity Services, scopes openid email profile only): the web OAuth client, and the
  // origins registered for it. Elsewhere (localhost, previews) a stand-in button explains where it works.
  googleClientId: '743119233004-e3lj7m18i25e74rg4omml4mqr9rs21ar.apps.googleusercontent.com',
  googleOrigins: ['https://attentionai.dev', 'https://www.attentionai.dev'],
  testflight: 'https://testflight.apple.com/join/CAsCUPvT',
};

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const PATHS = {
  send: 'M12 19V5M5 12l7-7 7 7',
  stop: 'M7 7h10v10H7z',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  menu: 'M4 7h16M4 12h16M4 17h10',
  close: 'M6 6l12 12M18 6L6 18',
  ext: 'M7 17L17 7M9 7h8v8',
  check: 'M5 12.5l4.5 4.5L19 7',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z',
  alert: 'M12 8v5M12 16.5v.5M10.3 4l-8 14a2 2 0 001.7 3h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z',
  chev: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  clip: 'M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9',
  // tab bar (the iOS app's SF Symbols: house, bubble.left, circle.hexagongrid, square.stack) + OS
  house: 'M3.5 11L12 4l8.5 7M6 9v11h4.5v-6h3v6H18V9',
  bubble: 'M5 4.5h14a2 2 0 012 2v9a2 2 0 01-2 2h-8l-4.5 3.5V17.5H5a2 2 0 01-2-2v-9a2 2 0 012-2z',
  hexgrid: 'M12 4.2a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM12 15.2a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM7.2 7a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM16.8 7a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM7.2 12.4a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM16.8 12.4a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6zM12 9.7a2.3 2.3 0 100 4.6 2.3 2.3 0 000-4.6z',
  stack: 'M8 3.5h8M6.5 6h11M6 8.5h12a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 19v-9A1.5 1.5 0 016 8.5z',
  os: 'M4 5h16v11H4zM9 20h6M12 16v4',
  // Home widgets
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  minus: 'M6 12h12',
  expand: 'M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6',
  shrink: 'M20 10h-6V4M4 14h6v6M14 10l6-6M10 14l-6 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  right: 'M5 12h14M13 6l6 6-6 6',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  refresh: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  record: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  wave: 'M3 12h2M7 8v8M11 5v14M15 8v8M19 10v4M21 12h0',
  gauge: 'M4 16a8 8 0 1116 0M12 16l4-5M12 16h.01',
  people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.3a3.5 3.5 0 010 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  agent: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6M15.5 18l2 2 4-4',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  note: 'M5 3h14v12l-6 6H5zM13 21v-6h6M8 8h8M8 12h5',
  hourglass: 'M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  wand: 'M4 20L15 9M14 4v2M19 9h2M18 5l-1.5 1.5M10 5l1 1M18 13l1 1',
  cards: 'M7 3h10a2 2 0 012 2v3H5V5a2 2 0 012-2zM5 11h14v8a2 2 0 01-2 2H7a2 2 0 01-2-2z',
  sparkles: 'M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6zM18 13l.8 2.2L21 16l-2.2.8L18 19l-.8-2.2L15 16l2.2-.8z',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z',
  car: 'M5 16V12l2-5h10l2 5v4M3 16h18v3H3zM7.5 16.5h.01M16.5 16.5h.01M5 12h14',
  fork: 'M7 3v8a2 2 0 002 2v8M5 3v6M9 3v6M17 21V3c-2 1-3 4-3 8h3',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  phone: 'M8 2.5h8a1.5 1.5 0 011.5 1.5v16a1.5 1.5 0 01-1.5 1.5H8A1.5 1.5 0 016.5 20V4A1.5 1.5 0 018 2.5zM11 18.5h2',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  plane: 'M10.5 13.5L3 11l1.5-1.5 8 .5 4-4.5a2 2 0 013 3L15 12.5l.5 8L14 22l-2.5-7.5z',
  cart: 'M3 4h2.5l2.2 11h10.8l2-8H6.5M9 20h.01M17 20h.01',
  book: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10',
  bag: 'M4 8h16v12H4zM9 8V5h6v3',
  camera: 'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  leaf: 'M5 19C5 10 10 5 20 4c-1 10-6 15-15 15zM5 19l8-8',
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 01-10 0c0-2.5 1.5-3.5 2-5.5 1 1 1.5 2 1.5 3 0-3 .5-5 1.5-7.5z',
  dot: 'M12 9a3 3 0 100 6 3 3 0 000-6z',
};
const APPLE = 'M16.4 12.6c0-2.5 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3 0 1.7-.8 3.3-.8 1.5 0 1.9.8 3.3.8 1.4 0 2.2-1.2 3-2.5.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-4.2zM14 5.2c.7-.8 1.2-2 1-3.2-1 0-2.2.7-3 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.3-.6 3-1.4z';

export function icon(name, cls = 'icon') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  if (name === 'apple') { p.setAttribute('d', APPLE); p.setAttribute('fill', 'currentColor'); }
  else {
    p.setAttribute('d', PATHS[name] || PATHS.spark);
    p.setAttribute('fill', name === 'stop' || name === 'dot' ? 'currentColor' : 'none');
    p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2');
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  }
  svg.append(p);
  return svg;
}

/** Google's standard four-colour "G" (for the stand-in button and the Sign-in methods list). */
export function googleMark(cls = 'icon gmark') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48'); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  for (const [fill, d] of [
    ['#EA4335', 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'],
    ['#4285F4', 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'],
    ['#FBBC05', 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'],
    ['#34A853', 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'],
  ]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('fill', fill); p.setAttribute('d', d); svg.append(p); }
  return svg;
}

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/**
 * A modal <dialog>. body: Node(s). actions: [{label, value, kind: 'primary'|'ghost'|'danger'}].
 * Resolves with the chosen value (or null when dismissed with Esc / the close button).
 */
export function modal({ title, body, actions = [], className = '', dismissable = true, labelledBy }) {
  return new Promise(resolve => {
    const titleId = labelledBy || `dlg-${Math.random().toString(36).slice(2, 8)}`;
    const dlg = h('dialog', { class: `dialog ${className}`, 'aria-labelledby': titleId });
    const done = v => { dlg.close(); dlg.remove(); resolve(v); };
    const head = h('div', { class: 'dialog-head' },
      title ? h('h2', { id: titleId, text: title }) : null,
      dismissable ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => done(null) }, icon('close')) : null);
    const foot = actions.length ? h('div', { class: 'dialog-actions' }, actions.map(a =>
      h('button', { type: 'button', class: `btn ${a.kind === 'ghost' ? 'ghost' : a.kind === 'danger' ? 'danger' : ''} wide`, onclick: () => done(a.value) }, a.label))) : null;
    dlg.append(...[head, h('div', { class: 'dialog-body' }, body), foot].filter(Boolean));
    dlg.addEventListener('cancel', e => { e.preventDefault(); if (dismissable) done(null); });
    dlg.addEventListener('click', e => { if (e.target === dlg && dismissable) done(null); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.__done = done;
  });
}

export function confirmDialog(title, text, okLabel = 'OK', danger = false) {
  return modal({
    title, body: h('p', { class: 'muted', text }),
    actions: [{ label: okLabel, value: true, kind: danger ? 'danger' : 'primary' }, { label: 'Cancel', value: false, kind: 'ghost' }],
  }).then(Boolean);
}

/** "Record with the iPhone app" (no recording on the web). */
export function iphoneOnly(what = 'Recording') {
  return modal({
    title: `${what} is on iPhone`,
    body: [h('p', { class: 'muted', text: `${what} uses your iPhone's microphone (or the Attention card), so it lives in the iPhone app. Everything you record shows up here too.` })],
    actions: [{ label: 'Get the iPhone app', value: 'go' }, { label: 'Not now', value: null, kind: 'ghost' }],
  }).then(v => { if (v === 'go') window.open(CONFIG.testflight, '_blank', 'noopener,noreferrer'); });
}

export function timeAgo(sec) {
  if (!sec) return '';
  const d = Date.now() / 1000 - sec;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  const date = new Date(sec * 1000);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d > 300 * 86400 ? { year: 'numeric' } : {}) });
}

export function duration(s) {
  s = Math.round(s || 0);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

export function legalLinks(cls = 'legal') {
  return h('nav', { class: cls, 'aria-label': 'About and legal' },
    h('a', { href: '/about/' }, 'About'), h('span', { 'aria-hidden': 'true' }, ' · '),
    h('a', { href: '/privacy/' }, 'Privacy'), h('span', { 'aria-hidden': 'true' }, ' · '),
    h('a', { href: '/terms/' }, 'Terms'), h('span', { 'aria-hidden': 'true' }, ' · '),
    h('a', { href: 'https://discord.gg/YcbCCu2tuf', target: '_blank', rel: 'noopener' }, 'Discord'), h('span', { 'aria-hidden': 'true' }, ' · '),
    h('a', { href: 'https://www.instagram.com/attentionagi2026/', target: '_blank', rel: 'noopener' }, 'Instagram'), h('span', { 'aria-hidden': 'true' }, ' · '),
    h('a', { href: 'https://x.com/AttentionAGI', target: '_blank', rel: 'noopener' }, 'X'));
}

/** Only open real web pages. */
export function safeHttpUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; }
}

export function openExternal(url) {
  const u = safeHttpUrl(url);
  if (u) window.open(u, '_blank', 'noopener,noreferrer');
  return !!u;
}

/** web_url without the {lat}/{lng}/{nickname} placeholders the iPhone app would geocode. */
export function cleanWebUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const all = [...u.searchParams];
  const keep = all.filter(([k, v]) => !/[{}]/.test(k) && !/[{}]/.test(v));
  if (keep.length !== all.length) u.search = new URLSearchParams(keep).toString();   // only re-encode when something was dropped
  if (/[{}]|%7B|%7D/i.test(u.pathname)) u.pathname = '/';
  if (/[{}]|%7B|%7D/i.test(u.hash)) u.hash = '';
  return u.href;
}
