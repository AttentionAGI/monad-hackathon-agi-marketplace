// "Your computers": the Macs/PCs your agent can work on (attention-host). Pair -> a one-time key + 3 commands to paste
// in Terminal. Read-only by default; anything else is asked for in Chat / on the Nano first.
import { request, explain } from './api.js';
import { h, icon, modal, confirmDialog, toast, timeAgo } from './ui.js';

const SCRIPT = 'https://attentionai.dev/host/attention_host.py';

export function computersPanel() {
  const body = h('div', { class: 'panel-body' }, h('p', { class: 'muted small', text: 'Loading…' }));
  const panel = h('section', { class: 'glass panel' },
    h('div', { class: 'panel-head' }, h('h2', { text: 'Your computers' }),
      h('button', { class: 'pill', type: 'button', onclick: () => pairDialog(load) }, icon('plus'), 'Connect a computer')),
    body);
  const load = async () => {
    try {
      const d = await request('/hosts');
      const hosts = d.hosts || [];
      body.replaceChildren(...(hosts.length ? [h('div', { class: 'rows' }, hosts.map(x => h('div', { class: 'list-row' },
        h('span', { class: `state-dot ${x.online ? 'ok' : ''}`, 'aria-hidden': 'true' }),
        h('span', { class: 'row-main' }, h('span', { class: 'row-title', text: x.name }),
          h('span', { class: 'row-sub', text: [x.online ? 'Online' : x.last_seen ? `Last seen ${timeAgo(x.last_seen)}` : 'Waiting for its first connection', x.platform].filter(Boolean).join(' · ') })),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${x.name}`, title: 'Remove',
          onclick: async () => { if (await confirmDialog(`Remove ${x.name}?`, 'Its key stops working at once. You can connect it again any time.', 'Remove', true)) { await request('/hosts/delete', { method: 'POST', body: { id: x.id } }); toast(`${x.name} removed`); load(); } } },
          icon('close'))))),
        h('p', { class: 'muted small', text: `Say “${hosts[0].name}, …” in Chat or on your Nano, or give a step to “${hosts[0].name}” in Attention OS. Simple things like “open Keynote” take a second. Reading, and changes it can put back, happen on their own: say “undo” to reverse them. Deleting, sending or anything it can’t undo asks you first.` })]
        : [h('p', { class: 'muted small', text: 'Let your agent work on your Mac or PC from anywhere: “Mac, export the deck as PDF and put it on my Desktop.” It reads, and makes changes it can put back, on its own: say “undo” to reverse them. Deleting, sending or anything it can’t undo asks you first, in Chat or on your Nano.' })]));
    } catch (e) { if (e.status !== 401) body.replaceChildren(h('p', { class: 'muted small', text: explain(e) })); }
  };
  load();
  return panel;
}

async function pairDialog(done) {
  const name = h('input', { class: 'ag-input', value: 'Mac', maxlength: '24', 'aria-label': 'Computer name' });
  const v = await modal({ title: 'Connect a computer', className: 'ag-dialog', body: [
    h('p', { class: 'muted small', text: 'The name is what you’ll say: “Mac, …”. Connecting the same name again replaces the old key.' }), name],
    actions: [{ label: 'Get the setup commands', value: true }, { label: 'Cancel', value: null, kind: 'ghost' }] });
  if (!v) return;
  let r;
  try { r = await request('/hosts/pair', { method: 'POST', body: { name: name.value.trim() || 'Mac' } }); }
  catch (e) { toast(explain(e)); return; }
  const cmd = [`mkdir -p ~/.attention && curl -fsSL ${SCRIPT} -o ~/.attention/attention_host.py`,
    `python3 ~/.attention/attention_host.py pair ${r.key} --name "${r.host.name}"`,
    'python3 ~/.attention/attention_host.py install'].join('\n');
  const box = h('textarea', { class: 'ag-input ag-link', readonly: true, rows: '5', 'aria-label': 'Setup commands' });
  box.value = cmd;
  const copy = h('button', { class: 'btn', type: 'button' }, icon('link'), 'Copy');
  copy.onclick = async () => { try { await navigator.clipboard.writeText(cmd); toast('Copied'); } catch { box.select(); } };
  await modal({ title: `Set up ${r.host.name}`, className: 'ag-dialog', body: [
    h('p', { class: 'small', text: 'On that computer, open Terminal, paste these 3 lines and press Return. It needs Claude Code (the `claude` command) signed in.' }),
    box, h('div', { class: 'ag-row-btns' }, copy),
    h('p', { class: 'muted small', text: 'The key is shown only once. It starts at login and connects out to Attention, so no port is opened. Remove it here any time.' })],
    actions: [{ label: 'Done', value: true }] });
  done();
}
