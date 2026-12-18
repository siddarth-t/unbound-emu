import { packSnapshot, unpackSnapshot } from "./core/gamecube-state";
import {
  encodeBackup,
  decodeBackup,
  maxBackupBytes,
  type SaveFiles,
} from "./manual-save";
import { readPSCue } from "./core/playstation";
import { playerCount, bindingId } from "./multiplayer";
import { SettingsPanel } from "./settings-panel";
import { KeyboardInput } from "./input";
import {
  effectiveSettings,
  supportsSetting,
  cleanSettings,
  bindingConflicts,
  keyLabel,
  type SettingValues,
  type SettingValue,
} from "./settings";
import { makeCover } from "./cover";
import { consoles, consoleById } from "./registry";
import type { Game } from "./core/types";
import * as store from "./storage";
import {
  identify,
  normalizeRom,
  hash,
  validateSave,
  stateEnvelope,
  readState,
} from "./security";
import { OptionalCoreAdapter } from "./core/optional";
import { EmulatorAdapter } from "./core/emulatorjs";
import { getLock, forCores } from "./assets";
import { exportHtml, download } from "./export";
const resourceLabel = "High resource use";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => $(id) as HTMLInputElement;
const select = (id: string) => $(id) as HTMLSelectElement;
let coverGame: Game | undefined;
let games: Game[] = [];
let active: Game | undefined;
let adapter: EmulatorAdapter | OptionalCoreAdapter | undefined;
let favoriteOnly = false;
let paused = false;
let loading = false;
let launchSequence = 0;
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
function iconButton(label: string, path: string, action: () => unknown) {
  const control = button("", action);
  control.className = "card-icon";
  control.title = label;
  control.setAttribute("aria-label", label);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  control.append(svg);
  return control;
}
input("coverFile").onchange = handle(async () => {
  const file = input("coverFile").files?.[0];
  const game = coverGame;
  input("coverFile").value = "";
  coverGame = undefined;
  if (!file || !game || !games.some((g) => g.id === game.id)) return;
  const cover = await makeCover(file);
  await store.put("games", game.id, { ...game, cover, coverDismissed: false });
  game.cover = cover;
  game.coverDismissed = false;
  render();
  notice("Cover saved.");
});
const settingsPanel = new SettingsPanel();
let globalSettings: SettingValues = {};
let gameSettings: SettingValues = {};
let currentSettings = effectiveSettings({});
let speedEnabled = false;
let lastBackup = 0;
let resumeAfterSettings: string | undefined;
const keyboard = new KeyboardInput(() =>
  active && adapter?.runtime
    ? {
        console: active.console,
        settings: currentSettings,
        paused,
        input: (button, down, player) => {
          if (adapter instanceof EmulatorAdapter)
            adapter.input(button, down, player);
          else adapter?.input(button, down);
        },
        hotkey: (action) => {
          if (action === "hotkey.speed") setSpeedEnabled(!speedEnabled);
          else if (action === "hotkey.pause") $("pause").click();
          else if (action === "hotkey.save") $("saveState").click();
          else if (action === "hotkey.load") $("loadState").click();
          else if (action === "hotkey.mute") {
            currentSettings.muted = !currentSettings.muted;
            applyAudio();
            handle(() => saveGameSetting("muted", currentSettings.muted))();
          }
        },
      }
    : undefined,
);
function syncPauseState() {
  if (!adapter?.runtime) return;
  paused = adapter.isPaused();
  const failed = adapter instanceof OptionalCoreAdapter && adapter.failed();
  ($("pause") as HTMLButtonElement).disabled = failed;
  $("pause").textContent = paused ? "Resume" : "Pause";
  adapter.syncResumePrompt();
}
function applyAudio() {
  if (adapter?.runtime)
    adapter.volume(
      currentSettings.muted || (speedEnabled && currentSettings.muteFast)
        ? 0
        : Number(currentSettings.volume),
    );
}
function setSpeedEnabled(enabled: boolean) {
  if (active && !supportsSetting(active.console, "speed")) enabled = false;
  speedEnabled = enabled;
  input("speedToggle").checked = enabled;
  $("speedStatus").textContent = enabled
    ? "On · " + currentSettings.speed + "×"
    : "Off · 1×";
  if (adapter?.runtime)
    adapter.speed(enabled ? Number(currentSettings.speed) : 1);
  applyAudio();
}
function needsCover(game: Game) {
  return Boolean(
    currentSettings.autoCover && !game.cover && !game.coverDismissed,
  );
}
function applySettings(resetSlot = false) {
  currentSettings = effectiveSettings(globalSettings, gameSettings);
  input("speed").value = String(currentSettings.speed);
  $("speedValue").textContent = currentSettings.speed + "×";
  input("volume").value = String(currentSettings.volume);
  if (resetSlot) select("slot").value = String(currentSettings.stateSlot);
  ($("performancePanel") as HTMLDetailsElement).open = Boolean(
    currentSettings.showStats,
  );
  keyboard.release();
  if (adapter?.runtime && active) {
    adapter.touchControls(String(currentSettings.touchControls));
    if (adapter instanceof EmulatorAdapter)
      adapter.performance(currentSettings);
    if (adapter instanceof OptionalCoreAdapter) {
      adapter.layout(String(currentSettings.threeDsLayout));
      adapter.autoCover(needsCover(active));
    }
    if (active.console === "nds")
      adapter.dsLayout(String(currentSettings.dsLayout));
    const bindings = Array.from(
      { length: playerCount(active.console, currentSettings) },
      (_, player) =>
        consoleById(active!.console).buttons.map(
          (b) =>
            (playerCount(active!.console, currentSettings) > 1
              ? "P" + (player + 1) + " "
              : "") +
            b.label +
            ": " +
            keyLabel(currentSettings[bindingId(active!.console, player, b.id)]),
        ),
    ).flat();
    $("controls").textContent =
      bindings.join(" · ") +
      (consoleById(active.console).optionalCore
        ? " · Pause: " +
          keyLabel(currentSettings["hotkey.pause"]) +
          " · Mute: " +
          keyLabel(currentSettings["hotkey.mute"]) +
          " · Press a button on a standard gamepad to connect."
        : "") +
      (supportsSetting(active.console, "speed")
        ? " · Fast-forward: " + keyLabel(currentSettings["hotkey.speed"])
        : "");
  }
  setSpeedEnabled(speedEnabled);
}
async function saveGameSetting(id: string, value: SettingValue) {
  if (!active) return;
  gameSettings = { ...gameSettings, [id]: value };
  await store.put("settings", "game:" + active.id, gameSettings);
}
async function openSettings(game?: Game) {
  const overrides = game
    ? cleanSettings(await store.get("settings", "game:" + game.id))
    : {};
  if (active && adapter?.runtime && !paused) {
    resumeAfterSettings = active.id;
    paused = true;
    keyboard.release();
    adapter.pause(true);
    $("pause").textContent = "Resume";
    await flush();
  }
  settingsPanel.open(game, globalSettings, overrides, async (values) => {
    if (!game && active) {
      const conflicts = bindingConflicts(
        effectiveSettings(values, gameSettings),
        active.console,
      );
      if (conflicts.length) throw Error(conflicts.join(" "));
    }
    await store.put("settings", game ? "game:" + game.id : "global", values);
    if (game) {
      if (active?.id === game.id) gameSettings = values;
    } else globalSettings = values;
    if (!game || active?.id === game.id) applySettings(true);
    notice(game ? "Game settings saved." : "Global settings saved.");
  });
}
$("appSettings").onclick = handle(() => openSettings());
$("gameSettings").onclick = handle(() => openSettings(requireGame()));
$("settingsDialog").addEventListener("close", () => {
  if (
    resumeAfterSettings &&
    active?.id === resumeAfterSettings &&
    adapter?.runtime &&
    !document.hidden
  ) {
    paused = false;
    adapter.pause(false);
    syncPauseState();
    adapter.frame?.contentWindow?.focus();
  }
  resumeAfterSettings = undefined;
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
      const removeCover = iconButton(
        "Remove image",
        "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
        async () => {
          const updated = { ...game, cover: undefined, coverDismissed: true };
          await store.put("games", game.id, updated);
          Object.assign(game, updated);
          notice("Image removed.");
          render();
        },
      );
      removeCover.className = "card-icon remove-cover";
      removeCover.setAttribute("aria-label", "Remove image for " + game.title);
      art.append(image, removeCover);
    } else {
      art.textContent = game.console.toUpperCase();
    }
    if (consoleById(game.console).optionalCore) {
      const badge = document.createElement("span");
      badge.className = "resource-badge";
      badge.textContent = resourceLabel;
      art.append(badge);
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
    actions.className = "toolbar card-actions";
    const play = iconButton("Play", "M8 5v14l11-7z", () => launch(game));
    play.className = "primary";
    const fav = button(game.favorite ? "★" : "☆", async () => {
      game.favorite = !game.favorite;
      await store.put("games", game.id, game);
      render();
    });
    fav.setAttribute("aria-label", "Favorite " + game.title);
    fav.title = game.favorite ? "Remove from favorites" : "Add to favorites";
    fav.setAttribute("aria-pressed", String(game.favorite));
    fav.className = "card-icon";
    actions.append(
      play,
      fav,
      iconButton("Game settings", "M4 7h16M4 17h16M8 4v6M16 14v6", () =>
        openSettings(game),
      ),
      iconButton(
        "Set cover",
        "M3 3h18v18H3zM3 16l6-6 4 4 3-3 5 5M16 7h.01",
        () => {
          coverGame = game;
          input("coverFile").click();
        },
      ),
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
  const selected = Array.from(files);
  const disc = await readPSCue(selected, consoleById("psx").maxBytes);
  for (const file of selected) {
    if (disc?.tracks.includes(file)) continue;
    const cue = disc?.sheet === file ? disc : undefined;
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (
        ((ext === "exe" || ext === "psx") && file.size > 0x200800) ||
        (!cue &&
          !consoles.some(
            (c) => c.extensions.includes(ext) && file.size <= c.maxBytes,
          ))
      )
        throw Error("Unsupported file or ROM too large");
      let bytes: Uint8Array = new Uint8Array(
        await (cue ? new Blob(cue.tracks) : file).arrayBuffer(),
      );
      const c = cue ? consoleById("psx") : identify(file.name, bytes);
      bytes = normalizeRom(c.id, bytes);
      if (
        window.UNBOUND_BUNDLE &&
        !window.UNBOUND_BUNDLE.lock.assets.some(
          (a) => a.path === "cores/" + c.core + "-wasm.data",
        )
      )
        throw Error("This export does not include " + c.name);
      const digest = await hash(bytes);
      const id = cue
        ? await hash(
            new TextEncoder().encode(JSON.stringify([digest, cue.layout])),
          )
        : digest;
      if (games.some((g) => g.id === id)) continue;
      const game: Game = {
        id,
        title: file.name.replace(/\.[^.]+$/, ""),
        console: c.id,
        filename: file.name,
        psxCue: cue?.layout,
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
async function launch(game: Game, backup?: SaveFiles) {
  if (loading) return;
  await exit();
  if (loading) return;
  const sequence = ++launchSequence;
  const cancelled = () => sequence !== launchSequence;
  let instance: EmulatorAdapter | OptionalCoreAdapter | undefined;
  loading = true;
  active = game;
  $("stats").textContent = "";
  paused = false;
  $("pause").textContent = "Pause";
  $("library").hidden = true;
  $("player").hidden = false;
  $("title").textContent = game.title;
  const c = consoleById(game.console);
  $("system").textContent =
    c.name + (c.optionalCore ? " · " + resourceLabel : "");
  $("resourceWarning").hidden = !c.optionalCore && c.id !== "psx";
  $("resourceWarning").textContent =
    c.id === "psx"
      ? c.bios
      : c.optionalCore
        ? "Export your save before exit or restart."
        : "";
  const speedAvailable = supportsSetting(c.id, "speed");
  $("speedControls").hidden = !speedAvailable;
  input("speed").disabled = input("speedToggle").disabled = !speedAvailable;
  input("saveFile").accept = c.optionalCore ? ".ue-save" : "";
  $("slotLabel").hidden = !c.capabilities.states;
  for (const id of ["exportSave", "importSave"])
    ($(id) as HTMLButtonElement).disabled = true;
  for (const id of [
    "saveState",
    "loadState",
    "exportState",
    "importState",
    "slot",
  ]) {
    const unavailable =
      !c.capabilities.states ||
      (!!c.optionalCore && (id === "exportState" || id === "importState"));
    $(id).hidden = unavailable;
    ($(id) as HTMLButtonElement).disabled = unavailable;
  }
  ($("pause") as HTMLButtonElement).disabled = false;
  ($("reset") as HTMLButtonElement).disabled = false;
  $("controls").textContent = c.controls;
  notice("Loading " + c.name + " core…");
  try {
    const overrides = await store.get("settings", "game:" + game.id);
    if (cancelled()) return;
    gameSettings = cleanSettings(overrides);
    currentSettings = effectiveSettings(globalSettings, gameSettings);
    const conflicts = bindingConflicts(currentSettings, game.console);
    if (conflicts.length)
      throw Error(
        conflicts.join(" ") + " Open Game settings to remap these keys.",
      );
    speedEnabled = false;
    const rom = await store.getRom(game.id);
    if (cancelled()) return;
    if (!rom) throw Error("Stored ROM is missing");
    const saved = c.optionalCore
      ? undefined
      : await store.get<Uint8Array>("saves", game.id);
    if (cancelled()) return;
    instance = c.optionalCore
      ? new OptionalCoreAdapter(
          $("screen"),
          Boolean(currentSettings.softwareVertex),
          String(currentSettings.threeDsLayout),
        )
      : new EmulatorAdapter($("screen"), currentSettings);
    adapter = instance;
    if (instance instanceof OptionalCoreAdapter)
      await instance.load(game, rom, backup);
    else await instance.load(game, rom, saved);
    if (cancelled()) {
      instance.dispose();
      return;
    }
    game.lastPlayed = Date.now();
    await store.put("games", game.id, game);
    if (cancelled()) return;
    lastTick = performance.now();
    previousFrames = adapter.frames();
    keyboard.attach(adapter.frame?.contentWindow);
    applySettings(true);
    for (const id of ["exportSave", "importSave"])
      ($(id) as HTMLButtonElement).disabled = false;
    lastBackup = performance.now();
    syncPauseState();
    notice("");
  } catch (e) {
    if (cancelled()) {
      instance?.dispose();
      return;
    }
    keyboard.detach();
    adapter?.dispose();
    adapter = undefined;
    active = undefined;
    $("player").hidden = true;
    $("library").hidden = false;
    throw e;
  } finally {
    if (!cancelled()) loading = false;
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
  if (loading) {
    ++launchSequence;
    loading = false;
    keyboard.detach();
    adapter?.dispose();
    adapter = undefined;
    active = undefined;
    gameSettings = {};
    $("screen").replaceChildren();
    $("player").hidden = true;
    $("library").hidden = false;
    notice("Startup cancelled.");
    render();
    return;
  }
  if (active) {
    keyboard.release();
    adapter?.pause(true);
    paused = true;
    await flush();
    if (needsCover(active) && adapter?.runtime) {
      try {
        const cover = await makeCover(await adapter.screenshot());
        await store.put("games", active.id, { ...active, cover });
        active.cover = cover;
      } catch {
        // A thumbnail failure must not prevent saving or exiting.
      }
    }
    keyboard.detach();
    adapter?.dispose();
    adapter = undefined;
    active = undefined;
    gameSettings = {};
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
  const files = Array.from(input("roms").files!);
  input("roms").value = "";
  await importFiles(files);
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  if (e.dataTransfer) handle(() => importFiles(e.dataTransfer!.files))();
});
input("roms").accept = [
  ...new Set([
    ".cue",
    ...consoles.flatMap((c) => c.extensions.map((e) => "." + e)),
  ]),
].join(",");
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
  const shouldPause = !adapter!.isPaused();
  keyboard.release();
  adapter!.pause(shouldPause);
  syncPauseState();
  await flush();
});
$("reset").onclick = handle(async () => {
  const game = requireGame();
  if (adapter instanceof OptionalCoreAdapter) {
    await launch(game);
    return;
  }
  await flush();
  adapter!.reset();
});
$("fullscreen").onclick = handle(() => $("screen").requestFullscreen());
input("speed").oninput = () => {
  currentSettings.speed = Number(input("speed").value);
  $("speedValue").textContent = currentSettings.speed + "×";
  setSpeedEnabled(speedEnabled);
};
input("speed").onchange = handle(() =>
  saveGameSetting("speed", Number(input("speed").value)),
);
input("speedToggle").onchange = () =>
  setSpeedEnabled(input("speedToggle").checked);
input("volume").oninput = () => {
  currentSettings.volume = Number(input("volume").value);
  applyAudio();
};
input("volume").onchange = handle(() =>
  saveGameSetting("volume", Number(input("volume").value)),
);
$("saveState").onclick = handle(async () => {
  const game = requireGame();
  const current = adapter!,
    slot = select("slot").value,
    id = key();
  const data = current.state();
  const state =
    current instanceof OptionalCoreAdapter
      ? await packSnapshot(game.id, current.buildId, data)
      : stateEnvelope(game, data);
  await store.put("states", id, state);
  if (current === adapter) notice("State saved in slot " + slot);
});
$("loadState").onclick = handle(async () => {
  const game = requireGame(),
    current = adapter!;
  const state = await store.get("states", key());
  if (current !== adapter) return;
  if (!state) throw Error("This slot is empty");
  const data =
    current instanceof OptionalCoreAdapter
      ? await unpackSnapshot(game.id, current.buildId, state)
      : readState(game, state);
  if (current !== adapter) return;
  keyboard.release();
  current.restore(data);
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
  const game = requireGame(),
    current = adapter!;
  if (current instanceof OptionalCoreAdapter) return;
  const file = input("stateFile").files?.[0];
  if (!file) return;
  if (file.size > 130 * 1024 * 1024) throw Error("State file too large");
  const data = readState(game, JSON.parse(await file.text()));
  if (current !== adapter) return;
  current.restore(data);
  notice("State imported");
  input("stateFile").value = "";
});
$("exportSave").onclick = handle(async () => {
  const game = requireGame();
  if (adapter instanceof OptionalCoreAdapter) {
    const bytes = await encodeBackup(game, adapter.manualSave());
    download(game.title + ".ue-save", bytes);
    return;
  }
  await flush();
  const data = adapter!.save();
  if (!data?.length) throw Error("This game has not produced a cartridge save");
  download(game.title + ".sav", new Uint8Array(data));
});
$("importSave").onclick = () => input("saveFile").click();
input("saveFile").onchange = handle(async () => {
  const game = requireGame();
  const file = input("saveFile").files?.[0];
  input("saveFile").value = "";
  if (!file) return;
  if (adapter instanceof OptionalCoreAdapter) {
    const current = adapter;
    if (file.size > maxBackupBytes) throw Error("Save too large.");
    const files = await decodeBackup(
      game,
      new Uint8Array(await file.arrayBuffer()),
    );
    if (current !== adapter || active !== game || loading) return;
    if (!confirm("Restart with this save? Unsaved progress will be lost."))
      return;
    await launch(game, files);
    return;
  }
  if (file.size > 16 * 1024 * 1024) throw Error("Save too large");
  const current = adapter;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (active !== game || adapter !== current || loading) return;
  validateSave(bytes);
  if (
    game.console === "psx" &&
    (bytes.length !== 131072 || bytes[0] !== 77 || bytes[1] !== 67)
  )
    throw Error("Choose a raw 128 KiB PS1 memory card.");
  if (
    !confirm(
      game.console === "psx"
        ? "Replace this game's memory card and restart?"
        : "Replace the cartridge save and restart this game?",
    )
  )
    return;
  await flush();
  keyboard.detach();
  adapter!.dispose();
  adapter = undefined;
  active = undefined;
  await store.put("saves", game.id, bytes);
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
  for (const c of consoles.filter(
    (item, index) =>
      consoles.findIndex((other) => other.core === item.core) === index,
  )) {
    if (!lock.assets.some((a) => a.path === "cores/" + c.core + "-wasm.data"))
      continue;
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.value = c.core;
    check.onchange = handle(exportSize);
    // Preserve the six-console default for existing standalone exports.
    check.checked =
      !c.optionalCore && (c.id !== "psx" || !!window.UNBOUND_BUNDLE);
    label.append(
      check,
      document.createTextNode(
        consoles
          .filter((other) => other.core === c.core)
          .map((other) => other.name)
          .join(" / ") + (c.optionalCore ? " · " + resourceLabel : ""),
      ),
    );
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
  const now = performance.now();
  const elapsed = Math.max(0.001, (now - lastTick) / 1000);
  // Always advance the clock, including library and startup time.
  lastTick = now;
  if (active && adapter?.runtime && !loading && !$("player").hidden) {
    syncPauseState();
    if (!paused) active.playtime += elapsed;
    const frames = adapter.frames();
    $("stats").textContent =
      consoleById(active.console).core +
      (consoleById(active.console).optionalCore
        ? " · " + resourceLabel + "\nRender ticks: "
        : " · EmulatorJS 4.2.3\nFrames executed: ") +
      frames +
      "\nFrames / second: " +
      Math.round(Math.max(0, frames - previousFrames) / elapsed);
    previousFrames = frames;
  }
}, 1000);
setInterval(
  handle(async () => {
    if (
      !active ||
      performance.now() - lastBackup <
        Number(currentSettings.saveInterval) * 1000
    )
      return;
    await flush();
    lastBackup = performance.now();
  }),
  1000,
);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && adapter?.runtime) {
    keyboard.release();
    if (currentSettings.pauseHidden) {
      paused = true;
      adapter.pause(true);
      $("pause").textContent = "Resume";
    }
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
    globalSettings = cleanSettings(await store.get("settings", "global"));
    applySettings(true);
    ($("appSettings") as HTMLButtonElement).disabled = false;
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
