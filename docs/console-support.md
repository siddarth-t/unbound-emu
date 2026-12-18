# Console support

See the [console table](../README.md#consoles) for engines and file extensions. Select a file directly after extracting any ZIP or 7z archive. An accepted file format means the importer recognizes the file. Each game's compatibility and speed depend on the engine and device.

## Default keyboard controls

Open **Settings → Keymapping** to change global controls or **Game settings → Keymapping** for one title. Enter is Start on every console. Direction keys below are listed in up, left, down, right order.

| Console | Movement | Buttons |
| --- | --- | --- |
| GB and GBC | Arrow keys | Z/X for A/B, Left Shift for Select |
| GBA | Arrow keys | Z/X for A/B, A/S for L/R, Left Shift for Select |
| DS | Arrow keys, pointer on the touch screen | Z/X for A/B, A/S for Y/X, Q/W for L/R, Left Shift for Select |
| Genesis | Arrow keys | Z/X/C for A/B/C, A/S/D for X/Y/Z, Left Shift for Mode |
| N64 | W/A/S/D for stick, arrows for D-pad, I/J/K/L for C buttons | Z/X for A/B, Q/E for L/R, Left Shift for Z trigger |
| PS1 | Arrow keys | Z/X for Cross/Circle, A/S for Square/Triangle, Q/W for L1/R1, 1/2 for L2/R2, Left Shift for Select |
| 3DS | Arrows for D-pad, I/J/K/L for circle pad, pointer on the lower screen | Z/X for A/B, A/S for Y/X, Q/W for L/R, Left Shift for Select |
| GameCube | Arrows for main stick, I/J/K/L for D-pad, T/F/G/H for C-stick | X/Z/C/V for A/B/X/Y, A/S/D for L/R/Z |

These are the initial single-player bindings. [Local multiplayer](settings.md#local-multiplayer-keyboard-controls) supports two PS1 or Genesis controllers or four N64 controllers on one keyboard. Hardware rollover may limit simultaneous key presses. The GameCube adapter currently exposes one controller.

## Gamepads for 3DS and GameCube

Press a button on a connected controller while the game has focus. The player uses the first controller the browser recognizes with a standard layout. The keyboard stays active. Some embedded pages restrict gamepad access.

| Console | Face buttons (bottom, right, left, top) | Sticks and shoulders |
| --- | --- | --- |
| 3DS | B, A, Y, X | Left stick controls the analog circle pad. Bumpers or triggers activate L/R. |
| GameCube | A, X, B, Y | Left stick controls movement, right stick controls the C-stick. Both use digital directions. Triggers activate L/R, right bumper activates Z. |

The D-pad and Start map directly. Back/Select maps to Select on 3DS. Keyboard remapping does not change these gamepad controls.

## Import and save limits

| Console | Maximum file size | Notes |
| --- | --- | --- |
| GB and GBC | 8 MiB | The importer checks the cartridge header, color flag, size and checksum. Real-time clock behavior needs more testing. |
| GBA | 64 MiB | Uses a built-in replacement BIOS. |
| DS | 512 MiB | Uses built-in replacement firmware. Choose a layout under Display. |
| Genesis | 16 MiB | A raw cartridge header is required even for `.bin`. Interleaved SMD, Sega CD and 32X are unsupported. |
| N64 | 128 MiB | The importer normalizes byte order before hashing, so equivalent dumps share saves. WebGL2 is the default. |
| PS1 | 900 MiB per disc | BIN/CUE, raw BIN, ISO or standalone CHD v5. PS-X homebrew must fit in 2 MiB of RAM. |
| 3DS | 1 GiB | Requires the optional Panda3DS build and WebGL2. Use decrypted software or homebrew. |
| GameCube | 1,459,978,240 bytes | Requires the patched Gecko build. A standalone DOL must be self-contained. Use a disc image when the executable reads additional game data. Wii discs and RVZ with Bzip2, LZMA or LZMA2 compression are unsupported. |

For standard consoles, cartridge saves and state slots 0–9 are separate. Available save data depends on the game and core. The N64 tests check save-buffer transfer, while long-term EEPROM, Flash and Controller Pak durability need more testing. Keep an exported backup.

**3DS and GameCube use manual save transfers.** Save in the game first and export a .ue-save file. Import it with the same game to restart with that data. See [3DS and GameCube troubleshooting](3ds-gamecube.md).

## PlayStation discs and saves

For a PS1-only export, run `npm run export -- pcsx_rearmed` after building. In the library, choose **Import games** and select one of these options.

- Select a CUE sheet and all its BIN tracks together. The sheet must use plain filenames and a MODE1/2352 or MODE2/2352 data track followed by optional audio tracks. Only one CUE sheet can be imported at a time.
- For a single data track, select the ISO or raw BIN directly. UnboundEMU checks for a PlayStation volume header to distinguish Genesis cartridges and GameCube discs.
- A standalone CHD v5 must contain CD track metadata. The importer checks the container. Compatibility with compressed images depends on the core and codec.
- PS-X EXE files run inside PCSX ReARMed. Windows programs are unsupported.

Each library entry gets its own 128 KiB memory card. Save within the game, then use **Export save** for a raw `.sav` backup. **Import save** replaces the card and restarts the game. A different disc or format creates a separate entry. Export a backup before restoring an older state. Disc swapping, analog controller mode and custom BIOS files are unsupported.

Run `node scripts/psx-test.mjs` for the local site or add `--offline` for the PS1-only HTML file. The original test program changes color when Cross is pressed. The suite checks both digital ports, save transfer, a reload and state slot 9. Add `--large` to test a padded 600 MiB disc. The CHD fixture is uncompressed and the audio track is silent. These tests do not establish commercial game compatibility or audio quality.
