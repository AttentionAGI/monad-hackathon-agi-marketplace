// Local preview data (?mock=1 on localhost only; main.js never loads this anywhere else). Shapes follow agent.py.
const now = () => Date.now() / 1000;
const UID = 'u_demo';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const openApp = (app_id, name, category, title, subtitle, web_url, prefill = {}) =>
  ({ type: 'open_app', app_id, name, category, title, subtitle, web_url, ios_scheme: '', app_store_id: '', prefill });
const FOOD = [
  openApp('doordash', 'DoorDash', 'food', 'Pad Thai on DoorDash', 'Opens search - you pick the restaurant and order', 'https://www.doordash.com/search/store/pad%20thai/', { q: 'Pad Thai' }),
  openApp('ubereats', 'Uber Eats', 'food', 'Pad Thai on Uber Eats', '', 'https://www.ubereats.com/search?q=pad%20thai&pl={lat},{lng}', { q: 'Pad Thai' }),
  openApp('grubhub', 'Grubhub', 'food', 'Pad Thai on Grubhub', '', 'https://www.grubhub.com/search?queryText=pad%20thai', { q: 'Pad Thai' }),
];
const VENMO = [openApp('venmo', 'Venmo', 'pay', 'Pay $24 to Sam on Venmo', 'Nothing is sent until you confirm in Venmo', 'https://venmo.com/?txn=pay&recipients=sam&amount=24&note=dinner', { amount: '24', to_name: 'Sam', note: 'dinner' })];
const NOTION = { type: 'connect', connector_id: 'notion', name: 'Notion', icon: 'notion', accounts: [], add_account: true, auth: 'oauth', title: 'Connect Notion', subtitle: 'Read your pages and databases' };

