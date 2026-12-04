import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { startEngineLab } from "./engine-lab.mjs";
if (!process.env.UNBOUND_3DS_ROOT || !process.env.UNBOUND_GAMECUBE_ROOT)
  throw Error("Set both engine roots; see docs/browser-engine-feasibility.md");
const lock = JSON.parse(
  await readFile("experiments/browser-engines.lock.json", "utf8"),
);
for (const [key, root] of [
  ["threeDS", process.env.UNBOUND_3DS_ROOT],
  ["gamecube", process.env.UNBOUND_GAMECUBE_ROOT],
]) {
  const bytes = await readFile(path.join(root, lock[key].wasm));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    lock[key].sha256,
    key + " core differs from the measured build",
  );
}
await mkdir(".artifacts/engine-lab", { recursive: true });
const server = await startEngineLab({ port: 0 });
const url = `http://127.0.0.1:${server.address().port}`;
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
const results = { browser: b.version() };
try {
  await p.goto(url + "/3ds/");
  assert.equal(
    await p.evaluate(
      () => crossOriginIsolated && typeof SharedArrayBuffer === "function",
    ),
    true,
  );
  await p.locator("#demo3d").evaluate((e) => e.click());
  await p.waitForFunction(
    () => Number(document.querySelector("#s-frames").textContent) > 120,
    null,
    { timeout: 60000 },
  );
  const stats = () =>
    p.evaluate(() =>
      Object.fromEntries(
        ["s-frames", "s-fps", "s-status", "s-mem"].map((id) => [
          id,
          document.getElementById(id).textContent,
        ]),
      ),
    );
  results.threeDS = { before: await stats() };
  await p.waitForTimeout(2000);
  results.threeDS.after = await stats();
  assert.ok(
    Number(results.threeDS.after["s-frames"]) >
      Number(results.threeDS.before["s-frames"]),
  );
  await p.locator("#state-save").evaluate((e) => e.click());
  await p.waitForFunction(
    () => !document.querySelector("#state-load").disabled,
    null,
    { timeout: 30000 },
  );
  results.threeDS.save = await p.locator("#feature-status").textContent();
  assert.equal(results.threeDS.save, "Salvataggio rapido creato.");
  await p.locator("#state-load").evaluate((e) => e.click());
  await p.waitForFunction(
    () =>
      document.querySelector("#feature-status").textContent ===
      "Salvataggio caricato.",
  );
  results.threeDS.load = await p.locator("#feature-status").textContent();
  await p.screenshot({ path: ".artifacts/engine-lab/3ds.png" });
  await p.goto(url + "/");
  results.gamecube = await p.evaluate(
    (base) =>
      new Promise((resolve, reject) => {
        const code = `import create from '${base}/gamecube/cores/dolphin/dolphin-core-upstream.js';
  try{const core=await create({noInitialRun:true});const call=(n,t,a=[],v=[])=>core.ccall(n,t,a,v);
  const add=call('RunPpcWasmAddiSmoke','number',['number','number'],[100,23]);
  call('SetVideoBackend','number',['string'],['Null']);call('SetCpuThread','number',['number'],[1]);
  // Original DOL: li r3,42; addi r3,r3,1; branch to addi. No video or game content.
  const bytes=new Uint8Array(0x10c),v=new DataView(bytes.buffer);
  for(const [offset,value] of [[0,0x100],[0x48,0x80003100],[0x90,12],[0xe0,0x80003100],[0x100,0x3860002a],[0x104,0x38630001],[0x108,0x4bfffffc]])v.setUint32(offset,value);
  core.FS.writeFile('/probe.dol',bytes);const accepted=call('BootDisc','number',['string'],['/probe.dol']);
  const samples=[];for(let i=0;i<4;i++){call('PumpHostJobs',null);await new Promise(r=>setTimeout(r,500));samples.push({state:call('GetCoreStateName','string'),pc:call('GetPPCPC','number')>>>0,ticks:call('GetCoreTicksLow','number')>>>0});}
  postMessage({add,accepted,samples});}catch(e){postMessage({error:String(e)});}`;
        const blob = URL.createObjectURL(
          new Blob([code], { type: "text/javascript" }),
        );
        const worker = new Worker(blob, { type: "module" });
        const clean = () => {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(blob);
        };
        const timer = setTimeout(() => {
          clean();
          reject(Error("GameCube probe timed out"));
        }, 45000);
        worker.onmessage = (e) => {
          clean();
          resolve(e.data);
        };
        worker.onerror = (e) => {
          clean();
          reject(Error(e.message));
        };
      }),
    url,
  );
  assert.equal(results.gamecube.error, undefined);
  assert.equal(results.gamecube.add, 123);
  assert.equal(results.gamecube.accepted, 1);
  for (const s of results.gamecube.samples) {
    assert.equal(s.state, "Running");
    assert.ok([0x80003104, 0x80003108].includes(s.pc));
  }
  assert.ok(
    results.gamecube.samples.at(-1).ticks > results.gamecube.samples[0].ticks,
  );
  // Same-origin isolated frame succeeds; a non-isolated parent cannot delegate isolation.
  await p.setContent(
    `<iframe src="${url}/3ds/" allow="cross-origin-isolated"></iframe>`,
  );
  await p.frames()[1].waitForLoadState();
  results.sameHostFrame = await p
    .frames()[1]
    .evaluate(() => crossOriginIsolated);
  assert.equal(results.sameHostFrame, true);
  const plain = await startEngineLab({ port: 0, isolated: false });
  try {
    await p.goto(`http://127.0.0.1:${plain.address().port}/`);
    await p.setContent(
      `<iframe src="${url}/3ds/" allow="cross-origin-isolated"></iframe>`,
    );
    await p.frames()[1].waitForLoadState();
    results.nonIsolatedParent = await p.frames()[1].evaluate(() => ({
      isolated: crossOriginIsolated,
      sab: typeof SharedArrayBuffer,
    }));
    assert.equal(results.nonIsolatedParent.isolated, false);
    assert.equal(results.nonIsolatedParent.sab, "undefined");
  } finally {
    plain.close();
  }
  await writeFile(
    ".artifacts/engine-lab/results.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  await b.close();
  server.close();
}
