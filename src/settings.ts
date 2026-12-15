import {
  maxPlayers,
  playerCount,
  bindingId,
  controllerDefaults,
} from "./multiplayer";
import { consoles, consoleById } from "./registry";
import type { ConsoleId } from "./core/types";
export type SettingValue = string | number | boolean;
export type SettingValues = Record<string, SettingValue>;
export interface SettingDefinition {
  id: string;
  label: string;
  section: string;
  kind: "toggle" | "range" | "select" | "key";
  initial: SettingValue;
  description?: string;
  min?: number;
  max?: number;
  step?: number;
  choices?: [SettingValue, string][];
  console?: ConsoleId;
  player?: number;
}
// Keep hidden shortcuts from intercepting or conflicting with controller keys.
export function supportsSetting(consoleId: ConsoleId, id: string) {
  if (!consoleById(consoleId).optionalCore) return true;
  if (["stateSlot", "hotkey.save", "hotkey.load"].includes(id))
    return consoleById(consoleId).capabilities.states;
  if (["speed", "muteFast", "hotkey.speed"].includes(id))
    return consoleId === "3ds";
  return [
    "pauseHidden",
    "autoCover",
    "showStats",
    "volume",
    "muted",
    "hotkey.mute",
    "hotkey.pause",
  ].includes(id);
}
export const hotkeys = [
  { id: "hotkey.speed", label: "Toggle fast-forward", initial: "Space" },
  { id: "hotkey.pause", label: "Pause / resume", initial: "KeyP" },
  { id: "hotkey.save", label: "Save selected state slot", initial: "F2" },
  { id: "hotkey.load", label: "Load selected state slot", initial: "F4" },
  { id: "hotkey.mute", label: "Mute / unmute", initial: "KeyM" },
];
export const definitions: SettingDefinition[] = [
  {
    id: "threeDsLayout",
    label: "3DS screen layout",
    section: "Display",
    kind: "select",
    initial: "vertical",
    console: "3ds",
    choices: [
      ["vertical", "Vertical"],
      ["horizontal", "Side by side"],
    ],
  },
  ...(["gba", "genesis"] as const).map((console) => ({
    id: console + "Frameskip",
    label: (console === "gba" ? "GBA" : "Genesis") + " frameskip",
    section: "Performance",
    kind: "select" as const,
    initial: "disabled",
    console,
    choices: [
      ["disabled", "Off (smoothest motion)"],
      ["auto", "Automatic (less smooth)"],
    ] as [SettingValue, string][],
    description:
      "Allows the core to skip drawing frames when audio runs low. May improve speed on slower devices; motion can be less smooth.",
  })),
  {
    id: "dsFrameskip",
    label: "DS frameskip",
    section: "Performance",
    kind: "select",
    initial: 0,
    console: "nds",
    choices: [
      [0, "Off"],
      [1, "Skip 1 frame"],
      [2, "Skip 2 frames"],
      [3, "Skip 3 frames"],
    ],
    description:
      "Skips drawing frames to reduce rendering work. Higher values look less smooth and may not help CPU-limited games. Start with 1.",
  },
  {
    id: "n64Resolution",
    label: "N64 rendering resolution",
    section: "Performance",
    kind: "select",
    initial: "640x480",
    console: "n64",
    choices: [
      ["320x240", "320 × 240 (less GPU work)"],
      ["640x480", "640 × 480 (default)"],
    ],
    description:
      "Lower resolution reduces GPU work but looks less sharp. Exit and reopen the game to apply.",
  },
  {
    id: "softwareVertex",
    label: "3DS shader compatibility mode",
    section: "Display",
    kind: "toggle",
    initial: true,
    console: "3ds",
    description:
      "Uses CPU vertex processing to avoid observed GPU crashes in Mario 3D Land. Can be slower. Restart the game after changing this.",
  },
  {
    id: "speed",
    label: "Fast-forward multiplier",
    section: "Gameplay",
    kind: "range",
    initial: 2,
    min: 1,
    max: 8,
    step: 0.5,
    description:
      "The switch or hotkey enables this speed. Actual speed depends on the game and device.",
  },
  {
    id: "pauseHidden",
    label: "Pause when the tab is hidden",
    section: "Gameplay",
    kind: "toggle",
    initial: true,
  },
  {
    id: "autoCover",
    label: "Capture a library image on exit",
    section: "Gameplay",
    kind: "toggle",
    initial: true,
    description: "Only captures when the game has no cover.",
  },
  {
    id: "volume",
    label: "Volume",
    section: "Audio",
    kind: "range",
    initial: 0.7,
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    id: "muted",
    label: "Mute audio",
    section: "Audio",
    kind: "toggle",
    initial: false,
  },
  {
    id: "muteFast",
    label: "Mute during fast-forward",
    section: "Audio",
    kind: "toggle",
    initial: false,
  },
  {
    id: "touchControls",
    label: "On-screen controller",
    section: "Display",
    kind: "select",
    initial: "auto",
    choices: [
      ["auto", "Automatic (touch devices)"],
      ["on", "Always show"],
      ["off", "Hide"],
    ],
  },
  {
    id: "showStats",
    label: "Open performance information",
    section: "Display",
    kind: "toggle",
    initial: false,
  },
  {
    id: "dsLayout",
    label: "DS screen layout",
    section: "Display",
    kind: "select",
    initial: "top/bottom",
    console: "nds",
    choices: [
      ["top/bottom", "Vertical — top above bottom"],
      ["bottom/top", "Vertical — bottom above top"],
      ["left/right", "Horizontal — top on left"],
      ["right/left", "Horizontal — top on right"],
      ["top only", "Top screen only"],
      ["bottom only", "Bottom screen only"],
    ],
  },
  {
    id: "saveInterval",
    label: "Cartridge save backup interval",
    section: "Saves",
    kind: "select",
    initial: 5,
    choices: [
      [5, "Every 5 seconds"],
      [10, "Every 10 seconds"],
      [30, "Every 30 seconds"],
    ],
    description:
      "Also backs up when hiding the tab and before exit/reset. This does not trigger the game's own Save command.",
  },
  {
    id: "stateSlot",
    label: "Default state slot",
    section: "Saves",
    kind: "select",
    initial: 0,
    choices: Array.from({ length: 10 }, (_, i) => [i, String(i)]),
  },
  ...hotkeys.map((h) => ({
    ...h,
    section: "Keymapping",
    kind: "key" as const,
  })),
  ...consoles
    .filter((c) => maxPlayers(c.id) > 1)
    .map((c) => ({
      id: "players." + c.id,
      label: c.name + " players",
      section: "Controllers",
      kind: "select" as const,
      initial: 1,
      choices: Array.from(
        { length: maxPlayers(c.id) },
        (_, i) => [i + 1, String(i + 1)] as [SettingValue, string],
      ),
      console: c.id,
    })),
  ...consoles.flatMap((c) =>
    Array.from({ length: maxPlayers(c.id) }, (_, player) =>
      c.buttons.map((b) => ({
        id: bindingId(c.id, player, b.id),
        label:
          c.name +
          (player ? " — Player " + (player + 1) : "") +
          " — " +
          b.label,
        section: "Keymapping",
        kind: "key" as const,
        initial: player ? "" : b.key,
        console: c.id,
        player,
      })),
    ).flat(),
  ),
];
export const defaults: SettingValues = Object.fromEntries(
  definitions.map((d) => [d.id, d.initial]),
);
export function cleanSettings(value: unknown): SettingValues {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: SettingValues = {};
  for (const def of definitions) {
    const v = (value as SettingValues)[def.id];
    if (v === undefined) continue;
    const valid =
      def.kind === "toggle"
        ? typeof v === "boolean"
        : def.kind === "range"
          ? typeof v === "number" &&
            Number.isFinite(v) &&
            v >= def.min! &&
            v <= def.max! &&
            Math.abs(
              (v - def.min!) / def.step! -
                Math.round((v - def.min!) / def.step!),
            ) < 0.00001
          : def.kind === "select"
            ? def.choices!.some(([choice]) => choice === v)
            : typeof v === "string" &&
              (v === "" ||
                /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Shift(Left|Right)|Backspace|F([1-9]|1[012])|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Home|End|PageUp|PageDown|Insert|Numpad([0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter))$/.test(
                  v,
                ));
    if (valid) result[def.id] = v;
  }
  return result;
}
export function effectiveSettings(
  global: SettingValues,
  game: SettingValues = {},
): SettingValues {
  const overrides = { ...cleanSettings(global), ...cleanSettings(game) };
  const result = { ...defaults, ...overrides };
  for (const c of consoles) {
    // Inactive players have no implicit binding; retained explicit bindings survive.
    for (let p = 1; p < maxPlayers(c.id); p++)
      for (const b of c.buttons) delete result[bindingId(c.id, p, b.id)];
    Object.assign(
      result,
      controllerDefaults(c.id, playerCount(c.id, result)),
      overrides,
    );
  }
  return result;
}
export function keyLabel(code: SettingValue): string {
  if (!code) return "Unassigned";
  return String(code)
    .replace(/^Key/, "")
    .replace(/^Digit/, "")
    .replace("ShiftLeft", "Left Shift")
    .replace("ShiftRight", "Right Shift")
    .replace("Arrow", "")
    .replace("Space", "Space");
}
export function bindingConflicts(
  values: SettingValues,
  consoleId?: ConsoleId,
): string[] {
  const errors: string[] = [];
  for (const c of consoles.filter((c) => !consoleId || c.id === consoleId)) {
    const seen = new Map<string, string>();
    for (const d of definitions.filter(
      (d) =>
        d.kind === "key" &&
        (d.console ? d.console === c.id : supportsSetting(c.id, d.id)) &&
        (d.player === undefined || d.player < playerCount(c.id, values)),
    )) {
      const code = String(values[d.id] || "");
      if (!code) continue;
      if (seen.has(code))
        errors.push(
          c.name +
            ": " +
            keyLabel(code) +
            " is assigned to both " +
            seen.get(code) +
            " and " +
            d.label +
            ".",
        );
      else seen.set(code, d.label);
    }
  }
  return [...new Set(errors)];
}
