---
name: speech-pronunciation
description: Build, debug or extend Taayd's speaking practice – microphone recording, audio playback providers, speech-to-text, acoustic pronunciation comparison (MFCC/DTW, pitch, syllables) and the feedback/scoring engine in src/speech/. Use whenever the task touches the mic, recording, playback speed, TTS, speech recognition, pronunciation scores or feedback text, Safari/iOS audio bugs, the server endpoints /api/transcribe or /api/assess, or adding a new voice/STT provider – even for "the mic doesn't work on my phone".
---

# Speech & Pronunciation Engineer

Speaking practice is the app's most important feature, and its credibility depends on **never claiming to
measure something we don't**. Every speech recogniser available (browser, OpenAI, Azure) is trained on
standard Dutch; none knows Waregem vowels.

## Architecture (src/speech)

| File | Role |
|---|---|
| `audio.ts` | Provider chain: `family` (IndexedDB recordings from Family Lab) → `curated` (/public/audio) → `synthetic` (speechSynthesis, nl-BE voice). Synthetic is ALWAYS labelled "not Waregem pronunciation" and is never used as an acoustic reference. |
| `recorder.ts` | MediaRecorder with mime negotiation (webm/opus vs Safari mp4), level meter, typed errors (`denied`, `nodevice`, `insecure`, `busy`, `unsupported`) with user-facing text. |
| `recognizer.ts` | Browser Web Speech (nl-BE, 5 alternatives), server transcription, server Azure phoneme assessment; `/api/health` capability probe. |
| `dsp.ts` | Resample to 16 kHz, silence trim, MFCC+CMN, DTW (Sakoe-Chiba), autocorrelation pitch, syllable nuclei, `compare()` → similarity/rhythm/intonation/tempo/stress/segment mismatch; WAV encoder. |
| `assess.ts` | Combines evidence into score, per-word marks, meters (null = not measured), and specific feedback. |
| `server/index.mjs` | Keeps OPENAI_API_KEY / AZURE_SPEECH_KEY server-side. |

## Honesty rules (why they matter)

- Transcript match = **intelligibility**, not dialect accuracy. If it matched via `asrHints` (the
  standard-Dutch rendering), say so in feedback.
- Acoustic scores need a **native reference recording**. Without one, the "Sound match" meter is `null`
  with an explanation – don't fake it from TTS.
- Azure phonemes are derived from Dutch G2P of the dialect spelling – label "std-Dutch model".
- With no recogniser and no reference, fall back to self-assessment (A/B listening + self-rating).

## Feedback style

Specific and actionable, mapped to the phrase: "Your first word was correct.", "The end of the phrase
(“woatre”) didn’t come through", "Your sounds differed most from the native speaker around “taayd”. Focus:
ij → 'aai' …". Encourage on progress. Max ~6 lines; first line is the verdict (≥85 excellent, ≥60 closer).

## Device compatibility checklist

- getUserMedia needs HTTPS or localhost; start recording only from a user tap (iOS).
- iOS Safari: MediaRecorder → audio/mp4; `webkitSpeechRecognition` may conflict with an open mic – if it
  errors, keep the recording and continue with acoustic/server paths.
- Always release tracks (`stream.getTracks().forEach(t => t.stop())`) or the red mic indicator stays on.
- `decodeAudioData` callback form for old Safari; close AudioContexts.
- Playback speed: `HTMLAudioElement.playbackRate` with `preservesPitch`; TTS uses `utterance.rate`.

## Adding a provider

Implement `AudioProvider.resolve(entry)` returning a `Playable` (with `blob()` if it is real recorded speech)
and insert it in `PROVIDERS` by authenticity. For STT, add a server route and a client function returning
`Transcript[]`; never ship a key to the client (no `VITE_` prefix on secrets).

## Calibration & tests

`src/speech/dsp.test.ts` uses formant-synthesised pseudo-speech (`synth.testutil.ts`): same phrase in another
voice/tempo should score ≫ a different phrase, and the mismatched segment should be localised. When real
native/learner pairs exist, re-fit the logistic midpoint in `compare()` (currently cost 18, slope 3.5) and
document the data used. E2E: `npm run e2e` runs Chromium with a fake mic.
