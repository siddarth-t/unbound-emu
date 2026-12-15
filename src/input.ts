import { consoleById } from "./registry";
import { supportsSetting, hotkeys, type SettingValues } from "./settings";
import type { ConsoleId } from "./core/types";
import { playerCount, bindingId } from "./multiplayer";
interface InputSession {
  console: ConsoleId;
  settings: SettingValues;
  paused: boolean;
  input: (button: number, down: boolean, player?: number) => void;
  hotkey: (action: string) => void;
}
export class KeyboardInput {
  private targets: Window[] = [];
  private held = new Map<string, { button: number; player: number }>();
  constructor(private session: () => InputSession | undefined) {}
  attach(frame?: Window | null) {
    this.detach();
    this.targets = [window, ...(frame ? [frame] : [])];
    for (const w of this.targets) {
      w.addEventListener("keydown", this.down, true);
      w.addEventListener("keyup", this.up, true);
      w.addEventListener("blur", this.release);
    }
  }
  detach() {
    this.release();
    for (const w of this.targets) {
      w.removeEventListener("keydown", this.down, true);
      w.removeEventListener("keyup", this.up, true);
      w.removeEventListener("blur", this.release);
    }
    this.targets = [];
  }
  release = () => {
    const session = this.session();
    for (const button of this.held.values())
      session?.input(button.button, false, button.player);
    this.held.clear();
  };
  private blocked(event: KeyboardEvent) {
    const target = event.target as Element | null;
    return (
      !!document.querySelector("dialog[open]") ||
      !!target?.closest?.("input,select,textarea,[contenteditable=true]")
    );
  }
  private down = (event: KeyboardEvent) => {
    if (
      (event as KeyboardEvent & { unboundForwarded?: boolean }).unboundForwarded
    )
      return;
    const s = this.session();
    if (
      !s ||
      this.blocked(event) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    const hotkey = hotkeys.find(
      (h) =>
        s.settings[h.id] === event.code && supportsSetting(s.console, h.id),
    );
    const button = Array.from(
      { length: playerCount(s.console, s.settings) },
      (_, player) =>
        consoleById(s.console).buttons.map((b) => ({ ...b, player })),
    )
      .flat()
      .find(
        (b) => s.settings[bindingId(s.console, b.player, b.id)] === event.code,
      );
    const insideFrame = event.currentTarget !== window;
    if (!hotkey && !button && !insideFrame) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (hotkey) {
      s.hotkey(hotkey.id);
      return;
    }
    if (button && !s.paused) {
      this.held.set(event.code, {
        button: button.input,
        player: button.player,
      });
      s.input(button.input, true, button.player);
    }
  };
  private up = (event: KeyboardEvent) => {
    if (
      (event as KeyboardEvent & { unboundForwarded?: boolean }).unboundForwarded
    )
      return;
    const s = this.session();
    const button = this.held.get(event.code);
    if (button !== undefined) {
      event.preventDefault();
      event.stopImmediatePropagation();
      s?.input(button.button, false, button.player);
      this.held.delete(event.code);
    } else if (
      s &&
      !this.blocked(event) &&
      event.currentTarget !== window &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.stopImmediatePropagation();
    }
  };
}
