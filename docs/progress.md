# Early development notes

This log records historical milestones. See [current console support](console-support.md) and [3DS and GameCube results](experimental-consoles.md) for the latest capabilities.

Validated on December 3, 2026. This is the first functional local platform milestone, not the complete long-term feature set.

## Implemented

- GBA and DS adapters using locally hosted, hash-pinned EmulatorJS 4.2.3 mGBA/DeSmuME binaries.
- Registry, persistent ROM library, duplicate hashing, header validation, search, favorites, sorting, rename, remove and playtime.
- Real core graphics, runtime audio path, keyboard/gamepad/touch integration, pause, reset, speed, volume and fullscreen.
- Cartridge save autosave/export/reimport; ten state slots (0–9) with ROM/core-version checks.
- Build-time and browser-generated selective offline HTML from the shared application.
- Service worker caching, asset integrity enforcement, frame counters, lifecycle cleanup, CI and manual Pages workflow.
- Architecture, integration guidance, threat model, upstream attribution.

## Verified

Eight unit tests and TypeScript checks pass. Original ARM framebuffer test programs boot and render expected output in both cores. The GBA probe writes SRAM; the DS probe initializes video but does not exercise game-level save SPI.

Headless Chrome 158.0.8127.89, Edge 158.0.4370.45 and Playwright Firefox 142.0.1 pass web, combined offline, GBA-only offline and DS-only offline checks. Each checks boot/frame progression, state save/load and library persistence. Cartridge-save export/reimport is tested with the GBA SRAM probe; the DS video probe does not generate cartridge saves. This verifies save transport, not every game's save semantics.

Offline files make zero HTTP(S) requests; tests also reject external script/style elements. Both full and selective exports include license texts. Screenshots in screenshots/ show original framebuffer probes, not commercial gameplay.

A corrupted runtime asset is rejected and the library recovers. After caching the shell and GBA core, the hosted app reloads and starts GBA with the browser offline.

Raw browser results are in validation/. Timing fields include test interactions and save work, not just startup. Frame-rate samples are short synthetic-probe observations, not real-game benchmarks. Headless execution and the development machine are not representative of Chromebooks.

## Fixes found during testing

- Local-file gamepad permission denial now degrades to keyboard/touch.
- Standalone packaging handles formatted stylesheet tags and literal replacement characters.
- Concurrent save flushes are awaited before disposal.
- Empty cartridge-save buffers leave existing saves untouched.
- Performance display resets when switching games.
- Duplicate runtime lifecycle controls are hidden so platform save handling owns exit/reset.

## Export sizes

Combined settings build: 7,358,848 bytes. Selective export size depends on the selected core.

## Remaining work

The initial test suite used original hardware probes. Audio quality, gamepad and touchscreen accuracy, long-duration saving and performance need additional gameplay testing.

Advanced CPU/register/memory debugging is not exposed by the selected runtime and is explicitly unavailable. Full metadata editing/import/export, patches, automatic state recovery and additional library sections remain future work. Genesis and N64 are now integrated; see the validation scope below.

Google Sites requires an authorized target for embedding validation. Browser storage denial currently gives a clear error; a temporary-memory gameplay fallback is not implemented. Storage exhaustion, crash injection and interrupted-download recovery require more testing.

Public Pages deployment and binary release distribution remain pending exact corresponding-source provenance for the downloaded core binaries. Upstream reports record build dates but not source commits. No downloaded emulator binary, ROM, BIOS or firmware is committed.

The initial repository was empty. Development used local Git and existing identity, with no fabricated history or global Git configuration changes.

## Preview/import fix

The preview server had been stopped after testing, leaving an open tab unable to fetch its manifest. Restored the preview and removed the manifest fetch from local ROM import. Selective standalone exports still enforce their included-core list. A regression test blocks manifest requests and confirms import succeeds without making one; launching with unavailable assets reports how to recover. Six unit tests and TypeScript checks pass.

## Library images

