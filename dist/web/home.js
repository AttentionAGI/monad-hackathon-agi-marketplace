// Home, like the iPhone app's: a board of widgets you arrange yourself. "Edit Home" makes them jiggle: remove (−),
// resize, drag to reorder (or the arrow buttons), tap to customise, + for the widget gallery. Same widget kinds, sizes
// and defaults as HomeView.swift (HomeWidget). The app keeps its layout on the iPhone only (UserDefaults), and the
// server has no layout endpoint, so the web keeps its own in localStorage, per account.
// Server endpoints read here: /recordings, /stress/today, /metrics/saved, /wellbeing/today, /you/progress, /cards,
// /founder/message, /agents/catalog. Recording uploads go through record.js (POST /recordings).
import { request, explain, API_BASE } from './api.js';
import { CONFIG, h, icon, modal, confirmDialog, toast, uid, safeHttpUrl } from './ui.js';
import { recorder, clock } from './record.js';

const DRAFT_KEY = 'attention.draft';
const DRAFT_SEND = 'attention.draft.send';
const RESERVE = 'https://www.attentionagi.com/early-access?utm_source=web_app&utm_medium=home_nano';
const LOCALE = 'en-US';

// ---------- widget kinds (HomeWidget.Kind) ----------
const K = (title, blurb, ic, sizes, group, extra = {}) => ({ title, blurb, icon: ic, sizes, group, ...extra });
const ATT = 'Attention', DO = 'Do things', MINE = 'Make it yours';
const KINDS = {
  score: K('Attention Score', "Today's load from your recordings", 'gauge', ['wide'], ATT),
  secondYou: K('Second You', 'Train the AI that sounds like you', 'people', ['wide'], ATT),
  record: K('Record', 'Start recording in one tap', 'record', ['wide', 'small'], ATT),
  nano: K('Attention Nano', 'Your Nano, battery and status', 'dot', ['wide'], ATT),
  recordings: K('Recordings', 'Everything you recorded', 'wave', ['wide'], ATT),
  checkins: K('Daily check-ins', 'Morning and evening check-in times', 'sun', ['wide'], ATT),
  ask: K('Ask', 'Type a question, get Chat', 'bubble', ['wide'], DO),
  ideas: K('Ideas', 'Things Attention can do for you', 'bulb', ['wide'], DO),
  level: K('Level', 'Your Second You level and XP', 'star', ['small', 'wide'], ATT),
  clock: K('Clock', 'Time, date and a greeting', 'clock', ['small', 'wide'], MINE),
  agent: K('Agent', 'One tap to talk to an agent you use', 'agent', ['small'], DO, { configurable: true, setup: true }),
  shortcut: K('Shortcut', 'Your own prompt on a button', 'bolt', ['small', 'wide'], DO, { configurable: true, setup: true }),
  note: K('Note', 'A sticky note, anything you like', 'note', ['small', 'wide'], MINE, { configurable: true }),
  link: K('Link', 'Open any website or app link', 'link', ['small', 'wide'], MINE, { configurable: true, setup: true }),
  countdown: K('Countdown', 'Days until something you care about', 'hourglass', ['small', 'wide'], MINE, { configurable: true, setup: true }),
  photo: K('Photo', 'A photo of your choice', 'photo', ['small', 'wide'], MINE, { configurable: true, setup: true }),
  saved: K('Saved for you', 'Time and money your assistant saved you', 'refresh', ['wide'], ATT),
  gen: K('Your card', 'A card you made with one sentence', 'wand', ['wide'], 'Generated'),
  cardMaker: K('Make a card', 'Describe a card in one sentence, AI builds it', 'cards', ['wide'], DO),
  founder: K('Message the founder', 'Ideas, bugs, anything', 'mail', ['wide'], ATT),
};

// HomeTint, minus the app's purple and blue (the web has none): cocoa and sand take their places.
const TINTS = ['#8c5a3c', '#ffd659', '#33c759', '#ece6da', '#f2598c', '#fa8c2e', '#1f1f1f', '#7fd8be'];
const tint = i => TINTS[((i % TINTS.length) + TINTS.length) % TINTS.length];
const tintInk = i => [1, 3, 7].includes(((i % TINTS.length) + TINTS.length) % TINTS.length) ? 'rgba(0,0,0,.85)' : '#fff';
// the app's SF Symbols for shortcuts and links -> the web's icons
const SYMBOLS = { sparkles: 'sparkles', 'bolt.fill': 'bolt', 'heart.fill': 'heart', 'star.fill': 'star', 'car.fill': 'car', 'fork.knife': 'fork',
  calendar: 'calendar', 'envelope.fill': 'mail', 'phone.fill': 'phone', 'music.note': 'music', airplane: 'plane', 'cart.fill': 'cart',
  'book.fill': 'book', 'briefcase.fill': 'bag', link: 'link', globe: 'globe', 'camera.fill': 'camera', 'leaf.fill': 'leaf' };
const sym = s => SYMBOLS[s] || (Object.values(SYMBOLS).includes(s) ? s : null);

function make(kind, size) {
  const w = { id: uid(), kind, size: size || KINDS[kind].sizes[0], title: '', value: '', tint: 0, symbol: '' };
  if (kind === 'note') Object.assign(w, { title: 'Tap to write anything.', tint: 1 });
  if (kind === 'shortcut') Object.assign(w, { title: 'Plan my day', value: 'Plan my day around my calendar', symbol: 'sparkles', tint: 4 });
  if (kind === 'link') Object.assign(w, { title: 'Attention', value: 'https://www.attentionagi.com', symbol: 'link', tint: 3 });
  if (kind === 'countdown') Object.assign(w, { title: 'Launch', tint: 5, value: new Date(Date.now() + 30 * 86400e3).toISOString() });
  if (kind === 'agent') w.title = 'Muse';
  return w;
}
// A new Home is nearly empty, like the app's: record, the Nano, what you recorded, Make a card, the founder.
const defaults = () => ['record', 'nano', 'recordings', 'cardMaker', 'founder'].map(k => make(k));

// ---------- the layout (localStorage, per account) ----------
let storeKey = 'attention.home.layout.v2';
let widgets = [];
const photoKey = id => `attention.home.photo.${id}`;
function loadLayout(userId) {
  storeKey = `attention.home.layout.v2.${userId || 'me'}`;
  try {
    const had = JSON.parse(localStorage.getItem(storeKey) || 'null');
    widgets = Array.isArray(had) ? had.filter(w => w && KINDS[w.kind]) : defaults();
  } catch { widgets = defaults(); }
}
function save() { try { localStorage.setItem(storeKey, JSON.stringify(widgets)); } catch { /* private mode: this tab only */ } }
const layout = {
  add(w) { widgets.unshift(w); save(); },
  remove(id) {
    const w = widgets.find(x => x.id === id);
    if (w?.kind === 'photo') try { localStorage.removeItem(photoKey(id)); } catch { /* ignore */ }
    if (w?.kind === 'gen') { cards.list = cards.list.filter(c => c.id !== w.value); request(`/cards/${encodeURIComponent(w.value)}/delete`, { method: 'POST', body: {} }).catch(() => {}); }
    widgets = widgets.filter(x => x.id !== id); save();
  },
  update(w) { const i = widgets.findIndex(x => x.id === w.id); if (i >= 0) { widgets[i] = w; save(); } },
  toggleSize(id) { const w = widgets.find(x => x.id === id); if (w && KINDS[w.kind].sizes.length > 1) { w.size = w.size === 'small' ? 'wide' : 'small'; save(); } },
  // HomeLayout.move: dropped on a later widget it lands after it, on an earlier one before it
  move(id, target) {
    const from = widgets.findIndex(x => x.id === id);
    if (from < 0 || id === target) return;
    const [w] = widgets.splice(from, 1);
    const to = widgets.findIndex(x => x.id === target);
    widgets.splice(to < 0 ? widgets.length : (from <= to ? Math.min(to + 1, widgets.length) : to), 0, w); save();
  },
  step(id, d) {
    const i = widgets.findIndex(x => x.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= widgets.length) return;
    [widgets[i], widgets[j]] = [widgets[j], widgets[i]]; save();
  },
  reset() { widgets = defaults(); save(); },
  // generated cards live on Home as widgets: a new card appears on top, a deleted one leaves
  syncGen(ids) {
    const have = new Set(widgets.filter(w => w.kind === 'gen').map(w => w.value));
    const before = widgets.length;
    widgets = widgets.filter(w => w.kind !== 'gen' || ids.includes(w.value));
    let added = false;
    for (const id of [...ids].reverse()) if (!have.has(id)) { const w = make('gen'); w.value = id; widgets.unshift(w); added = true; }
    if (added || widgets.length !== before) save();
    return added || widgets.length !== before;
  },
};