// A snapshot of the public GET /agents/catalog (the live one is CORS-limited to attentionai.dev).
const AGENT_CATALOG = {"version":1,"groups":["Popular","Models","Your own"],"agents":[{"id":"grok","name":"Grok","sub":"xAI · paste a key","group":"Popular","letter":"G","color":"#1A1A1A","way":"key","appSteps":"","appStoreId":"6670324846","about":"xAI. Real-time news and what people are saying on X, trends, live events, candid takes.","apiURL":"https://api.x.ai/v1","keyPage":"https://console.x.ai/","appLink":"","appUniversal":"https://grok.com/","own":false,"aliases":[],"icon":"/agent-icons/grok.png"},{"id":"muse","name":"Muse","sub":"Meta · link it in the Muse app","group":"Popular","letter":"M","color":"#1C70F2","way":"app","appSteps":"Paste the message in a Muse chat and send it. Muse connects itself.","appStoreId":"6760173601","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/muse.png"},{"id":"grokbot","name":"Grok Bot","sub":"SpaceXAI · link it in the Grok Bot app","group":"Popular","letter":"G","color":"#0D0D0D","way":"app","appSteps":"Paste the message in a Grok Bot chat and confirm. It adds Attention itself.","appStoreId":"6794501026","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":false,"aliases":["grokbot"],"icon":"/agent-icons/grokbot.png"},{"id":"duet","name":"Claude Duet","sub":"Waitlist · finish on a computer","group":"Popular","letter":"D","color":"#D97857","way":"app","appSteps":"Claude Duet is a waitlist preview with no API key. Copy the link, then on a computer open claude.ai → Settings → Connectors → Add custom connector, paste it and tap Allow. Duet uses your Claude connectors. It can't be finished in the iPhone app.","appStoreId":"6803276000","about":"","apiURL":"","keyPage":"","appLink":"https://claude.ai/settings/connectors","appUniversal":"","own":false,"aliases":["duet"],"icon":"/agent-icons/duet.png"},{"id":"dots","name":"Dots","sub":"Needs ChatGPT Pro · finish on a computer","group":"Popular","letter":"•","color":"#0FA380","way":"app","appSteps":"Dots has no API key. Copy the link, then on a computer open chatgpt.com → Settings → Connectors → Add custom connector (needs ChatGPT Pro or Business Premium, developer mode on), paste it and tap Allow. It can't be finished in the iPhone app.","appStoreId":"6448311069","about":"","apiURL":"","keyPage":"","appLink":"https://chatgpt.com/#settings/Connectors","appUniversal":"","own":false,"aliases":["dot","dots"],"icon":"/agent-icons/dots.png"},{"id":"chatgpt","name":"ChatGPT","sub":"OpenAI · paste a key","group":"Popular","letter":"C","color":"#0FA380","way":"key","appSteps":"In ChatGPT: Settings → Connectors → Add, then paste the link.","appStoreId":"6448311069","about":"","apiURL":"https://api.openai.com/v1","keyPage":"https://platform.openai.com/api-keys","appLink":"https://chatgpt.com/#settings/Connectors","appUniversal":"https://chatgpt.com/","own":false,"aliases":[],"icon":"/agent-icons/chatgpt.png"},{"id":"claude","name":"Claude","sub":"Anthropic · paste a key","group":"Popular","letter":"C","color":"#D97857","way":"key","appSteps":"In Claude: Settings → Connectors → Add custom connector, then paste the link.","appStoreId":"6473753684","about":"","apiURL":"https://api.anthropic.com/v1","keyPage":"https://console.anthropic.com/settings/keys","appLink":"https://claude.ai/settings/connectors","appUniversal":"https://claude.ai/","own":false,"aliases":[],"icon":"/agent-icons/claude.png"},{"id":"gemini","name":"Gemini","sub":"Google · paste a key","group":"Popular","letter":"G","color":"#4285F5","way":"key","appSteps":"","appStoreId":"6477489729","about":"","apiURL":"https://generativelanguage.googleapis.com/v1beta/openai","keyPage":"https://aistudio.google.com/apikey","appLink":"","appUniversal":"https://gemini.google.com/app","own":false,"aliases":[],"icon":"/agent-icons/gemini.png"},{"id":"hermes","name":"Hermes","sub":"Nous Hermes Agent · your server","group":"Popular","letter":"H","color":"#6B40D6","way":"server","appSteps":"","appStoreId":"","about":"","apiURL":"","keyPage":"https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/hermes.png"},{"id":"openclaw","name":"OpenClaw","sub":"Self-hosted assistant · your server","group":"Popular","letter":"O","color":"#D93333","way":"server","appSteps":"","appStoreId":"","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/openclaw.png"},{"id":"poe","name":"Poe","sub":"Any Poe bot · paste a key","group":"Popular","letter":"P","color":"#5C4DBF","way":"key","appSteps":"","appStoreId":"1640745955","about":"","apiURL":"https://api.poe.com/v1","keyPage":"https://poe.com/api_key","appLink":"","appUniversal":"https://poe.com/api_key","own":false,"aliases":[],"icon":"/agent-icons/poe.png"},{"id":"deepseek","name":"DeepSeek","sub":"Paste a key","group":"Models","letter":"D","color":"#4D6BFC","way":"key","appSteps":"","appStoreId":"6737597349","about":"","apiURL":"https://api.deepseek.com/v1","keyPage":"https://platform.deepseek.com/api_keys","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/deepseek.png"},{"id":"kimi","name":"Kimi","sub":"Moonshot AI · paste a key","group":"Models","letter":"K","color":"#141414","way":"key","appSteps":"","appStoreId":"6474233312","about":"","apiURL":"https://api.moonshot.ai/v1","keyPage":"https://platform.moonshot.ai/console/api-keys","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/kimi.png"},{"id":"qwen","name":"Qwen","sub":"Alibaba Cloud · paste a key","group":"Models","letter":"Q","color":"#6654F2","way":"key","appSteps":"","appStoreId":"","about":"","apiURL":"https://dashscope-intl.aliyuncs.com/compatible-mode/v1","keyPage":"https://modelstudio.console.alibabacloud.com/?apiKey=1","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/qwen.png"},{"id":"mistral","name":"Mistral","sub":"Paste a key","group":"Models","letter":"M","color":"#FA731A","way":"key","appSteps":"","appStoreId":"6740410176","about":"","apiURL":"https://api.mistral.ai/v1","keyPage":"https://console.mistral.ai/api-keys","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/mistral.png"},{"id":"openrouter","name":"OpenRouter","sub":"Hundreds of models, one key","group":"Models","letter":"O","color":"#666680","way":"key","appSteps":"","appStoreId":"","about":"","apiURL":"https://openrouter.ai/api/v1","keyPage":"https://openrouter.ai/keys","appLink":"","appUniversal":"","own":false,"aliases":[],"icon":"/agent-icons/openrouter.png"},{"id":"custom","name":"Your own agent","sub":"Any OpenAI-style API","group":"Your own","letter":"+","color":"#FFFFFF2E","way":"server","appSteps":"","appStoreId":"","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":true,"aliases":[],"icon":""},{"id":"webhook","name":"Your own server","sub":"Webhook: we send what you say, it replies","group":"Your own","letter":"W","color":"#FFFFFF2E","way":"server","appSteps":"","appStoreId":"","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":true,"aliases":[],"icon":""},{"id":"mcp","name":"Any MCP app","sub":"One link for any agent that supports MCP","group":"Your own","letter":"⌘","color":"#FFFFFF2E","way":"app","appSteps":"Add the link as a remote MCP server (connector) in your agent.","appStoreId":"","about":"","apiURL":"","keyPage":"","appLink":"","appUniversal":"","own":true,"aliases":[],"icon":""}]};


