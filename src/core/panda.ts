// Panda3DS owns the audio device. Keep its unlock handling and route the
// existing playback node through a gain stage, without a second audio context.
export function connectPandaAudio(driver?: {
  devices: ({
    webaudio: AudioContext;
    scriptNode: ScriptProcessorNode;
  } | null)[];
  unlock(): void;
}) {
  const device = driver?.devices.find((d) => d?.scriptNode && d.webaudio);
  if (!device || !driver) return;
  const { webaudio: context, scriptNode } = device;
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(context.destination);
  scriptNode.connect(output);
  scriptNode.disconnect(context.destination);
  let level = 0;
  let paused = false;
  const resume = () => {
    if (!paused && context.state === "suspended") driver.unlock();
  };
  return {
    context,
    output,
    resume,
    volume(value: number) {
      level = Math.min(1, Math.max(0, value));
      output.gain.value = paused ? 0 : level;
    },
    pause(value: boolean) {
      paused = value;
      output.gain.value = paused ? 0 : level;
      if (!paused) resume();
    },
    close() {
      scriptNode.onaudioprocess = null;
      scriptNode.disconnect();
      output.disconnect();
      if (context.state !== "closed") void context.close().catch(() => {});
    },
  };
}

// Pace emulation independently of the display refresh rate. Drop overdue
// work instead of accumulating a backlog after a slow frame or tab switch.
export function createPandaClock() {
  let previous: number | undefined;
  let credit = 0;
  return {
    reset() {
      previous = undefined;
      credit = 0;
    },
    step(time: number, speed: number, runFrame: () => void) {
      const elapsed =
        previous === undefined ? 1000 / 60 : Math.max(0, time - previous);
      previous = time;
      credit += (elapsed >= 16.5 ? 1 : (elapsed * 60) / 1000) * speed;
      const count = Math.floor(credit + 1e-6);
      credit -= count;
      const start = performance.now();
      for (let i = 0; i < count; i++) {
        runFrame();
        if (performance.now() - start >= 12) break;
      }
    },
  };
}
