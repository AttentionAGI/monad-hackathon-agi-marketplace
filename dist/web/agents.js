// Agents: the marketplace (GET /agents/catalog, server-driven) and the user's own connected agents (GET /agents).
// Same flows as the iOS Agent tab: paste a key, link inside the agent's own app (one-time MCP link), or your own server.
import { request, explain, API_BASE } from './api.js';
import { h, icon, modal, confirmDialog, toast, timeAgo, safeHttpUrl } from './ui.js';
import { computersPanel } from './computers.js';
import { a2aPanel } from './a2a.js';
import { drawConnectors } from './views.js';

const loading = () => h('div', { class: 'skeleton', 'aria-hidden': 'true' }, h('span'), h('span'), h('span'));
const INBOX_APPS = ['muse', 'grokbot'];
let catalogCache = null;

async function catalog() {
  if (!catalogCache) catalogCache = request('/agents/catalog', { auth: false }).catch(e => { catalogCache = null; throw e; });
  return catalogCache;
}

function agentIcon(a, size = 44) {
  const box = h('span', { class: 'ag-icon', 'aria-hidden': 'true' });
  box.style.width = box.style.height = `${size}px`;
  // a missing or see-through white colour ("#FFFFFF2E", made for the old dark sky) gets a soft sky tile instead
  if (!a.color || /^#fff(fff)?[0-9a-f]{0,2}$/i.test(a.color)) box.classList.add('soft');
  else box.style.background = a.color;
  const letter = h('span', { text: a.letter || (a.name || '?')[0].toUpperCase() });
  if (a.icon) {
    const img = h('img', { src: a.icon.startsWith('http') ? a.icon : API_BASE + a.icon, alt: '', width: String(size), height: String(size), loading: 'lazy' });
    img.addEventListener('error', () => img.replaceWith(letter));
    box.append(img);
  } else box.append(letter);
  return box;
}

// Laid out like the iOS Agents tab: My agents, Agent to agent (web), Your computers, then Add an agent with the
// Popular / Models / Apps / Your own filters ("Apps" = the app connections: Gmail, Calendar, Notion…).
let filter = 'Popular';
export function renderAgents(container) {
  const label = t => h('h2', { class: 'ag-label', text: t });
  const mineBody = h('div', { class: 'ag-rows' }, loading());
  const chips = h('div', { class: 'filter-chips', role: 'tablist', 'aria-label': 'Add an agent' });
  const addBody = h('div', { class: 'ag-rows' }, loading());
  const page = h('div', { class: 'page narrow ag-page' },
    h('p', { class: 'ag-intro', text: 'Every agent and app you use, through your Nano. Say an agent’s name first, like “Grok, what’s new?”.' }),
    h('section', { class: 'ag-sec', 'aria-label': 'My agents' }, label('My agents'), mineBody),
    h('section', { class: 'ag-sec flat' }, a2aPanel()),
    h('section', { class: 'ag-sec flat' }, computersPanel()),
    h('section', { class: 'ag-sec', 'aria-label': 'Add an agent' }, label('Add an agent'), chips, addBody));
  container.replaceChildren(page);

  let cat = null, my = null;
  const drawAdd = () => {
    const groups = (cat.groups?.length ? cat.groups : [...new Set((cat.agents || []).map(a => a.group))]).filter(g => g !== 'Apps');
    const list = [...groups]; list.splice(list.includes('Your own') ? list.indexOf('Your own') : list.length, 0, 'Apps');
    if (!list.includes(filter)) filter = list[0];
    chips.replaceChildren(...list.map(f => h('button', { type: 'button', role: 'tab', 'aria-selected': String(filter === f), onclick: () => { filter = f; drawAdd(); } }, f)));
    if (filter === 'Apps') { drawApps(addBody); return; }
    const connected = new Set([...(my.agents || []).map(a => a.name.toLowerCase()), ...(my.mcp_keys || []).map(k => String(k.agent || '').toLowerCase())]);
    const items = (cat.agents || []).filter(a => a.group === filter && (a.own || !(connected.has(a.name.toLowerCase()) || connected.has(a.id))));
    addBody.replaceChildren(...(items.length ? items.map(a => h('button', { class: 'ag-line', type: 'button', onclick: () => connectDialog(a, refresh) },
      agentIcon(a, 40),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: a.name }), h('span', { class: 'row-sub', text: a.sub || '' })),
      h('span', { class: 'ag-go', text: a.own ? 'Add' : 'Connect' })))
      : [h('p', { class: 'muted small', text: 'Everything here is connected already.' })]));
  };
  const refresh = async () => {
    try {
      [cat, my] = await Promise.all([catalog(), request('/agents')]);
      drawMine(mineBody, my, cat, refresh);
      drawAdd();
    } catch (e) {
      if (e.status === 401) return;
      const retry = h('button', { class: 'text-link', type: 'button', onclick: () => { mineBody.replaceChildren(loading()); refresh(); } }, 'Retry');
      mineBody.replaceChildren(h('p', { class: 'muted small' }, explain(e), ' ', retry));
      addBody.replaceChildren();
    }
  };
  refresh();
}

