# Local builds and distribution

## Local server

Follow the [setup commands](../README.md#run-locally). The development server binds to `127.0.0.1:4173` and serves the contents of `dist/`. Reload after rebuilding. The app uses relative asset paths so a subdirectory works too.

Hosting a build makes every file in its output directory accessible to visitors. Use a fresh build directory for any release. A local build can contain earlier HTML exports or optional engines left over from previous builds.

## Offline HTML

**Export HTML** lists prepared engines. The three Game Boy systems share one checkbox. PS1, 3DS and GameCube start unchecked in the local app to keep the default export small. The command line also supports selecting engines.

```sh
npm run export -- mgba
npm run export -- mgba desmume genesis_plus_gx mupen64plus_next pcsx_rearmed
npm run export -- pcsx_rearmed
```

The first command exports GB, GBC and GBA. The second exports all seven standard consoles. The third exports only PS1. With no engine names, `npm run export` includes mGBA and DeSmuME. Open the generated file under `dist/` in a browser. Each export embeds the app, selected engines, asset hashes and license notices. Import games separately.

Keep backups of your saves before switching browsers, moving an HTML file or replacing an embed. Browser storage depends on the profile, origin and embedding context. A website and a downloaded file can have separate libraries on the same device. An embed needs permission to run scripts and use storage. Audio and fullscreen may need a click inside the frame. Test on the target browser and host.

## Standard engine source references

Both variants of the five locked core archives contain `build.json` version 2.0.2 and `core.json`. The build reports omit Git revisions. The WebAssembly files contain the following short identifiers. Each matched a single commit in the most recent 1,000 commits checked on the corresponding EmulatorJS default branch.

| Component | Embedded version string | Matching upstream commit |
| --- | --- | --- |
| mGBA | `0.11-dev 1d9dbb1` | [1d9dbb1](https://github.com/EmulatorJS/mgba/commit/1d9dbb1dc8d51ed744fe6be82183f7f5076e549d) |
| DeSmuME | `git c6317a4` | [c6317a4](https://github.com/EmulatorJS/desmume/commit/c6317a446c3146ee30efe55a5c0763975a100ce7) |
| Genesis Plus GX | `v1.7.4 594cdf3` | [594cdf3](https://github.com/EmulatorJS/Genesis-Plus-GX/commit/594cdf3a666546f65f46391c3615ac5e9550bfc1) |
| Mupen64Plus-Next | `2.8-GLES3 c35e55e` and legacy `2.8-GLES2 c35e55e` | [c35e55e](https://github.com/EmulatorJS/mupen64plus-libretro-nx/commit/c35e55e87cbaa4cfc8355d8f91ceaa2beb212e9d) |
| PCSX ReARMed | `Starting PCSX-ReARMed 092633f8` | [092633f8](https://github.com/EmulatorJS/pcsx_rearmed/commit/092633f8ad0941958961e71f2cc372ab61364b5a) |
| RetroArch (shared) | `6dd4353` | [6dd4353](https://github.com/EmulatorJS/RetroArch/commit/6dd4353937ef48b6ec0bfbdbb15d1c5992d86927) |

To repeat the inspection, run `npm run assets:fetch`. For each standard and legacy archive under `public/vendor/cores/`, inspect `core.json`, `build.json` and printable strings in the contained `*_libretro.wasm`. Compare the embedded IDs with the linked repositories. A short ID is evidence for a source revision. It does not show every dependency, compiler option or local change used by the binary producer.

The two DeSmuME archives lack `license.txt`. The [license at the matched revision](https://github.com/EmulatorJS/desmume/blob/c6317a446c3146ee30efe55a5c0763975a100ce7/license.txt) matches [the bundled GPLv2 text](../licenses/GPL-2.0.txt) after whitespace normalization. The other four standard cores include license files.

## Distribution checklist

The repository contains the application source, build instructions and asset manifests. Downloaded engines and generated exports are excluded. **Public distribution of compiled builds is on hold.** This covers hosted copies, Pages, release downloads and standalone HTML.

| Component | Evidence in this repository | Still needed before distribution |
| --- | --- | --- |
| EmulatorJS 4.2.3 and four standard cores | [Pinned files and SHA-256 values](../assets.lock.json), [upstream notices](../THIRD_PARTY_NOTICES) | Match each shipped binary, including legacy variants, to the exact source, patches, build scripts and dependencies. Check the [embedded revision matches](#standard-engine-source-references) against complete build records. Obtain build records or rebuild from pinned source and retest. |
| Genesis Plus GX | [Custom license](../licenses/genesis_plus_gx.txt) | Check the noncommercial restriction and source requirements for modified versions before including this core. |
| Panda3DS | [Build notes](3ds-gamecube.md#source-and-build-provenance) and [tested hashes](../engines/integrated-engines.lock.json) | Preserve the actual frontend patches, local correction, core and submodule sources with reproducible build instructions. |
| Gecko | [Local patch](../engines/gecko-disc.patch) and [build notes](3ds-gamecube.md#gamecube-disc-build) | Confirm redistribution rights for the Solstice replacement IPL and retain the matching submodule sources and notices. |

For each proposed build, inventory the actual shipped files, verify hashes and licenses, and make the matching source available together with build instructions. See [GPLv3 section 6](https://www.gnu.org/licenses/gpl-3.0.html#section6) and the [component notices](../THIRD_PARTY_NOTICES). A link to a project's default branch cannot identify a particular binary.

Run the [test suite](../CONTRIBUTING.md#run-the-checks) from a clean checkout. Check offline startup, save export and reimport, and verify the published directory contains no games, personal data, firmware dumps or unintended builds. The [Pages workflow](../.github/workflows/pages.yml) is manual. Leave its source verification input off until the checks above are complete.
