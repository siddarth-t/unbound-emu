# Hosted browser-engine feasibility

Update: non-threaded Panda3DS and Gecko now have experimental main-library adapters and optional single-file export. See [current capabilities and limitations](experimental-consoles.md). The hosted Azahar/Dolphin investigation below describes different engines.

Measured December 3, 2026. This is an optional local experiment, not released console support.

## Decision

There is enough evidence to continue with both consoles. Serve one top-level UnboundEMU host with different engine paths. Keep the stable EmulatorJS cores pinned; load an Azahar or Dolphin player only when needed. The lab demonstrates hosting and engine execution, not a unified library/save adapter.

Google Sites can link to this host. Do not assume its embed can provide cross-origin isolation. A local HTML file cannot replace the required HTTP headers. No public hosting was configured or changed.

## Observed results

Windows desktop, Edge 158.0.4370.45, headless browser, normal browser security settings:

- **3DS:** the external Azahar player booted the redistributable Craftus Reloaded homebrew. Both screens rendered. Frame count advanced from 135 to 255 over two seconds; its displayed rate was 59.8 FPS at the title/menu screen. The upstream save-state and load-state controls reported success. This is not a commercial-game, long-session save, audio-quality or Chromebook benchmark.
- **GameCube:** the wasm-dolphin module executed its PowerPC/WASM arithmetic check (100 + 23 = 123). It then booted an original 12-byte program in a DOL container, stayed Running, advanced emulated ticks, and reported PC 0x80003104/0x80003108, the loop addresses. It used the null video backend. No GameCube graphics, disc loading, game controls, memory cards or playable performance have been established by this test.
- **Hosting:** both prototypes share one origin with the existing app. A same-origin iframe under an isolated parent retained crossOriginIsolated. A child of a non-isolated parent reported false and SharedArrayBuffer was unavailable, despite allow="cross-origin-isolated". This reproduces the relevant browser constraint; it is not a live Google Sites test.

Local screenshots and JSON measurements are written to ignored .artifacts/engine-lab/. The test does not read user games or personal saves; it creates a fresh browser profile.

## Reproduce

Clone the external engines with the local Git CLI into separate directories. The measured revisions and WASM hashes are in experiments/browser-engines.lock.json. Do not substitute current main without repeating validation.

- wasm-dolphin checkout: 08570dc95cc793688fae58d59678f5c2882bffaf. Its committed core is sufficient for the probe.
- gaemboy-3ds-web: fetch the gh-pages branch and check out build commit 0441d8f in a separate worktree. SOURCE.txt identifies source revision 4e7b35f99338ca0f5be579e2819ca40c32b8d70b. The build includes the documented, redistributable Craftus Reloaded demo.

After the normal UnboundEMU build, in PowerShell:

```powershell
$env:UNBOUND_3DS_ROOT = 'C:/path/to/gaemboy-3ds-build'
$env:UNBOUND_GAMECUBE_ROOT = 'C:/path/to/wasm-dolphin'
node scripts/engine-lab-test.mjs
node scripts/engine-lab.mjs
```

Open http://127.0.0.1:4188/. The server listens only on loopback, serves the supplied directories and dist/, and adds COOP: same-origin / COEP: require-corp. /app/ is the current app; /3ds/ and /gamecube/ are upstream experimental players with their own UI/storage. This is intentionally opt-in and excluded from the normal browser suite: it needs separately fetched engines and licensed homebrew. No binaries or homebrew were copied into this repository.

## Work before normal library support

1. Start with a 3DS adapter: stream large files instead of JSON/base64/full-file copies, map our input and screen layout, and expose explicit ready/paused/failed states.
2. Design per-engine save containers, export/import and migration. Do not mix the upstream IndexedDB state with existing UnboundEMU saves or claim automatic compatibility.
3. For GameCube, first validate a rendered homebrew and actual controller input, then saves and selected user-provided games. A running CPU is insufficient.
4. Verify hosting headers, worker/canvas permissions, memory requirements and graceful unsupported-browser messages. Keep the existing offline export for the four stable consoles; advanced engines need a hosted mode.
5. Test the actual Chromebook before making a performance commitment. The 3DS player reports a 1024 MB WASM memory configuration; this is not a measurement of browser resident memory and can still be significant on low-memory devices.
6. Audit corresponding source, patches, assets and licenses before redistributing an integrated binary build. External projects' provenance files are leads to verify, not a substitute for that audit.

## Upstream attribution

[GAEMBOY 3DS Web](https://github.com/DomenicoGonnelli/gaemboy-3ds-web) is an Azahar/Citra-derived GPLv3-or-later browser port. Its build records source in SOURCE.txt and pins Azahar plus patches in the source tree. The homebrew is [Craftus Reloaded](https://github.com/RSDuck/craftus_reloaded), by Kemal Afzal (RSDuck), MIT, with XSSheep textures under CC BY-SA; the external build retains its notices.

[wasm-dolphin](https://github.com/dougchansan/wasm-dolphin) is an experimental Dolphin-derived GPLv2-or-later browser port. Its provenance directory records upstream Dolphin revision and patch hashes. Our lab references those files in the separate checkout without copying or modifying them.