function drawApps(body) {
  body.replaceChildren(loading());
  const redraw = () => drawApps(body);
  request('/connectors').then(d => body.replaceChildren(...[drawConnectors(d, redraw)].flat(Infinity).filter(Boolean)))
    .catch(e => { if (e.status !== 401) body.replaceChildren(h('p', { class: 'muted small', text: explain(e) })); });
}

const pill = (t, tone = 'ok') => h('span', { class: `ag-pill ${tone}`, text: t });
function drawMine(body, my, cat, refresh) {
  const agents = my.agents || [];
  const links = my.mcp_keys || [];
  const byName = n => (cat.agents || []).find(c => c.name.toLowerCase() === String(n || '').toLowerCase());
  const line = (iconEl, title, sub, trailing, onclick) => h(onclick ? 'button' : 'div', { class: 'ag-line', type: onclick ? 'button' : null, onclick },
    iconEl, h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: title }), h('span', { class: 'row-sub', text: sub })), trailing);
  const attention = line(agentIcon({ name: 'Attention', icon: location.origin + '/assets/logo.png' }, 40), 'Attention', 'Built in · runs tasks, asks before paying',
    !my.default ? pill('Default') : h('button', { class: 'ag-small', type: 'button', onclick: () => setDefault(null, refresh) }, 'Make default'));
  const rows = agents.map(a => line(agentIcon({ ...(byName(a.name) || {}), name: a.name }, 40), a.name,
    a.last_error ? 'Needs a look · click to test' : `Say “${a.name}, …”`,
    pill(a.default ? 'Default' : a.last_error ? 'Check' : 'Connected', a.last_error ? 'warn' : 'ok'),
    () => agentSheet(a, byName(a.name) || {}, refresh)));
  const linkRows = links.map(k => line(agentIcon({ ...(byName(k.agent) || {}), name: k.agent }, 40), k.agent || 'Linked app',
    `Linked in its app · ${k.last_used || k.last_check ? `active ${timeAgo(k.last_used || k.last_check)}` : 'waiting for first use'}`,
    h('button', { class: 'ag-small', type: 'button',
      onclick: async () => { if (await confirmDialog(`Remove ${k.agent}?`, 'It will no longer be able to message you on Attention.', 'Remove', true)) post('/agents/mcp-revoke', { prefix: k.prefix }, refresh, `${k.agent} removed`); } },
      'Remove')));
  const empty = !rows.length && !linkRows.length ? h('p', { class: 'muted small', text: 'Nothing connected yet. Pick one below: it takes about two taps.' }) : null;
  body.replaceChildren(...[attention, ...rows, ...linkRows, empty].filter(Boolean));
}