// ---------- small data cache (so redrawing Home in edit mode doesn't refetch everything) ----------
const cache = new Map();
function data(path, ttl = 30000) {
  const c = cache.get(path);
  if (c && Date.now() - c.t < ttl) return c.p;
  const p = request(path);
  cache.set(path, { t: Date.now(), p });
  p.catch(() => cache.delete(path));
  return p;
}
const forget = path => cache.delete(path);

/** Puts text in Chat's box (and sends it when `send`), like HomeActions.draft / the Ask widget. */
export function toChat(text, send = false) {
  try { sessionStorage.setItem(DRAFT_KEY, text); if (send) sessionStorage.setItem(DRAFT_SEND, '1'); else sessionStorage.removeItem(DRAFT_SEND); } catch { /* ignore */ }
  location.hash = '#/chat';
}

// ---------- page ----------
let editing = false;
let ctx = null;          // { container, navigate }
let board = null;

export function renderHome(container, { navigate, me } = {}) {
  loadLayout(me?.user_id);
  ctx = { container, navigate };
  draw();
  loadCards();
}

function draw() {
  if (!ctx) return;
  const page = h('div', { class: `page home2${editing ? ' editing' : ''}` });
  if (editing) page.append(editBar());
  board = h('div', { class: 'hboard' });
  for (const row of rows()) {
    const r = h('div', { class: `hrow${row.length === 2 ? ' pair' : ''}${row.length === 1 && row[0].size === 'small' ? ' lone' : ''}` });
    for (const w of row) r.append(tile(w));
    board.append(r);
  }
  page.append(board);
  if (!widgets.length) page.append(h('button', { class: 'h-add-empty', type: 'button', onclick: gallery }, icon('plus'), 'Add a widget'));
  if (!editing) page.append(h('div', { class: 'h-edit-wrap' }, h('button', { class: 'h-edit-btn', type: 'button', onclick: () => setEditing(true) }, icon('grid'), 'Edit Home')));
  ctx.container.replaceChildren(page);
}

function setEditing(on) {
  editing = on;
  const y = ctx.container.scrollTop;
  draw();
  ctx.container.scrollTop = y;
}

/** Wide widgets take a row; small ones sit two to a row (HomeView.rows). */
function rows() {
  const out = [];
  for (let i = 0; i < widgets.length;) {
    if (widgets[i].size === 'small' && widgets[i + 1]?.size === 'small') { out.push([widgets[i], widgets[i + 1]]); i += 2; }
    else { out.push([widgets[i]]); i += 1; }
  }
  return out;
}

function editBar() {
  return h('div', { class: 'h-editbar' },
    h('button', { class: 'h-circle', type: 'button', 'aria-label': 'Add widget', title: 'Add widget', onclick: gallery }, icon('plus')),
    h('span', { class: 'muted small', text: matchMedia('(hover: hover)').matches ? 'Drag to move · click to customise' : 'Use the arrows to move · tap to customise' }),
    h('button', { class: 'h-done', type: 'button', onclick: () => setEditing(false) }, 'Done'));
}

function tile(w) {
  const kind = KINDS[w.kind];
  const el = h('div', { class: `tile ${w.size}`, 'data-id': w.id, 'data-kind': w.kind });
  el.append(widgetBody(w));
  if (editing) {
    el.classList.add('jiggle');
    el.style.setProperty('--jd', `${0.24 + (Math.abs(hash(w.id)) % 5) * 0.02}s`);
    el.append(h('div', { class: 'tile-shield', title: kind.configurable ? 'Customise' : '', onclick: () => { if (kind.configurable) editor(w); } }));
    el.append(h('button', { class: 'tile-x', type: 'button', 'aria-label': `Remove ${kind.title}`, title: 'Remove', onclick: () => removeWidget(w) }, icon('minus')));
    if (kind.sizes.length > 1) el.append(h('button', { class: 'tile-size', type: 'button', 'aria-label': w.size === 'small' ? 'Make wide' : 'Make small', title: w.size === 'small' ? 'Make wide' : 'Make small',
      onclick: () => { layout.toggleSize(w.id); setEditing(true); } }, icon(w.size === 'small' ? 'expand' : 'shrink')));
    const i = widgets.indexOf(w);
    el.append(h('div', { class: 'tile-move' },
      h('button', { type: 'button', 'aria-label': `Move ${kind.title} earlier`, title: 'Move earlier', disabled: i === 0, onclick: () => { layout.step(w.id, -1); setEditing(true); } }, icon('up')),
      h('button', { type: 'button', 'aria-label': `Move ${kind.title} later`, title: 'Move later', disabled: i === widgets.length - 1, onclick: () => { layout.step(w.id, 1); setEditing(true); } }, icon('down'))));
    // drag to reorder (desktop)
    el.draggable = true;
    el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-widget', w.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
    el.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/x-widget')) { e.preventDefault(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', e => {
      e.preventDefault(); el.classList.remove('drop');
      const from = e.dataTransfer.getData('text/x-widget');
      if (from && from !== w.id) { layout.move(from, w.id); setEditing(true); }
    });
  } else {
    // the app's long-press menu: here a ⋯ on hover, or right-click
    const menuBtn = h('button', { class: 'tile-menu-btn', type: 'button', 'aria-label': `${kind.title} options`, title: 'Options' }, icon('more'));
    menuBtn.addEventListener('click', e => { e.stopPropagation(); tileMenu(w, menuBtn); });
    el.append(menuBtn);
    el.addEventListener('contextmenu', e => { if (e.target.closest('input, textarea, a')) return; e.preventDefault(); tileMenu(w, menuBtn); });
  }
  return el;
}

function hash(s) { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) | 0; return x; }

async function removeWidget(w) {
  if (w.kind === 'gen' && !await confirmDialog('Remove this card?', 'It is deleted from your Home on the web and on your iPhone.', 'Remove', true)) return;
  layout.remove(w.id);
  setEditing(editing);
}

let openMenu = null;
function tileMenu(w, anchor) {
  openMenu?.remove();
  const kind = KINDS[w.kind];
  const item = (label, ic, fn, danger) => h('button', { type: 'button', role: 'menuitem', class: danger ? 'danger-text' : '', onclick: () => { close(); fn(); } }, icon(ic), label);
  const menu = h('div', { class: 'tile-menu', role: 'menu' },
    item('Edit Home', 'grid', () => setEditing(true)),
    kind.configurable ? item('Customise', 'edit', () => editor(w)) : null,
    kind.sizes.length > 1 ? item(w.size === 'small' ? 'Make wide' : 'Make small', w.size === 'small' ? 'expand' : 'shrink', () => { layout.toggleSize(w.id); draw(); }) : null,
    item('Remove widget', 'minus', () => removeWidget(w), true));
  const close = () => { menu.remove(); openMenu = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
  const outside = e => { if (!menu.contains(e.target)) close(); };
  const esc = e => { if (e.key === 'Escape') { close(); anchor.focus(); } };
  anchor.closest('.tile').append(menu);
  openMenu = menu;
  setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', esc, true); menu.querySelector('button')?.focus(); }, 0);
}

// ---------- gallery + editor ----------
function gallery() {
  const groups = [ATT, DO, MINE];
  let dlg;
  const body = h('div', { class: 'h-gallery' }, groups.map(g => h('section', {},
    h('h3', { class: 'h-label', text: g }),
    h('div', { class: 'h-gal-list' }, Object.entries(KINDS).filter(([, k]) => k.group === g).map(([id, k]) => h('div', { class: 'h-gal-row' },
      h('span', { class: 'h-gal-icon', 'aria-hidden': 'true' }, icon(k.icon)),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: k.title }), h('span', { class: 'h-gal-blurb', text: k.blurb })),
      h('span', { class: 'h-gal-sizes' }, k.sizes.map(s => h('button', { class: `h-size-btn ${s}`, type: 'button', 'aria-label': `Add ${s} ${k.title}`, title: s === 'small' ? 'Small' : 'Wide',
        onclick: () => {
          const w = make(id, s);
          layout.add(w);
          dlg?.__done(null);
          draw();
          if (k.setup) editor(w);
        } }, h('i'))))))))),
  h('div', { class: 'h-gal-foot' },
    h('button', { class: 'btn ghost danger-text wide', type: 'button', onclick: async () => {
      dlg?.__done(null);
      if (await confirmDialog('Reset Home?', 'Home goes back to Record, Attention Nano, Recordings, Make a card and Message the founder. Generated cards stay.', 'Reset', true)) { layout.reset(); loadCards(true); draw(); }
    } }, 'Reset Home to the default')));
  modal({ title: 'Add widget', body, className: 'sheet h-gal-dialog' });
  dlg = document.querySelector('dialog.h-gal-dialog');
}