// Attention OS sample state (local preview only)
const OS_STATE = {
  sessions: [
    { id: 's1', intent: 'Plan my fundraising this month', title: 'Seed round push', state: 'needs_you', updated: now() - 120,
      summary: 'Update warm investors, line up 8 first meetings, and tighten the deck before Dec 20.', skill_id: 'k1', skill_name: 'Fundraising push',
      workspace: { title: 'Seed round push', sources: 'Gmail · Calendar · Notion',
        blocks: [{ type: 'stat', value: '14', label: 'warm investors', delta: '+3 this week' }, { type: 'stat', value: '5', label: 'meetings booked', delta: 'goal 8' },
          { type: 'stat', value: '212', label: 'waitlist sign-ups', delta: 'traction slide' },
          { type: 'list', items: [{ title: 'Priya Shah · Lattice Ventures', subtitle: 'Asked for the deck on Dec 3', trailing: 'reply due' }, { title: 'Tom Lee · Hardware Club', subtitle: 'Intro from a friend, not answered', trailing: '2d' }, { title: 'Ana Ruiz · Seedcamp', subtitle: 'Call Thu 10:30', trailing: 'Thu' }] },
          { type: 'actions', items: [{ label: 'Draft Priya follow-up', prompt: 'Draft a follow-up to Priya with the deck' }] }] },
      steps: [
        { do: 'List every investor thread in Gmail from the last 30 days and who is waiting on me', who: 'attention', status: 'done', result: '14 threads. 3 are waiting on you: Priya (deck), Tom (intro reply), Ana (confirm Thu).' },
        { do: 'Ask Grok what AI-hardware seed rounds closed this month and at what size', who: 'Grok', status: 'done', result: '6 rounds, $1.5M–$4M, median $2.5M. Two were wearables.' },
        { do: 'Draft replies to the 3 investors waiting on me, in my style', who: 'attention', status: 'waiting', result: '3 drafts ready. Sending needs your tap.' },
        { do: 'Decide the round size: $1.5M or $2.5M', who: 'you', status: 'pending' }] },
    { id: 's2', intent: 'Follow up with everyone I met this week', title: 'Weekly follow-ups', state: 'done', updated: now() - 7200, rating: 1, skill_id: 'k2',
      summary: '6 people, 6 follow-ups sent after your approval.', workspace: { blocks: [{ type: 'stat', value: '6', label: 'follow-ups sent' }] },
      steps: [{ do: 'Find everyone I met this week from Calendar and recordings', who: 'attention', status: 'done', result: '6 people.' }, { do: 'Draft a 3-line follow-up for each', who: 'attention', status: 'done', result: 'Sent 6 after approval.' }] },
    { id: 's3', intent: 'Research competitors in AI hardware', title: 'Competitor brief', state: 'working', updated: now() - 30,
      steps: [{ do: 'Collect 10 AI hardware startups and their latest funding', who: 'attention', status: 'running' }, { do: 'Compare their form factors and pricing', who: 'attention', status: 'pending' }] },
  ],
  skills: [
    { id: 'k1', name: 'Fundraising push', version: 2, uses: 3, improved: 1, steps: [{ do: 'List investor threads waiting on me', who: 'attention' }, { do: 'Draft replies in my style', who: 'attention' }, { do: 'Decide the round size', who: 'you' }],
      proposal: { why: 'In 2 of 3 runs you rewrote the drafts to add the traction number. The new step pulls traction first.', steps: [{ do: 'Pull this month’s traction: waitlist and revenue', who: 'attention' }, { do: 'List investor threads waiting on me', who: 'attention' }, { do: 'Draft replies in my style, with the traction line', who: 'attention' }, { do: 'Decide the round size', who: 'you' }] },
      history: [{ version: 1 }] },
    { id: 'k2', name: 'Weekly follow-ups', version: 1, uses: 4, steps: [{ do: 'Find everyone I met this week', who: 'attention' }, { do: 'Draft a 3-line follow-up for each', who: 'attention' }], last_review: { at: now() - 86400, changed: false } },
  ],
  memory: [{ id: 'm1', text: 'Raising a seed round this quarter', source: 'you' }, { id: 'm2', text: 'Prefers calls before 11 am', source: 'you' }, { id: 'm3', text: 'Likes emails short: 5 lines max', source: 'learned' }],
  suggested: [{ id: 'm4', text: 'Signs investor emails with first name only', source: 'learned' }],
};

let task = null;
const STEPS = ['Reading your request', 'Checking your calendar', 'Drafting a reply', 'Almost done'];
let stepAt = 0;
const RUNNING = new Map();               // non-blocking sends: task id -> {due, result}

