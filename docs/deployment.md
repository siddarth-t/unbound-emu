# Local builds and distribution

## Local server

Follow the [setup commands](../README.md#run-locally). The development server binds to `127.0.0.1:4173` and serves the contents of `dist/`. Reload after rebuilding. The app uses relative asset paths so a subdirectory works too.

Hosting a build makes every file in its output directory accessible to visitors. Use a fresh build directory for any release. A local build can contain earlier HTML exports or optional engines left over from previous builds.

## Offline HTML

**Export HTML** lists prepared engines. The three Game Boy systems share one checkbox. Prepared experimental engines start unchecked. The command line also supports selecting engines.

```sh
npm run export -- mgba
npm run export -- mgba desmume genesis_plus_gx mupen64plus_next
```

The first command exports GB, GBC and GBA. The second exports all six standard consoles. With no engine names, `npm run export` includes mGBA and DeSmuME. Open the generated file under `dist/` in a browser. Each export embeds the app, selected engines, asset hashes and license notices. Import games separately.

Keep backups of your saves before switching browsers, moving an HTML file or replacing an embed. Browser storage depends on the profile, origin and embedding context. A website and a downloaded file can have separate libraries on the same device. An embed needs permission to run scripts and use storage. Audio and fullscreen may need a click inside the frame. Test on the target browser and host.

## Distribution checklist

The repository contains the application source, build instructions and asset manifests. Downloaded engines and generated exports are excluded. **Public distribution of compiled builds is on hold.** This covers hosted copies, Pages, release downloads and standalone HTML.

| Component | Evidence in this repository | Still needed before distribution |
| --- | --- | --- |
| EmulatorJS 4.2.3 and four standard cores | [Pinned files and SHA-256 values](../assets.lock.json), [upstream notices](../THIRD_PARTY_NOTICES) | Match each shipped binary, including legacy variants, to the exact source, patches, build scripts and dependencies. The four upstream build reports record dates and options but omit commit IDs. Obtain build records or rebuild from pinned source and retest. |
| Genesis Plus GX | [Custom license](../licenses/genesis_plus_gx.txt) | Check the noncommercial restriction and source requirements for modified versions before including this core. |
| Panda3DS | [Build notes](experimental-consoles.md#source-and-build-provenance) and [tested hashes](../experiments/integrated-engines.lock.json) | Preserve the actual frontend patches, local correction, core and submodule sources with reproducible build instructions. |
| Gecko | [Local patch](../experiments/gecko-disc.patch) and [build notes](experimental-consoles.md#gamecube-disc-build) | Confirm redistribution rights for the Solstice replacement IPL and retain the matching submodule sources and notices. |

For each proposed build, inventory the actual shipped files, verify hashes and licenses, and make the matching source available together with build instructions. See [GPLv3 section 6](https://www.gnu.org/licenses/gpl-3.0.html#section6) and the [component notices](../THIRD_PARTY_NOTICES). A link to a project's default branch cannot identify a particular binary.

Run the [test suite](../CONTRIBUTING.md#run-the-checks) from a clean checkout. Check offline startup, save export and reimport, and verify the published directory contains no games, personal data, firmware dumps or unintended builds. The [Pages workflow](../.github/workflows/pages.yml) is manual. Leave its source verification input off until the checks above are complete.