// AgentDetailSheet: test it, make it the default, or remove it.
function agentSheet(a, c, refresh) {
  const status = a.last_error ? `Last test failed: ${a.last_error}` : a.last_ok ? `Working · checked ${timeAgo(a.last_ok)}` : 'Not tested yet';
  const out = h('div');
  const test = h('button', { class: 'btn wide', type: 'button' }, 'Send a test message');
  test.onclick = async () => {
    test.disabled = true; test.textContent = 'Testing…';
    try {
      const r = await request('/agents/test', { method: 'POST', body: { id: a.id } });
      out.replaceChildren(r?.ok ? h('div', { class: 'ag-reply' }, h('p', { class: 'muted small', text: `${a.name} said` }), h('p', { text: r.reply || '(empty reply)' }))
        : h('p', { class: 'warn small', text: r?.message || 'The test failed.' }));
    } catch (e) { out.replaceChildren(h('p', { class: 'warn small', text: e.message || explain(e) })); }
    test.disabled = false; test.textContent = 'Send a test message';
    refresh();
  };
  const body = h('div', { class: 'ag-connect' },
    h('div', { class: 'ag-connect-head' }, agentIcon({ ...c, name: a.name }, 52),
      h('div', {}, h('p', { class: 'row-title', text: a.name }), h('p', { class: `small ${a.last_error ? 'warn' : 'muted'}`, text: [a.kind === 'webhook' ? 'Webhook' : (a.model || 'API'), status].join(' · ') }))),
    h('p', { class: 'muted small', text: `Say “${a.name}, …” in Chat or on your Nano.` }),
    test, out,
    h('button', { class: 'btn ghost wide', type: 'button', onclick: e => { e.currentTarget.closest('dialog')?.__done(null); setDefault(a.default ? null : a.id, refresh); } },
      a.default ? 'Stop answering by default' : 'Answer everything by default'),
    h('button', { class: 'btn ghost danger-text wide', type: 'button', onclick: async e => {
      const dlg = e.currentTarget.closest('dialog');
      if (await confirmDialog(`Remove ${a.name}?`, 'Its key is deleted from Attention. You can connect it again any time.', 'Remove', true)) { dlg?.__done(null); post('/agents/delete', { id: a.id }, refresh, `${a.name} removed`); }
    } }, `Remove ${a.name}`));
  modal({ title: a.name, body, className: 'ag-dialog' });
}

async function post(path, body, refresh, ok) {
  try {
    const r = await request(path, { method: 'POST', body });
    if (r && r.ok === false) throw Object.assign(new Error(r.message || 'Something went wrong'), { body: r });
    if (ok) toast(ok);
    refresh();
    return r;
  } catch (e) { toast(e.message || explain(e)); return null; }
}

const setDefault = (id, refresh) => post('/agents/default', { id: id || '' }, refresh, id ? 'Default agent set' : 'Attention answers by default again');

// ---------- connect ----------
function step(n, title, sub, ...content) {
  return h('div', { class: 'ag-step' },
    h('span', { class: 'ag-step-n', text: String(n) }),
    h('div', { class: 'ag-step-main' }, h('p', { class: 'ag-step-title', text: title }), sub ? h('p', { class: 'muted small', text: sub }) : null, ...content));
}
const field = (label, input) => h('label', { class: 'ag-field' }, h('span', { class: 'muted small', text: label }), input);
const input = (props) => h('input', { class: 'ag-input', autocomplete: 'off', spellcheck: 'false', ...props });

function connectDialog(c, refresh) {
  const way = c.way === 'app' ? 'app' : c.way === 'server' ? 'server' : 'key';
  const body = h('div', { class: 'ag-connect' });
  const err = h('p', { class: 'warn small', role: 'alert' });
  const head = h('div', { class: 'ag-connect-head' }, agentIcon(c, 52),
    h('div', {}, h('p', { class: 'muted small', text: c.own ? 'Your agent, through Attention and your Nano. Paying or sending still needs your tap.'
      : `Your ${c.name}, through Attention and your Nano. Paying or sending still needs your tap.` }),
      c.about ? h('p', { class: 'small', text: c.about }) : null));
  const render = mode => body.replaceChildren(head, mode === 'app' ? appFlow(c, err, refresh) : mode === 'server' ? serverFlow(c, err, refresh)
    : keyFlow(c, err, refresh, () => render('app')), err);
  render(way);
  modal({ title: c.own ? c.name : `Connect ${c.name}`, body, className: 'ag-dialog' }).then(() => refresh());
}

