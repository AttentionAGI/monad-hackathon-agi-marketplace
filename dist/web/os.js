// Attention OS: say an intent -> a live session (plan, generated workspace, steps run by agents) that learns.
// Left: sessions by status. Center: the selected session. Right: Memory and Skills (what the system has learned,
// all under the user's control: nothing is kept or changed until they say so).
import { request, explain } from './api.js';
import { h, icon, toast, timeAgo, safeHttpUrl, modal } from './ui.js';

const STATE = {
  planning: ['Planning', 'run'], working: ['Working', 'run'], needs_you: ['Needs you', 'ask'],
  done: ['Done', 'ok'], failed: ['Failed', 'bad'], canceled: ['Canceled', 'off'],
};
const STEP = {
  pending: ['Up next', 'off'], running: ['Working', 'run'], waiting: ['Waiting for your approval', 'ask'],
  yours: ['Your call', 'ask'], done: ['Done', 'ok'], failed: ['Failed', 'bad'], skipped: ['Skipped', 'off'],
};
const EXAMPLES = ['Plan my fundraising this month', 'Follow up with everyone I met this week', 'Prepare for tomorrow’s meetings', 'Research competitors in AI hardware'];

let data = { sessions: [], skills: [], memory: [], suggested: [] };
let selected = null;
let timer = null;
let root = null;

export function renderOS(container, sid) {
  root = h('div', { class: 'os' });
  container.replaceChildren(root);
  if (sid) selected = sid;
  load();
}

async function load() {
  clearTimeout(timer);
  try { data = await request('/os'); }
  catch (e) { if (e.status !== 401) root.replaceChildren(h('p', { class: 'muted os-pad' }, explain(e))); return; }
  if (!document.body.contains(root)) return;
  draw();
  if (data.sessions.some(s => ['planning', 'working'].includes(s.state))) timer = setTimeout(load, 3000);
}

async function post(path, body, ok) {
  try {
    const r = await request(path, { method: 'POST', body: body || {} });
    if (r && r.ok === false) throw new Error(r.error || 'Something went wrong');
    if (ok) toast(ok);
    await load();
    return r;
  } catch (e) { toast(e.body?.error === 'rate_limited' ? 'That’s the limit for today.' : (e.message || explain(e))); return null; }
}

function badge(map, key) {
  const [label, tone] = map[key] || [key, 'off'];
  return h('span', { class: `os-badge ${tone}` }, tone === 'run' ? h('span', { class: 'os-spin', 'aria-hidden': 'true' }) : null, label);
}

function draw() {
  const sess = data.sessions;
  if (!selected || !sess.find(s => s.id === selected)) selected = sess[0]?.id || null;
  const cur = sess.find(s => s.id === selected);
  root.replaceChildren(intentBar(), h('div', { class: 'os-grid' }, sessionsCol(sess), centerCol(cur), sideCol()));
}

// ---------- intent ----------
function intentBar() {
  const input = h('input', { class: 'os-intent-input', placeholder: 'What do you want done?', 'aria-label': 'Intent', maxlength: '500' });
  const go = async e => {
    e?.preventDefault();
    const text = input.value.trim();
    if (!text) return input.focus();
    input.value = '';
    const r = await post('/os/intent', { text });
    if (r?.session) { selected = r.session.id; draw(); load(); }
  };
  const form = h('form', { class: 'os-intent glass', onsubmit: go },
    icon('spark', 'icon os-intent-icon'), input, h('button', { class: 'btn', type: 'submit' }, 'Go'));
  const ex = data.sessions.length ? null : h('div', { class: 'chips os-examples' },
    EXAMPLES.map(t => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = t; go(); } }, t)));
  return h('div', { class: 'os-top' }, form, ex);
}

// ---------- sessions ----------
function sessionsCol(sess) {
  const order = ['needs_you', 'planning', 'working', 'failed', 'done', 'canceled'];
  const sorted = [...sess].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || (b.updated || 0) - (a.updated || 0));
  return h('aside', { class: 'os-col os-sessions', 'aria-label': 'Sessions' },
    h('p', { class: 'os-label' }, `Sessions · ${sess.filter(s => ['planning', 'working'].includes(s.state)).length} live`),
    sorted.length ? sorted.map(s => h('button', {
      class: `os-sess ${s.id === selected ? 'on' : ''}`, type: 'button', onclick: () => { selected = s.id; draw(); },
    }, h('span', { class: 'os-sess-title', text: s.title || s.intent }),
      h('span', { class: 'os-sess-sub' }, badge(STATE, s.state), h('span', { class: 'muted small', text: timeAgo(s.updated) }))))
      : h('p', { class: 'muted small', text: 'Nothing yet. Say what you want done.' }));
}

