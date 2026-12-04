import { chromium } from "playwright";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
// Optional network test against Gecko's public browser build. Only an original probe is supplied.
await mkdir(".artifacts/engine-lab", { recursive: true });
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(
    '<!doctype html><iframe sandbox="allow-scripts allow-same-origin allow-downloads" width="1100" height="850" srcdoc="&lt;iframe sandbox=&quot;allow-scripts allow-same-origin allow-downloads&quot; width=&quot;1080&quot; height=&quot;820&quot; src=&quot;https://gecko.layle.dev/&quot;&gt;&lt;/iframe&gt;"></iframe>',
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
const page = await browser.newPage({ viewport: { width: 1200, height: 950 } });
const errors = [];
const assets = [];
const pending = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (/gecko_web(?:_bg)?\.(?:js|wasm)$/.test(r.url()))
    pending.push(
      r.body().then((data) =>
        assets.push({
          url: r.url(),
          bytes: data.length,
          sha256: createHash("sha256").update(data).digest("hex"),
        }),
      ),
    );
});
try {
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  if (
    !page.frames().some((f) => f.url().startsWith("https://gecko.layle.dev/"))
  )
    await page.waitForEvent("framenavigated", {
      predicate: (f) => f.url().startsWith("https://gecko.layle.dev/"),
    });
  const frame = page
    .frames()
    .find((f) => f.url().startsWith("https://gecko.layle.dev/"));
  await frame.locator("#input-rom").waitFor();
  const environment = await frame.evaluate(async () => {
    const m = await import("./pkg/gecko_web.js");
    await m.default();
    return { isolated: crossOriginIsolated, sab: typeof SharedArrayBuffer };
  });
  assert.deepEqual(environment, { isolated: false, sab: "undefined" });
  // Original PPC program sets the VI timing and XFB address, then loops. The DOL data section is red/blue YUYV.
  const code = [
    0x3c60cc00, 0x3c800010, 0x9083201c, 0x90832024, 0x38802800, 0xb0832048,
    0x38800001, 0xb0832002, 0x38800f06, 0xb0832000, 0x388001ad, 0x90832004,
    0x48000000,
  ];
  const bytes = Buffer.alloc(0x200 + 640 * 480 * 2);
  for (const [offset, value] of [
    [0, 0x100],
    [0x48, 0x80003100],
    [0x90, code.length * 4],
    [0xe0, 0x80003100],
    [0x1c, 0x200],
    [0x64, 0x80100000],
    [0xac, 640 * 480 * 2],
  ])
    bytes.writeUInt32BE(value, offset);
  code.forEach((word, i) => bytes.writeUInt32BE(word, 0x100 + i * 4));
  for (let i = 0; i < 640 * 480 * 2; i += 4)
    bytes.writeUInt32BE(i < 640 * 240 * 2 ? 0x525a52f0 : 0x29f0296e, 0x200 + i);
  await frame.locator("#input-rom").setInputFiles({
    name: "unbound-video-probe.dol",
    mimeType: "application/octet-stream",
    buffer: bytes,
  });
  await frame.locator("#start").click();
  const sample = async () => {
    const png = await frame.locator("canvas").screenshot();
    return page.evaluate(
      (data) =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onerror = reject;
          image.onload = () => {
            const c = document.createElement("canvas");
            c.width = image.width;
            c.height = image.height;
            const ctx = c.getContext("2d");
            ctx.drawImage(image, 0, 0);
            resolve(
              [0.25, 0.75].map((y) => [
                ...ctx.getImageData(c.width / 2, c.height * y, 1, 1).data,
              ]),
            );
          };
          image.src = "data:image/png;base64," + data;
        }),
      png.toString("base64"),
    );
  };
  let pixels = [];
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    pixels = await sample();
    if (
      pixels[0][0] > 200 &&
      pixels[0][2] < 40 &&
      pixels[1][2] > 200 &&
      pixels[1][0] < 40
    )
      break;
  }
  assert.ok(
    pixels[0][0] > 200 && pixels[0][1] < 40 && pixels[0][2] < 40,
    "red upper framebuffer",
  );
  assert.ok(
    pixels[1][2] > 200 && pixels[1][0] < 40 && pixels[1][1] < 40,
    "blue lower framebuffer",
  );
  assert.deepEqual(errors, []);
  await page.screenshot({ path: ".artifacts/engine-lab/gecko-nested.png" });
  await Promise.all(pending);
  const result = {
    browser: browser.version(),
    environment,
    pixels,
    assets,
    note: "Original framebuffer probe only; no commercial gameplay, input or save validation.",
  };
  await writeFile(
    ".artifacts/engine-lab/gecko-nested.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
  server.close();
}