async function addAndTest(payload, err, out, refresh) {
  err.textContent = '';
  out.replaceChildren(h('p', { class: 'muted small', text: 'Connecting…' }));
  let a;
  try {
    const r = await request('/agents/add', { method: 'POST', body: payload });
    if (!r?.ok) throw new Error(r?.message || 'Couldn’t connect.');
    a = r.agent;
  } catch (e) { out.replaceChildren(); err.textContent = e.body?.message || e.message || explain(e); return false; }
  out.replaceChildren(...[h('p', { class: 'ok-text', text: a.default ? `${a.name} now answers you. Say “Attention, …” for the built-in agent.` : `Connected. Say “${a.name}, …” to talk to it.` }),
    a.signing_secret ? h('div', { class: 'ag-secret' }, h('p', { class: 'small', text: 'Webhook signing secret (shown once)' }), h('code', { text: a.signing_secret })) : null,
    h('p', { class: 'muted small', text: 'Sending a test message…' })].filter(Boolean));
  refresh();
  try {
    const t = await request('/agents/test', { method: 'POST', body: { id: a.id } });
    out.lastChild.replaceWith(h('div', { class: 'ag-reply' }, h('p', { class: 'muted small', text: `${a.name} said` }), h('p', { text: t.reply || '' })));
  } catch (e) { out.lastChild.replaceWith(h('p', { class: 'warn small', text: `${e.message || explain(e)} You can test it again from Your agents.` })); }
  refresh();
  return true;
}

function keyFlow(c, err, refresh, toApp) {
  const key = input({ type: 'password', placeholder: 'Paste your key', 'aria-label': `${c.name} API key` });
  const name = input({ value: c.name, 'aria-label': 'Name you’ll say' });
  const url = input({ value: c.apiURL || '', placeholder: 'https://…/v1', 'aria-label': 'API address' });
  const model = input({ placeholder: 'The agent’s default', 'aria-label': 'Model' });
  const def = h('input', { type: 'checkbox' });
  const out = h('div');
  const go = h('button', { class: 'btn wide', type: 'button' }, 'Connect');
  go.onclick = async () => {
    if (!key.value.trim()) { err.textContent = 'Paste your key first.'; return; }
    go.disabled = true;
    const ok = await addAndTest({ name: name.value.trim(), base_url: url.value.trim(), api_key: key.value.trim(), model: model.value.trim(), default: def.checked, kind: 'openai' }, err, out, refresh);
    go.disabled = false; if (ok) { go.remove(); key.value = ''; }
  };
  const keyPage = safeHttpUrl(c.keyPage);
  return h('div', { class: 'ag-steps' },
    step(1, `Get your ${c.name} key`, keyPage ? `Opens ${new URL(keyPage).host}. Create a key and copy it.` : 'Create an API key and copy it.',
      keyPage ? h('a', { class: 'btn ghost', href: keyPage, target: '_blank', rel: 'noopener noreferrer' }, icon('ext'), 'Get my key') : null),
    step(2, 'Paste it here', `We connect and send a test message. Your recent chat goes to ${c.name} when you talk to it. The key is encrypted and never shown again.`, key),
    h('details', { class: 'ag-more' }, h('summary', { text: 'More options' }),
      field('Name you’ll say', name), field('API address', url), field('Model (optional)', model),
      h('label', { class: 'ag-check' }, def, h('span', { text: 'Answer everything by default' }))),
    go, out,
    c.appLink ? h('button', { class: 'text-link small', type: 'button', onclick: toApp }, `No API key? Link it inside the ${c.name} app instead`) : null);
}

