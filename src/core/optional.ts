import {
  cardName,
  collectPandaSave,
  installPandaSave,
  type SaveFiles,
} from "../manual-save";
import { readStandardPad } from "./standard-pad";
import { CoverCapture } from "../cover";
import { connectPandaAudio, createPandaClock } from "./panda";
import { createGameCubeAudio } from "./gamecube-audio";
import type { Game } from "./types";
import { assetBytes, getLock, byteBuffer } from "../assets";
import { consoleById } from "../registry";

// Panda3DS and Gecko expose fewer features than EmulatorJS. Unsupported
// operations fail explicitly; no synthetic save data is ever produced.
export class OptionalCoreAdapter {
  frame?: HTMLIFrameElement;
  buildId = "";
  private abort = new AbortController();
  runtime?: { paused: boolean };
  private urls: string[] = [];
  private win?: any;
  private cover?: CoverCapture;
  private cancel?: () => void;
  constructor(
    private host: HTMLElement,
    private softwareVertex = false,
    private screenLayout = "vertical",
  ) {}
  async load(game: Game, rom: Uint8Array, backup?: SaveFiles) {
    const core = consoleById(game.console).core;
    const assets = (await getLock(this.abort.signal)).assets;
    const get = async (suffix: string, mime: string) => {
      const asset = assets.find((a) => a.path === `cores/${core}-${suffix}`);
      if (!asset)
        throw Error(
          "This build is missing the console engine. Use an export that includes it or run scripts/prepare-optional.mjs and rebuild.",
        );
      if (suffix === "wasm.data") this.buildId = asset.sha256;
      const url = URL.createObjectURL(
        new Blob([byteBuffer(await assetBytes(asset, this.abort.signal))], {
          type: mime,
        }),
      );
      this.urls.push(url);
      return url;
    };
    const js = await get("loader.js", "text/javascript");
    const wasm = await get("wasm.data", "application/wasm");
    const frame = (this.frame = document.createElement("iframe"));
    frame.title = game.title + " player";
    frame.setAttribute("aria-busy", "true");
    frame.allow = "autoplay; fullscreen; gamepad";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    frame.srcdoc =
      '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#08060b;color:#e5c5ff;height:100%;font:14px sans-serif}canvas{display:block;max-width:100%;max-height:100%;margin:auto;object-fit:contain}#status{position:absolute;bottom:0;left:0;background:#20132eee;padding:8px;pointer-events:none}#status:empty{display:none}</style></head><body><div id="status">Starting game…</div></body></html>';
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(
        () =>
          finish(
            Error(
              "Game startup timed out. This device or game may be unsupported.",
            ),
          ),
        60000,
      );
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.cancel = undefined;
        error ? reject(error) : resolve();
      };
      this.cancel = () => finish(Error("Startup cancelled"));
      frame.onload = () => {
        if (this.abort.signal.aborted) return;
        frame.onload = null;
        const w = (this.win = frame.contentWindow as any);
        const d = frame.contentDocument!;
        w.unbound = {
          rom,
          backup,
          cardName,
          installPandaSave,
          screenLayout: this.screenLayout,
          filename: game.filename,
          wasm,
          js,
          core,
          paused: false,
          frames: 0,
          speed: 1,
          clock: createPandaClock(),
          connectPandaAudio,
          pollPad: () => this.pollPad(),
          logs: [],
          softwareVertex: this.softwareVertex,
          started: () => finish(),
        };
        backup = undefined;
        rom = new Uint8Array(); // Ownership now belongs to the iframe runtime.
        w.unbound.fail = (message: string) => {
          if (this.abort.signal.aborted) return;
          const detail = w.unbound.contextLost
            ? "The graphics context reset after the earlier shader check."
            : w.unbound.shaderError || w.unbound.logs.slice(-8).join("\n");
          if (detail) message += "\n" + detail;
          else
            message +=
              core === "gecko"
                ? "\nGameCube engine trapped without a detailed diagnostic. Large images may exceed available memory."
                : "\nNo shader/compiler log was captured.";
          w.unbound.audio?.pause(true);
          w.unbound.failed = true;
          w.unbound.paused = true;
          d.getElementById("status")!.style.cssText =
            "white-space:pre-wrap;max-height:35%;overflow:auto;pointer-events:auto";
          d.getElementById("status")!.textContent =
            "Engine stopped [diagnostics 2]: " +
            message +
            ". Use Restart to retry, or exit and try another game.";
          finish(Error(message));
        };
        w.addEventListener("error", (e: ErrorEvent) =>
          w.unbound.fail(e.message),
        );
        w.addEventListener("unhandledrejection", (e: PromiseRejectionEvent) =>
          w.unbound.fail(String(e.reason)),
        );
        const script = d.createElement("script");
        script.type = "module";
        script.textContent = `
const u = window.unbound;
const status = document.getElementById('status');
const log = message => { u.logs.push(String(message).slice(0,4096)); if(u.logs.length>40)u.logs.shift(); };
if(u.core === 'panda3ds' && window.WebGL2RenderingContext) {
  const proto=WebGL2RenderingContext.prototype, compile=proto.compileShader;
  proto.compileShader=function(shader) {
    compile.call(this,shader);
    if(!this.getShaderParameter(shader,this.COMPILE_STATUS)) {u.shaderError=this.getShaderInfoLog(shader)||('Shader compilation failed without a driver log. WebGL context lost: '+this.isContextLost()+'; GL error: 0x'+this.getError().toString(16));log(u.shaderError);}
  };
}

try {
if(u.core === 'gecko') {
  // Rust panic hooks report the actual cause through console.error before
  // WebAssembly raises the otherwise uninformative unreachable trap.
  for (const level of ['error','warn']) {
    const original=console[level].bind(console);
    console[level]=(...args)=>{log(args.map(value=>String(value)).join(' '));original(...args);};
  }
  const style=document.createElement('style');style.textContent='canvas{width:100vw;height:100vh}';document.head.append(style);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => raf(function tick(time) {
    if(u.failed) return;
    if(u.paused) { raf(tick); return; }
    u.pollPad();
    u.frames++; callback(time);
    if (u.canvas) u.capture?.(u.canvas,false);
    if(u.audio && u.engine) { u.audio.push(u.engine.take_audio(),u.engine.audio_sample_rate()); u.timings=u.engine.frame_timings(); }
  });
  const core = await import(u.js);
  await core.default({module_or_path: u.wasm});
  u.engine=core;
  if(core.take_audio) { u.audio=(${createGameCubeAudio.toString()})(); }
  core.set_perf_overlay?.(false);
  if(u.backup && !core.export_card) throw Error("Update the GameCube engine to import saves.");
  core.start_emulator(u.rom, u.filename, undefined, u.backup?.get(u.cardName));
  u.backup=null;
  u.rom = null; // The rebuilt engine owns its disc bytes; release the JS copy.
  const ready = setInterval(() => {
    const canvas = document.querySelector('canvas');
    if(canvas) { u.canvas=canvas; clearInterval(ready); canvas.tabIndex=0; canvas.focus(); status.textContent=''; u.started(); }
  }, 100);
} else {
  const canvas = document.createElement('canvas'); canvas.id='gl'; canvas.width=u.screenLayout==='horizontal'?720:400; canvas.height=u.screenLayout==='horizontal'?240:480; canvas.tabIndex=0; document.body.append(canvas);
  canvas.addEventListener('webglcontextlost',()=>{u.contextLost=true;u.fail('WebGL graphics context was lost. The browser or graphics driver reset it; reopen the game to retry.');});
  const M = window.Module = { noInitialRun:true, locateFile:()=>u.wasm, print:log, printErr:message=>{log(message);console.warn(message)}, onAbort:message=>u.fail(String(message)), onRuntimeInitialized:()=>{
    try {
      // This pinned build exports miniaudio's notification with C++ linkage,
      // while its WebAudio unlock handler calls the plain C name.
      if (typeof M._ma_device__on_notification_unlocked !== 'function') {
        const notify = M.__Z35ma_device__on_notification_unlockedP9ma_device;
        if (typeof notify !== 'function') throw Error('3DS audio notification export is missing');
        M._ma_device__on_notification_unlocked = notify;
      }
      if(u.softwareVertex) {
        M.FS.mkdirTree('/libsdl/Alber');
        M.FS.writeFile('/libsdl/Alber/config.toml', ['[GPU]', 'AccelerateShaders = false', 'UseUbershaders = false', ''].join(String.fromCharCode(10)));
      }
      if(!M._web_init(1,canvas.width,canvas.height)) throw Error('WebGL2 initialization failed');
      u.applyLayout=layout=>{ const horizontal=layout==='horizontal', normalized=horizontal?'horizontal':'vertical'; if(u.appliedLayout===normalized)return; M._web_touch(0,0,0);const width=horizontal?720:400,height=horizontal?240:480;if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;M._web_layout(width,height,horizontal?2:0,horizontal?400/720:0.5);u.appliedLayout=normalized;};
      u.applyLayout(u.screenLayout);
      const path='/game.'+u.filename.split('.').pop().toLowerCase();
      M.FS.writeFile(path,u.rom,{canOwn:true});
      u.romBufferShared=M.FS.lookupPath(path).node.contents.buffer===u.rom.buffer;
      u.rom=null;
      if(u.backup) u.installPandaSave(M.FS,u.backup);
      u.backup=null;
      if(!M.ccall('web_load','number',['string'],[path])) throw Error('Game rejected; use decrypted 3DS files or 3DSX homebrew');
      u.module=M;
      u.audio=u.connectPandaAudio(window.miniaudio);
      const rect=()=>[0,1,2,3].map(i=>M._web_layout_rect(i));
      const touch=(event,down)=>{ const r=canvas.getBoundingClientRect(),b=rect(),x=(event.clientX-r.left)*canvas.width/r.width,y=(event.clientY-r.top)*canvas.height/r.height;
        if(!down) M._web_touch(0,0,0); else if(x>=b[0]&&x<b[0]+b[2]&&y>=b[1]&&y<b[1]+b[3]) M._web_touch(Math.floor((x-b[0])*320/b[2]),Math.floor((y-b[1])*240/b[3]),1); else M._web_touch(0,0,0); };
      canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);touch(e,true)};
      canvas.onpointermove=e=>{if(e.buttons)touch(e,true)};
      canvas.onpointerup=e=>touch(e,false); canvas.onpointercancel=e=>touch(e,false); canvas.onlostpointercapture=e=>touch(e,false);
      const runFrame=()=>{
        if(!M._web_frame())throw Error('Core stopped');
        u.frames++;
      };
      const step=time=>{
        if(u.failed)return;
        if(!u.paused) {
          try {
            u.pollPad();
            const before=u.frames;
            u.clock.step(time,u.speed,runFrame);
            if(u.frames!==before) u.capture?.(canvas,true);
          }
          catch(e){u.fail(String(e));return;}
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step); canvas.focus(); status.textContent=''; u.started();
    }catch(e){u.fail(String(e));}
  }};
  const script=document.createElement('script'); script.src=u.js; script.onerror=()=>u.fail('Cannot load 3DS engine'); document.body.append(script);
}
}catch(e){u.fail(String(e));}
`;
        d.body.append(script);
      };
      this.host.replaceChildren(frame);
    });
    this.abort.signal.throwIfAborted();
    this.runtime = { paused: false };
    frame.setAttribute("aria-busy", "false");
  }
  isPaused() {
    return !!this.win?.unbound?.paused;
  }
  failed() {
    return !!this.win?.unbound?.failed;
  }
  layout(value: string) {
    if (this.win?.unbound?.core === "panda3ds" && !this.failed())
      this.win.unbound.applyLayout?.(value);
  }
  pause(value: boolean) {
    if (this.win?.unbound && !this.failed()) {
      if (value) this.pollPad(true);
      this.win.unbound.paused = value;
      this.win.unbound.clock.reset();
      this.win.unbound.audio?.pause(value);
    }
  }
  syncResumePrompt() {}
  frames() {
    return this.win?.unbound?.frames || 0;
  }
  private held = new Set<number>();
  private keys = new Set<number>();
  private padButtons = new Set<number>();
  private padX = 0;
  private padY = 0;
  private padUnavailable = false;
  private pollPad(release = false) {
    const u = this.win?.unbound;
    if (!u || !this.runtime || u.failed) return;
    let pad: Gamepad | undefined;
    if (
      !release &&
      !this.padUnavailable &&
      document.hasFocus() &&
      !document.hidden
    ) {
      try {
        pad = navigator
          .getGamepads?.()
          .find(
            (p): p is Gamepad => !!p?.connected && p.mapping === "standard",
          );
      } catch {
        // Embeds may deny gamepad access. Keep keyboard input working.
        this.padUnavailable = true;
      }
    }
    if (!pad && !this.padButtons.size && !this.padX && !this.padY) return;
    const { buttons, circleX, circleY } = pad
      ? readStandardPad(u.core === "panda3ds", pad)
      : { buttons: new Set<number>(), circleX: 0, circleY: 0 };
    for (const key of this.padButtons)
      if (!buttons.has(key) && !this.keys.has(key)) this.sendInput(key, false);
    for (const key of buttons)
      if (!this.padButtons.has(key) && !this.keys.has(key))
        this.sendInput(key, true);
    this.padButtons = buttons;
    if (this.padX !== circleX || this.padY !== circleY) {
      this.padX = circleX;
      this.padY = circleY;
      this.updateCircle();
    }
  }
  private updateCircle() {
    const x = Number(this.held.has(65539)) - Number(this.held.has(65538));
    const y = Number(this.held.has(65536)) - Number(this.held.has(65537));
    this.win?.unbound.module?._web_circle(
      x ? x * 156 : this.padX,
      y ? y * 156 : this.padY,
    );
  }
  input(button: number, down: boolean) {
    down ? this.keys.add(button) : this.keys.delete(button);
    if (!this.padButtons.has(button)) this.sendInput(button, down);
  }
  private sendInput(button: number, down: boolean) {
    const u = this.win?.unbound;
    if (!u) return;
    if (down) u.audio?.resume();
    if (u.core === "panda3ds") {
      if (button < 65536) u.module?._web_key(button, down ? 1 : 0);
      else {
        down ? this.held.add(button) : this.held.delete(button);
        this.updateCircle();
      }
    } else {
      const codes = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "KeyX",
        "KeyZ",
        "KeyC",
        "KeyV",
        "Enter",
        "KeyA",
        "KeyS",
        "KeyD",
        "KeyI",
        "KeyK",
        "KeyJ",
        "KeyL",
        "KeyT",
        "KeyG",
        "KeyF",
        "KeyH",
      ];
      down ? this.held.add(button) : this.held.delete(button);
      const send = (index: number, pressed: boolean) => {
        const code = codes[index];
        if (!code) return;
        const event = new this.win.KeyboardEvent(
          pressed ? "keydown" : "keyup",
          {
            code,
            key: code,
            bubbles: true,
          },
        );
        Object.defineProperty(event, "unboundForwarded", { value: true });
        this.frame?.contentDocument
          ?.querySelector("canvas")
          ?.dispatchEvent(event);
      };
      const axis = [
        [0, 1],
        [2, 3],
        [16, 17],
        [18, 19],
      ].find((pair) => pair.includes(button));
      if (axis) {
        for (const key of axis) send(key, false);
        const held = axis.filter((key) => this.held.has(key));
        if (held.length === 1) send(held[0], true);
      } else send(button, down);
    }
  }
  manualSave(): SaveFiles {
    const u = this.win?.unbound;
    if (u?.core === "panda3ds") return collectPandaSave(u.module.FS);
    if (!u?.engine?.export_card)
      throw Error("Update the GameCube engine to export saves.");
    return new Map([[cardName, u.engine.export_card()]]);
  }
  // Periodic cartridge backups only apply to the standard engines.
  save() {
    return null;
  }
  state(): Uint8Array {
    const u = this.win?.unbound;
    if (!u?.engine?.save_snapshot || u.failed)
      throw Error("GameCube state capture is unavailable.");
    return new Uint8Array(u.engine.save_snapshot());
  }
  restore(data: Uint8Array) {
    const u = this.win?.unbound;
    if (!u?.engine?.restore_snapshot || u.failed)
      throw Error("GameCube state loading is unavailable.");
    u.audio?.pause(true);
    try {
      u.engine.restore_snapshot(data);
    } catch (error) {
      u.fail("Could not restore this state. " + String(error));
      throw error;
    } finally {
      if (!u.paused) u.audio?.pause(false);
    }
  }
  reset() {
    throw Error("Exit and reopen this game to restart");
  }
  volume(value: number) {
    this.win?.unbound?.audio?.volume(value);
  }
  speed(value: number) {
    const u = this.win?.unbound;
    if (u?.core === "panda3ds" && u.speed !== value) {
      u.speed = value;
      u.clock.reset();
    }
  }
  touchControls(_value: string) {}
  dsLayout(_value: string) {}
  autoCover(enabled: boolean) {
    if (enabled) this.cover ??= new CoverCapture();
    else this.cover = undefined;
    if (this.win) this.win.unbound.capture = this.cover?.sample;
  }
  async screenshot(): Promise<Blob> {
    if (!this.cover) throw Error("Cover capture disabled");
    return this.cover.screenshot();
  }
  dispose() {
    this.autoCover(false);
    this.abort.abort();
    this.cancel?.();
    this.pause(true);
    this.win?.unbound?.audio?.close();
    this.frame?.remove();
    this.win = undefined;
    this.runtime = undefined;
    this.held.clear();
    this.padButtons.clear();
    this.keys.clear();
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }
}
