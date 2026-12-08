// Recording on the web, the same way the iPhone app does it in cloud mode: record the mic, then upload the audio to
// POST /recordings?started=<unix s>&source=web as audio/wav (16 kHz mono); the server transcribes it and splits it by
// speaker, and it shows up under Recordings on the web and on the phone. Nothing is uploaded until you press Stop.
import { upload, explain } from './api.js';
import { toast } from './ui.js';

const listeners = new Set();
let state = { on: false, busy: false, started: 0 };
let rec = null, stream = null, chunks = [], tick = null;

export const recorder = {
  get state() { return state; },
  supported: () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder),
  subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
  toggle() { return state.on ? stop() : start(); },
};

function set(patch) {
  state = { ...state, ...patch };
  for (const f of [...listeners]) { try { f(state); } catch { /* a widget that left the page */ } }
}

async function start() {
  if (state.on || state.busy) return;
  if (!recorder.supported()) { toast("This browser can't record. Use the iPhone app or your Nano."); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { toast('Allow the microphone for attentionai.dev to record here.'); return; }
  chunks = [];
  rec = new MediaRecorder(stream);
  rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
  rec.onstop = finish;
  rec.start(1000);
  set({ on: true, started: Date.now() / 1000, elapsed: 0 });
  tick = setInterval(() => set({ elapsed: Math.round(Date.now() / 1000 - state.started) }), 1000);
}

function stop() {
  if (!state.on || !rec) return;
  clearInterval(tick);
  set({ on: false, busy: true });
  rec.stop();
  stream?.getTracks().forEach(t => t.stop());
}

async function finish() {
  const started = Math.floor(state.started);
  const blob = new Blob(chunks, { type: rec?.mimeType || 'audio/webm' });
  rec = null; stream = null; chunks = [];
  try {
    if (blob.size < 2000) { toast('That recording was empty.'); return; }
    const wav = await toWav(blob);
    await upload(`/recordings?started=${started}&source=web`, wav, 'audio/wav');
    toast('Uploaded. Attention is transcribing it.');
    set({ uploaded: Date.now() });
  } catch (e) {
    const why = e?.status === 413 ? 'Too long to transcribe on Attention.' : e?.status === 415 ? "This audio couldn't be transcribed." : explain(e);
    toast(`Couldn't upload the recording. ${why}`);
  } finally { set({ busy: false }); }
}

/** Any browser recording (webm / mp4) -> 16 kHz mono 16-bit WAV, the format the server's POST /recordings takes. */
async function toWav(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close?.();
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const s = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}

export const clock = s => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, '0')}`;