// ---------- the selected session ----------
function centerCol(s) {
  if (!s) return h('main', { class: 'os-col os-center glass' },
    h('div', { class: 'os-empty' }, h('p', { class: 'big-line', text: 'One sentence. A workspace that gets it done.' }),
      h('p', { class: 'muted', text: 'Attention plans the steps, shows you what matters, and runs the work with your agents. Anything that sends, pays or books waits for your tap. It learns from how you change things.' })));
  const actions = [];
  if (['planning', 'working', 'needs_you'].includes(s.state)) actions.push(h('button', { class: 'pill', type: 'button', onclick: () => post(`/os/session/${s.id}/cancel`, {}, 'Canceled') }, 'Cancel'));
  if (['failed', 'canceled'].includes(s.state)) actions.push(h('button', { class: 'pill', type: 'button', onclick: () => post(`/os/session/${s.id}/retry`) }, 'Retry'));
  if (s.steps?.length) actions.push(h('button', { class: 'pill', type: 'button', onclick: () => editPlan(s) }, icon('edit'), 'Edit plan'));
  actions.push(h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Delete session', title: 'Delete', onclick: () => post(`/os/session/${s.id}/delete`).then(() => { selected = null; }) }, icon('close')));
  return h('main', { class: 'os-col os-center glass' },
    h('header', { class: 'os-head' },
      h('div', {}, h('h1', { text: s.title || s.intent }), h('p', { class: 'muted small' }, `“${s.intent}”`)),
      h('div', { class: 'os-head-actions' }, badge(STATE, s.state), actions)),
    s.summary ? h('p', { class: 'os-summary', text: s.summary }) : null,
    s.error ? h('p', { class: 'warn small', text: s.error }) : null,
    s.state === 'planning' ? h('div', { class: 'skeleton' }, h('span'), h('span'), h('span')) : null,
    s.workspace ? workspace(s.workspace) : null,
    s.steps?.length ? stepsView(s) : null,
    s.steps?.length && ['done', 'failed', 'needs_you'].includes(s.state) ? learnBar(s) : null);
}

function workspace(ws) {
  return h('section', { class: 'os-ws' }, (ws.blocks || []).map(blockView),
    ws.sources ? h('p', { class: 'muted small os-src', text: `Sources: ${ws.sources}` }) : null);
}

function blockView(b) {
  if (b.type === 'stat') return h('div', { class: 'os-blk os-stat' }, h('b', { text: b.value }), h('span', { text: b.label }), b.delta ? h('small', { text: b.delta }) : null);
  if (b.type === 'text') return h('div', { class: 'os-blk os-text' }, h('p', { text: b.text }));
  if (b.type === 'chips') return h('div', { class: 'os-blk chips' }, b.items.map(c => h('span', { class: 'chip', text: c })));
  if (b.type === 'list') return h('div', { class: 'os-blk os-list' }, b.items.map(i => {
    const url = safeHttpUrl(i.url);
    const inner = [h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: i.title }), i.subtitle ? h('span', { class: 'row-sub', text: i.subtitle }) : null),
      i.trailing ? h('span', { class: 'muted small', text: i.trailing }) : null];
    return url ? h('a', { class: 'os-li', href: url, target: '_blank', rel: 'noopener noreferrer' }, inner) : h('div', { class: 'os-li' }, inner);
  }));
  if (b.type === 'table') return h('div', { class: 'os-blk os-table' }, h('table', {},
    h('thead', {}, h('tr', {}, b.columns.map(c => h('th', { text: c })))),
    h('tbody', {}, b.rows.map(r => h('tr', {}, r.map(c => h('td', { text: c })))))));
  if (b.type === 'bars') {
    const max = Math.max(...b.items.map(i => i.value), 1);
    return h('div', { class: 'os-blk os-bars' }, b.items.map(i => {
      const bar = h('span', { class: 'os-bar-fill' }); bar.style.width = `${(i.value / max) * 100}%`;
      return h('div', { class: 'os-bar' }, h('span', { class: 'os-bar-l', text: i.label }), h('span', { class: 'os-bar-t' }, bar), h('span', { class: 'muted small', text: i.display || String(i.value) }));
    }));
  }
  if (b.type === 'actions') return h('div', { class: 'os-blk chips' }, b.items.map(a => h('a', { class: 'pill', href: '#/chat', onclick: () => { try { sessionStorage.setItem('attention.draft', a.prompt); } catch { /* ignore */ } } }, a.label)));
  return null;
}