function taskObj(state, text, data) {
  task = { id: `task-${Math.random().toString(36).slice(2, 8)}`, contextId: 'ctx-demo' };
  return { id: task.id, contextId: task.contextId, kind: 'task', status: { state, message: { role: 'agent', kind: 'message', parts: [{ kind: 'text', text }, { kind: 'data', data }] } }, metadata: {} };
}

function reply(text, m) {
  const t = text.toLowerCase();
  if (m.taskId && t === 'yes') return taskObj('completed', 'Sent. Sam has your note.', { big: 'Sent', small: 'Sent your email to Sam', domain: 'apps' });
  if (m.taskId && t === 'no') return taskObj('canceled', 'Canceled.', { big: 'Canceled', small: '' });
  if (/towel|毛巾/.test(t)) return taskObj('completed', '', { big: 'Answer', domain: 'shop',
    reply: 'Three good full-cotton picks on Amazon:\n\n| Item | Price | Rating |\n|---|---|---|\n| [Knit pillow towels](https://www.amazon.com/s?k=knit%20pillow%20towel) | $17.99 | 5.0★ (2) |\n| [KAF Porto hand towel](https://www.amazon.com/s?k=kaf%20porto) | $16 | 4.8★ (8) |\n\nWhich ones should I add?',
    choices: { question: 'Which ones?', options: ['Knit pillow towels', 'KAF Porto hand towel'], multi: true } });
  if (/pad thai|order|dinner|food/.test(t)) return taskObj('completed', '', { big: 'Open', small: '', domain: 'food', reply: 'Pad Thai on DoorDash — tap to open, you place the order. Or try Uber Eats / Grubhub.', actions: FOOD });
  if (/venmo|pay /.test(t)) return taskObj('completed', '', { big: 'Open', domain: 'pay', reply: 'Venmo is ready to pay Sam $24 — tap to open; nothing is sent until you confirm it in Venmo.', actions: VENMO });
  if (/notion/.test(t)) return taskObj('completed', '', { big: 'Connect', domain: 'app_action', reply: "Notion isn't connected yet. Connect it below, then ask me again.", actions: [NOTION] });
  if (/email|tell|send/.test(t)) return taskObj('input-required', 'Send email — Reply to Sam Lee: "Running about 10 minutes late, see you soon."\n\n- **From:** alex@work.co\n- **To:** sam@acme.co', { big: 'Send email', small: 'Reply to Sam Lee', irreversible: true, domain: 'apps' });
  if (/table|book/.test(t)) return taskObj('input-required', 'Which time works — 7:00 or 8:30 pm?', { big: 'Ask', small: 'Which time works?', ask: true, domain: 'restaurant' });
  return taskObj('completed', '', {
    big: 'Answer', domain: 'chat',
    reply: "Here's tomorrow:\n\n- **9:30** Design review with Priya (45 min)\n- **12:00** Lunch with Sam at Tartine\n- **3:00** Investor call — notes in [your doc](https://example.com/notes)\n\nYou have a free block from 1:00 to 3:00. Want me to hold it for focus time?",
  });
}

const CONNECTORS = [
  { id: 'gmail', name: 'Gmail', category: 'email', auth: 'oauth', connected: true, accounts: [{ account_id: 'g1', label: 'alex@gmail.com' }, { account_id: 'g2', label: 'alex@work.co' }], needs_reauth: false, note: '' },
  { id: 'google-calendar', name: 'Google Calendar', category: 'calendar', auth: 'oauth', connected: true, accounts: [{ account_id: 'c1', label: 'alex@work.co' }], needs_reauth: false, note: '' },
  { id: 'notion', name: 'Notion', category: 'docs', auth: 'oauth', connected: false, accounts: [], note: 'Pages and databases' },
  { id: 'linear', name: 'Linear', category: 'work', auth: 'oauth', connected: false, accounts: [], note: 'Issues and projects' },
  { id: 'google-drive', name: 'Google Drive', category: 'files', auth: 'oauth', connected: false, accounts: [], note: 'Files you pick' },
  { id: 'slack', name: 'Slack', category: 'chat', auth: 'oauth_app', connected: false, accounts: [], note: '' },
];

// Home widgets (home.js): Make a card, Stress, Saved for you, Daily check-ins, agent meetings.
const day = n => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
const CARDS = [{ id: 'c1', ask: 'Who am I meeting today, with their background', state: 'ready', updated: now() - 900, quiet: false,
  spec: { title: 'Meetings today', icon: 'calendar', accent: 'green', refresh: 'daily', summary: 'Three meetings, the first at 9:30.', sources: 'Google Calendar · web',
    blocks: [
      { type: 'list', items: [
        { title: 'Design review with Priya', subtitle: 'Head of design at Acme, ex-Figma', trailing: '9:30', icon: 'person.crop.circle' },
        { title: 'Lunch with Sam', subtitle: 'Founder, Northwind. Raised a seed in May', trailing: '12:00', icon: 'fork.knife' },
        { title: 'Investor call', subtitle: 'Partner at Lightpath Ventures', trailing: '15:00', icon: 'phone' }] },
      { type: 'actions', items: [{ label: 'Prep notes for the investor call', prompt: 'Prepare notes for my 3pm investor call' }] }] } }];
