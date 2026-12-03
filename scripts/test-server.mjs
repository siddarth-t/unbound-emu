import { spawn } from "node:child_process";
export async function ensureTestServer() {
  try {
    if ((await fetch("http://127.0.0.1:4173")).ok) return () => {};
  } catch {}
  const child = spawn(process.execPath, ["scripts/serve.mjs"], {
    stdio: "ignore",
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null)
      throw Error("Test server exited before becoming ready");
    try {
      if ((await fetch("http://127.0.0.1:4173")).ok) return () => child.kill();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  child.kill();
  throw Error("Test server did not become ready");
}
