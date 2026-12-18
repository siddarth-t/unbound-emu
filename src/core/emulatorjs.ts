import type { CoreAdapter, Game } from "./types";
import { psTrackName } from "./playstation";
import { consoleById } from "../registry";
import { getLock, forCores, assetBytes, byteBuffer } from "../assets";
import type { SettingValues } from "../settings";
import type { ConsoleId } from "./types";
import { performanceOptions } from "./performance";
interface Runtime {
  gameManager: {
    getSaveFile(): Uint8Array | null;
    simulateInput(player: number, button: number, value: number): void;
    getCoreOptions(): string;
    setVariable(name: string, value: string): void;
    getState(): Uint8Array;
    screenshot(): Promise<Uint8Array>;
    loadState(d: Uint8Array): void;
    restart(): void;
    writeFile(p: string, d: Uint8Array): void;
    getSaveFilePath(): string;
    loadSaveFiles(): void;
    setFastForwardRatio(n: number): void;
    toggleFastForward(n: number): void;
    functions: { getFrameNum(): number };
  };
  toggleVirtualGamepad(enabled: boolean): void;
  paused: boolean;
  Module?: {
    AL?: {
      currentCtx?: {
        audioCtx?: AudioContext;
        sources?: { gain?: { context?: AudioContext } }[];
      };
    };
  };
  pause(dontUpdate?: boolean): void;
  play(dontUpdate?: boolean): void;
  setVolume(n: number): void;
}
export class EmulatorAdapter implements CoreAdapter {
  frame?: HTMLIFrameElement;
  private abort = new AbortController();
  urls: string[] = [];
  runtime?: Runtime;
  cancel?: () => void;
  private resumePrompt?: HTMLButtonElement;
  private console?: ConsoleId;
  constructor(
    private host: HTMLElement,
    private settings: SettingValues = {},
  ) {}
  async load(game: Game, rom: Uint8Array, save?: Uint8Array) {
    const manifest = consoleById(game.console);
    this.console = game.console;
    const assets = forCores((await getLock(this.abort.signal)).assets, [
      manifest.core,
    ]);
    const paths: Record<string, string> = {};
    for (const asset of assets) {
      const bytes = await assetBytes(asset, this.abort.signal);
      const mime = asset.path.endsWith(".js")
        ? "text/javascript"
        : asset.path.endsWith(".css")
          ? "text/css"
          : "application/octet-stream";
      const url = URL.createObjectURL(
        new Blob([byteBuffer(bytes)], { type: mime }),
      );
      this.urls.push(url);
      paths[asset.path.split("/").pop()!] = url;
    }
    const romUrl =
      game.console === "psx"
        ? "game"
        : URL.createObjectURL(new Blob([byteBuffer(rom)]));
    if (game.console !== "psx") this.urls.push(romUrl);
    const frame = document.createElement("iframe");
    this.frame = frame;
    frame.title = game.title;
    frame.allow = "autoplay; fullscreen; gamepad";
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-downloads",
    );
    frame.srcdoc =
      '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src blob: data:; script-src blob: \'unsafe-inline\' \'unsafe-eval\'; style-src blob: \'unsafe-inline\'; connect-src blob: data:; img-src blob: data:; worker-src blob:; media-src blob: data:"><style>html,body,#game{margin:0;width:100%;height:100%;background:#08060b}</style></head><body><div id="game"></div></body></html>';
    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(Error("Core startup timed out. Exit and try another ROM.")),
        45000,
      );
      this.cancel = () => {
        clearTimeout(timer);
        reject(Error("Core startup cancelled"));
      };
      frame.onload = () => {
        if (this.abort.signal.aborted) return;
        const w = frame.contentWindow as Window & {
          EmulatorJS: new (
            el: string,
            config: unknown,
          ) => Runtime & { on(name: string, cb: () => void): void };
        };
        // Upstream may request an optional screen wake lock without catching denial.
        // Restricted embeds and headless browsers can refuse it; gameplay still works.
        w.addEventListener("unhandledrejection", (event) => {
          const reason = event.reason;
          if (
            reason?.name === "NotAllowedError" &&
            /wake[ -]?lock/i.test(reason.message)
          )
            event.preventDefault();
        });
        const getGamepads = w.navigator.getGamepads?.bind(w.navigator);
        Object.defineProperty(w.navigator, "getGamepads", {
          value: () => {
            try {
              return getGamepads?.() || [];
            } catch {
              return [];
            }
          },
        });
        const doc = frame.contentDocument!;
        const css = doc.createElement("link");
        css.rel = "stylesheet";
        css.href = paths["emulator.min.css"];
        doc.head.append(css);
        const script = doc.createElement("script");
        script.src = paths["emulator.min.js"];
        script.onerror = () => {
          clearTimeout(timer);
          reject(Error("Runtime failed to load"));
        };
        script.onload = () => {
          if (this.abort.signal.aborted) return;
          try {
            // Keep upstream downloads inside the verified local asset set.
            const proto = w.EmulatorJS.prototype as unknown as {
              downloadFile: (
                path: string,
                cb: unknown,
                absolute: boolean,
                opts: { responseType?: string; method?: string },
              ) => Promise<unknown>;
            };
            proto.downloadFile = async (path, _cb, absolute, opts) => {
              try {
                const url = absolute ? path : paths[path.split("/").pop()!];
                if (!url || !url.startsWith("blob:")) return -1;
                if (opts.method === "HEAD") return { headers: {} };
                const r = await fetch(url);
                let data: unknown =
                  opts.responseType === "text"
                    ? await r.text()
                    : await r.arrayBuffer();
                if (typeof data === "string") {
                  try {
                    data = JSON.parse(data);
                  } catch {}
                }
                return { data, headers: {} };
              } catch {
                return -1;
              }
            };
            // Preserve a meaningful suffix and avoid a second full-disc Blob/fetch.
            if (game.console === "psx") {
              Object.assign(proto, {
                async downloadRom(this: {
                  fileName: string;
                  gameManager: Runtime["gameManager"];
                }) {
                  if (game.psxCue) {
                    let offset = 0;
                    for (const [index, size] of game.psxCue.sizes.entries()) {
                      this.gameManager.writeFile(
                        "/" + psTrackName(index),
                        rom.subarray(offset, offset + size),
                      );
                      offset += size;
                    }
                    this.fileName = "disc.cue";
                    this.gameManager.writeFile(
                      "/disc.cue",
                      new TextEncoder().encode(game.psxCue.text),
                    );
                  } else {
                    const ext = game.filename.split(".").pop()!.toLowerCase();
                    this.fileName =
                      "disc." +
                      (["iso", "bin", "chd"].includes(ext) ? ext : "exe");
                    this.gameManager.writeFile("/" + this.fileName, rom);
                  }
                  rom = new Uint8Array();
                },
              });
            }
            const e = new w.EmulatorJS("#game", {
              system: manifest.core,
              controlScheme:
                game.console === "genesis"
                  ? "segaMD"
                  : ["gb", "gbc"].includes(game.console)
                    ? "gb"
                    : game.console,
              disableCue: true,
              gameUrl: romUrl,
              gameName: game.id,
              dataPath: "./",
              filePaths: paths,
              startOnLoad: true,
              threads: false,
              disableDatabases: true,
              disableLocalStorage: true,
              defaultOptions: {
                ...performanceOptions(game.console, this.settings),
                ...(["gb", "gbc"].includes(game.console)
                  ? {
                      mgba_gb_model:
                        game.console === "gb" ? "Game Boy" : "Game Boy Color",
                      mgba_use_bios: "OFF",
                    }
                  : {}),
                "save-save-interval": 0,
                fastForward: "disabled",
              },
              volume: 0.7,
              backgroundColor: "#08060b",
              color: "#b784ed",
              buttonOpts: {
                settings: { visible: false },
                gamepad: { visible: false },
                mute: { visible: false },
                unmute: { visible: false },
                volumeSlider: { visible: false },
                playPause: { visible: false },
                play: { visible: false },
                pause: { visible: false },
                restart: { visible: false },
                exitEmulation: { visible: false },
                quickSave: { visible: false },
                quickLoad: { visible: false },
                contextMenu: { visible: false },
                netplay: { visible: false },
                cheat: { visible: false },
                saveState: { visible: false },
                loadState: { visible: false },
                saveSavFiles: { visible: false },
                loadSavFiles: { visible: false },
              },
            });
            e.on("start", () => {
              if (this.abort.signal.aborted) {
                e.pause(true);
                return;
              }
              try {
                this.runtime = e;
                if (save) {
                  e.gameManager.writeFile(
                    e.gameManager.getSaveFilePath(),
                    save,
                  );
                  e.gameManager.loadSaveFiles();
                  e.gameManager.restart();
                }
                clearTimeout(timer);
                this.cancel = undefined;
                resolve();
              } catch (err) {
                clearTimeout(timer);
                reject(err);
              }
            });
          } catch (err) {
            clearTimeout(timer);
            reject(err);
          }
        };
        doc.body.append(script);
      };
    });
    this.host.replaceChildren(frame);
    await ready;
    this.abort.signal.throwIfAborted();
    frame.contentWindow?.focus();
    this.syncResumePrompt();
  }
  private get core() {
    if (!this.runtime) throw Error("Core is not ready");
    return this.runtime;
  }
  private audioContexts(): AudioContext[] {
    const context = this.runtime?.Module?.AL?.currentCtx;
    return [
      ...new Set(
        [
          context?.audioCtx,
          ...(context?.sources || []).map((s) => s.gain?.context),
        ].filter((c): c is AudioContext => !!c),
      ),
    ];
  }
  isPaused() {
    return (
      !!this.runtime?.paused ||
      this.audioContexts().some((c) => c.state === "suspended")
    );
  }
  syncResumePrompt() {
    const suspended = this.audioContexts().some((c) => c.state === "suspended");
    if (!suspended) {
      this.resumePrompt?.remove();
      this.resumePrompt = undefined;
      return;
    }
    if (this.resumePrompt || !this.frame?.contentDocument) return;
    const button = this.frame.contentDocument.createElement("button");
    button.textContent = "Click to start / resume game";
    button.dataset.resumeGame = "";
    button.style.cssText =
      "position:fixed;inset:40% 15% auto;z-index:2147483647;padding:18px;background:#c4a0f2;color:#0e0c12;border:0;border-radius:8px;font:18px sans-serif;cursor:pointer";
    button.onclick = () => this.pause(false);
    this.frame.contentDocument.body.append(button);
    this.resumePrompt = button;
  }
  pause(paused: boolean) {
    // dontUpdate preserves our hidden upstream buttons.
    if (paused) this.core.pause(true);
    else {
      // Resume audio directly in the click handler, including in restricted embeds.
      for (const context of this.audioContexts()) {
        if (context.state === "suspended")
          void context
            .resume()
            .then(() => this.syncResumePrompt())
            .catch(() => this.syncResumePrompt());
      }
      this.core.play(true);
    }
    this.syncResumePrompt();
  }
  reset() {
    this.core.gameManager.restart();
  }
  save() {
    const data = this.core.gameManager.getSaveFile();
    return data ? new Uint8Array(data) : null;
  }
  state() {
    return new Uint8Array(this.core.gameManager.getState());
  }
  restore(data: Uint8Array) {
    this.core.gameManager.loadState(data);
  }
  volume(value: number) {
    this.core.setVolume(value);
  }
  speed(value: number) {
    this.core.gameManager.setFastForwardRatio(value);
    this.core.gameManager.toggleFastForward(value === 1 ? 0 : 1);
  }
  async screenshot(): Promise<Blob> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const data = await Promise.race([
        this.core.gameManager.screenshot(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error("Screenshot timed out")), 2500);
        }),
      ]);
      return new Blob([new Uint8Array(data)], { type: "image/png" });
    } finally {
      clearTimeout(timer);
    }
  }
  input(button: number, down: boolean, player = 0) {
    this.core.gameManager.simulateInput(
      player,
      button,
      down ? (button >= 16 && button <= 23 ? 0x7fff : 1) : 0,
    );
  }
  touchControls(mode: string) {
    const touch =
      navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
    this.core.toggleVirtualGamepad(mode === "on" || (mode === "auto" && touch));
  }
  performance(settings: SettingValues) {
    // N64 resolution is configured before renderer startup; apply it on next launch.
    if (!this.console || this.console === "n64") return;
    const supported = new Set(
      this.core.gameManager
        .getCoreOptions()
        .split("\n")
        .map((line) => line.split("|")[0]),
    );
    for (const [key, value] of Object.entries(
      performanceOptions(this.console, settings),
    )) {
      if (supported.has(key)) this.core.gameManager.setVariable(key, value);
    }
  }
  dsLayout(value: string) {
    if (
      !this.core.gameManager.getCoreOptions().includes("desmume_screens_layout")
    )
      throw Error("This DS core does not expose screen layout controls.");
    this.core.gameManager.setVariable("desmume_screens_layout", value);
  }
  frames() {
    return this.core.gameManager.functions.getFrameNum();
  }
  dispose() {
    this.abort.abort();
    this.cancel?.();
    this.cancel = undefined;
    try {
      this.runtime?.pause(true);
    } catch {}
    this.resumePrompt?.remove();
    this.resumePrompt = undefined;
    this.frame?.remove();
    this.runtime = undefined;
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }
}