function editor(orig) {
  const w = { ...orig };
  const kind = KINDS[w.kind];
  const field = (label, el) => h('label', { class: 'ag-field' }, h('span', { class: 'muted small', text: label }), el);
  const input = (value, props = {}) => { const el = h('input', { class: 'ag-input', ...props }); el.value = value ?? ''; return el; };
  const parts = [];
  let photoData = null;
  const bind = (el, key) => el.addEventListener('input', () => { w[key] = el.value; });
  if (w.kind === 'note') { const t = h('textarea', { class: 'ag-input', rows: '5', placeholder: 'Write anything' }); t.value = w.title; bind(t, 'title'); parts.push(field('Note', t)); }
  if (w.kind === 'shortcut') {
    const a = input(w.title, { placeholder: 'Button label' }); bind(a, 'title');
    const b = h('textarea', { class: 'ag-input', rows: '3', placeholder: 'What to ask Attention' }); b.value = w.value; bind(b, 'value');
    parts.push(field('Button label', a), field('What to ask Attention', b), h('p', { class: 'muted small', text: 'Clicking it puts this in Chat for you to check and send. It never sends by itself.' }));
  }
  if (w.kind === 'link') {
    const a = input(w.title, { placeholder: 'Title' }); bind(a, 'title');
    const b = input(w.value, { placeholder: 'https://…', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false' }); bind(b, 'value');
    parts.push(field('Title', a), field('Address', b));
  }
  if (w.kind === 'countdown') {
    const a = input(w.title, { placeholder: "What's happening" }); bind(a, 'title');
    const d = new Date(w.value); const b = input(isNaN(d) ? '' : d.toISOString().slice(0, 10), { type: 'date' });
    b.addEventListener('input', () => { if (b.value) w.value = new Date(`${b.value}T12:00:00`).toISOString(); });
    parts.push(field("What's happening", a), field('Date', b));
  }
  if (w.kind === 'agent') {
    const list = h('div', { class: 'h-agent-pick', role: 'radiogroup', 'aria-label': 'Agent' }, h('p', { class: 'muted small', text: 'Loading agents…' }));
    catalog().then(cat => list.replaceChildren(...(cat.agents || []).filter(a => !a.own).map(a => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(w.title === a.name) }, agentTile(a, 30), h('span', { text: a.name }), icon('check'));
      b.onclick = () => { w.title = a.name; list.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
      return b;
    }))).catch(e => list.replaceChildren(h('p', { class: 'muted small', text: explain(e) })));
    parts.push(field('Agent', list), h('p', { class: 'muted small', text: 'Clicking the widget opens Chat addressed to this agent.' }));
  }
  if (w.kind === 'photo') {
    const preview = h('div', { class: 'h-photo-preview' });
    const show = src => preview.replaceChildren(...(src ? [h('img', { src, alt: '' })] : []));
    show(storedPhoto(w.id));
    const pick = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', id: `ph-${w.id}` });
    pick.addEventListener('change', async () => { const f = pick.files?.[0]; if (!f) return; try { photoData = await shrink(f); show(photoData); } catch { toast("That photo couldn't be read."); } });
    const cap = input(w.title, { placeholder: 'Caption (optional)' }); bind(cap, 'title');
    parts.push(h('label', { class: 'btn ghost', for: `ph-${w.id}` }, icon('photo'), storedPhoto(w.id) ? 'Change photo' : 'Choose a photo'), pick, preview, field('Caption', cap));
  }
  if (['shortcut', 'link'].includes(w.kind)) {
    const grid = h('div', { class: 'h-symbols', role: 'radiogroup', 'aria-label': 'Icon' }, Object.entries(SYMBOLS).map(([sf, ic]) => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-label': ic, 'aria-checked': String(w.symbol === sf) }, icon(ic));
      b.onclick = () => { w.symbol = sf; grid.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
      return b;
    }));
    parts.push(field('Icon', grid));
  }
  if (['note', 'shortcut', 'link', 'countdown'].includes(w.kind)) {
    const row = h('div', { class: 'h-tints', role: 'radiogroup', 'aria-label': 'Colour' }, TINTS.map((c, i) => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-label': `Colour ${i + 1}`, 'aria-checked': String(w.tint === i) });
      b.style.background = c;
      b.onclick = () => { w.tint = i; row.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
      return b;
    }));
    parts.push(field('Colour', row));
  }
  if (kind.sizes.length > 1) {
    const seg = h('div', { class: 'ag-seg', role: 'radiogroup', 'aria-label': 'Size' }, kind.sizes.map(s => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(w.size === s) }, s === 'small' ? 'Small' : 'Wide');
      b.onclick = () => { w.size = s; seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
      return b;
    }));
    parts.push(field('Size', seg));
  }
  modal({ title: kind.title, body: h('div', { class: 'h-editor' }, parts), actions: [{ label: 'Save', value: true }, { label: 'Cancel', value: false, kind: 'ghost' }] })
    .then(ok => {
      if (!ok) return;
      if (photoData) try { localStorage.setItem(photoKey(w.id), photoData); } catch { toast('That photo is too big to keep here. Try a smaller one.'); }
      layout.update(w);
      draw();
    });
}

