import type { ConsoleManifest } from "./core/types";
export const consoles: ConsoleManifest[] = [
  {
    id: "gba",
    buttons: [
      { id: "a", label: "A", input: 8, key: "KeyZ" },
      { id: "b", label: "B", input: 0, key: "KeyX" },
      { id: "select", label: "Select", input: 2, key: "ShiftLeft" },
      { id: "start", label: "Start", input: 3, key: "Enter" },
      { id: "up", label: "Up", input: 4, key: "ArrowUp" },
      { id: "down", label: "Down", input: 5, key: "ArrowDown" },
      { id: "left", label: "Left", input: 6, key: "ArrowLeft" },
      { id: "right", label: "Right", input: 7, key: "ArrowRight" },
      { id: "l", label: "L", input: 10, key: "KeyA" },
      { id: "r", label: "R", input: 11, key: "KeyS" },
    ],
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
    buttons: [
      { id: "a", label: "A", input: 8, key: "KeyZ" },
      { id: "b", label: "B", input: 0, key: "KeyX" },
      { id: "select", label: "Select", input: 2, key: "ShiftLeft" },
      { id: "start", label: "Start", input: 3, key: "Enter" },
      { id: "up", label: "Up", input: 4, key: "ArrowUp" },
      { id: "down", label: "Down", input: 5, key: "ArrowDown" },
      { id: "left", label: "Left", input: 6, key: "ArrowLeft" },
      { id: "right", label: "Right", input: 7, key: "ArrowRight" },
      { id: "x", label: "X", input: 9, key: "KeyS" },
      { id: "y", label: "Y", input: 1, key: "KeyA" },
      { id: "l", label: "L", input: 10, key: "KeyQ" },
      { id: "r", label: "R", input: 11, key: "KeyW" },
    ],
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
