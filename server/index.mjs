// Optional speech backend. Keeps API keys on the server – the browser never sees them.
//   GET  /api/health      -> { transcribe: bool, assess: bool }
//   POST /api/transcribe  multipart(audio: wav, prompt?) -> { text }          (OpenAI)
//   POST /api/assess      multipart(audio: wav, reference) -> phoneme report (Azure Speech)
// Run: OPENAI_API_KEY=... AZURE_SPEECH_KEY=... node server/index.mjs   (Vite proxies /api in dev)
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const { OPENAI_API_KEY, AZURE_SPEECH_KEY } = process.env;
const AZURE_REGION = process.env.AZURE_SPEECH_REGION || 'westeurope';
const AZURE_LANG = process.env.AZURE_SPEECH_LANG || 'nl-NL';
const MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-transcribe';
const PORT = +(process.env.PORT || 8787);
const MAX_BYTES = 2_000_000; // ~60 s of 16 kHz mono WAV

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };

async function readForm(req) {
  const len = +(req.headers['content-length'] || 0);
  if (len > MAX_BYTES) throw Object.assign(new Error('Audio too large'), { status: 413 });
  const r = new Request('http://local' + req.url, { method: 'POST', headers: req.headers, body: req, duplex: 'half' });
  const form = await r.formData();
  const audio = form.get('audio');
  if (!audio || typeof audio === 'string') throw Object.assign(new Error('Missing audio file'), { status: 400 });
  if (audio.size > MAX_BYTES) throw Object.assign(new Error('Audio too large'), { status: 413 });
  return form;
}

async function transcribe(form) {
  const fd = new FormData();
  fd.append('file', form.get('audio'), 'speech.wav');
  fd.append('model', MODEL);
  fd.append('language', 'nl');
  // Biasing with the target phrase helps dialect spelling, but can also make the model "hear" the
  // target – the client treats this as intelligibility evidence only.
  const prompt = form.get('prompt');
  if (typeof prompt === 'string' && prompt) fd.append('prompt', `West-Vlaams dialect (Waregem): ${prompt.slice(0, 200)}`);
  const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${OPENAI_API_KEY}` }, body: fd });
  if (!r.ok) throw Object.assign(new Error(`OpenAI error ${r.status}`), { status: 502 });
  const j = await r.json();
  return { text: j.text ?? '' };
}

async function assess(form) {
  const reference = String(form.get('reference') || '').slice(0, 300);
  if (!reference) throw Object.assign(new Error('Missing reference text'), { status: 400 });
  const cfg = Buffer.from(JSON.stringify({ ReferenceText: reference, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableProsodyAssessment: true })).toString('base64');
  const url = `https://${AZURE_REGION}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${AZURE_LANG}&format=detailed`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': AZURE_SPEECH_KEY, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', 'Pronunciation-Assessment': cfg, Accept: 'application/json' },
    body: Buffer.from(await form.get('audio').arrayBuffer()),
  });
  if (!r.ok) throw Object.assign(new Error(`Azure error ${r.status}`), { status: 502 });
  const j = await r.json();
  const best = j.NBest?.[0];
  const pa = best?.PronunciationAssessment ?? {};
  return {
    accuracy: pa.AccuracyScore ?? 0, fluency: pa.FluencyScore ?? 0, completeness: pa.CompletenessScore ?? 0, prosody: pa.ProsodyScore,
    words: (best?.Words ?? []).map((w) => ({
      word: w.Word, accuracy: w.PronunciationAssessment?.AccuracyScore ?? 0, error: w.PronunciationAssessment?.ErrorType,
      phonemes: (w.Phonemes ?? []).map((p) => ({ phoneme: p.Phoneme, accuracy: p.PronunciationAssessment?.AccuracyScore ?? 0 })),
    })),
  };
}

export const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/api/health') return json(res, 200, { transcribe: !!OPENAI_API_KEY, assess: !!AZURE_SPEECH_KEY });
    if (req.method === 'POST' && req.url === '/api/transcribe') {
      if (!OPENAI_API_KEY) return json(res, 501, { error: 'OPENAI_API_KEY not configured' });
      return json(res, 200, await transcribe(await readForm(req)));
    }
    if (req.method === 'POST' && req.url === '/api/assess') {
      if (!AZURE_SPEECH_KEY) return json(res, 501, { error: 'AZURE_SPEECH_KEY not configured' });
      return json(res, 200, await assess(await readForm(req)));
    }
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    json(res, e.status || 500, { error: e.message });
  }
});

if (process.argv[1]?.endsWith('index.mjs')) server.listen(PORT, () => console.log(`speech server on :${PORT} (transcribe=${!!OPENAI_API_KEY}, assess=${!!AZURE_SPEECH_KEY})`));