function stepsView(s) {
  return h('section', { class: 'os-steps' }, h('p', { class: 'os-label' }, 'Plan'),
    h('ol', {}, s.steps.map((st, i) => {
      const who = st.who === 'you' ? 'You' : st.who === 'attention' ? 'Attention' : st.who;
      const btns = [];
      if (st.status === 'yours') {
        btns.push(h('button', { class: 'btn os-sm', type: 'button', onclick: () => post(`/os/session/${s.id}/step`, { index: i }, 'Marked done') }, icon('check'), 'Done'));
        btns.push(h('button', { class: 'pill', type: 'button', onclick: () => post(`/os/session/${s.id}/step`, { index: i, skip: true }) }, 'Skip'));
      }
      if (st.status === 'waiting') btns.push(h('a', { class: 'btn os-sm', href: '#/chat' }, 'Review in Chat'));
      return h('li', { class: `os-step ${st.status}` },
        h('div', { class: 'os-step-top' }, h('span', { class: 'os-who', text: who }), badge(STEP, st.status)),
        h('p', { class: 'os-do', text: st.do }),
        st.result ? h('details', { class: 'os-result', open: st.status !== 'done' || i === s.steps.length - 1 }, h('summary', { text: 'Result' }), h('p', { text: st.result })) : null,
        btns.length ? h('div', { class: 'os-step-btns' }, btns) : null);
    })));
}

function learnBar(s) {
  const note = h('input', { class: 'ag-input os-note', placeholder: 'What should be different next time? (optional)', value: s.note || '', maxlength: '600' });
  const rate = v => post(`/os/session/${s.id}/feedback`, { rating: v, note: note.value.trim() }, v > 0 ? 'Thanks: noted.' : 'Noted. A better version of this skill will be proposed.');
  const skill = data.skills.find(k => k.id === s.skill_id);
  return h('section', { class: 'os-learn' },
    h('p', { class: 'os-label' }, 'Teach it'),
    h('div', { class: 'os-learn-row' },
      h('button', { class: `pill ${s.rating > 0 ? 'on' : ''}`, type: 'button', 'aria-label': 'Good', onclick: () => rate(1) }, '👍'),
      h('button', { class: `pill ${s.rating < 0 ? 'on' : ''}`, type: 'button', 'aria-label': 'Not good', onclick: () => rate(-1) }, '👎'),
      note),
    h('div', { class: 'os-learn-row' },
      h('button', { class: 'btn os-sm', type: 'button', onclick: () => saveSkill(s) }, skill ? `Update skill “${skill.name}” (v${skill.version} → v${skill.version + 1})` : 'Save as a skill'),
      h('span', { class: 'muted small', text: skill ? 'Next time, this kind of intent runs your version of the steps.' : 'Save these steps so the next similar intent runs them your way.' })));
}

