import type { ConsoleManifest } from "./core/types";
export const consoles: ConsoleManifest[] = [
  {
    id: "gba",
    name: "Game Boy Advance",
    core: "mgba",
    extensions: ["gba"],
    maxBytes: 64 * 1024 * 1024,
    screens: [{ width: 240, height: 160 }],
    bios: "Uses built-in replacement BIOS",
    controls:
      "Arrow keys · Z: A · X: B · A/S: L/R · Enter: Start · Shift: Select",
    version: "ejs-4.2.3",
    standalone: true,
    capabilities: { states: true, touch: false, debug: false },
  },
  {
    id: "nds",
    name: "Nintendo DS",
    core: "desmume",
    extensions: ["nds"],
    maxBytes: 512 * 1024 * 1024,
    screens: [
      { width: 256, height: 192 },
      { width: 256, height: 192 },
    ],
    bios: "Uses built-in replacement BIOS/firmware",
    controls:
      "Arrow keys · Z/X: A/B · A/S: Y/X · Q/W: L/R · Enter: Start · Shift: Select · Click bottom screen: touch",
    version: "ejs-4.2.3",
    standalone: true,
    capabilities: { states: true, touch: true, debug: false },
  },
];
export const consoleById = (id: string) => {
  const c = consoles.find((c) => c.id === id);
  if (!c) throw Error("Unsupported console");
  return c;
};
