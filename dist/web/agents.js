// Agents: the marketplace (GET /agents/catalog, server-driven) and the user's own connected agents (GET /agents).
// Same flows as the iOS Agent tab: paste a key, link inside the agent's own app (one-time MCP link), or your own server.
import { request, explain, API_BASE } from './api.js';
import { h, icon, modal, confirmDialog, toast, timeAgo, safeHttpUrl } from './ui.js';
import { computersPanel } from './computers.js';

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

export function renderAgents(container) {
  const mine = h('section', { class: 'glass panel' }, h('h2', { text: 'Your agents' }));
  const market = h('section', { class: 'glass panel' },
    h('div', { class: 'panel-head' }, h('h2', { text: 'Agent Marketplace' }),
      h('span', { class: 'muted small', text: 'Paying or sending always needs your tap.' })));
  const page = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', { text: 'Agents' }),
      h('p', { class: 'muted', text: 'Bring the agents you already use. Talk to any of them in Chat or on your Nano: say “Grok, …” or “Muse, …”, or just ask and Attention picks the right one.' })),
    h('div', { class: 'ag-stack' }, mine, computersPanel(), market));
  container.replaceChildren(page);

  const mineBody = h('div', { class: 'panel-body' }, loading());
  mine.append(mineBody);
  const marketBody = h('div', { class: 'panel-body' }, loading());
  market.append(marketBody);

  const refresh = async () => {
    try {
      const [cat, my] = await Promise.all([catalog(), request('/agents')]);
      drawMine(mineBody, my, cat, refresh);
      drawMarket(marketBody, cat, my, refresh);
    } catch (e) {
      if (e.status === 401) return;
      const retry = h('button', { class: 'text-link', type: 'button', onclick: () => { mineBody.replaceChildren(loading()); refresh(); } }, 'Retry');
      mineBody.replaceChildren(h('p', { class: 'muted small' }, explain(e), ' ', retry));
      marketBody.replaceChildren();
    }
  };
  refresh();
}

function drawMine(body, my, cat, refresh) {
  const agents = my.agents || [];
  const links = my.mcp_keys || [];
  const byName = n => (cat.agents || []).find(c => c.name.toLowerCase() === String(n || '').toLowerCase());
  const attention = h('div', { class: 'list-row' },
    agentIcon({ name: 'Attention', icon: location.origin + '/assets/logo.png' }),
    h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: 'Attention' }),
      h('span', { class: 'row-sub', text: my.default ? 'Built in. Say “Attention, …” to use it.' : 'Built in · answers by default' })));
  const rows = agents.map(a => {
    const c = byName(a.name) || {};
    const status = a.last_error ? `Last test failed: ${a.last_error}` : a.last_ok ? `Working · checked ${timeAgo(a.last_ok)}` : 'Not tested yet';
    return h('div', { class: 'list-row ag-row' },
      agentIcon({ ...c, name: a.name }),
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title' }, a.name, a.default ? h('span', { class: 'ag-badge', text: 'Default' }) : null),
        h('span', { class: `row-sub ${a.last_error ? 'warn' : ''}`, text: [a.kind === 'webhook' ? 'Webhook' : (a.model || 'API'), status].join(' · ') })),
      h('span', { class: 'ag-actions' },
        h('button', { class: 'pill', type: 'button', onclick: e => testAgent(a, e.currentTarget, refresh) }, 'Test'),
        h('button', { class: 'pill', type: 'button', onclick: () => setDefault(a.default ? null : a.id, refresh) }, a.default ? 'Unset default' : 'Make default'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${a.name}`, title: 'Remove',
          onclick: async () => { if (await confirmDialog(`Remove ${a.name}?`, 'Its key is deleted from Attention. You can connect it again any time.', 'Remove', true)) post('/agents/delete', { id: a.id }, refresh, `${a.name} removed`); } },
          icon('close'))));
  });
  const linkRows = links.map(k => {
    const c = byName(k.agent) || {};
    const seen = k.last_check || k.last_used;
    return h('div', { class: 'list-row ag-row' },
      agentIcon({ ...c, name: k.agent }),
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title', text: k.agent || 'Linked app' }),
        h('span', { class: 'row-sub', text: ['Linked app · can message you', seen ? `active ${timeAgo(seen)}` : 'not used yet'].join(' · ') })),
      h('button', { class: 'pill', type: 'button',
        onclick: async () => { if (await confirmDialog(`Unlink ${k.agent}?`, 'It will no longer be able to message you on Attention.', 'Unlink', true)) post('/agents/mcp-revoke', { prefix: k.prefix }, refresh, `${k.agent} unlinked`); } },
        'Unlink'));
  });
  const empty = !rows.length && !linkRows.length
    ? h('p', { class: 'muted small', text: 'No agents of your own yet. Pick one from the marketplace below. It takes about a minute.' }) : null;
  body.replaceChildren(...[h('div', { class: 'rows' }, attention, rows, linkRows), empty].filter(Boolean));
}

function drawMarket(body, cat, my, refresh) {
  const connected = new Set([...(my.agents || []).map(a => a.name.toLowerCase()), ...(my.mcp_keys || []).map(k => String(k.agent || '').toLowerCase())]);
  const groups = cat.groups?.length ? cat.groups : [...new Set((cat.agents || []).map(a => a.group))];
  body.replaceChildren(...groups.map(g => {
    const items = (cat.agents || []).filter(a => a.group === g);
    if (!items.length) return null;
    return h('div', { class: 'ag-group' },
      h('h3', { class: 'ag-group-title', text: g }),
      h('div', { class: 'ag-grid' }, items.map(a => {
        const on = !a.own && connected.has(a.name.toLowerCase());
        return h('button', { class: 'ag-card', type: 'button', onclick: () => connectDialog(a, refresh) },
          agentIcon(a),
          h('span', { class: 'ag-card-main' },
            h('span', { class: 'row-title' }, a.name, on ? h('span', { class: 'ag-badge ok', text: 'Connected' }) : null),
            h('span', { class: 'row-sub', text: a.sub || '' })),
          icon('chev', 'icon ag-chev'));
      })));
  }).filter(Boolean));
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

async function testAgent(a, btn, refresh) {
  btn.disabled = true; btn.textContent = 'Testing…';
  try {
    const r = await request('/agents/test', { method: 'POST', body: { id: a.id } });
    if (r?.ok) modal({ title: `${a.name} said`, body: h('p', { text: r.reply || '(empty reply)' }), actions: [{ label: 'OK', value: true }] });
    else toast(r?.message || 'The test failed.');
  } catch (e) { toast(e.message || explain(e)); }
  refresh();
}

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
