# Settings and controls

Global Settings provides browser-local defaults. Game settings on a library card or in the player stores overrides by ROM SHA-256. Each “Use global” row inherits the current global value; unchecking it creates a game override. “Use global defaults” clears the draft overrides when saved. Cancel/Close leaves stored settings unchanged.

Gameplay: fast-forward ratio from 1× to 8× in 0.5× steps; pause when hidden; automatic library screenshot.
Audio: volume, mute, mute during fast-forward.
Display: touch-controller visibility, performance panel, DS vertical/horizontal/swapped/single-screen layouts.
Saves: backup interval (5/10/30 seconds), default slot (0–9).
Keymapping: physical keyboard mappings for console buttons plus fast-forward, pause, save/load state and mute hotkeys. Duplicate bindings for the same console are rejected. Gamepads retain upstream standard mappings; gamepad remapping is not in this panel.

The speed switch is session state and starts OFF at each launch. It does not change the stored multiplier. Space toggles it by default; Settings → Keymapping changes this. Holding the key does not retrigger it. Toolbar speed and volume adjustments become overrides for the current game. Requested speed is a cap/target, not a guarantee that the device can sustain it.

Settings pause the game while open and resume a previously running session when closed. Hotkeys are ignored while editing fields or a dialog is open. Held console buttons release on focus loss, pause and settings changes.

Settings live in the IndexedDB settings store. The v1→v2 migration adds that store without replacing existing games, ROMs, saves or states. If an older tab blocks the upgrade, close that tab and reopen the app. Settings are separate for each browser/origin; HTML export does not copy personal per-game settings.

Implementation: settings.ts defines defaults and validation; settings-panel.ts handles drafts and inheritance; input.ts routes keys from both the host and the emulator frame. Registry button definitions use Libretro input IDs. The adapter exposes the existing runtime's input, audio, fast-forward, virtual-controller and DeSmuME layout APIs.

## References

- [RetroArch overrides](https://docs.libretro.com/guides/overrides/): global defaults with per-game overrides. UnboundEMU uses two levels and stores only overridden values.
- [RetroArch input and hotkeys](https://docs.libretro.com/guides/input-and-controls/): separates console input from emulator actions; Space is its fast-forward-toggle default.
- [mGBA FAQ](https://mgba.io/faq.html): distinguishes fast-forward from normal timing and audio/video synchronization. UnboundEMU starts fast-forward off and exposes a separate rate.
- [DeSmuME core options](https://docs.libretro.com/library/desmume/): supported screen-layout values.
- [EmulatorJS control mapping](https://emulatorjs.org/docs4devs/control-mapping/): inspected alongside pinned GameManager and keyboard handling source. Host-side physical-key mapping avoids duplicate bindings in the iframe.

We do not expose unavailable core options or settings with no effect. Rewind, shaders, CPU tuning, latency tuning and gamepad remapping need their own tested integrations.