function serverFlow(c, err, refresh) {
  const own = c.own;
  const name = input({ value: own ? '' : c.name, placeholder: 'Jarvis', 'aria-label': 'Name you’ll say' });
  let webhook = c.id === 'webhook';
  const url = input({ value: c.apiURL || '', placeholder: 'https://…', 'aria-label': 'Address' });
  const key = input({ type: 'password', placeholder: 'Optional', 'aria-label': 'Key' });
  const def = h('input', { type: 'checkbox' });
  const out = h('div');
  const hint = h('p', { class: 'muted small' });
  const setHint = () => { hint.textContent = webhook ? 'We POST what you say; it replies with {"reply": …}. Requests are signed (X-Attention-Signature).' : 'Its public https address, e.g. https://my-hermes.example.com/v1'; };
  setHint();
  const seg = (c.id === 'custom' || c.id === 'webhook') ? h('div', { class: 'ag-seg', role: 'radiogroup' }, [['OpenAI-style API', false], ['Webhook', true]].map(([l, v]) => {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(webhook === v) }, l);
    b.onclick = () => { webhook = v; seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); setHint(); };
    return b;
  })) : null;
  const go = h('button', { class: 'btn wide', type: 'button' }, 'Connect');
  go.onclick = async () => {
    if (!name.value.trim() || !url.value.trim()) { err.textContent = 'Give it a name and an address.'; return; }
    go.disabled = true;
    const ok = await addAndTest({ name: name.value.trim(), base_url: url.value.trim(), api_key: key.value.trim(), default: def.checked, kind: webhook ? 'webhook' : 'openai' }, err, out, refresh);
    go.disabled = false; if (ok) go.remove();
  };
  return h('div', { class: 'ag-steps' },
    own ? field('Name you’ll say', name) : null, seg,
    step(1, webhook ? 'Your webhook address' : 'Your server address', null, hint, url),
    step(2, 'Its key (if it has one)', c.id === 'hermes' ? 'Hermes: the API_SERVER_KEY from its config.' : 'Leave empty if it doesn’t need one.', key),
    h('label', { class: 'ag-check' }, def, h('span', { text: 'Answer everything by default' })),
    go, out,
    safeHttpUrl(c.keyPage) ? h('a', { class: 'text-link small', href: c.keyPage, target: '_blank', rel: 'noopener noreferrer' }, `How to give ${c.name} a public address`) : null);
}

function appFlow(c, err, refresh) {
  const name = input({ value: c.own ? '' : c.name, placeholder: 'My agent', 'aria-label': 'Agent name' });
  const out = h('div');
  const go = h('button', { class: 'btn wide', type: 'button' }, 'Create my private link');
  const open = safeHttpUrl(c.appLink) || safeHttpUrl(c.appUniversal);
  go.onclick = async () => {
    if (!name.value.trim()) { err.textContent = 'Give your agent a name.'; return; }
    go.disabled = true; err.textContent = '';
    try {
      const r = await request('/agents/mcp-pair', { method: 'POST', body: { agent: name.value.trim() } });
      if (!r?.ok || !r.url) throw new Error(r?.message || 'Couldn’t make a link. Try again.');
      const text = INBOX_APPS.includes(c.id)
        ? `Connect to this MCP server so you can message me on my Attention Nano. It signs in with OAuth, no key needed: ${r.url}` : r.url;
      const box = h('textarea', { class: 'ag-input ag-link', readonly: true, rows: INBOX_APPS.includes(c.id) ? '4' : '2', 'aria-label': 'Your private link' });
      box.value = text;
      const copy = h('button', { class: 'btn', type: 'button' }, icon('link'), 'Copy');
      copy.onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { box.select(); } };
      out.replaceChildren(...[box, h('div', { class: 'ag-row-btns' }, copy,
        open ? h('a', { class: 'btn ghost', href: open, target: '_blank', rel: 'noopener noreferrer' }, icon('ext'), `Open ${c.name}`) : null),
        step(2, `Paste it in ${c.own ? 'your agent' : c.name}, then tap Allow`, `${c.own ? 'Your agent' : c.name} shows an Attention page: tap Allow and it’s connected. The link works once, for 15 minutes.`),
        INBOX_APPS.includes(c.id) ? step(3, `Ask ${c.name} to check your messages`, `${c.name} can’t be messaged directly, so it checks your Nano messages itself. Send this in the same chat:`,
          h('p', { class: 'ag-quote', text: 'Please check my Attention Nano messages every minute with the check_messages tool (set it up as a recurring task that keeps running), and answer each message with send_to_nano.' })) : null].filter(Boolean));
      go.remove();
      refresh();
    } catch (e) { err.textContent = e.body?.message || e.message || explain(e); go.disabled = false; }
  };
  return h('div', { class: 'ag-steps' },
    c.own ? field('Agent name', name) : null,
    step(1, 'Create your private link', c.appSteps || 'Paste it where your agent adds tools (a remote MCP server / connector).'),
    go, out,
    h('p', { class: 'muted small', text: 'The link only lets your agent send you messages. It can’t read your chats or act for you. Unlink it any time in Your agents.' }));
}
