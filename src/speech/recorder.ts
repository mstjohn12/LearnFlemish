/**
 * Microphone recording with MediaRecorder, a live level meter, and friendly errors.
 * Handles Safari (audio/mp4) vs Chrome/Firefox (audio/webm;codecs=opus).
 */
export type MicError = 'unsupported' | 'insecure' | 'denied' | 'nodevice' | 'busy' | 'unknown';

export const MIC_ERROR_TEXT: Record<MicError, string> = {
  unsupported: 'This browser cannot record audio. Try a recent Chrome, Safari (iOS 14.3+) or Firefox.',
  insecure: 'The microphone only works on a secure (https) page or on localhost.',
  denied: 'Microphone access was blocked. Allow it in your browser’s site settings (iPhone: Settings › Safari › Microphone), then try again.',
  nodevice: 'No microphone was found. Plug one in or check your device settings.',
  busy: 'The microphone is being used by another app. Close it and try again.',
  unknown: 'Something went wrong with the microphone. Please try again.',
};

export function micSupport(): MicError | null {
  if (typeof window === 'undefined') return 'unsupported';
  if (!window.isSecureContext) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return 'unsupported';
  return null;
}

function pickMime(): string | undefined {
  const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];
  return c.find((m) => MediaRecorder.isTypeSupported?.(m));
}

export class Recorder {
  private stream: MediaStream | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private resolveStop: ((b: Blob) => void) | null = null;

  async start(maxMs = 8000): Promise<void> {
    const sup = micSupport();
    if (sup) throw Object.assign(new Error(sup), { code: sup });
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const n = (e as DOMException).name;
      const code: MicError = n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' ? 'nodevice' : n === 'NotReadableError' ? 'busy' : 'unknown';
      throw Object.assign(new Error(code), { code });
    }
    const mime = pickMime();
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.onstop = () => {
      const blob = new Blob(this.chunks, { type: this.rec?.mimeType || mime || 'audio/webm' });
      this.cleanup();
      this.resolveStop?.(blob);
    };
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      src.connect(this.analyser);
    } catch { /* level meter optional */ }
    this.rec.start(100);
    this.timer = setTimeout(() => { if (this.rec?.state === 'recording') this.rec.stop(); }, maxMs);
  }

  /** 0..1 current input level */
  level(): number {
    if (!this.analyser) return 0;
    const d = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(d);
    let s = 0;
    for (const v of d) s += v * v;
    return Math.min(1, Math.sqrt(s / d.length) * 6);
  }

  get recording() { return this.rec?.state === 'recording'; }

  stop(): Promise<Blob> {
    return new Promise((res) => {
      this.resolveStop = res;
      if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
      else res(new Blob([]));
    });
  }

  private cleanup() {
    if (this.timer) clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => undefined);
    this.stream = null; this.ctx = null; this.analyser = null;
  }
}