const storedPhoto = id => { try { return localStorage.getItem(photoKey(id)); } catch { return null; } };
async function shrink(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = h('canvas', { width: String(Math.round(img.width * s)), height: String(Math.round(img.height * s)) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// ---------- widgets ----------
function widgetBody(w) {
  switch (w.kind) {
    case 'record': return w.size === 'small' ? recordSquare() : recordButton();
    case 'nano': return nanoCard();
    case 'recordings': return recordingsCard();
    case 'cardMaker': return cardAskBar();
    case 'gen': return genCard(w);
    case 'founder': return founderCard();
    case 'score': return stressCard();
    case 'secondYou': return secondYouCard();
    case 'level': return levelWidget(w);
    case 'checkins': return checkinCard();
    case 'saved': return savedCard();
    case 'ask': return askBox();
    case 'ideas': return ideas();
    case 'clock': return clockWidget(w);
    case 'agent': return agentWidget(w);
    case 'shortcut': return shortcutWidget(w);
    case 'note': return noteWidget(w);
    case 'link': return linkWidget(w);
    case 'countdown': return countdownWidget(w);
    case 'photo': return photoWidget(w);
    default: return h('div', { class: 'wcard' });
  }
}

/** Calls fn(state) on every recorder change while `el` is on the page. */
function onRecorder(el, fn) {
  const off = recorder.subscribe(s => { if (!el.isConnected && el.__seen) { off(); return; } fn(s); });
  requestAnimationFrame(() => { el.__seen = true; });
  return el;
}
const startRecording = () => recorder.supported() ? recorder.toggle() : toast("This browser can't record. Use the iPhone app or your Nano.");

function recordButton() {
  const b = h('button', { class: 'rec-wide', type: 'button', onclick: startRecording });
  return onRecorder(b, s => {
    b.classList.toggle('on', s.on);
    b.disabled = !!s.busy;
    b.replaceChildren(h('span', { class: s.on ? 'rec-stop' : 'rec-dot', 'aria-hidden': 'true' }),
      h('span', { text: s.busy ? 'Uploading…' : s.on ? `Recording ${clock(s.elapsed)} · Stop` : 'Start recording' }));
  });
}

function recordSquare() {
  const b = h('button', { class: 'wcard rec-square', type: 'button', onclick: startRecording });
  return onRecorder(b, s => {
    b.classList.toggle('on', s.on);
    b.disabled = !!s.busy;
    b.replaceChildren(h('span', { class: 'rec-sq-icon', 'aria-hidden': 'true' }, h('span', { class: s.on ? 'rec-stop red' : 'rec-dot' })),
      h('span', { class: 'spacer' }),
      h('strong', { text: s.busy ? 'Uploading' : s.on ? 'Recording' : 'Record' }),
      h('span', { class: 'muted small', text: s.busy ? 'Almost done' : s.on ? `${clock(s.elapsed)} · tap to stop` : 'Tap to start' }));
  });
}

function collapsible(title, key, detail, def = false) {
  let open = def;
  try { const v = localStorage.getItem(key); if (v != null) open = v === '1'; } catch { /* ignore */ }
  const det = h('span', { class: 'coll-detail', text: detail || '' });
  const btn = h('button', { class: 'coll-head', type: 'button', 'aria-expanded': String(open) },
    h('span', { class: 'coll-title', text: title }), det, icon('chev', 'icon coll-chev'));
  const body = h('div', { class: 'coll-body', hidden: !open });
  btn.onclick = () => { open = !open; btn.setAttribute('aria-expanded', String(open)); body.hidden = !open; try { localStorage.setItem(key, open ? '1' : '0'); } catch { /* ignore */ } };
  return { btn, body, det, get open() { return open; } };
}

// Attention Nano: the same card as DeviceCard.swift + NanoLinkRow (NanoMirrorView). The web can't reach the Nano over
// Bluetooth and the server has no puck-state endpoint in cloud mode, so it shows where the Nano lives, the Reserve
// link, and what this browser is doing (Nano's face follows the web recorder).
function nanoCard() {
  const c = collapsible('Attention Nano', 'home.device.open', 'On your iPhone');
  const face = h('img', { class: 'nano-art', src: '/assets/nano/nano_boss_idle.png', alt: '', width: '230', height: '196' });
  const stateName = h('span', { class: 'nano-state', text: 'Idle' });
  const recBadge = h('span', { class: 'nano-rec', hidden: true }, h('i'), h('span'));
  const mirror = h('div', { class: 'nano-mirror', role: 'img', 'aria-label': 'Nano is idle' }, face,
    h('div', { class: 'nano-text' }, h('span', { class: 'nano-name', text: 'Nano' }), stateName), recBadge);
  const micBtn = h('button', { class: 'nano-btn', type: 'button', 'aria-label': 'Talk (opens Chat)', title: 'Talk',
    onclick: () => { location.hash = '#/chat'; setTimeout(() => document.getElementById('composer-input')?.focus(), 80); } }, icon('mic'));
  const recBtn = h('button', { class: 'nano-btn rec', type: 'button', 'aria-label': 'Record', title: 'Record', onclick: startRecording }, h('span', { class: 'rec-dot' }));
  let side = 'front';
  const photo = h('img', { class: 'device-photo', src: '/assets/device-front.png', alt: 'Attention Nano, front', width: '332', height: '342', loading: 'lazy' });
  const seg = h('div', { class: 'ag-seg', role: 'radiogroup', 'aria-label': 'View' }, ['front', 'back'].map(s => {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(side === s) }, s === 'front' ? 'Front' : 'Back');
    b.onclick = () => { side = s; photo.src = `/assets/device-${s}.png`; photo.alt = `Attention Nano, ${s}`; seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
    return b;
  }));
  c.body.append(photo, seg);
  const card = h('section', { class: 'wcard nano-card', 'aria-label': 'Attention Nano' },
    c.btn,
    h('a', { class: 'nano-reserve', href: RESERVE, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Reserve Nano. Opens attentionagi.com.' },
      h('span', { class: 'nano-spark', 'aria-hidden': 'true' }, icon('sparkles')), h('strong', { text: 'Nano' }),
      h('span', { class: 'nano-reserve-pill' }, 'Reserve', icon('ext'))),
    mirror,
    h('div', { class: 'nano-btns' }, micBtn, recBtn),
    h('div', { class: 'nano-status' }, h('span', { class: 'state-dot', 'aria-hidden': 'true' }), h('span', { text: 'Nano lives on your phone' }),
      h('a', { class: 'nano-link', href: CONFIG.testflight, target: '_blank', rel: 'noopener noreferrer' }, 'Get the app')),
    c.body);
  return onRecorder(card, s => {
    const st = s.busy ? 'Working' : s.on ? 'Listening' : 'Idle';
    face.src = `/assets/nano/nano_boss_${s.busy ? 'work' : s.on ? 'listen' : 'idle'}.png`;
    stateName.textContent = st;
    mirror.setAttribute('aria-label', `Nano is ${st.toLowerCase()}`);
    mirror.classList.toggle('bob', !!(s.on || s.busy));
    recBadge.hidden = !s.on;
    recBadge.lastChild.textContent = s.on ? clock(s.elapsed) : '';
    recBtn.classList.toggle('on', s.on);
    recBtn.replaceChildren(h('span', { class: s.on ? 'rec-stop' : 'rec-dot' }));
    recBtn.setAttribute('aria-label', s.on ? 'Stop recording' : 'Record');
    recBtn.disabled = !!s.busy;
  });
}

// Recordings: grouped by day, newest first (HomeView.recordings + RecordingBlock).
const done = s => s.status === 'completed' || s.status === 'done';
function recordingsCard() {
  const c = collapsible('Recordings', 'home.recordings.open', '', true);
  const card = h('section', { class: 'wcard', 'aria-label': 'Recordings' }, c.btn, c.body);
  const load = async () => {
    c.body.replaceChildren(skeleton());
    try {
      const d = await data('/recordings', 8000);
      const list = [...(d.sessions || [])].sort((a, b) => (b.started || 0) - (a.started || 0));
      const days = new Map();
      for (const s of list) {
        const k = s.started ? new Date(s.started * 1000).toDateString() : 'Earlier';
        if (!days.has(k)) days.set(k, []);
        days.get(k).push(s);
      }
      c.det.textContent = list.length ? `${list.length} recording${list.length === 1 ? '' : 's'} · ${days.size} day${days.size === 1 ? '' : 's'}` : '';
      if (!list.length) { c.body.replaceChildren(h('p', { class: 'muted', text: 'No recordings yet. Tap Start recording.' })); return; }
      c.body.replaceChildren(...[...days.entries()].slice(0, 7).map(([k, ss]) => h('div', { class: 'rec-day' },
        h('h4', { class: 'h-label', text: k === 'Earlier' ? k : new Date(k).toLocaleDateString(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' }) }),
        ss.map(recBlock))));
      if (list.some(s => !done(s) && s.status !== 'failed')) setTimeout(() => { if (card.isConnected) { forget('/recordings'); load(); } }, 5000);
    } catch (e) { if (e.status !== 401) c.body.replaceChildren(errorLine(e, () => { forget('/recordings'); load(); })); }
  };
  load();
  let last = recorder.state.uploaded;
  return onRecorder(card, s => { if (s.uploaded && s.uploaded !== last) { last = s.uploaded; forget('/recordings'); load(); } });
}

function recBlock(s) {
  const when = s.started ? new Date(s.started * 1000).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  const src = s.source === 'phone' ? 'iPhone' : s.source === 'web' ? 'Web' : 'Nano';
  const names = (s.speakers || []).map(x => x.me ? 'You' : x.name).filter(Boolean);
  const sub = [s.duration_s ? (s.duration_s >= 60 ? `${Math.floor(s.duration_s / 60)} min` : `${Math.round(s.duration_s)} s`) : '', names.join(', ')].filter(Boolean).join(' · ');
  const segs = (s.segments || []).slice(0, 2);
  return h('a', { class: 'rec-block', href: `#/home/rec/${encodeURIComponent(s.id)}` },
    h('div', { class: 'rec-block-head' },
      h('span', { class: 'rec-src', 'aria-hidden': 'true' }, icon(s.source === 'phone' ? 'phone' : s.source === 'web' ? 'os' : 'wave')),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: [when, src].filter(Boolean).join(' · ') }), sub ? h('span', { class: 'row-sub', text: sub }) : null),
      icon('chev', 'icon faint')),
    done(s) ? segs.map(g => h('p', { class: 'rec-line' }, h('b', { class: g.me ? 'me' : '', text: `${g.me ? 'You' : (g.speaker || 'Someone')}: ` }), g.text || ''))
      : s.status === 'failed' ? h('p', { class: 'rec-line bad', text: s.error ? `Couldn't transcribe: ${s.error}` : "Couldn't split by speaker. Open to retry." })
        : h('p', { class: 'rec-line muted' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), 'Working out who said what…'));
}

// ---------- generated cards (/cards, gencards.py) ----------
const cards = { list: [], loaded: false, sending: false, notice: '', polling: false };
async function loadCards(force) {
  try {
    const d = await request('/cards');
    cards.list = d.cards || []; cards.loaded = true;
    const changed = layout.syncGen(cards.list.map(c => c.id));
    if (changed || force) draw(); else refreshGen();
    if (cards.list.some(c => c.state === 'building')) poll();
  } catch { /* no cards: nothing to show */ }
}
function poll() {
  if (cards.polling) return;
  cards.polling = true;
  let n = 0;
  const tick = async () => {
    n += 1;
    await loadCards();
    if (n < 60 && cards.list.some(c => c.state === 'building') && board?.isConnected) setTimeout(tick, 2500);
    else cards.polling = false;
  };
  setTimeout(tick, 2500);
}
function refreshGen() {
  board?.querySelectorAll('.tile[data-kind="gen"]').forEach(t => {
    const w = widgets.find(x => x.id === t.dataset.id);
    if (w) t.firstChild.replaceWith(genCard(w));
  });
}
const cardPost = (id, what) => request(`/cards/${encodeURIComponent(id)}/${what}`, { method: 'POST', body: {} });

function cardAskBar() {
  const examples = ['Who am I meeting today, with their background', 'News about my competitors', 'Unanswered emails from investors', "This week's calendar, at a glance"];
  const input = h('input', { class: 'ask-input', type: 'text', placeholder: 'Describe a card for your Home…', 'aria-label': 'Describe a card for your Home', maxlength: '300', enterkeyhint: 'send' });
  const go = h('button', { class: 'ask-send', type: 'button', 'aria-label': 'Make card', hidden: true }, icon('send'));
  const chips = h('div', { class: 'ask-examples', hidden: true }, examples.map(e => h('button', { type: 'button', onmousedown: ev => ev.preventDefault(), onclick: () => { input.value = e; sync(); input.focus(); } }, e)));
  const note = h('p', { class: 'ask-notice', role: 'status', text: cards.notice });
  const sync = () => { go.hidden = !input.value.trim() || cards.sending; chips.hidden = !(document.activeElement === input && !input.value); };
  const send = async () => {
    const t = input.value.trim();
    if (!t || cards.sending) return;
    cards.sending = true; sync(); box.classList.add('busy');
    try {
      await request('/cards', { method: 'POST', body: { ask: t } });
      cards.notice = ''; input.value = ''; input.blur();
      await loadCards(); poll();
    } catch (e) {
      cards.notice = e.status === 429 ? "That's a lot of cards today. Try again tomorrow." : e.status === 402 ? "You've used this month's credits."
        : e.status === 400 ? 'Home is full (12 cards). Remove one first.' : "Couldn't reach the server. Try again.";
    }
    cards.sending = false; box.classList.remove('busy'); note.textContent = cards.notice; sync();
  };
  input.addEventListener('input', sync); input.addEventListener('focus', sync); input.addEventListener('blur', () => setTimeout(sync, 0));
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
  go.onclick = send;
  const box = h('div', { class: 'ask-bar' }, icon('sparkles', 'icon faint'), input, h('span', { class: 'spin', 'aria-hidden': 'true' }), go);
  return h('div', { class: 'card-maker' }, box, chips, note);
}

// the server's SF Symbol names -> the web's icons; its accents -> the web's colours (no blue or purple)
const GEN_ICON = n => {
  const s = String(n || '');
  for (const [k, v] of [['calendar', 'calendar'], ['envelope', 'mail'], ['mail', 'mail'], ['person', 'people'], ['chart', 'gauge'], ['dollar', 'bag'], ['cart', 'cart'],
    ['newspaper', 'doc'], ['doc', 'doc'], ['clock', 'clock'], ['star', 'star'], ['bolt', 'bolt'], ['heart', 'heart'], ['car', 'car'], ['fork', 'fork'], ['airplane', 'plane'],
    ['globe', 'globe'], ['sun', 'sun'], ['cloud', 'sun'], ['bell', 'alert'], ['music', 'music'], ['book', 'book'], ['phone', 'phone'], ['link', 'link']]) if (s.includes(k)) return v;
  return 'sparkles';
};
const ACCENT = { green: '#1f9d55', orange: '#e8710a', pink: '#e0457b', purple: '#e0457b', teal: '#0f8f86', gray: '#6b7280' };
const accent = a => ACCENT[a] || '#14171c';

function genCard(w) {
  const c = cards.list.find(x => x.id === w.value);
  if (!c) return h('div', { class: 'wcard gen-card' }, h('p', { class: 'muted small', text: cards.loaded ? 'This card was removed.' : 'Loading card…' }));
  const s = c.spec, col = accent(s?.accent);
  const menuBtn = h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Card options', title: 'Card options' }, icon('more'));
  menuBtn.onclick = e => {
    e.stopPropagation();
    modal({ title: s?.title || 'Card', body: h('p', { class: 'muted', text: `“${c.ask}”` }),
      actions: [{ label: 'Refresh', value: 'refresh' }, { label: 'Remove', value: 'remove', kind: 'danger' }, { label: 'Cancel', value: null, kind: 'ghost' }] })
      .then(async v => {
        if (v === 'refresh') { try { await cardPost(c.id, 'refresh'); } catch (er) { toast(explain(er)); } loadCards(); poll(); }
        if (v === 'remove') { const wid = widgets.find(x => x.kind === 'gen' && x.value === c.id); if (wid) { layout.remove(wid.id); draw(); } }
      });
  };
  const head = h('div', { class: 'gen-head' },
    h('span', { class: 'gen-icon', 'aria-hidden': 'true' }, icon(GEN_ICON(s?.icon))),
    h('strong', { class: 'gen-title', text: s?.title || 'New card' }),
    c.state === 'building' && s ? h('span', { class: 'spin', 'aria-hidden': 'true' }) : null, menuBtn);
  head.firstChild.style.color = col;
  head.firstChild.style.background = `color-mix(in srgb, ${col} 14%, transparent)`;
  const kids = [head];
  if (s) {
    if (s.summary) kids.push(h('p', { class: 'gen-summary', text: s.summary }));
    for (const b of s.blocks || []) kids.push(genBlock(b, col, c));
    const when = c.updated ? new Date(c.updated * 1000).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }) : '';
    kids.push(h('p', { class: 'gen-foot', text: [s.sources, when, s.refresh === 'daily' ? 'updates daily' : ''].filter(Boolean).join(' · ') }));
  } else if (c.state === 'building') {
    kids.push(h('p', { class: 'muted small', text: `“${c.ask}”` }), h('p', { class: 'muted small gen-wait' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), 'Reading your apps and the web…'));
  } else {
    kids.push(h('p', { class: 'muted small', text: c.error || "Couldn't build this card." }),
      h('button', { class: 'text-link small', type: 'button', onclick: async () => { try { await cardPost(c.id, 'refresh'); } catch { /* shown on reload */ } loadCards(); poll(); } }, 'Try again'));
  }
  const el = h('article', { class: `wcard gen-card${c.quiet ? ' quiet' : ''}` }, kids);
  el.addEventListener('click', e => { if (!e.target.closest('button')) cardPost(c.id, 'open').catch(() => {}); });
  return el;
}

function genBlock(b, col, card) {
  const items = b.items || [];
  switch (b.type) {
    case 'stat': { const v = h('strong', { class: 'gen-stat-v', text: b.value || '' }); v.style.color = col;
      return h('div', { class: 'gen-stat' }, v, h('span', {}, h('span', { class: 'gen-stat-l', text: b.label || '' }), b.delta ? h('span', { class: 'muted small', text: b.delta }) : null)); }
    case 'text': return h('p', { class: 'gen-text', text: b.text || '' });
    case 'list': return h('div', { class: 'gen-list' }, items.map(it => {
      const row = [it.icon ? h('span', { class: 'gen-li-icon', 'aria-hidden': 'true' }, icon(GEN_ICON(it.icon))) : null,
        h('span', { class: 'row-main' }, h('span', { class: 'gen-li-t', text: it.title || it.text || '' }), it.subtitle ? h('span', { class: 'gen-li-s', text: it.subtitle }) : null),
        it.trailing ? h('span', { class: 'muted small', text: it.trailing }) : null];
      const url = it.url && String(it.url).startsWith('https://') ? safeHttpUrl(it.url) : null;
      const el = url ? h('a', { class: 'gen-li', href: url, target: '_blank', rel: 'noopener noreferrer' }, row) : h('div', { class: 'gen-li' }, row);
      el.querySelector('.gen-li-icon')?.style.setProperty('color', col);
      return el;
    }));
    case 'table': return h('div', { class: 'gen-table-wrap' }, h('table', { class: 'gen-table' },
      h('thead', {}, h('tr', {}, (b.columns || []).map(x => h('th', { text: x })))),
      h('tbody', {}, (b.rows || []).map(r => h('tr', {}, r.map(x => h('td', { text: String(x) })))))));
    case 'bars': {
      const mx = Math.max(0.0001, ...items.map(i => Number(i.value) || 0));
      return h('div', { class: 'gen-bars' }, items.map(i => {
        const bar = h('i'); bar.style.height = `${Math.max(4, 70 * ((Number(i.value) || 0) / mx))}px`; bar.style.background = col;
        return h('span', {}, h('small', { text: i.display || '' }), bar, h('span', { text: i.label || '' }));
      }));
    }
    case 'chips': return h('div', { class: 'gen-chips' }, items.map(i => { const c = h('span', { text: i.text || i.label || '' }); c.style.background = `color-mix(in srgb, ${col} 12%, transparent)`; return c; }));
    case 'actions': return h('div', { class: 'gen-actions' }, items.map(i => h('button', { type: 'button', onclick: () => { cardPost(card.id, 'open').catch(() => {}); if (i.prompt) toChat(i.prompt); } }, i.label || '')));
    default: return null;
  }
}

// ---------- the rest of the app's cards ----------
function founderCard() {
  return h('button', { class: 'wcard row-card', type: 'button', onclick: founderSheet },
    h('span', { class: 'ink-tile', 'aria-hidden': 'true' }, icon('mail')),
    h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: 'Something to tell the founder?' }), h('span', { class: 'row-sub', text: 'Ideas, bugs, anything. I read every message.' })),
    icon('chev', 'icon faint'));
}

