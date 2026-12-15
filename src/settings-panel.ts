import { consoles, consoleById } from "./registry";
import {
  definitions,
  supportsSetting,
  effectiveSettings,
  cleanSettings,
  bindingConflicts,
  keyLabel,
  type SettingValues,
  type SettingDefinition,
} from "./settings";
import type { Game, ConsoleId } from "./core/types";
import {
  maxPlayers,
  playerCount,
  changePlayers,
  controllerDefaults,
} from "./multiplayer";
const dialog = document.getElementById("settingsDialog") as HTMLDialogElement;
export class SettingsPanel {
  game?: Game;
  private global: SettingValues = {};
  private draft: SettingValues = {};
  private pendingKey?: string;
  private section = "Gameplay";
  private keySection = "shared";
  private busy = false;
  private player = 0;
  private apply?: (values: SettingValues) => Promise<void>;
  constructor() {
    document.getElementById("closeSettings")!.onclick = () => dialog.close();
    document.getElementById("restoreSettings")!.onclick = () => {
      this.draft = {};
      this.pendingKey = undefined;
      this.render();
    };
    document.getElementById("saveSettings")!.onclick = () => void this.save();
    dialog.addEventListener("keydown", (e) => this.capture(e), true);
    dialog.addEventListener("close", () => {
      this.pendingKey = undefined;
    });
  }
  open(
    game: Game | undefined,
    global: SettingValues,
    overrides: SettingValues,
    apply: (values: SettingValues) => Promise<void>,
  ) {
    this.game = game;
    this.keySection = game?.console || "shared";
    this.player = 0;
    this.global = global;
    this.draft = { ...(game ? overrides : global) };
    this.apply = apply;
    this.pendingKey = undefined;
    this.section = "Gameplay";
    document.getElementById("settingsTitle")!.textContent = game
      ? "Game settings"
      : "Global settings";
    document.getElementById("settingsScope")!.textContent = game
      ? game.title + " · Only this ROM"
      : "Defaults for all games on this browser";
    document.getElementById("settingsHelp")!.textContent = game
      ? "Checked “Use global” rows follow your global defaults. Uncheck a row to customize it for this game."
      : "Games inherit these defaults unless they have an override.";
    document.getElementById("restoreSettings")!.textContent = game
      ? "Use global defaults"
      : "Restore defaults";
    this.render();
    dialog.showModal();
  }
  private render() {
    const optionalCore =
      !!this.game && !!consoleById(this.game.console).optionalCore;
    const hideSection = (section: string) =>
      optionalCore &&
      (section === "Performance" ||
        (section === "Saves" &&
          !supportsSetting(this.game!.console, "stateSlot")));
    if (hideSection(this.section)) this.section = "Keymapping";
    const tabs = document.getElementById("settingsTabs")!;
    tabs.replaceChildren();
    for (const section of [
      "Gameplay",
      "Performance",
      "Audio",
      "Display",
      "Saves",
      "Keymapping",
    ]) {
      if (hideSection(section)) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = section;
      b.setAttribute("aria-pressed", String(section === this.section));
      b.onclick = () => {
        this.section = section;
        this.pendingKey = undefined;
        this.render();
      };
      tabs.append(b);
    }
    if (this.section === "Keymapping") {
      const sections = document.createElement("nav");
      sections.className = "keymap-sections";
      sections.setAttribute("aria-label", "Keymapping sections");
      const groups = [
        { id: "shared", name: "Shared shortcuts" },
        ...consoles.filter((c) => !this.game || c.id === this.game.console),
      ];
      for (const group of groups) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = group.name;
        button.setAttribute(
          "aria-pressed",
          String(this.keySection === group.id),
        );
        button.onclick = () => {
          this.keySection = group.id;
          this.player = 0;
          this.pendingKey = undefined;
          this.render();
          dialog.scrollTop = 0;
          document
            .querySelector<HTMLButtonElement>(
              ".keymap-sections button[aria-pressed=true]",
            )
            ?.focus();
        };
        sections.append(button);
      }
      tabs.append(sections);
    }
    const content = document.getElementById("settingsFields")!;
    content.replaceChildren();
    const values = this.game
      ? effectiveSettings(this.global, this.draft)
      : effectiveSettings(this.draft);
    if (this.section === "Keymapping" && this.keySection !== "shared") {
      const id = this.keySection as ConsoleId;
      const count = playerCount(id, values);
      this.player = Math.min(this.player, count - 1);
      if (maxPlayers(id) > 1) {
        const bar = document.createElement("nav");
        bar.className = "keymap-sections";
        bar.setAttribute("aria-label", "Controllers");
        const action = (label: string, run: () => void) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = label;
          b.onclick = () => {
            this.pendingKey = undefined;
            run();
            this.render();
          };
          bar.append(b);
          return b;
        };
        for (let p = 0; p < count; p++) {
          const b = action("Player " + (p + 1), () => {
            this.player = p;
          });
          b.setAttribute("aria-pressed", String(this.player === p));
        }
        action("Add Player", () => {
          Object.assign(this.draft, changePlayers(id, values, count + 1));
          this.player = count;
        }).disabled = count >= maxPlayers(id);
        action("Remove last player", () => {
          Object.assign(this.draft, changePlayers(id, values, count - 1));
          this.player = Math.min(this.player, count - 2);
        }).disabled = count <= 1;
        action(
          "Reset controls for " + count + " player" + (count === 1 ? "" : "s"),
          () => {
            Object.assign(this.draft, controllerDefaults(id, count));
          },
        );
        content.append(bar);
        const help = document.createElement("p");
        help.className = "muted";
        help.textContent =
          "Adding or removing players keeps existing bindings. Reset controls applies the layout for this player count. Removed players keep their bindings. Three- and four-player layouts may need a full keyboard with a numpad; simultaneous keys depend on your keyboard.";
        content.append(help);
      }
    }
    for (const def of definitions.filter(
      (d) =>
        d.section === this.section &&
        (d.player === undefined ||
          d.player === (this.keySection === "shared" ? 0 : this.player)) &&
        (!this.game ||
          !!d.console ||
          supportsSetting(this.game.console, d.id)) &&
        (this.section !== "Keymapping" ||
          (d.console || "shared") === this.keySection) &&
        (!this.game || !d.console || d.console === this.game.console),
    ))
      content.append(this.row(def, values));
    document.getElementById("settingsError")!.textContent = "";
  }
  private row(def: SettingDefinition, values: SettingValues) {
    const row = document.createElement("div");
    row.className = "setting-row";
    const label = document.createElement("label");
    label.htmlFor = "setting-" + def.id;
    label.textContent = def.label;
    row.append(label);
    if (def.description) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = def.description;
      row.append(p);
    }
    const inherited = !!this.game && this.draft[def.id] === undefined;
    const controls = document.createElement("div");
    controls.className = "setting-controls";
    let control: HTMLInputElement | HTMLSelectElement | HTMLButtonElement;
    if (def.kind === "key") {
      control = document.createElement("button");
      control.type = "button";
      control.textContent =
        this.pendingKey === def.id ? "Press a key…" : keyLabel(values[def.id]);
      control.onclick = () => {
        this.pendingKey = def.id;
        this.render();
        (
          document.getElementById("setting-" + def.id) as HTMLButtonElement
        )?.focus();
        document.getElementById("settingsError")!.textContent =
          "Press a key. Escape cancels; Delete clears this binding.";
      };
    } else if (def.kind === "select") {
      control = document.createElement("select");
      for (const [value, title] of def.choices!) {
        const o = document.createElement("option");
        o.value = String(value);
        o.textContent = title;
        control.append(o);
      }
      control.value = String(values[def.id]);
      control.onchange = () => {
        this.draft[def.id] = def.choices!.find(
          ([value]) => String(value) === control.value,
        )![0];
      };
    } else {
      control = document.createElement("input");
      if (def.kind === "toggle") {
        control.type = "checkbox";
        control.checked = Boolean(values[def.id]);
        control.onchange = () => {
          this.draft[def.id] = (control as HTMLInputElement).checked;
        };
      } else {
        control.type = "range";
        control.min = String(def.min);
        control.max = String(def.max);
        control.step = String(def.step);
        control.value = String(values[def.id]);
        const output = document.createElement("output");
        const update = () => {
          output.textContent =
            def.id === "volume"
              ? Math.round(Number(control.value) * 100) + "%"
              : control.value + "×";
        };
        update();
        control.oninput = () => {
          this.draft[def.id] = Number(control.value);
          update();
        };
        controls.append(output);
      }
    }
    control.id = "setting-" + def.id;
    control.disabled = inherited;
    controls.prepend(control);
    if (this.game) {
      const label = document.createElement("label");
      label.className = "inherit-setting";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = inherited;
      check.setAttribute("aria-label", "Use global: " + def.label);
      check.onchange = () => {
        if (check.checked) delete this.draft[def.id];
        else this.draft[def.id] = values[def.id];
        this.pendingKey = undefined;
        this.render();
      };
      label.append(check, document.createTextNode("Use global"));
      controls.append(label);
    }
    row.append(controls);
    return row;
  }
  private capture(event: KeyboardEvent) {
    if (!this.pendingKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === "Escape") {
      this.pendingKey = undefined;
      this.render();
      return;
    }
    const id = this.pendingKey;
    const value = event.code === "Delete" ? "" : event.code;
    if (
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      cleanSettings({ [id]: value })[id] === undefined
    ) {
      document.getElementById("settingsError")!.textContent =
        "Choose a single letter, number, arrow, navigation, numpad, function key, Space, Enter, or Shift.";
      return;
    }
    this.draft[id] = value;
    this.pendingKey = undefined;
    this.render();
    document.getElementById("setting-" + id)?.focus();
  }
  private async save() {
    if (this.busy) return;
    const effective = this.game
      ? effectiveSettings(this.global, this.draft)
      : effectiveSettings(this.draft);
    const conflicts = bindingConflicts(effective, this.game?.console);
    if (conflicts.length) {
      document.getElementById("settingsError")!.textContent =
        conflicts.join(" ");
      return;
    }
    this.busy = true;
    const save = document.getElementById("saveSettings") as HTMLButtonElement;
    save.disabled = true;
    try {
      await this.apply?.(cleanSettings(this.draft));
      dialog.close();
    } catch (e) {
      document.getElementById("settingsError")!.textContent = (
        e as Error
      ).message;
    } finally {
      this.busy = false;
      save.disabled = false;
    }
  }
}
