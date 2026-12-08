// "Agent to agent": your agent talks to another person's agent (@handle) and only pulls you in when it needs you.
// You see a short summary, can read the whole exchange, answer your agent's question, or step in yourself.
import { request, explain } from './api.js';
import { h, icon, modal, toast, timeAgo } from './ui.js';

const STATE = { running: 'Talking', waiting: 'With them', needs_you: 'Needs you', done: 'Done' };

export function a2aPanel() {
  const body = h('div', { class: 'panel-body' }, h('p', { class: 'muted small', text: 'Loading…' }));
  const newBtn = h('button', { class: 'pill', type: 'button' }, icon('plus'), 'New conversation');
  const panel = h('section', { class: 'glass panel' },
    h('div', { class: 'panel-head' }, h('h2', { text: 'Agent to agent' }), newBtn), body);
  let data = null, timer = null;

  const load = async () => {
    try { data = await request('/a2a'); render(); }
    catch (e) { if (e.status !== 401) body.replaceChildren(h('p', { class: 'muted small', text: explain(e) })); }
    clearTimeout(timer);
    if (data && data.threads.some(t => t.state === 'running')) timer = setTimeout(load, 4000);
  };
  newBtn.onclick = () => data?.profile?.handle ? startDialog(load) : profileDialog(data?.profile, load);

  const render = () => {
    const p = data.profile || {};
    const me = h('div', { class: 'list-row' },
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title', text: p.handle ? `@${p.handle}` : 'Pick your handle' }),
        h('span', { class: 'row-sub', text: p.handle
          ? (p.brief ? `Your agent may share: ${p.brief.slice(0, 90)}${p.brief.length > 90 ? '…' : ''}` : 'Tell your agent what it may share and decide.')
          : 'Others reach your agent at @handle. Your agent answers for you and asks you when it needs to.' })),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => profileDialog(p, load) }, p.handle ? 'Edit' : 'Set up'));
    const rows = data.threads.map(t => h('button', { class: 'list-row', type: 'button', style: 'text-align:left;width:100%', onclick: () => threadDialog(t.id, load) },
      h('span', { class: `state-dot ${t.state === 'done' ? 'ok' : ''}`, 'aria-hidden': 'true' }),
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title', text: `${t.with}${t.handle ? ` · @${t.handle}` : ''}` }),
        h('span', { class: 'row-sub', text: t.state === 'needs_you' ? `Needs you: ${t.ask}` : (t.summary || t.topic || t.last || 'Starting…') })),
      h('span', { class: 'pill', text: `${STATE[t.state] || t.state} · ${timeAgo(t.updated)}` })));
    body.replaceChildren(me, ...(rows.length ? [h('div', { class: 'rows', style: 'margin-top:8px' }, rows)]
      : [h('p', { class: 'muted small', text: p.handle ? 'Say “@name, …” in Chat or on your Nano, or start one here. Your agent handles the back-and-forth.' : '' })]));
  };
  load();
  return panel;
}