const STRESS = { calibrated: true, date: day(0), score: 38, label: 'normal', state: 'focused', confidence: 'high', baseline: 'calm',
  summary: 'Busy but steady. Your voice stayed close to your calm baseline.',
  reasons: ['Your pitch and pace stayed near your calm baseline', 'Three long meetings, but few interruptions', 'You sounded most relaxed in the 1:1 with Sam'],
  sessions: [{ id: 's1', at: now() - 3 * 3600, minutes: 42, stress: 52, label: 'normal', state: 'tense', summary: 'Launch review: deadlines came up a lot' },
    { id: 's2', at: now() - 2 * 3600, minutes: 25, stress: 31, label: 'calm', state: 'focused', summary: '1:1 with Sam' }],
  week: [6, 5, 4, 3, 2, 1, 0].map((n, i) => ({ date: day(n), score: [46, 58, 51, 33, 27, 44, 38][i] })) };
const SAVED = { today: { seconds: 1980, tasks: 4 }, week: { seconds: 14400, tasks: 23 },
  days: [6, 5, 4, 3, 2, 1, 0].map((n, i) => ({ date: day(n), seconds: [1200, 3000, 0, 2400, 1800, 4020, 1980][i], tasks: [2, 5, 0, 4, 3, 5, 4][i] })),
  top: [{ domain: 'message', seconds: 5400, tasks: 9 }, { domain: 'calendar', seconds: 4200, tasks: 6 }, { domain: 'food', seconds: 2400, tasks: 3 }] };
const MEETINGS = [{ id: 'm1', peer_id: 'p1', met_at: now() - 86400 * 2, contact: { me: true, peer: true, shared: true }, follow_up: 'Send Maya the deck by Friday.',
  peer_card: { name: 'Maya Chen', style: 'Climate founder, direct, loves numbers', tags: ['climate', 'seed'] }, my_card: { name: 'Alex Rivera', style: '', tags: [] },
  thread: { summary: 'You both build for founders. Maya wants an intro to your design lead.', worth_it: true,
    messages: [{ from: 'peer', text: "Maya's building a climate data startup and is hiring designers." }, { from: 'me', text: 'Alex can intro his design lead. Coffee next week?' }] } }];

const SESSIONS = [
  { id: 's3', source: 'phone', started: now() - 3600 * 3, status: 'done', duration_s: 1520, speakers: [{ label: 'A', name: 'Me', me: true }, { label: 'B', name: 'Priya', me: false }],
    segments: [
      { speaker: 'Me', me: true, text: "Let's move the launch review to Thursday so the deck has the new numbers." },
      { speaker: 'Priya', me: false, text: 'Works for me. I will send the updated chart tonight.' },
      { speaker: 'Me', me: true, text: 'Great — and remind me to book the room for ten people.' },
    ] },
  { id: 's2', started: now() - 86400 - 7200, status: 'done', duration_s: 640, speakers: [{ label: 'A', name: 'Me', me: true }, { label: 'B', name: 'Sam', me: false }], segments: [] },
  { id: 's1', started: now() - 600, status: 'processing', duration_s: 300, speakers: [], segments: [], source: 'phone' },
];

const TASKS = [
  { id: 't1', state: 'completed', domain: 'apps', gist: 'Reply to Sam about the launch', text: 'Email Sam that the review moved to Thursday', small: 'Sent your email to Sam', created: now() - 1800, device: 'web' },
  { id: 't2', state: 'completed', domain: 'food', gist: 'Pad Thai on DoorDash', text: 'Order pad thai for dinner', small: 'Opened DoorDash', created: now() - 7200, device: 'app' },
  { id: 't3', state: 'input-required', domain: 'web', gist: 'Book a table at Nopa', text: 'Book a table for two at Nopa Friday', small: 'Which time works?', created: now() - 86400, device: 'app' },
  { id: 't4', state: 'failed', domain: 'web', gist: 'Renew passport appointment', text: 'Find a passport appointment', small: 'The site needs you to sign in', created: now() - 86400 * 3, device: 'app' },
];

