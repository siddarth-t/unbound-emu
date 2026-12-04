import type { ConsoleId } from "./types";
import type { SettingValues } from "../settings";
export function performanceOptions(
  console: ConsoleId,
  settings: SettingValues,
): Record<string, string> {
  switch (console) {
    case "gba":
      return {
        mgba_frameskip: settings.gbaFrameskip === "auto" ? "auto" : "disabled",
      };
    case "nds":
      return { desmume_frameskip: String(settings.dsFrameskip ?? 0) };
    case "genesis":
      return {
        genesis_plus_gx_frameskip:
          settings.genesisFrameskip === "auto" ? "auto" : "disabled",
      };
    case "n64":
      return {
        "mupen64plus-43screensize": String(settings.n64Resolution ?? "640x480"),
      };
    default:
      return {};
  }
}
