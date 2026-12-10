// Self-contained: serialized into the experimental engine iframe.
export function createGameCubeAudio() {
  const context = new AudioContext();
  const gain = context.createGain();
  gain.connect(context.destination);
  const sources = new Set<AudioBufferSourceNode>();
  let next = 0,
    paused = false,
    closed = false;
  const stats = { samples: 0, nonzero: 0, dropped: 0, scheduled: 0 };
  const clear = () => {
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources.clear();
    next = 0;
  };
  const resume = () => {
    if (!closed && !paused && context.state === "suspended")
      void context.resume().catch(() => {});
  };
  document.addEventListener("pointerdown", resume);
  document.addEventListener("keydown", resume);
  return {
    context,
    output: gain,
    stats,
    push(samples: Float32Array, rate: number) {
      stats.samples += samples.length;
      for (const sample of samples) if (sample !== 0) stats.nonzero++;
      if (closed || paused || context.state !== "running" || !samples.length)
        return;
      if (next - context.currentTime > 0.25) {
        stats.dropped += samples.length;
        return;
      }
      const frames = Math.floor(samples.length / 2);
      const buffer = context.createBuffer(2, frames, rate);
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1);
      for (let i = 0; i < frames; i++) {
        left[i] = samples[i * 2];
        right[i] = samples[i * 2 + 1];
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        source.disconnect();
      };
      next = Math.max(next, context.currentTime + 0.02);
      source.start(next);
      stats.scheduled += frames;
      next += frames / rate;
    },
    resume,
    volume(value: number) {
      gain.gain.value = Math.max(0, Math.min(1, value));
    },
    pause(value: boolean) {
      paused = value;
      if (value) clear();
      else resume();
    },
    close() {
      closed = true;
      clear();
      document.removeEventListener("pointerdown", resume);
      document.removeEventListener("keydown", resume);
      void context.close().catch(() => {});
    },
  };
}