function founderSheet() {
  const text = h('textarea', { class: 'ag-input', rows: '6', maxlength: '4000', 'aria-label': 'Your message' });
  const status = h('p', { class: 'small', role: 'status' });
  const send = h('button', { class: 'btn wide', type: 'button' }, 'Send');
  const body = h('div', { class: 'h-editor' }, h('p', { class: 'muted', text: "What's on your mind? Ideas, something broken, something you love." }), text, status, send);
  send.onclick = async () => {
    const t = text.value.trim();
    if (!t) { text.focus(); return; }
    send.disabled = true; send.textContent = 'Sending…'; status.textContent = '';
    try {
      await request('/founder/message', { method: 'POST', body: { text: t, app: 'web' } });
      body.replaceChildren(h('div', { class: 'sent-ok' }, h('span', { class: 'sent-check', 'aria-hidden': 'true' }, icon('check')),
        h('h3', { text: 'Sent. Thank you!' }), h('p', { class: 'muted', text: "It went straight to the founder's phone." })));
    } catch (e) {
      status.className = 'small warn';
      status.textContent = e.status === 429 ? "That's a lot of messages this hour. Try again a bit later." : "Couldn't send. Check your connection and try again.";
      send.disabled = false; send.textContent = 'Send';
    }
  };
  modal({ title: 'Message the founder', body });
  setTimeout(() => text.focus(), 50);
}