function seedThread() {
  const key = `attention.threads.${UID}`;
  try { if (localStorage.getItem(key)) return; } catch { return; }
  const id = () => Math.random().toString(36).slice(2, 10);
  const t0 = Date.now();
  const threads = [{
    id: 'demo', title: "What's on my calendar tomorrow?", updated: t0, taskId: 'task-demo', contextId: 'ctx-demo', context: [],
    items: [
      { id: id(), role: 'user', kind: 'text', text: "What's on my calendar tomorrow?" },
      { id: id(), role: 'agent', kind: 'text', text: "Here's tomorrow:\n- **9:30** Design review with Priya (45 min)\n- **12:00** Lunch with Sam at Tartine\n- **3:00** Investor call — notes in [your doc](https://example.com/notes)" },
      { id: id(), role: 'agent', kind: 'text', text: 'You have a free block from 1:00 to 3:00. Want me to hold it for focus time?' },
      { id: id(), role: 'user', kind: 'text', text: 'Order pad thai for dinner' },
      { id: id(), role: 'agent', kind: 'text', text: 'Pad Thai on DoorDash — tap to open, you place the order. Or try Uber Eats / Grubhub.', actions: FOOD },
      { id: id(), role: 'user', kind: 'text', text: "What's on my Notion roadmap?" },
      { id: id(), role: 'agent', kind: 'text', text: "Notion isn't connected yet. Connect it below, then ask me again.", actions: [NOTION] },
      { id: id(), role: 'user', kind: 'text', text: "Email Sam that I'm running 10 minutes late" },
      { id: id(), role: 'agent', kind: 'confirm', domain: 'apps', irreversible: true, text: 'Send email — Reply to Sam Lee: "Running about 10 minutes late, see you soon."\n\n- **From:** alex@work.co\n- **To:** sam@acme.co' },
    ],
  }, {
    id: 'demo2', title: 'Pay Sam back for dinner', updated: t0 - 86400 * 1000, taskId: null, contextId: null, context: [],
    items: [{ id: id(), role: 'user', kind: 'text', text: 'Pay Sam back for dinner, $24 on Venmo' },
      { id: id(), role: 'agent', kind: 'text', text: 'Venmo is ready to pay Sam $24 — tap to open; nothing is sent until you confirm it in Venmo.', actions: VENMO }],
  }, {
    id: 'demo3', title: 'Summarize my unread email', updated: t0 - 86400 * 3000, taskId: null, contextId: null, context: [],
    items: [{ id: id(), role: 'user', kind: 'text', text: 'Summarize my unread email' }, { id: id(), role: 'agent', kind: 'text', text: 'You have 4 unread. Nothing urgent.' }],
  }];
  try { localStorage.setItem(key, JSON.stringify(threads)); } catch { /* ignore */ }
}

