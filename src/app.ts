import { makeCover } from "./cover";
import { consoles, consoleById } from "./registry";
import type { Game } from "./core/types";
import * as store from "./storage";
import {
  identify,
  hash,
  validateSave,
  stateEnvelope,
  readState,
} from "./security";
import { EmulatorAdapter } from "./core/emulatorjs";
import { getLock, forCores } from "./assets";
import { exportHtml, download } from "./export";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => $(id) as HTMLInputElement;
const select = (id: string) => $(id) as HTMLSelectElement;
let coverGame: Game | undefined;
let games: Game[] = [];
let active: Game | undefined;
let adapter: EmulatorAdapter | undefined;
let favoriteOnly = false;
let paused = false;
let loading = false;
let pendingSave: Promise<void> | undefined;
let lastTick = 0;
let previousFrames = 0;
const notice = (message: string) => {
  $("notice").textContent = message;
};
function handle(fn: () => unknown) {
  return () => {
    Promise.resolve()
      .then(fn)
      .catch((e) => notice(e instanceof Error ? e.message : String(e)));
  };
}
function button(text: string, action: () => unknown) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = handle(action);
  return b;
}
input("coverFile").onchange = handle(async () => {
  const file = input("coverFile").files?.[0];
  const game = coverGame;
  input("coverFile").value = "";
  coverGame = undefined;
  if (!file || !game || !games.some((g) => g.id === game.id)) return;
  const cover = await makeCover(file);
  await store.put("games", game.id, { ...game, cover });
  game.cover = cover;
  render();
  notice("Cover saved.");
});
function render() {
  const query = input("search").value.toLowerCase();
  const sort = select("sort").value;
  const shown = games
    .filter(
      (g) =>
        (!favoriteOnly || g.favorite) &&
        (!select("console").value || g.console === select("console").value) &&
        g.title.toLowerCase().includes(query),
    )
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : Number(b[sort as "playtime"]) - Number(a[sort as "playtime"]),
    );
  $("count").textContent = games.length + " games";
  $("empty").hidden = games.length > 0;
  $("games").replaceChildren();
  for (const game of shown) {
    const card = document.createElement("article");
    card.className = "card";
    const art = document.createElement("div");
    art.className = "art";
    if (game.cover) {
      const image = document.createElement("img");
      image.src = game.cover;
      image.alt = game.title + " cover";
      image.loading = "lazy";
      art.append(image);
    } else {
      art.textContent = game.console.toUpperCase();
    }
    const title = document.createElement("h2");
    title.textContent = game.title;
    const info = document.createElement("small");
    info.textContent =
      consoleById(game.console).name +
      " · " +
      Math.floor(game.playtime / 60) +
      " min";
    const actions = document.createElement("div");
    actions.className = "toolbar";
    const play = button("Play", () => launch(game));
    play.className = "primary";
    const fav = button(game.favorite ? "★" : "☆", async () => {
      game.favorite = !game.favorite;
      await store.put("games", game.id, game);
      render();
    });
    fav.setAttribute("aria-label", "Favorite " + game.title);
    actions.append(
      play,
      fav,
      button("Set cover", () => {
        coverGame = game;
        input("coverFile").click();
      }),
      button("Rename", async () => {
        const title = prompt("Game title", game.title)?.trim();
        if (title) {
          game.title = title.slice(0, 160);
          await store.put("games", game.id, game);
          render();
        }
      }),
      button("Remove", async () => {
        if (confirm("Remove " + game.title + " and its stored saves?")) {
          await store.remove(game);
          games = games.filter((g) => g.id !== game.id);
          render();
        }
      }),
    );
    card.append(art, title, info, actions);
    $("games").append(card);
  }
}
async function importFiles(files: FileList | File[]) {
  if (active || loading) throw Error("Exit the current game before importing.");
  let added = 0;
  for (const file of Array.from(files)) {
    try {
      const candidate = consoles.find((c) =>
        c.extensions.includes(file.name.split(".").pop()?.toLowerCase() || ""),
      );
      if (!candidate || file.size > candidate.maxBytes)
        throw Error("Unsupported file or ROM too large");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const c = identify(file.name, bytes);
      if (
        window.UNBOUND_BUNDLE &&
        !window.UNBOUND_BUNDLE.lock.assets.some(
          (a) => a.path === "cores/" + c.core + "-wasm.data",
        )
      )
        throw Error("This export does not include " + c.name);
      const id = await hash(bytes);
      if (games.some((g) => g.id === id)) continue;
      const game: Game = {
        id,
        title: file.name.replace(/\.[^.]+$/, ""),
        console: c.id,
        filename: file.name,
        bytes: bytes.length,
        favorite: false,
        lastPlayed: 0,
        playtime: 0,
        genre: "",
        year: "",
      };
      await store.importGame(game, bytes);
      games.push(game);
      added++;
    } catch (e) {
      notice(file.name + ": " + (e as Error).message);
      render();
      return;
    }
  }
  render();
  notice(added + " game" + (added === 1 ? "" : "s") + " imported.");
}
async function launch(game: Game) {
  if (loading) return;
  await exit();
  loading = true;
  active = game;
  $("stats").textContent = "";
  paused = false;
  $("pause").textContent = "Pause";
  $("library").hidden = true;
  $("player").hidden = false;
  $("title").textContent = game.title;
  const c = consoleById(game.console);
  $("system").textContent = c.name;
  $("controls").textContent = c.controls;
  notice("Loading " + c.name + " core…");
  try {
    const rom = await store.get<Uint8Array>("roms", game.id);
    if (!rom) throw Error("Stored ROM is missing");
    adapter = new EmulatorAdapter($("screen"));
    await adapter.load(game, rom, await store.get("saves", game.id));
    game.lastPlayed = Date.now();
    await store.put("games", game.id, game);
    lastTick = performance.now();
    previousFrames = adapter.frames();
    select("speed").value = "1";
    adapter.volume(Number(input("volume").value));
    notice("");
  } catch (e) {
    adapter?.dispose();
    adapter = undefined;
    active = undefined;
    $("player").hidden = true;
    $("library").hidden = false;
    throw e;
  } finally {
    loading = false;
  }
}
async function flush() {
  if (pendingSave) await pendingSave;
  if (!active || !adapter?.runtime) return;
  const game = active;
  const save = adapter.save();
  pendingSave = (async () => {
    if (save?.length) {
      validateSave(save);
      await store.put("saves", game.id, save);
    }
    await store.put("games", game.id, game);
  })();
  try {
    await pendingSave;
  } finally {
    pendingSave = undefined;
  }
}
async function exit() {
  if (loading) throw Error("Wait for core startup to finish.");
  if (active) {
    await flush();
    if (!active.cover && adapter?.runtime) {
      try {
        const cover = await makeCover(await adapter.screenshot());
        await store.put("games", active.id, { ...active, cover });
        active.cover = cover;
      } catch {
        // A thumbnail failure must not prevent saving or exiting.
      }
    }
    adapter?.dispose();
    adapter = undefined;
    active = undefined;
  }
  $("player").hidden = true;
  $("library").hidden = false;
  render();
}
const requireGame = () => {
  if (!active || !adapter?.runtime) throw Error("Start a game first");
  return active;
};
const key = () => requireGame().id + ":" + select("slot").value;
$("import").onclick = $("emptyImport").onclick = () => input("roms").click();
input("roms").onchange = handle(async () => {
  await importFiles(input("roms").files!);
  input("roms").value = "";
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  if (e.dataTransfer) handle(() => importFiles(e.dataTransfer!.files))();
});
for (const c of consoles) {
  const option = document.createElement("option");
  option.value = c.id;
  option.textContent = c.name;
  select("console").append(option);
}
input("search").oninput = render;
select("console").onchange = render;
select("sort").onchange = render;
$("favorites").onclick = () => {
  favoriteOnly = !favoriteOnly;
  $("favorites").setAttribute("aria-pressed", String(favoriteOnly));
  render();
};
$("exit").onclick = handle(exit);
$("home").onclick = (e) => {
  e.preventDefault();
  handle(exit)();
};
$("pause").onclick = handle(async () => {
  requireGame();
  paused = !paused;
  adapter!.pause(paused);
  $("pause").textContent = paused ? "Resume" : "Pause";
  await flush();
});
$("reset").onclick = handle(async () => {
  requireGame();
  await flush();
  adapter!.reset();
});
$("fullscreen").onclick = handle(() => $("screen").requestFullscreen());
select("speed").onchange = handle(() =>
  adapter?.speed(Number(select("speed").value)),
);
input("volume").oninput = handle(() =>
  adapter?.volume(Number(input("volume").value)),
);
$("saveState").onclick = handle(async () => {
  const game = requireGame();
  await store.put("states", key(), stateEnvelope(game, adapter!.state()));
  notice("State saved in slot " + select("slot").value);
});
$("loadState").onclick = handle(async () => {
  const state = await store.get("states", key());
  if (!state) throw Error("This slot is empty");
  adapter!.restore(readState(requireGame(), state));
  notice("State restored");
});
$("exportState").onclick = handle(() =>
  download(
    requireGame().title + ".state.json",
    JSON.stringify(stateEnvelope(requireGame(), adapter!.state())),
    "application/json",
  ),
);
$("importState").onclick = () => input("stateFile").click();
input("stateFile").onchange = handle(async () => {
  requireGame();
  const file = input("stateFile").files?.[0];
  if (!file) return;
  if (file.size > 130 * 1024 * 1024) throw Error("State file too large");
  adapter!.restore(readState(active!, JSON.parse(await file.text())));
  notice("State imported");
  input("stateFile").value = "";
});
$("exportSave").onclick = handle(async () => {
  const game = requireGame();
  await flush();
  const data = adapter!.save();
  if (!data?.length) throw Error("This game has not produced a cartridge save");
  download(game.title + ".sav", new Uint8Array(data));
});
$("importSave").onclick = () => input("saveFile").click();
input("saveFile").onchange = handle(async () => {
  const game = requireGame();
  const file = input("saveFile").files?.[0];
  if (!file) return;
  if (file.size > 16 * 1024 * 1024) throw Error("Save too large");
  const bytes = new Uint8Array(await file.arrayBuffer());
  validateSave(bytes);
  if (!confirm("Replace the cartridge save and restart this game?")) return;
  await flush();
  adapter!.dispose();
  adapter = undefined;
  active = undefined;
  await store.put("saves", game.id, bytes);
  input("saveFile").value = "";
  await launch(game);
});
const selectedCores = () =>
  Array.from(
    document.querySelectorAll<HTMLInputElement>(
      "#exportConsoles input:checked",
    ),
  ).map((el) => el.value);
