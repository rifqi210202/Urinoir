/**
 * Procedural Web Audio synthesizer for realistic solenoid valve click & cascading urinal flush water.
 * Zero external audio files required.
 */
export class ProceduralFlushAudio {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private enabled = false;
  private wasFlushing = false;

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!next && this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    if (next) {
      this.ensureInitialized();
    }
  }

  private ensureInitialized(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const channel = buffer.getChannelData(0);

    // Pink-ish water noise spectrum
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      channel[i] = (b0 + b1 + b2 + white * 0.14) * 0.42;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.ctx = ctx;
    this.sourceNode = source;
    this.filterNode = filter;
    this.gainNode = gain;
  }

  private playSolenoidClick(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.035);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public update(flowIntensity: number, poolLevel: number, flowSpeed: number): void {
    if (!this.enabled || !this.ctx || !this.gainNode || !this.filterNode) return;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const isFlushingNow = flowIntensity > 0.04;
    if (isFlushingNow && !this.wasFlushing) {
      this.playSolenoidClick();
    }
    this.wasFlushing = isFlushingNow;

    const now = this.ctx.currentTime;
    const targetVol = Math.min(0.24, (flowIntensity * 0.18 + poolLevel * 0.05) * (0.75 + 0.25 * flowSpeed));
    const targetFreq = 750 + flowIntensity * 1200 * flowSpeed + poolLevel * 320;

    this.gainNode.gain.setTargetAtTime(targetVol, now, 0.06);
    this.filterNode.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  public dispose(): void {
    try {
      this.sourceNode?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore audio teardown errors
    }
    this.ctx = null;
    this.sourceNode = null;
    this.filterNode = null;
    this.gainNode = null;
  }
}
