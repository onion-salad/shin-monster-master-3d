class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  constructor() {
    // Allow Web Audio to mix smoothly with YouTube/Netflix PiP & background media on iOS/Android
    if (typeof navigator !== 'undefined' && 'audioSession' in navigator) {
      try {
        (navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'ambient';
      } catch {
        // Ignore if unsupported
      }
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if ('audioSession' in navigator) {
          try {
            (navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'ambient';
          } catch {
            // Ignore
          }
        }
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    vol = 0.12,
    delay = 0,
    slideTo?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  cursor() {
    this.playTone(740, 0.045, 'square', 0.06);
  }

  confirm() {
    this.playTone(587.33, 0.06, 'square', 0.08, 0);
    this.playTone(880, 0.11, 'square', 0.09, 0.055);
  }

  cancel() {
    this.playTone(440, 0.07, 'square', 0.07, 0);
    this.playTone(293.66, 0.1, 'square', 0.07, 0.06);
  }

  hit(isCrit = false) {
    if (isCrit) {
      this.playTone(220, 0.18, 'sawtooth', 0.18, 0, 55);
      this.playTone(880, 0.14, 'square', 0.14, 0.04, 1760);
    } else {
      this.playTone(180, 0.12, 'sawtooth', 0.13, 0, 65);
    }
  }

  spell() {
    this.playTone(523.25, 0.1, 'sine', 0.11, 0, 783.99);
    this.playTone(783.99, 0.16, 'triangle', 0.11, 0.08, 1174.66);
  }

  heal() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.12, 'sine', 0.1, idx * 0.055);
    });
  }

  synthesis() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.18, 'triangle', 0.11, idx * 0.075);
    });
  }

  victory() {
    const fanfare = [
      { f: 523.25, d: 0.11, t: 0 },
      { f: 523.25, d: 0.11, t: 0.12 },
      { f: 523.25, d: 0.11, t: 0.24 },
      { f: 523.25, d: 0.28, t: 0.36 },
      { f: 415.3, d: 0.24, t: 0.66 },
      { f: 466.16, d: 0.24, t: 0.92 },
      { f: 523.25, d: 0.16, t: 1.18 },
      { f: 466.16, d: 0.1, t: 1.36 },
      { f: 523.25, d: 0.45, t: 1.48 },
    ];
    fanfare.forEach((n) => this.playTone(n.f, n.d, 'square', 0.09, n.t));
  }

  defeat() {
    [392, 369.99, 349.23, 311.13].forEach((f, idx) => {
      this.playTone(f, 0.25, 'sawtooth', 0.09, idx * 0.22);
    });
  }
}

export const sfx = new SoundManager();