async function exportSize() {
  const lock = await getLock();
  const bytes = forCores(lock.assets, selectedCores()).reduce(
    (sum, a) => sum + a.bytes,
    0,
  );
  $("exportSize").textContent =
    "Estimated size: " +
    ((bytes * 4) / 3 / 1024 / 1024 + 0.05).toFixed(1) +
    " MiB";
}
$("settings").onclick = handle(async () => {
  const lock = await getLock();
  $("exportConsoles").replaceChildren();
  for (const c of consoles) {
    if (!lock.assets.some((a) => a.path === "cores/" + c.core + "-wasm.data"))
      continue;
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.value = c.core;
    check.checked = true;
    check.onchange = handle(exportSize);
    label.append(check, document.createTextNode(c.name));
    $("exportConsoles").append(label);
  }
  await exportSize();
  ($("exportDialog") as HTMLDialogElement).showModal();
});
$("closeExport").onclick = () =>
  ($("exportDialog") as HTMLDialogElement).close();
$("downloadHtml").onclick = handle(async () => {
  const b = $("downloadHtml") as HTMLButtonElement;
  b.disabled = true;
  try {
    const html = await exportHtml(selectedCores());
    download("UnboundEMU.html", html, "text/html");
    notice(
      "Exported " +
        (new Blob([html]).size / 1024 / 1024).toFixed(2) +
        " MiB HTML",
    );
    ($("exportDialog") as HTMLDialogElement).close();
  } finally {
    b.disabled = false;
  }
});
setInterval(() => {
  if (active && adapter?.runtime) {
    const now = performance.now();
    const elapsed = Math.max(0.001, (now - lastTick) / 1000);
    if (!paused) active.playtime += (now - lastTick) / 1000;
    lastTick = now;
    const frames = adapter.frames();
    $("stats").textContent =
      consoleById(active.console).core +
      " · EmulatorJS 4.2.3\nFrames executed: " +
      frames +
      "\nFrames / second: " +
      Math.round(Math.max(0, frames - previousFrames) / elapsed);
    previousFrames = frames;
  }
}, 1000);
setInterval(handle(flush), 5000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && adapter?.runtime) {
    paused = true;
    adapter.pause(true);
    $("pause").textContent = "Resume";
    handle(flush)();
  }
});
window.addEventListener("beforeunload", (e) => {
  if (active) {
    e.preventDefault();
    e.returnValue = "";
  }
});
store
  .openStorage()
  .then(async () => {
    games = await store.list();
    render();
  })
  .catch((e) => {
    notice(
      "Browser storage is unavailable: " +
        e.message +
        ". Allow storage or open the hosted application.",
    );
    $("import").setAttribute("disabled", "");
    $("emptyImport").setAttribute("disabled", "");
  });

if (
  !window.UNBOUND_BUNDLE &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
