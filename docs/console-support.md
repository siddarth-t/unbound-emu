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

## Experimental GameCube and 3DS

Both are in the main library with high-resource-use badges and optional single-HTML engine packaging. 3DS accepts decrypted 3DS/CCI/CXI and 3DSX; its test still has black video. GameCube accepts DOL executables and raw ISO/GCM discs and RVZ (Zstd/uncompressed) with the locally rebuilt engine. Original test discs verify independent file reads; commercial compatibility is untested. Persistent saves and fast-forward are unavailable. GameCube has experimental audio and volume controls; 3DS audio controls remain unavailable. See [experimental setup and limitations](experimental-consoles.md).

## Game Boy and Game Boy Color

GB/GBC cartridges use the existing mGBA engine, with separate library categories and controls. Header checksum, declared size and color hardware flags are validated. Export includes this shared engine only once. Original programs verify monochrome/color pixels, keyboard input, cartridge save backups and state restore online and offline. External boot firmware is not required. Clock-sensitive commercial saves have not been tested.
