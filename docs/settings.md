# Settings and controls

Global Settings provides browser-local defaults. Game settings on a library card or in the player stores overrides by ROM SHA-256. Each “Use global” row inherits the current global value; unchecking it creates a game override. “Use global defaults” clears the draft overrides when saved. Cancel/Close leaves stored settings unchanged.

Gameplay: fast-forward ratio from 1× to 8× in 0.5× steps; pause when hidden; automatic library screenshot.
Audio: volume, mute, mute during fast-forward.
Display: touch-controller visibility, performance panel, DS vertical/horizontal/swapped/single-screen layouts.
Standard consoles have a backup interval (5/10/30 seconds) and default slot (0–9). GameCube offers the default slot and save/load shortcuts. Both GameCube and 3DS use manual transfers for in-game saves.
Keymapping: physical keyboard mappings for console buttons plus fast-forward, pause, save/load state and mute hotkeys. Duplicate bindings for the same console are rejected. Gamepads use fixed mappings, including the [3DS and GameCube layouts](console-support.md#gamepads-for-3ds-and-gamecube).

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

## Performance controls

Settings > Performance provides global defaults and per-game overrides. Existing defaults preserve rendering quality. GBA and Genesis offer optional automatic frameskip, triggered by low audio-buffer levels. DS offers fixed frameskip from 0 to 3; start with 1 on slow devices. These reduce drawing work and smoothness, and may not improve games limited by CPU emulation. N64 offers 320x240 instead of the default 640x480; exit and reopen to apply the rendering resolution.

The pinned DS core exposes interpreter-only CPU execution and one CPU thread by default; this change does not add a JIT or promise full speed on Chromebooks. Fast-forward is a requested ceiling, not a guaranteed rate. GameCube and 3DS support volume and mute. GameCube omits fast-forward and its related shortcuts. The 3DS adapter has its own layout and shader compatibility options under Display. See [3DS and GameCube limitations](3ds-gamecube.md).

Embedded asset decoding now uses the browser's native base64 decoder when available, with a direct byte loop for older browsers. Engine Blob creation avoids a redundant full-buffer clone while preserving subarray boundaries and SHA-256 verification. This reduces decoding work for all eight consoles without changing emulation speed. A local Edge microbenchmark on the 13,308,336-byte Gecko core measured median decoding times over three runs of 547 ms before, 37 ms with the fallback, and 4.5 ms with native decoding. These are decoder-only desktop measurements, not Chromebook or total-startup benchmarks.

Validation: scripts/performance-test.mjs checks real core startup, settings propagation, a live DS per-game override, and N64 core rendering dimensions. Its --offline mode uses the [full six-engine export](3ds-gamecube.md#prepare-the-optional-engines). Decoder tests cover native/fallback byte equality and subarray boundaries. Original probes are used instead of commercial games.

## Local multiplayer keyboard controls

PS1 and Sega Genesis / Mega Drive support two controllers each under Keymapping. Nintendo 64 supports four. Add Player enables the next controller and selects its tab. Player tabs switch the bindings being edited. Remove last player disables only the last controller and retains its mappings. These counts reflect the current adapters: handheld link play, Genesis multitaps and multiple controllers in the GameCube adapter are not implemented. Games must support local multiplayer themselves.

Adding/removing players snapshots existing effective bindings, including customized Player 1 keys. It never moves existing players to a new default layout. New players receive available keys; re-added players recover retained mappings. Conflicts with active players or shared shortcuts prevent saving and identify the conflicting actions. Inactive players do not block saving.

Reset controls for N players explicitly applies the console's complete layout for the current count, replacing active player bindings only. One-player defaults preserve the original layout. Multiplayer layouts partition the keyboard; three/four-player N64 layouts use the numpad and navigation/punctuation keys. Keyboard rollover limits how many simultaneous presses hardware can deliver. Players can remap or clear bindings for their keyboard. The reset does not change shared shortcuts, player count, other consoles, inactive-player mappings, or unrelated settings. Global defaults and per-game overrides remain browser-local.

Validation uses original test programs and the actual EmulatorJS controller input path: simultaneous inputs to four N64 or two Genesis ports, independent release, blur cleanup, persisted customization, add/remove/re-add, explicit reset and collision checks. Run scripts/multiplayer-test.mjs; --offline uses the rebuilt six-engine export covering eight consoles. Existing single-player input/save and settings tests also cover compatibility with old Player 1 binding IDs.
