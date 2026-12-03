import { assetBytes, base64, forCores, getLock, type Bundle } from "./assets";
export function renderBundle(bundle: Bundle) {
  const script =
    "window.UNBOUND_BUNDLE=" +
    JSON.stringify(bundle).replace(/</g, "\\u003c") +
    ";\n" +
    bundle.app;
  return bundle.shell
    .replace(
      /<link\b[^>]*href=["']\.\/style\.css["'][^>]*>/,
      () => "<style>" + bundle.css + "</style>",
    )
    .replace(
      '<script src="./app.js"></script>',
      () =>
        "<script>" + script.replace(/<\/script/gi, "<\\/script") + "</script>",
    );
}
export async function exportHtml(cores: string[]) {
  if (!cores.length) throw Error("Select at least one console");
  const current = window.UNBOUND_BUNDLE;
  const lock = await getLock();
  const selected = forCores(lock.assets, cores);
  const assets: Record<string, string> = {};
  for (const asset of selected)
    assets[asset.path] = base64(await assetBytes(asset));
  const read = async (path: string) => {
    const r = await fetch(path);
    if (!r.ok) throw Error("Export source unavailable: " + path);
    return r.text();
  };
  const bundle: Bundle = {
    assets,
    lock: { ...lock, assets: selected },
    shell: current?.shell || (await read("./index.html")),
    app: current?.app || (await read("./app.js")),
    css: current?.css || (await read("./style.css")),
    notices: current?.notices || (await read("./THIRD_PARTY_NOTICES")),
  };
  return renderBundle(bundle);
}
export function download(
  name: string,
  data: BlobPart,
  type = "application/octet-stream",
) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
