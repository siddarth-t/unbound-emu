# Console support

| Console                   | Raw cartridge formats | Core             |
| ------------------------- | --------------------- | ---------------- |
| GBA                       | .gba                  | mGBA             |
| Nintendo DS               | .nds                  | DeSmuME          |
| Sega Genesis / Mega Drive | .md, .gen, .bin       | Genesis Plus GX  |
| Nintendo 64               | .z64, .v64, .n64      | Mupen64Plus-Next |

Archives, interleaved SMD, Sega CD and 32X are not supported. A .bin extension alone is insufficient: Genesis imports require a cartridge header. N64 byte orders are normalized before hashing, preserving identity across equivalent dumps.

All four consoles use the shared library, global/per-game settings, keymapping, state slots 0–9 and save import/export. Export HTML includes only selected cores, never ROMs or saves. Re-export HTML and replace the Google Sites embed to use the new version. Browser saves remain local to that browser profile and site origin.

## Default new-console controls

Genesis: arrows for D-pad; Z/X/C for A/B/C; A/S/D for X/Y/Z; Enter for Start; left Shift for Mode. The core automatically selects the controller type from cartridge information.

N64: arrows for D-pad; Z/X for A/B; W/A/S/D for analog stick; I/J/K/L for C buttons; Q/E for L/R; left Shift for Z trigger; Enter for Start. Keyboard analog directions use full deflection. Change mappings in Settings. Physical-controller behaviour has not been tested.

The N64 core uses WebGL2 by default and can be substantially more demanding than cartridge-era 2D systems. Chromebook performance and commercial-game compatibility have not been measured. Original probes verify both cores render and accept input; N64 cartridge-save testing currently covers buffer export/import only, not real-game save durability.

## Requested GameCube and 3DS

Neither console is in the main library yet, but a separate hosted engine is feasible enough to prototype. A broader investigation found experimental wasm-dolphin and Azahar browser ports outside the pinned EmulatorJS release. The local lab boots 3DS homebrew and a GameCube CPU probe. See [measured results and setup](browser-engine-feasibility.md).

Both require cross-origin isolation for shared memory. A single properly configured UnboundEMU host can serve the existing app and separate engine paths. The current downloaded HTML/Google Sites embed does not provide the same environment. The lab deliberately keeps upstream player settings and saves separate until adapters and migration rules are tested.

Sources: [EmulatorJS core catalogue](https://emulatorjs.org/docs4devs/cores/), [Azahar requirements](https://emulatorjs.org/docs/systems/azahar/), [threading requirements](https://emulatorjs.org/docs/options/#ejs_threads), [Genesis Plus GX](https://docs.libretro.com/library/genesis_plus_gx/), [Nintendo 64](https://emulatorjs.org/docs/systems/nintendo-64/).
