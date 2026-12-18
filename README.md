<p align="center"><img src="src/logo.svg" width="78" height="78" alt=""></p>

# UnboundEMU

**Choose your consoles and export the entire emulator as one HTML file.** Open it in a browser to play offline, or embed it on a website that supports scripts and browser storage. Once exported, UnboundEMU runs without a backend, an account or a connection to an emulator service.

[Export HTML](#export-html) · [Run locally](#run-locally) · [Console support](#consoles) · [Contributing](CONTRIBUTING.md)

## Export HTML

1. [Run UnboundEMU locally](#run-locally) and click **Export HTML** in the library.
2. Select the consoles you want. The estimated file size updates as you choose. Game Boy, Game Boy Color and Game Boy Advance share one engine.
3. Click **Download HTML** to save `UnboundEMU.html`. The file includes the app, selected engines and license notices. Your games, saves, covers and settings stay in your browser.

### Play offline

Open `UnboundEMU.html` directly in your browser and click **Import games**. You can stop the local server and take the file to another computer. To bring your progress with you, [export your saves separately](#keep-your-progress).

### Embed on a website

Use the exported file as a standalone page or load it in an iframe. Site builders can limit the size of pasted HTML or restrict scripts and storage. If space is tight, export only the engines you need.

Public hosting and distribution of compiled builds are on hold pending the [engine source and license checks](docs/deployment.md#distribution-checklist). This repository contains the source and build instructions.

![The UnboundEMU library with four original test programs, custom covers and favorites](docs/screenshots/library.png)

*The screenshot uses original hardware tests with sample names and covers. Your library starts empty.*

## Run locally

Install [Node.js](https://nodejs.org/) with npm. Node.js 24 matches the version used in CI. From a terminal, run the following commands. If you already have a checkout, start with `npm ci` in its root folder.

```sh
git clone https://github.com/siddarth-t/unbound-emu.git
cd unbound-emu
npm ci
npm run assets:fetch
npm run build
npm run dev
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) and keep the terminal open. Choose **Import games** or drop an uncompressed file into the library, then select **Play**. Only import files you have permission to use. No commercial games, firmware dumps or keys are included.

**Try it without a game.** In a second terminal, run `node scripts/test-roms.mjs` from the project root. Import `.artifacts/roms/unbound-gba.gba` to render a simple color test. Press Ctrl+C in the server terminal when you're finished.

**Export from the terminal.** After `npm run build`, you can generate one HTML file for all seven standard consoles without starting the local server.

```sh
npm run export -- mgba desmume genesis_plus_gx mupen64plus_next pcsx_rearmed
```

Open the generated HTML file in `dist/`. For a smaller export, keep only the engine names you need. See the [deployment guide](docs/deployment.md) for examples.

## Consoles

The standard build supports seven consoles through five engines. 3DS and GameCube require [separate local builds](docs/3ds-gamecube.md#prepare-the-optional-engines).

| Console | Engine | Accepted files | Build |
| --- | --- | --- | --- |
| Game Boy | mGBA | `.gb` | Standard |
| Game Boy Color | mGBA | `.gbc` | Standard |
| Game Boy Advance | mGBA | `.gba` | Standard |
| Nintendo DS | DeSmuME | `.nds` | Standard |
| Sega Genesis / Mega Drive | Genesis Plus GX | `.md`, `.gen`, `.bin` | Standard |
| Nintendo 64 | Mupen64Plus-Next | `.z64`, `.v64`, `.n64` | Standard |
| Sony PlayStation (PS1) | PCSX ReARMed | `.cue` with `.bin` tracks, `.bin`, `.iso`, `.chd` v5, PS-X `.exe` or `.psx` | Standard |
| Nintendo 3DS | Panda3DS | `.3dsx`, decrypted `.3ds`, `.cci`, `.cxi` | Optional · High resource use |
| Nintendo GameCube | Gecko | `.dol`, `.iso`, `.gcm`, `.rvz` (Zstd or uncompressed) | Optional · High resource use |

**For PS1**, check **Sony PlayStation (PS1)** in **Export HTML**. For a multi-track game, select one CUE sheet and all its BIN files together. The built-in replacement BIOS works without a firmware file, though some games may fail to boot. See [PS1 formats and saves](docs/console-support.md#playstation-discs-and-saves).

**For 3DS and GameCube, save in the game and use Export save before leaving.** Import the .ue-save file with the same game to resume. Both support volume and mute. Fast-forward is available on 3DS but unavailable on GameCube. They can use several GiB of memory and may run slowly or fail to start. See [controls and format limits](docs/console-support.md) and [tested examples](docs/3ds-gamecube.md) before playing.

## Library and controls

- Search, favorite, rename or sort games by title, last played or playtime. Choose a cover image or let the player capture one when you exit.
- Set defaults in **Settings** and customize a title in **Game settings**. Use the fast-forward slider to choose a target speed and press **Space** to toggle it. Actual speed depends on the device and game.
- For local multiplayer, go to **Settings → Keymapping**, choose **Sony PlayStation (PS1)**, **Sega Genesis / Mega Drive** or **Nintendo 64**, and select **Add Player**. Share one keyboard between two PS1 or Genesis players or up to four N64 players. Adding a player preserves your existing bindings.

<details>
<summary>See the Nintendo 64 keymapping panel</summary>

<img src="docs/screenshots/keymapping.png" width="570" alt="Nintendo 64 settings with Player 2 selected, individual bindings and a two-player reset option">

</details>

## Keep your progress

GameCube also supports manual **Save state** and **Load state** in local slots 0–9. A state restores the entire session, including Slot A. These slots require the same game and engine build. Use **Export save** to move progress between devices. 3DS has no state support.

On standard consoles, use the game's save menu and **Export save** to back up cartridge data or the game's PS1 memory card. **Save state** captures a separate snapshot in one of ten slots (0–9). State files need the same game and a compatible core version.

Storage is local to the browser profile and site. Opening the same URL elsewhere does **not** sync saves. Export a backup before clearing site data, switching devices or moving an HTML file. On the other device, import the same game, launch it and use **Import save** or **Import state**.

## Development and licensing

Read the [contributing guide](CONTRIBUTING.md) for tests and issue reporting. See [settings](docs/settings.md), [architecture](docs/architecture.md), [security](docs/security.md) and the [console roadmap](docs/console-roadmap.md) for more detail.

The original application code is licensed under [GPL-3.0-or-later](LICENSE). EmulatorJS and the emulation engines have their own authors and [license terms](THIRD_PARTY_NOTICES), including a [noncommercial restriction for Genesis Plus GX](licenses/genesis_plus_gx.txt). Public distribution of compiled builds is on hold pending the [source and license checks](docs/deployment.md#distribution-checklist).
