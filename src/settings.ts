import { consoles } from "./registry";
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
}
export const hotkeys = [
  { id: "hotkey.speed", label: "Toggle fast-forward", initial: "Space" },
  { id: "hotkey.pause", label: "Pause / resume", initial: "KeyP" },
  { id: "hotkey.save", label: "Save selected state slot", initial: "F2" },
  { id: "hotkey.load", label: "Load selected state slot", initial: "F4" },
  { id: "hotkey.mute", label: "Mute / unmute", initial: "KeyM" },
];
export const definitions: SettingDefinition[] = [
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
    initial: false,
    console: "3ds",
    description:
      "Uses CPU vertex processing. May avoid some GPU shader failures but can be slower. Exit and reopen the game after changing this.",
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
  ...consoles.flatMap((c) =>
    c.buttons.map((b) => ({
      id: "key." + c.id + "." + b.id,
      label: c.name + " — " + b.label,
      section: "Keymapping",
      kind: "key" as const,
      initial: b.key,
      console: c.id,
    })),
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
                /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Shift(Left|Right)|Backspace|F([1-9]|1[012])|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Numpad[0-9])$/.test(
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
  return { ...defaults, ...cleanSettings(global), ...cleanSettings(game) };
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
      (d) => d.kind === "key" && (!d.console || d.console === c.id),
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