// Stress (StressCard, GET /stress/today): the number, one word, the week; click for each conversation.
const stressColor = s => s == null ? 'var(--faint)' : s < 35 ? '#2f9d80' : s < 55 ? '#5a6472' : s < 75 ? '#e8892e' : '#d9443f';
const STRESS_LABEL = { calm: 'Calm', normal: 'Normal', elevated: 'Elevated', high: 'High' };
const STRESS_STATE = { calm: 'Calm', focused: 'Focused', excited: 'Excited, not stressed', tense: 'Tense', strained: 'Under strain', drained: 'Drained' };
function ring(score, size = 76) {
  const r = h('span', { class: 'ring2', 'aria-hidden': 'true' }, h('b', { text: score == null ? '–' : String(score) }));
  r.style.setProperty('--p', String(score || 0)); r.style.setProperty('--c', stressColor(score)); r.style.width = r.style.height = `${size}px`;
  return r;
}
function stressCard() {
  const card = h('button', { class: 'wcard stress-card', type: 'button' }, skeleton());
  data('/stress/today').then(d => {
    const s = d?.score;
    card.replaceChildren(...[
      h('div', { class: 'stress-top' }, ring(s),
        h('span', { class: 'row-main' }, h('span', { class: 'muted small strong', text: 'Stress' }),
          s != null ? [h('strong', { class: 'stress-label', text: STRESS_LABEL[d.label] || '—', style: `color:${stressColor(s)}` }), STRESS_STATE[d.state] ? h('span', { class: 'muted small', text: STRESS_STATE[d.state] }) : null]
            : h('strong', { class: 'stress-none', text: 'Record to see it' })),
        s != null ? icon('chev', 'icon faint') : null),
      (d.week || []).some(p => p.score != null) ? h('div', { class: 'week-bars' }, d.week.map(p => {
        const b = h('i'); b.style.height = `${Math.max(4, (p.score ?? 4) * 0.5)}px`; b.style.background = p.score == null ? 'var(--stroke)' : stressColor(p.score);
        return h('span', {}, b, h('small', { text: String(p.date).slice(-2) }));
      })) : null,
      d.calibrated === false ? h('span', { class: 'text-link small', text: 'Calibrate your voice in the iPhone app' }) : null].filter(Boolean));
    card.onclick = () => { if (s != null) stressSheet(d); };
  }).catch(e => { if (e.status !== 401) card.replaceChildren(h('span', { class: 'muted small strong', text: 'Stress' }), h('strong', { class: 'stress-none', text: 'Record to see it' })); });
  return card;
}
function stressSheet(d) {
  const conf = d.confidence === 'high' ? 'High confidence' : d.confidence === 'medium' ? 'Medium confidence' : 'Low confidence';
  const base = d.baseline === 'calm' ? 'vs your calm voice' : d.baseline === 'usual' ? 'vs your usual voice' : 'from words only';
  const ss = d.sessions || [];
  modal({ title: 'Stress', className: 'sheet', body: h('div', { class: 'h-editor' },
    d.summary ? h('p', { text: d.summary }) : null,
    (d.reasons || []).length ? h('ul', { class: 'drivers' }, d.reasons.map(r => h('li', { class: 'neutral', text: r }))) : null,
    ss.length ? h('div', {}, h('h3', { class: 'h-label', text: 'Conversations' }), h('div', { class: 'rows' }, ss.map(x => h('div', { class: 'list-row' },
      h('strong', { class: 'stress-n', text: String(x.stress), style: `color:${stressColor(x.stress)}` }),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: [x.at ? new Date(x.at * 1000).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false }) : '', x.minutes ? `${Math.round(x.minutes)} min` : '', STRESS_STATE[x.state]].filter(Boolean).join(' · ') }),
        x.summary ? h('span', { class: 'row-sub', text: x.summary }) : null))))) : null,
    h('p', { class: 'muted small', text: `${conf} · ${base}` }),
    h('p', { class: 'fine', text: 'An estimate from your voice and words compared with your own calm, not a medical measurement.' })) });
}