Game cards support locally stored PNG/JPEG/WebP covers, resized to at most 480 by 360 pixels. When a game has no cover, returning to the library captures a real core screenshot. Custom covers are preserved. Verified automatic capture, custom upload and persistence after reload in Edge. No online artwork service or ROM upload is involved.

## Settings and CI

Added global defaults and per-game overrides for gameplay, audio, display, saves and keyboard mapping. Fast-forward uses a 1–8× slider and switch, with Space as the remappable default toggle. DS screen layout applies to the live core. Settings persist locally and the same UI is included in standalone HTML. See settings.md for upstream references and scope.

Browser checks cover settings inheritance/persistence/isolation, iframe hotkeys, offline settings, live DS layout, IndexedDB v1-to-v2 preservation and real GBA keypad remapping/release. The DS probe does not exercise cartridge saving; acceptance checks verify its state round-trip and reserve cartridge-save checks for the GBA SRAM probe.

The five initial GitHub checks failed when ubuntu-latest selected Ubuntu 26.04, unsupported by pinned Playwright 1.56.1. CI now uses Ubuntu 24.04. Browser installation failed before browser tests ran; builds and unit tests had passed.

The first run on the supported runner then exposed an uncaught optional wake-lock permission rejection. The iframe now handles only that specific permission denial; unrelated errors remain visible. Local Edge and pinned Chromium checks cover web and offline exports.

## Pause synchronization

The upstream play/pause methods re-show their toolbar buttons unless called with dontUpdate. The adapter now preserves the hidden controls, reads runtime pause/audio state for the outer button, and explicitly resumes suspended audio. A contextual in-frame activation prompt appears only while audio is suspended, for browsers that require a gesture in that frame. Regression checks verify frame counts stop/restart and both resume paths recover suspended audio. The reported Chromebook/Google Sites environment still needs user confirmation.

## Offline pause test correction

Pinned Chromium can initially suspend audio for a local-file export. Reproduced the five-frame stall locally; the startup activation prompt successfully resumes it. The pause regression now waits for either frame progression or that prompt, activates it when present, then verifies playback and both pause/resume paths. It retains the frame-progress assertions.

## Playtime clock correction

Reproduced a startup race that credited 120 seconds of library idle time to a reopened game: the runtime became available while its metadata write was pending, before lastTick was reset. The clock now advances even when no game is open, excludes loading/hidden player sessions, and pauses the core before exit saves. A regression test delays startup storage and advances two minutes in the library, then verifies only actual session time is added in web and offline exports. Existing totals are preserved because historical idle time cannot be reconstructed reliably.

## Genesis and Nintendo 64

Added hash-pinned Genesis Plus GX and Mupen64Plus-Next assets, validated cartridge import, canonical N64 byte-order conversion, console-specific keyboard layouts, saves/states, and combined/selective offline exports. Full upstream license texts are retained. These assets share the existing corresponding-source provenance limitation.

Original hardware probes validate real boot/framebuffer output, Genesis A input recorded in SRAM, and N64 A/analog-stick input reflected in framebuffer colors. Browser tests cover slot 9 save/load, save export/reimport, persistent library entries and offline execution without HTTP requests. Genesis writes a recognizable SRAM marker. N64 verifies save-buffer transport, not game-level EEPROM/Flash/controller-pak durability. Commercial games, physical controllers, audio quality and Chromebook performance remain untested for these new cores.

The [experimental adapters](experimental-consoles.md) were added after this milestone.

## Hosted engine feasibility lab

A follow-up search found experimental browser engines outside EmulatorJS. On desktop Edge 158, the isolated local host ran Craftus Reloaded (3DS), advanced frames and saved/loaded an upstream state. A generated GameCube DOL ran its CPU loop in wasm-dolphin with advancing ticks and the expected program counter. The GameCube probe uses a null renderer and proves neither graphics nor game compatibility.

The same host can serve the current app and both engine paths. An isolated same-origin iframe retained shared memory; a non-isolated parent lost it even with delegation. No Google Sites deployment or Chromebook measurement was performed. Optional scripts/engine-lab-test.mjs reproduces these checks against the pinned external builds; see browser-engine-feasibility.md. Production imports and saves are unchanged.
