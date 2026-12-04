import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
let version = "one";
const worker = (await readFile("public/sw.js", "utf8")).replace(
  "__BUILD__",
  "test",
);
const server = createServer((q, r) => {
  if (q.url === "/sw.js") {
    r.setHeader("Content-Type", "text/javascript");
    r.end(worker);
  } else if (q.url === "/app.js") {
    r.setHeader("Content-Type", "text/javascript");
    r.end("window.buildVersion=" + JSON.stringify(version));
  } else if (q.url === "/" || q.url === "/index.html") {
    r.setHeader("Content-Type", "text/html");
    r.end(
      '<script src="./app.js"></script><script>navigator.serviceWorker.register("./sw.js")</script>',
    );
  } else {
    r.end("{}");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const context = await browser.newContext(),
    page = await context.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  version = "two";
  assert.match(
    await page.evaluate(() => fetch("./app.js").then((r) => r.text())),
    /two/,
  );
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.evaluate(() => window.buildVersion), "two");
  console.log(
    "PASS preview uses fresh exporter assets online and cached assets offline",
  );
} finally {
  await browser.close();
  server.close();
}