// Second You (SecondYouEntryCard): it learns and runs on the iPhone; the web shows the level the server knows.
function progress() { return data('/you/progress', 60000).catch(() => ({ level: 1, level_name: 'Style', xp: 0, streak_days: 0 })); }
function badge(p, size) {
  const frac = p.xp_next > (p.xp_level_floor || 0) ? Math.max(0, Math.min(1, ((p.xp || 0) - (p.xp_level_floor || 0)) / (p.xp_next - (p.xp_level_floor || 0)))) : 0;
  const b = h('span', { class: 'lvl-badge', 'aria-hidden': 'true' }, h('b', { text: String(p.level || 1) }), h('small', { text: 'LEVEL' }));
  b.style.setProperty('--p', String(Math.round(frac * 100))); b.style.width = b.style.height = `${size}px`;
  return b;
}
function nextLine(p) {
  const q = (p.quests || []).find(x => !x.done);
  return q ? `Next: ${q.title}` : 'Level up your agent';
}
function secondYouSheet() {
  modal({ title: 'Second You', body: [
    h('p', { text: 'Second You lives in the Attention iPhone app. It learns how you write and talk, and drafts replies like you, right on your iPhone with Apple’s on-device model.' }),
    h('p', { class: 'muted small', text: 'Your style data never leaves your iPhone, so training, quizzes and levels happen there.' })],
  actions: [{ label: 'Get the iPhone app', value: 'go' }, { label: 'Not now', value: null, kind: 'ghost' }] })
    .then(v => { if (v === 'go') window.open(CONFIG.testflight, '_blank', 'noopener,noreferrer'); });
}
function secondYouCard() {
  const card = h('button', { class: 'wcard sy-card', type: 'button', onclick: secondYouSheet }, skeleton());
  progress().then(p => {
    const bar = h('i'); bar.style.width = `${Math.round((p.percent_to_next_level ?? 0))}%`;
    card.replaceChildren(badge(p, 64),
      h('span', { class: 'row-main' },
        h('span', { class: 'sy-title' }, h('strong', { text: 'Second You' }), h('span', { text: ` · L${p.level || 1} ${p.level_name || ''}` })),
        h('span', { class: 'sy-xp' }, h('b', { text: `${p.xp || 0} XP` }), p.streak_days ? h('span', { class: 'flame' }, icon('flame'), String(p.streak_days)) : null),
        h('span', { class: 'xp-bar' }, bar),
        h('span', { class: 'small sy-next', text: nextLine(p) })),
      icon('chev', 'icon faint'));
  });
  return card;
}
function levelWidget(w) {
  const card = h('button', { class: `wcard lvl-w ${w.size}`, type: 'button', onclick: secondYouSheet }, skeleton());
  progress().then(p => card.replaceChildren(badge(p, w.size === 'small' ? 74 : 84),
    w.size === 'small' ? h('span', { class: 'muted small strong', text: `${p.xp || 0} XP` })
      : h('span', { class: 'row-main' }, h('strong', { text: p.level_name || 'Second You' }), h('span', { class: 'muted small', text: `${p.xp || 0} XP · ${p.streak_days || 0}-day streak` }))));
  return card;
}

function checkinCard() {
  const card = h('section', { class: 'wcard', 'aria-label': 'Daily check-ins' }, h('strong', { class: 'w-h', text: 'Daily check-ins' }));
  const line = h('div', { class: 'checkin-line muted small' }, icon('sun'), '—', icon('moon'), '—');
  const src = h('p', { class: 'muted small' });
  card.append(line, src, h('p', { class: 'fine', text: "Attention Score is an estimate of your day's load, not medical advice." }));
  data('/wellbeing/today', 60000).then(d => {
    line.replaceChildren(icon('sun'), h('span', { text: d.morning_at || '—' }), icon('moon'), h('span', { text: d.evening_at || '—' }));
    src.textContent = d.source === 'usage' ? 'Learned from your day' : 'Default times';
  }).catch(() => { src.textContent = 'Check-ins come to your iPhone.'; });
  return card;
}

// Saved for you (SavedCard, GET /metrics/saved?tz=): your hourly value stays in this browser, like the app's.
const savedTime = s => s < 60 ? (s === 0 ? '0 min' : '<1 min') : s < 3600 ? `${Math.floor(s / 60)} min` : `${(s / 3600).toFixed(1)} h`;
const rate = () => { try { return Number(localStorage.getItem('saved.hourly')) || 50; } catch { return 50; } };
const money = s => `$${Math.round(s / 3600 * rate())}`;
const DOMAIN = { message: 'Messages', call: 'Calls', reminder: 'Reminders', calendar: 'Scheduling', note: 'Notes', apps: 'Work apps', app_action: 'Work apps', app: 'Work apps',
  web: 'Research', lookup: 'Quick answers', chat: 'Asking agents', ride: 'Rides', food: 'Food', grocery: 'Food', restaurant: 'Food', shop: 'Shopping', purchase: 'Shopping',
  travel: 'Travel', navigate: 'Directions', pay: 'Payments', music: 'Music' };
function savedCard() {
  const card = h('button', { class: 'wcard saved-card', type: 'button' }, skeleton());
  const path = `/metrics/saved?tz=${-new Date().getTimezoneOffset()}`;
  const drawIt = d => {
    const t = d?.today?.seconds || 0, wk = d?.week?.seconds || 0;
    const line = !d ? 'Ask Attention to do something and it adds up here.' : !d.today.tasks ? 'Nothing yet today. Say “Hey Attention” or ask in Chat.'
      : `${d.today.tasks} thing${d.today.tasks === 1 ? '' : 's'} done without picking up your phone.${d.top?.[0] ? ` Most from ${(DOMAIN[d.top[0].domain] || 'other').toLowerCase()}.` : ''}`;
    const mx = Math.max(1, ...(d?.days || []).map(x => x.seconds));
    card.replaceChildren(...[
      h('span', { class: 'saved-head' }, icon('refresh'), h('span', { text: 'Saved for you today' }), icon('chev', 'icon faint')),
      h('span', { class: 'saved-big' }, h('strong', { text: savedTime(t) }), h('span', { class: 'saved-money', text: `≈ ${money(t)}` })),
      h('span', { class: 'muted small', text: line }),
      (d?.days || []).some(x => x.seconds > 0) ? h('span', { class: 'saved-bars' }, d.days.map(x => { const b = h('i'); b.style.height = `${Math.max(4, 36 * x.seconds / mx)}px`; if (!x.seconds) b.classList.add('zero'); return b; })) : null,
      wk > 0 ? h('span', { class: 'muted small strong', text: `This week: ${savedTime(wk)} · ${money(wk)}` }) : null].filter(Boolean));
    card.onclick = () => savedSheet(d, () => drawIt(d));
  };
  data(path, 60000).then(drawIt).catch(() => drawIt(null));
  return card;
}
function savedSheet(d, redraw) {
  const val = h('strong', { text: `$${rate()}/hour` });
  const step = n => { const v = Math.max(10, Math.min(1000, rate() + n)); try { localStorage.setItem('saved.hourly', String(v)); } catch { /* ignore */ } val.textContent = `$${v}/hour`; redraw(); };
  modal({ title: 'Saved for you', className: 'sheet', body: h('div', { class: 'h-editor' },
    d ? h('div', {}, h('h3', { class: 'h-label', text: 'Last 7 days' }), h('div', { class: 'kv' },
      h('span', { text: 'Time saved' }), h('b', { text: savedTime(d.week.seconds) }), h('span', { text: 'Worth' }), h('b', { text: money(d.week.seconds) }),
      h('span', { text: 'Things done for you' }), h('b', { text: String(d.week.tasks) }))) : null,
    d?.top?.length ? h('div', {}, h('h3', { class: 'h-label', text: 'Where it came from' }), h('div', { class: 'kv' },
      d.top.map(t => [h('span', { text: `${DOMAIN[t.domain] || 'Other'} · ${t.tasks}` }), h('b', { text: savedTime(t.seconds) })]))) : null,
    h('div', { class: 'stepper' }, h('span', { text: 'Your time is worth' }), val,
      h('button', { class: 'pill', type: 'button', 'aria-label': 'Less', onclick: () => step(-10) }, icon('minus')),
      h('button', { class: 'pill', type: 'button', 'aria-label': 'More', onclick: () => step(10) }, icon('plus'))),
    h('p', { class: 'fine', text: 'Each finished task counts the time the same job takes by hand on your phone (unlock, open the app, type, check), minus the seconds you spent asking and approving. Only finished tasks count. Your hourly value stays in this browser.' })) });
}

