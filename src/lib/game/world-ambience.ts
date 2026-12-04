/** Procedural, opt-in ambient audio. No downloads, autoplay, microphone or user data. */
export class WorldAmbience {
  private context: AudioContext | null = null;
  private volume: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private source: AudioBufferSourceNode | null = null;

  async start() {
    if (this.context) {
      await this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    try {
      const length = context.sampleRate * 4;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const samples = buffer.getChannelData(0);
      let value = 0;
      for (let i = 0; i < length; i += 1) {
        value = value * 0.96 + (Math.random() * 2 - 1) * 0.04;
        samples[i] = value * Math.min(1, i / 2048, (length - 1 - i) / 2048);
      }
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const volume = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      volume.gain.value = 0;
      source.connect(filter).connect(volume).connect(context.destination);
      this.source = source;
      this.filter = filter;
      this.volume = volume;
      source.start();
      await context.resume();
      this.adjust(false, false);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  adjust(nearWater: boolean, indoors: boolean) {
    const context = this.context;
    if (!context || !this.volume || !this.filter) return;
    const now = context.currentTime;
    this.filter.frequency.setTargetAtTime(indoors ? 220 : nearWater ? 1200 : 480, now, 0.25);
    this.volume.gain.setTargetAtTime(indoors ? 0.09 : nearWater ? 0.32 : 0.21, now, 0.25);
  }
  pause() {
    if (this.context?.state === 'running') void this.context.suspend().catch(() => {});
  }
  async resume() {
    if (this.context?.state === 'suspended') await this.context.resume();
  }
  dispose() {
    this.source?.disconnect();
    this.filter?.disconnect();
    this.volume?.disconnect();
    if (this.context) void this.context.close().catch(() => {});
    this.source = null;
    this.filter = null;
    this.volume = null;
    this.context = null;
  }
}
