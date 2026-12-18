import { consoleById } from "./registry";
import type { ConsoleId } from "./core/types";
import type { SettingValues } from "./settings";
export function maxPlayers(id: ConsoleId) {
  return id === "n64" ? 4 : id === "genesis" || id === "psx" ? 2 : 1;
}
export function playerCount(id: ConsoleId, values: SettingValues) {
  return Math.max(
    1,
    Math.min(maxPlayers(id), Number(values["players." + id]) || 1),
  );
}
export function bindingId(id: ConsoleId, player: number, button: string) {
  return "key." + id + "." + (player ? "p" + (player + 1) + "." : "") + button;
}
const reserved = ["Space", "KeyP", "KeyM", "F2", "F4"];
export const keyPool = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
  .map((k) => "Key" + k)
  .concat(
    Array.from({ length: 10 }, (_, i) => "Digit" + i),
    [
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Enter",
      "ShiftLeft",
      "ShiftRight",
      "Backspace",
    ],
    [
      "Home",
      "End",
      "PageUp",
      "PageDown",
      "Insert",
      "NumpadAdd",
      "NumpadSubtract",
      "NumpadMultiply",
      "NumpadDivide",
      "NumpadDecimal",
      "NumpadEnter",
    ],
    [
      "Comma",
      "Period",
      "Slash",
      "Semicolon",
      "Quote",
      "BracketLeft",
      "BracketRight",
      "Backslash",
      "Minus",
      "Equal",
    ],
    Array.from({ length: 10 }, (_, i) => "Numpad" + i),
  );
// Complete layouts for each supported count. Four N64 controllers use the numpad.
export function controllerDefaults(
  id: ConsoleId,
  count: number,
): SettingValues {
  const c = consoleById(id),
    result: SettingValues = {},
    used = new Set(reserved);
  const preferred =
    id === "psx" && count > 1
      ? [
          [
            "KeyW",
            "KeyS",
            "KeyA",
            "KeyD",
            "KeyF",
            "KeyG",
            "KeyR",
            "KeyT",
            "KeyQ",
            "KeyE",
            "Digit1",
            "Digit2",
            "ShiftLeft",
            "KeyV",
          ],
          [
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "KeyJ",
            "KeyK",
            "KeyU",
            "KeyI",
            "KeyY",
            "KeyO",
            "Digit8",
            "Digit9",
            "ShiftRight",
            "Enter",
          ],
        ]
      : id === "genesis" && count > 1
        ? [
            [
              "KeyW",
              "KeyS",
              "KeyA",
              "KeyD",
              "KeyF",
              "KeyG",
              "KeyH",
              "KeyV",
              "KeyB",
              "KeyN",
              "Digit1",
              "ShiftLeft",
            ],
            [
              "ArrowUp",
              "ArrowDown",
              "ArrowLeft",
              "ArrowRight",
              "KeyJ",
              "KeyK",
              "KeyL",
              "KeyU",
              "KeyI",
              "KeyO",
              "Enter",
              "ShiftRight",
            ],
          ]
        : count === 1
          ? []
          : [
              [
                "Digit1",
                "Digit2",
                "Digit3",
                "Digit4",
                "KeyZ",
                "KeyX",
                "Enter",
                "KeyQ",
                "KeyE",
                "ShiftLeft",
                "KeyW",
                "KeyS",
                "KeyA",
                "KeyD",
                "KeyR",
                "KeyF",
                "KeyC",
                "KeyV",
              ],
              [
                "ArrowUp",
                "ArrowDown",
                "ArrowLeft",
                "ArrowRight",
                "KeyN",
                "KeyB",
                "ShiftRight",
                "KeyU",
                "KeyO",
                "KeyH",
                "KeyI",
                "KeyK",
                "KeyJ",
                "KeyL",
                "Digit7",
                "Digit8",
                "Digit9",
                "Digit0",
              ],
              [
                "Numpad8",
                "Numpad2",
                "Numpad4",
                "Numpad6",
                "Numpad1",
                "Numpad3",
                "Numpad0",
                "Numpad7",
                "Numpad9",
                "Numpad5",
              ],
            ];
  for (let p = 0; p < Math.min(count, maxPlayers(id)); p++)
    c.buttons.forEach((b, i) => {
      const want = count === 1 ? b.key : preferred[p]?.[i];
      const key =
        want && !used.has(want)
          ? want
          : keyPool.find((k) => !used.has(k)) || "";
      result[bindingId(id, p, b.id)] = key;
      used.add(key);
    });
  return result;
}
export function changePlayers(
  id: ConsoleId,
  values: SettingValues,
  count: number,
): SettingValues {
  const c = consoleById(id),
    old = playerCount(id, values),
    result: SettingValues = { ["players." + id]: count };
  // Freeze existing effective bindings before changing the count-dependent defaults.
  for (let p = 0; p < old; p++)
    for (const b of c.buttons) {
      const key = bindingId(id, p, b.id);
      result[key] = values[key] ?? "";
    }
  const used = new Set(
    Object.entries(values)
      .filter(([k]) => k.startsWith("hotkey."))
      .map(([, v]) => String(v)),
  );
  for (const v of Object.values(result))
    if (typeof v === "string" && v) used.add(v);
  const defaults = controllerDefaults(id, count);
  for (let p = old; p < count; p++)
    for (const b of c.buttons) {
      const key = bindingId(id, p, b.id);
      if (values[key] !== undefined) {
        result[key] = values[key];
        if (values[key]) used.add(String(values[key]));
      } else {
        const desired = String(defaults[key]);
        const chosen = !used.has(desired)
          ? desired
          : keyPool.find((k) => !used.has(k)) || "";
        result[key] = chosen;
        used.add(chosen);
      }
    }
  return result;
}