function askBox() {
  const input = h('input', { class: 'ask-input', type: 'text', placeholder: 'Ask Attention anything…', 'aria-label': 'Ask Attention anything', enterkeyhint: 'send', maxlength: '8000' });
  const go = h('button', { class: 'ask-send', type: 'button', 'aria-label': 'Send', hidden: true }, icon('send'));
  const send = () => { const t = input.value.trim(); if (t) toChat(t, true); };
  input.addEventListener('input', () => { go.hidden = !input.value.trim(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
  go.onclick = send;
  return h('div', { class: 'wcard ask-bar ask-w' }, h('img', { src: '/assets/logo.png', alt: '', width: '30', height: '30' }), input, go);
}

const IDEAS = [['food', 'Order food', 'Order butter chicken on DoorDash', 'fork', '#eb4236'], ['ride', 'Get a ride', 'Get me a ride to SFO', 'car', '#14171c'],
  ['message', 'Send a text', "Text Mom I'm running 10 minutes late", 'bubble', '#2fae5b'], ['calendar', 'Plan a meeting', 'Lunch with Nathan Friday at noon', 'calendar', '#e8892e'],
  ['reminder', 'Set a reminder', 'Remind me to call the factory at 5pm', 'note', '#f5a623']];
function ideas() {
  return h('section', { class: 'wcard ideas', 'aria-label': 'Ideas' }, h('strong', { class: 'w-h', text: 'Ideas' }),
    h('div', { class: 'idea-row' }, IDEAS.map(([, name, ex, ic, col]) => {
      const t = h('span', { class: 'idea-icon', 'aria-hidden': 'true' }, icon(ic)); t.style.background = col;
      return h('button', { class: 'idea', type: 'button', title: ex, onclick: () => toChat(ex) }, t, h('span', { text: name }));
    })));
}

function clockWidget(w) {
  const card = h('div', { class: `wcard clock-w ${w.size}` });
  const paint = () => {
    const d = new Date(), hr = d.getHours();
    card.replaceChildren(h('span', { class: 'muted small strong', text: hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening' }),
      h('span', { class: 'spacer' }),
      h('strong', { class: 'clock-t', text: d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }) }),
      h('span', { class: 'muted small strong', text: d.toLocaleDateString(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' }) }));
  };
  paint();
  const t = setInterval(() => { if (!card.isConnected) clearInterval(t); else paint(); }, 20000);
  return card;
}

let catalogP = null;
const catalog = () => (catalogP ||= request('/agents/catalog', { auth: false }).catch(e => { catalogP = null; throw e; }));
function agentTile(a, size) {
  const box = h('span', { class: 'ag-icon', 'aria-hidden': 'true' });
  box.style.width = box.style.height = `${size}px`;
  if (!a.color || /^#fff(fff)?[0-9a-f]{0,2}$/i.test(a.color)) box.classList.add('soft'); else box.style.background = a.color;
  const letter = h('span', { text: a.letter || (a.name || '?')[0].toUpperCase() });
  if (a.icon) { const img = h('img', { src: a.icon.startsWith('http') ? a.icon : API_BASE + a.icon, alt: '', loading: 'lazy' }); img.addEventListener('error', () => img.replaceWith(letter)); box.append(img); }
  else box.append(letter);
  return box;
}
function agentWidget(w) {
  const name = w.title || 'Agent';
  const slot = h('span', { class: 'agent-slot' }, agentTile({ name }, 48));
  catalog().then(c => { const a = (c.agents || []).find(x => x.name.toLowerCase() === name.toLowerCase()); if (a) slot.replaceChildren(agentTile(a, 48)); }).catch(() => {});
  return h('button', { class: 'wcard agent-w', type: 'button', onclick: () => toChat(`${name}, `) }, slot, h('span', { class: 'spacer' }),
    h('strong', { class: 'w-big', text: name }), h('span', { class: 'muted small', text: 'Tap to talk' }));
}

function tinted(el, w) { el.style.background = tint(w.tint); el.style.color = tintInk(w.tint); el.classList.add('tinted'); return el; }
function shortcutWidget(w) {
  return tinted(h('button', { class: `wcard sc-w ${w.size}`, type: 'button', onclick: () => toChat(w.value) },
    icon(sym(w.symbol) || 'bolt', 'icon w-sym'), h('span', { class: 'spacer' }),
    h('strong', { class: 'w-big clamp2', text: w.title }),
    w.size !== 'small' || w.title.length < 14 ? h('span', { class: 'w-sub', text: w.value }) : null), w);
}
function noteWidget(w) {
  return tinted(h('button', { class: `wcard note-w ${w.size}`, type: 'button', onclick: () => editor(w) }, h('span', { text: w.title || 'Tap to write anything.' })), w);
}
function linkWidget(w) {
  let host = w.value;
  const url = safeHttpUrl(/:\/\//.test(w.value) ? w.value : `https://${w.value}`);
  try { host = new URL(url).host; } catch { /* keep text */ }
  return tinted(h('a', { class: `wcard link-w ${w.size}`, href: url || '#', target: '_blank', rel: 'noopener noreferrer' },
    h('span', { class: 'link-top' }, icon(sym(w.symbol) || 'link', 'icon w-sym'), icon('ext', 'icon')), h('span', { class: 'spacer' }),
    h('strong', { class: 'w-big clamp2', text: w.title }), h('span', { class: 'w-sub', text: host })), w);
}
function countdownWidget(w) {
  const d = new Date(w.value); const day = x => { const y = new Date(x); y.setHours(0, 0, 0, 0); return y; };
  const n = isNaN(d) ? 0 : Math.round((day(d) - day(Date.now())) / 86400e3);
  return tinted(h('div', { class: `wcard cd-w ${w.size}` },
    h('span', { class: 'w-sub strong', text: w.title || 'Countdown' }), h('span', { class: 'spacer' }),
    h('strong', { class: 'cd-n', text: n === 0 ? 'Today' : String(Math.abs(n)) }),
    h('span', { class: 'w-sub strong', text: n === 0 ? d.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' }) : n > 0 ? (n === 1 ? 'day to go' : 'days to go') : (n === -1 ? 'day ago' : 'days ago') })), w);
}
function photoWidget(w) {
  const src = storedPhoto(w.id);
  if (!src) return h('button', { class: `wcard photo-w empty ${w.size}`, type: 'button', onclick: () => editor(w) }, icon('photo', 'icon big'), h('span', { class: 'small', text: 'Customise to pick a photo' }));
  return h('div', { class: `wcard photo-w ${w.size}` }, h('img', { src, alt: w.title || 'Your photo' }), w.title ? h('span', { class: 'photo-cap', text: w.title }) : null);
}

// ---------- bits ----------
const skeleton = () => h('div', { class: 'skeleton', 'aria-hidden': 'true' }, h('span'), h('span'), h('span'));
const errorLine = (e, retry) => h('p', { class: 'muted small' }, explain(e), ' ', h('button', { class: 'text-link', type: 'button', onclick: retry }, 'Retry'));
