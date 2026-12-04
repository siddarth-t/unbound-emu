import http from "node:http";
import { createReadStream, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Optional local engine lab. Production UI and existing export paths are unchanged.
export function startEngineLab({
  port = 4188,
  isolated = true,
  threeDS = process.env.UNBOUND_3DS_ROOT,
  gamecube = process.env.UNBOUND_GAMECUBE_ROOT,
} = {}) {
  const roots = { app: realpathSync("dist") };
  for (const [key, value] of [
    ["3ds", threeDS],
    ["gamecube", gamecube],
  ])
    if (value) roots[key] = realpathSync(value);
  const types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".wasm": "application/wasm",
    ".png": "image/png",
    ".svg": "image/svg+xml",
  };
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const headers = {
        "Cache-Control": "no-store",
        ...(isolated
          ? {
              "Cross-Origin-Opener-Policy": "same-origin",
              "Cross-Origin-Embedder-Policy": "require-corp",
            }
          : {}),
      };
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/") {
        res.writeHead(200, {
          ...headers,
          "Content-Type": "text/html; charset=utf-8",
        });
        res.end(
          "<!doctype html><title>UnboundEMU engine lab</title><h1>UnboundEMU engine lab</h1><p>Experimental upstream players. Saves and controls are separate from the main library.</p>" +
            Object.keys(roots)
              .map((k) => `<p><a href="/${k}/">${k}</a></p>`)
              .join(""),
        );
        return;
      }
      try {
        const [key, ...parts] = decodeURIComponent(url.pathname)
          .split("/")
          .filter(Boolean);
        const root = roots[key];
        if (!root || parts.some((p) => p.startsWith("."))) throw Error();
        let file = realpathSync(path.resolve(root, ...parts));
        if (statSync(file).isDirectory())
          file = realpathSync(path.join(file, "index.html"));
        const rel = path.relative(root, file);
        if (
          rel.startsWith("..") ||
          path.isAbsolute(rel) ||
          !statSync(file).isFile()
        )
          throw Error();
        res.writeHead(200, {
          ...headers,
          "Content-Type":
            types[path.extname(file)] || "application/octet-stream",
        });
        const stream = createReadStream(file);
        stream.on("error", () => res.destroy());
        stream.pipe(res);
      } catch {
        res.writeHead(404, headers);
        res.end("Not found");
      }
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const server = await startEngineLab();
  console.log(`Engine lab: http://127.0.0.1:${server.address().port}/`);
}
