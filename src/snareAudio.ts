// Zero-dependency Web Audio API snare drum & metronome synthesizer.
// Works fully offline on iOS Safari, Android Chrome, and desktop browsers.

export class SnareAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    try {
      const AudioCtx = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === "suspended") void this.ctx.resume();
      if (!this.noiseBuffer) {
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.25);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Plays a snappy acoustic snare hit. */
  hitSnare(accent = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const gainScale = accent ? 1.0 : 0.62;
    const decay = accent ? 0.16 : 0.11;

    // 1. Snare wire rattle (high-passed white noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(accent ? 1600 : 1900, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.75 * gainScale, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + decay);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + decay + 0.01);

    // 2. Drum shell body punch (pitched triangle drop)
    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(accent ? 210 : 185, now);
    body.frequency.exponentialRampToValueAtTime(105, now + 0.065);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.5 * gainScale, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.085);
  }

  /** Plays a crisp metronome woodblock click. */
  playClick(strong = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(strong ? 1180 : 820, now);
    gain.gain.setValueAtTime(strong ? 0.24 : 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  close(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.noiseBuffer = null;
  }
}