async function saveSkill(s) {
  const name = h('input', { class: 'ag-input', value: s.skill_name || s.title || '', maxlength: '60', 'aria-label': 'Skill name' });
  const v = await modal({ title: 'Save as a skill', body: [h('p', { class: 'muted small', text: 'The steps you kept (skipped ones are left out) become a reusable skill.' }), name],
    actions: [{ label: 'Save', value: true }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (v) post(`/os/session/${s.id}/save_skill`, { name: name.value.trim() }, 'Skill saved');
}

async function editPlan(s) {
  const pending = s.steps.filter(st => ['pending', 'yours'].includes(st.status));
  const fixed = s.steps.length - pending.length;
  const area = h('textarea', { class: 'ag-input os-plan-edit', rows: String(Math.max(4, pending.length + 2)), 'aria-label': 'Steps' });
  area.value = pending.map(st => (st.who === 'attention' ? '' : `${st.who}: `) + st.do).join('\n');
  const v = await modal({ title: 'Edit the plan', className: 'ag-dialog', body: [
    h('p', { class: 'muted small', text: `${fixed ? `The first ${fixed} step(s) already ran and stay. ` : ''}One step per line. Start a line with “you:” for a step only you can do, or with an agent’s name (“Grok:”) to give it to that agent.` }), area],
    actions: [{ label: 'Save plan', value: true }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!v) return;
  const steps = area.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^([\w .'-]{1,32}):\s+(.+)$/);
    return m ? { who: m[1].trim().toLowerCase(), do: m[2] } : { who: 'attention', do: l };
  });
  if (steps.length) post(`/os/session/${s.id}/edit`, { steps }, 'Plan updated');
}

// ---------- memory + skills ----------
function sideCol() {
  const add = h('input', { class: 'ag-input', placeholder: 'Add something to remember', maxlength: '200', 'aria-label': 'New memory' });
  const addForm = h('form', { class: 'os-add', onsubmit: e => { e.preventDefault(); const t = add.value.trim(); if (t) { add.value = ''; post('/os/memory/add', { text: t }, 'Remembered'); } } },
    add, h('button', { class: 'icon-btn', type: 'submit', 'aria-label': 'Add' }, icon('plus')));
  return h('aside', { class: 'os-col os-side' },
    h('section', { class: 'glass os-panel' },
      h('p', { class: 'os-label' }, 'Memory'),
      data.suggested.length ? h('div', { class: 'os-suggest' }, h('p', { class: 'muted small', text: 'Learned from your sessions. Keep?' }),
        data.suggested.map(m => h('div', { class: 'os-mem sug' }, h('span', { text: m.text }),
          h('button', { class: 'pill os-xs', type: 'button', onclick: () => post('/os/memory/keep', { id: m.id }, 'Kept') }, 'Keep'),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Dismiss', onclick: () => post('/os/memory/dismiss', { id: m.id }) }, icon('close'))))) : null,
      data.memory.length ? data.memory.map(m => h('div', { class: 'os-mem' }, h('span', { text: m.text }),
        m.source === 'learned' ? h('span', { class: 'ag-badge', text: 'learned' }) : null,
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Forget', title: 'Forget', onclick: () => post('/os/memory/delete', { id: m.id }) }, icon('close'))))
        : h('p', { class: 'muted small', text: 'Goals, preferences and context every plan should follow.' }),
      addForm),
    h('section', { class: 'glass os-panel' },
      h('p', { class: 'os-label' }, 'Skills'),
      data.skills.length ? data.skills.map(skillView) : h('p', { class: 'muted small', text: 'Workflows you saved. They get better as you use and correct them.' })));
}

function skillView(k) {
  const p = k.proposal;
  return h('details', { class: 'os-skill' },
    h('summary', {}, h('span', { class: 'row-title', text: k.name }),
      h('span', { class: 'muted small', text: `v${k.version} · used ${k.uses || 0}×${k.improved ? ` · improved ${k.improved}×` : ''}` }),
      p ? h('span', { class: 'ag-badge ok', text: 'Better version ready' }) : null),
    h('ol', { class: 'os-skill-steps' }, k.steps.map(st => h('li', {}, st.who !== 'attention' ? h('b', { text: `${st.who}: ` }) : null, st.do))),
    p ? h('div', { class: 'os-proposal' },
      h('p', { class: 'small' }, h('b', { text: `Proposed v${k.version + 1}: ` }), p.why),
      h('ol', { class: 'os-skill-steps' }, p.steps.map(st => h('li', {}, st.who !== 'attention' ? h('b', { text: `${st.who}: ` }) : null, st.do))),
      h('div', { class: 'os-step-btns' },
        h('button', { class: 'btn os-sm', type: 'button', onclick: () => post(`/os/skill/${k.id}/accept`, {}, `Updated to v${k.version + 1}`) }, 'Accept'),
        h('button', { class: 'pill', type: 'button', onclick: () => post(`/os/skill/${k.id}/reject`) }, 'Keep mine')))
      : h('div', { class: 'os-step-btns' },
        h('button', { class: 'pill os-xs', type: 'button', onclick: () => post(`/os/skill/${k.id}/improve`, {}, k.uses ? 'Reviewed recent runs' : 'Reviewed') }, icon('spark'), 'Review & improve'),
        k.history?.length ? h('button', { class: 'pill os-xs', type: 'button', onclick: () => post(`/os/skill/${k.id}/rollback`, { version: k.history[k.history.length - 1].version }, 'Rolled back') }, `Back to v${k.history[k.history.length - 1].version}`) : null,
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Delete skill', onclick: () => post(`/os/skill/${k.id}/delete`, {}, 'Skill deleted') }, icon('close'))),
    k.last_review && !p ? h('p', { class: 'muted small', text: `Last review ${timeAgo(k.last_review.at)}: ${k.last_review.changed ? 'changes proposed' : 'no changes needed'}.` }) : null);
}