export function install({ setTransport, session, signedOut }) {
  const consent = new URLSearchParams(location.search).get('mock') !== 'consent';
  if (signedOut) session.clear();
  else { if (!session.token) session.set('mock-token'); seedThread(); }
  setTransport(async (url, init = {}) => {
    const u = new URL(url);
    const path = u.pathname;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    await sleep(120);
    if (path === '/auth/apple') return json({ token: 'mock-token', user_id: UID, name: 'Alex Rivera' });
    if (path === '/account/me') return json({ user_id: UID, owner: false, name: 'Alex Rivera', email: 'alex@example.com', ai_consent: consent ? { version: '5', at: now() } : null, auth: 'token' });
    if (path === '/account/plan') return json({ plan: 'pro', features: [], usage: { used: 1840, limit: 5000, unit: 'credits', resets_at: now() + 86400 * 23, warning: false } });
    if (path === '/account/consent' || path === '/auth/logout' || path === '/account/delete' || path === '/abort') return json({ ok: true });
    if (path === '/connectors') return json({ connectors: CONNECTORS });
    if (path === '/agents/catalog') return json(AGENT_CATALOG);
    if (path === '/os') return json(OS_STATE);
    if (path === '/a2a') return json({ profile: { handle: 'you', name: 'You', brief: 'Share my roadmap and schedule. Propose meeting times; I confirm them.', auto: true },
      threads: [{ id: 'a1', with: 'Daniel', handle: 'daniel', state: 'done', summary: 'The Nano remote build runs on his iPhone (temp build). He needs Developer access once the org account is ready.', updated: now() - 1800 },
                { id: 'a2', with: 'Priya', handle: 'priya', state: 'needs_you', ask: 'Priya can do Thu 2pm or Fri 10am. Which works?', summary: '', updated: now() - 300 }] });
    if (path.startsWith('/a2a/thread/')) return json({ id: 'a1', with: 'Daniel', handle: 'daniel', state: 'done', ask: '', summary: 'The Nano remote build runs on his iPhone (temp build).',
      messages: [{ who: 'Your agent', mine: true, kind: 'agent', text: 'Does the Nano remote build run on a real iPhone yet?', at: now() - 2000 },
                 { who: "Daniel's agent", mine: false, kind: 'agent', text: 'Yes, a temporary build runs on his iPhone 15. Developer access would let him install from Xcode.', at: now() - 1900 }] });
    if (path === '/hosts') return json({ hosts: [{ id: 'h1', name: 'Mac', online: true, last_seen: now() - 20, platform: 'Darwin 26.5' }] });
    if (path === '/hosts/pair') return json({ ok: true, key: 'hk_demo_key', host: { id: 'h2', name: body.name || 'Mac' } });
    if (path === '/os/intent') { const sid = 's_' + Math.random().toString(36).slice(2, 8); OS_STATE.sessions.unshift({ id: sid, intent: body.text, title: body.text.slice(0, 40), state: 'planning', updated: now(), steps: [], workspace: null }); setTimeout(() => { Object.assign(OS_STATE.sessions[0], { state: 'working', title: 'New session', summary: 'Planning done', steps: [{ do: 'Look up what matters for: ' + body.text, who: 'attention', status: 'running' }] }); }, 1500); return json({ ok: true, session: OS_STATE.sessions[0] }); }
    if (path.startsWith('/os/')) return json({ ok: true });
    if (path === '/agents') return json({ default: null, mcp_url: 'https://api.attentionai.dev/mcp/nano', agents: [
      { id: 'a1', name: 'Grok', kind: 'openai', base_url: 'https://api.x.ai/v1', model: 'grok-4', created: now() - 86400 * 5, last_ok: now() - 3600, last_error: null, has_key: true, default: false },
      { id: 'a2', name: 'Hermes', kind: 'openai', base_url: 'https://hermes.example.com/v1', model: 'hermes-4', created: now() - 86400 * 2, last_ok: null, last_error: null, has_key: true, default: false }],
      mcp_keys: [{ prefix: 'nmk_ab12', agent: 'Muse', scopes: ['nano:send'], created: now() - 86400, last_used: now() - 600 }] });
    if (path === '/agents/test') { await sleep(700); return json({ ok: true, reply: 'Connected and ready. Ask me anything.', seconds: 0.7 }); }
    if (path === '/agents/add') return json({ ok: true, agent: { id: 'a9', name: body.name, kind: body.kind, base_url: body.base_url, model: body.model || '', default: !!body.default, has_key: !!body.api_key, ...(body.kind === 'webhook' ? { signing_secret: 'whsec_demo_9f2c' } : {}) } });
    if (path === '/agents/mcp-pair') return json({ ok: true, code: 'p_demo', url: 'https://api.attentionai.dev/mcp/nano/p/p_demo', expires_in: 900 });
    if (path.startsWith('/agents/')) return json({ ok: true });
    let m = path.match(/^\/connectors\/([\w-]+)\/(connect|disconnect)$/);
    if (m) {
      if (m[2] === 'connect') return json({ ok: true, auth_url: `${location.origin}/oauth/callback/?code=mock-code&state=mock-${m[1]}`, callback_scheme: 'attention' });
      return json({ ok: true, removed: 1, account_id: body.account_id || null });
    }
    if (path === '/oauth/finish') { const cid = String(body.state || '').replace(/^mock-/, ''); const c = CONNECTORS.find(x => x.id === cid); return json({ ok: true, id: cid, name: c?.name || cid, connector: cid, account: { account_id: 'n1', label: 'alex@example.com' }, added: true }); }
    if (path === '/attention/today') return json({ date: new Date().toISOString().slice(0, 10), status: 'ok', score: 72, label: 'Steady', min_days: 7, days_collected: 12,
      drivers: [{ key: 'focus_block_min', text: 'Longest focus block 1 h 40 min, longer than usual', effect: 'more_room' }, { key: 'conversation_min', text: '3 h 10 min in conversations, more than usual', effect: 'less_room' }, { key: 'topic_switches', text: 'Fewer topic switches than usual', effect: 'more_room' }] });
    if (path === '/you/progress') return json({ level: 3, level_name: 'Knows your style', xp: 640, xp_level_floor: 500, xp_next: 900, percent_to_next_level: 35, streak_days: 4,
      quests: [{ id: 'quiz', title: 'Rate 3 drafts', xp: 45, done: false, action: 'quiz' }, { id: 'connect:calendar', title: 'Connect Google Calendar', xp: 200, done: false, action: 'connect:calendar' }, { id: 'approve', title: 'Ask your agent to do something and approve it', xp: 35, done: false, action: 'chat' }] });
    if (path === '/recordings' && init.method === 'POST') {          // a web recording (record.js): audio/wav -> 202 + id
      const id = 'w' + Math.random().toString(36).slice(2, 7);
      SESSIONS.unshift({ id, source: u.searchParams.get('source') || 'web', started: Number(u.searchParams.get('started')) || now(), status: 'processing', duration_s: Math.round((init.body?.size || 0) / 32000), speakers: [], segments: [] });
      setTimeout(() => Object.assign(SESSIONS.find(x => x.id === id) || {}, { status: 'done', speakers: [{ label: 'A', name: 'Me', me: true }], segments: [{ speaker: 'Me', me: true, text: 'A quick note recorded on the web.' }] }), 6000);
      return json({ id }, 202);
    }
    if (path === '/recordings') return json({ sessions: SESSIONS });
    if (path === '/stress/today') return json(STRESS);
    if (path === '/metrics/saved') return json(SAVED);
    if (path === '/wellbeing/today') return json({ date: day(0), tz: 'America/Los_Angeles', lang: 'en', morning_at: '08:30', evening_at: '21:15', wake: '07:40', bed: '23:30', source: 'usage' });
    if (path === '/founder/message') return json({ ok: true });
    if (path === '/meet/connections') return json({ connections: MEETINGS });
    if (path === '/cards' && init.method === 'POST') {
      if (CARDS.length >= 12) return json({ error: 'full' }, 400);
      const c = { id: 'c' + Math.random().toString(36).slice(2, 7), ask: body.ask, state: 'building', spec: null, updated: now() };
      CARDS.unshift(c);
      setTimeout(() => Object.assign(c, { state: 'ready', updated: now(), spec: { title: body.ask.slice(0, 36), icon: 'sparkles', accent: 'orange', refresh: 'daily',
        summary: 'Built from your apps and the web.', sources: 'Gmail · web', blocks: [{ type: 'stat', value: '3', label: 'things worth a look', delta: '+1 since yesterday' },
          { type: 'chips', items: ['Investors', 'Hiring', 'Launch'] }, { type: 'bars', items: [{ label: 'Mon', value: 2, display: '2' }, { label: 'Tue', value: 5, display: '5' }, { label: 'Wed', value: 3, display: '3' }] }] } }), 4000);
      return json({ ok: true, card: c });
    }
    if (path === '/cards') return json({ cards: CARDS });
    m = path.match(/^\/cards\/([\w-]+)\/(refresh|delete|open)$/);
    if (m) { const i = CARDS.findIndex(x => x.id === m[1]); if (m[2] === 'delete' && i >= 0) CARDS.splice(i, 1); return json({ ok: true }); }
    m = path.match(/^\/recordings\/([\w-]+)$/);
    if (m) { const s = SESSIONS.find(x => x.id === m[1]); return s ? json(s) : json({ error: 'not found' }, 404); }
    if (path === '/tasks') return json({ tasks: TASKS });
    if (path === '/progress') { stepAt = Math.min(stepAt + 1, STEPS.length * 2); return json({ big: 'Working', small: STEPS[Math.floor(stepAt / 2) % STEPS.length], t: now() }); }
    if (path === '/browser/state') return json({ active: false });
    if (path === '/browser/shot.jpg') return new Response(new Blob([]), { status: 404 });
    if (path === '/' && body.method === 'message/send') {
      stepAt = 0;
      const msg = body.params.message;
      const text = msg.parts.map(p => p.text).join(' ').trim();
      if (body.params.configuration?.blocking === false) {      // non-blocking: "working" now, tasks/get has the answer
        const result = reply(text, msg), id = result.id || `mock-${Math.random().toString(36).slice(2, 10)}`;
        result.id = id;
        RUNNING.set(id, { due: Date.now() + 2200, result });
        return json({ jsonrpc: '2.0', id: body.id, result: { id, contextId: result.contextId, kind: 'task', status: { state: 'working' }, metadata: {} } });
      }
      await sleep(2200);
      return json({ jsonrpc: '2.0', id: body.id, result: reply(text, msg) });
    }
    if (path === '/' && body.method === 'tasks/get') {
      const r = RUNNING.get(body.params?.id);
      if (!r) return json({ jsonrpc: '2.0', id: body.id, error: { code: -32001, message: 'Task not found' } });
      if (Date.now() < r.due) {
        stepAt = Math.min(stepAt + 1, STEPS.length * 2);
        return json({ jsonrpc: '2.0', id: body.id, result: { id: body.params.id, kind: 'task', status: { state: 'working' },
          metadata: { progress: { big: 'Working', small: STEPS[Math.floor(stepAt / 2) % STEPS.length], t: now() } } } });
      }
      return json({ jsonrpc: '2.0', id: body.id, result: r.result });
    }
    if (path === '/' && body.method === 'tasks/cancel') return json({ jsonrpc: '2.0', id: body.id, result: null });
    return json({ error: 'not found' }, 404);
  });
}
