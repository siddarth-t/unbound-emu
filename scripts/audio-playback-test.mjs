import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
await build({
  entryPoints: ["src/core/gamecube-audio.ts"],
  outfile: ".artifacts/audio-test.js",
  bundle: true,
  format: "iife",
  globalName: "audioBridge",
});
const stop = await ensureTestServer();
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:4173");
  await p.addScriptTag({
    content: await readFile(".artifacts/audio-test.js", "utf8"),
  });
  await p.evaluate(() => {
    window.a = audioBridge.createGameCubeAudio();
    window.an = a.context.createAnalyser();
    a.output.connect(an);
  });
  await p.locator("body").click({ position: { x: 2, y: 2 } });
  await p.waitForFunction(() => a.context.state === "running");
  await p.evaluate(() => {
    const pcm = new Float32Array((48000 / 5) * 2);
    for (let i = 0; i < pcm.length; i += 2)
      pcm[i] = pcm[i + 1] =
        Math.sin(((i / 2) * 2 * Math.PI * 440) / 48000) * 0.3;
    a.push(pcm, 48000);
  });
  await p.waitForTimeout(80);
  assert.ok(
    await p.evaluate(() => {
      const v = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(v);
      return Math.max(...v) > 0.05;
    }),
    "Audible signal reaches the output analyser",
  );
  await p.evaluate(() => a.volume(0));
  await p.waitForTimeout(60);
  assert.ok(
    await p.evaluate(() => {
      const v = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(v);
      return Math.max(...v.map(Math.abs)) < 0.001;
    }),
    "Volume zero mutes playback",
  );
  await p.evaluate(() => {
    a.pause(true);
    a.close();
  });
  await p.waitForFunction(() => a.context.state === "closed");
  console.log("PASS native WebAudio signal, volume mute and context cleanup");
} finally {
  await b.close();
  stop();
}