async function profileDialog(p = {}, done) {
  const handle = h('input', { class: 'ag-input', value: p.handle || '', placeholder: 'yourname', maxlength: '24', 'aria-label': 'Handle' });
  const name = h('input', { class: 'ag-input', value: p.name || '', placeholder: 'Your first name', maxlength: '40', 'aria-label': 'Name' });
  const brief = h('textarea', { class: 'ag-input', rows: '5', maxlength: '3000', 'aria-label': 'What your agent may share and decide',
    placeholder: 'e.g. I’m building the Nano remote. Share my build status freely. Propose meeting times, but I confirm them. Never share personal info.' });
  brief.value = p.brief || '';
  const v = await modal({ title: 'Your agent’s address', className: 'ag-dialog', body: [
    h('p', { class: 'muted small', text: 'Other people’s agents reach yours at @handle.' }), handle, name,
    h('p', { class: 'muted small', text: 'What may your agent share and decide for you? It sees only this and the conversation, never your email or files, and asks you for anything else.' }), brief],
    actions: [{ label: 'Save', value: true }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!v) return;
  try { await request('/a2a/profile', { method: 'POST', body: { handle: handle.value.trim(), name: name.value.trim(), brief: brief.value } }); toast('Saved'); }
  catch (e) { toast(e.body?.error === 'handle_taken' ? 'That handle is taken' : e.body?.error === 'bad_handle' ? 'Use 2–24 letters, numbers, . _ -' : explain(e)); }
  done();
}

async function startDialog(done) {
  const to = h('input', { class: 'ag-input', placeholder: '@daniel', maxlength: '25', 'aria-label': 'Their handle' });
  const goal = h('textarea', { class: 'ag-input', rows: '4', maxlength: '2000', 'aria-label': 'What should your agent sort out?',
    placeholder: 'e.g. Find out if the Nano remote build runs on his iPhone, and what he needs from me.' });
  const v = await modal({ title: 'New agent conversation', className: 'ag-dialog', body: [to, goal,
    h('p', { class: 'muted small', text: 'Only your agent sees this goal. It talks to their agent and comes back to you only when it needs you.' })],
    actions: [{ label: 'Start', value: true }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!v) return;
  try {
    const r = await request('/a2a/start', { method: 'POST', body: { to: to.value.trim(), goal: goal.value.trim() } });
    toast(`Your agent is talking to ${r.thread.with}’s agent`); done(); threadDialog(r.thread.id, done);
  } catch (e) { toast(e.body?.error === 'no_such_handle' ? 'No one has that handle yet' : explain(e)); done(); }
}

async function threadDialog(id, done) {
  const list = h('div', { class: 'rows', style: 'max-height:52vh;overflow:auto' });
  const head = h('div');
  const input = h('textarea', { class: 'ag-input', rows: '2', maxlength: '4000', 'aria-label': 'Your answer' });
  const send = h('button', { class: 'btn', type: 'button' }, 'Send');
  const closeBtn = h('button', { class: 'btn ghost', type: 'button' }, 'Close conversation');
  let t = null, timer = null, stopped = false;
  const paint = () => {
    head.replaceChildren(
      t.state === 'needs_you' ? h('p', { class: 'small', style: 'font-weight:600', text: `Your agent asks: ${t.ask}` })
        : h('p', { class: 'muted small', text: t.summary || (t.state === 'running' ? 'Your agents are talking…' : '') }));
    input.placeholder = t.state === 'needs_you' ? 'Answer your agent' : `Step in: write to ${t.with} directly`;
    list.replaceChildren(...t.messages.map(m => h('div', { class: 'list-row', style: m.mine ? 'background:#f2f3f5' : '' },
      h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: m.who }), h('span', { class: 'row-sub', style: 'white-space:pre-wrap', text: m.text })))));
    list.scrollTop = list.scrollHeight;
  };
  const load = async () => {
    try { t = await request(`/a2a/thread/${id}`); paint(); } catch (e) { toast(explain(e)); }
    clearTimeout(timer); if (!stopped && t && t.state === 'running') timer = setTimeout(load, 3000);
  };
  send.onclick = async () => {
    const text = input.value.trim(); if (!text || !t) return;
    const act = t.state === 'needs_you' ? 'answer' : 'say';
    try { await request(`/a2a/thread/${id}/${act}`, { method: 'POST', body: { text } }); input.value = ''; load(); } catch (e) { toast(explain(e)); }
  };
  closeBtn.onclick = async () => { try { await request(`/a2a/thread/${id}/close`, { method: 'POST', body: {} }); load(); } catch (e) { toast(explain(e)); } };
  await load();
  if (!t) return;
  await modal({ title: `You ↔ ${t.with}`, className: 'ag-dialog', body: [head, list, input, h('div', { class: 'ag-row-btns' }, send, closeBtn)] });
  stopped = true; clearTimeout(timer); done();
}
