# Nintendo 3DS and GameCube

**High resource use.** 3DS and GameCube share the main library, per-game keymapping and offline exporter. Each requires a separate engine build. Prepare the engines before importing games on a fresh installation.

**Save in the game, then choose Export save before restarting or leaving.** Choose Import save with the same game to restart with your backup. These engines keep in-game saves in memory for the session. The player does not create periodic browser copies.

- GameCube starts with a blank 2 MiB Slot A card. If the game offers to format the new card, do so before saving. The backup contains the whole card.
- 3DS collects the game's SaveData, SDMC and save format record. The limit is 32 MiB of data across 2,048 files and directories. 3DS save states are unavailable.
- The binary .ue-save file includes the exact ROM hash and a SHA-256 integrity check. Use it with UnboundEMU and the same ROM. Raw card dumps and external save formats are unsupported.

### GameCube state slots

Choose a slot from 0 to 9. **Save state** (F2) takes a compressed snapshot on demand. **Load state** (F4) restores the machine and its memory card together, replacing the running session. Export any newer in-game save first. Slots use local browser storage and require the same ROM and Gecko WASM build. Each save replaces the previous snapshot in that slot. No slots are created automatically.

State files contain native engine structures, so the browser player only loads its own local snapshots. Use manual save files to transfer progress. A snapshot can briefly pause gameplay and needs additional working memory. Size and speed depend on the game.

### Player controls

Both support per-game audio settings and the **M** mute shortcut. On 3DS, **Space** toggles fast-forward at the chosen speed (1× to 8×). The player limits extra work on slow devices to keep controls responsive. GameCube has no fast-forward. Both consoles can capture a library cover on exit. The player uses a recent nonblank frame (the top screen on 3DS). Choosing **Remove image** stops automatic capture for that game. Use **Set cover** for a custom image. Both support pause, restart, fullscreen and return to the library.

| Console | What has worked | Limitations |
| --- | --- | --- |
| Nintendo 3DS | With shader compatibility mode enabled, a local Super Mario 3D Land test reached the opening cutscene. Gameplay was also reported separately. | Some software still shows a black screen or loses the WebGL context. Audio can stutter, especially at higher speeds. Enable **Mute during fast-forward** in Audio settings if needed. |
| Nintendo GameCube | Original test discs booted and read separate files in ISO, GCM and RVZ formats. Sonic Adventure 2 Battle reached the memory-card prompt in a local test, with audio samples confirmed in another run. | A startup observation ran around 10 FPS on one desktop. Sound may cut out at low speeds. A single controller is available. |

These observations cover specific sequences. They do not establish full-game compatibility or Chromebook performance. The [console guide](console-support.md) lists controls, formats and size limits.

## Troubleshooting

- **3DS blank screen or WebGL error.** Enable **Game settings → Display → 3DS shader compatibility mode** before starting. This default moves vertex processing to the CPU. Older overrides can disable it. Restart after changing it. A browser still needs a working WebGL2 context. Try a separate browser window if an embedded view fails.
- **3DS touch input.** Select vertical or side-by-side screens under Display. Click the emulated lower screen in the chosen layout.
- **GameCube audio.** Click inside the game or press a mapped control to unlock WebAudio. Check volume and mute. Playback gaps can mean the emulator is running too slowly.
- **GameCube read errors.** A DOL contains executable code and may depend on additional files. Use a complete ISO, GCM or supported RVZ when the game requires a disc. The core reads RVZ chunks on demand. A compressed image can still use several GiB of memory.
- **Startup stalls.** Choose **Back to library** to cancel. Restart creates a fresh engine after a failure. The startup timeout is 60 seconds while the browser can still process events. Render ticks only measure scheduled work. They can advance while the picture stays black.

## Prepare the optional engines

Build both engines first using the [Panda3DS notes](#source-and-build-provenance) and [Gecko instructions](#gamecube-disc-build). The preparation script expects both local source trees. Run the standard dependency and asset installation from the [README](../README.md#run-locally), then run these commands from the repository root.

```sh
node scripts/prepare-optional.mjs C:/path/to/panda3ds-webxr C:/path/to/gecko
npm run build
npm run export -- mgba desmume genesis_plus_gx mupen64plus_next panda3ds gecko
npm run dev
```

Preparation reads `build-core/AlberWeb.js` and its WASM file from Panda3DS, plus `crates/web/pkg/gecko_web.js` and `gecko_web_bg.wasm` from Gecko. It writes ignored assets under `public/vendor/` and their hashes to `public/optional-assets.json`. The build merges them into `dist/assets.lock.json`. Check local artifacts against [the tested hashes](../engines/integrated-engines.lock.json) when reproducing a build.

In **Export HTML**, the optional engines start unchecked. The six engines in the example cover eight consoles. Append `pcsx_rearmed` to include PS1 as the ninth. These builds use separate iframes and ordinary ArrayBuffers without cross-origin isolation. Browser storage limits, graphics support and embedding policies still apply.

## Run the probes

Keep the server running on port 4173. In a second PowerShell terminal, point `UNBOUND_PANDA_ROOT` at the frontend containing `run/ctr-hello.3dsx`. Without that variable the optional engine test generates a minimal 3DS program. The save test generates its own homebrew programs for both consoles.

```powershell
$env:UNBOUND_PANDA_ROOT = 'C:/path/to/panda3ds-webxr'
node scripts/optional-cores-test.mjs
node scripts/optional-cores-test.mjs --offline
node scripts/manual-save-test.mjs
node scripts/manual-save-test.mjs --offline
node scripts/gamecube-disc-test.mjs --rvz --offline
node scripts/gamecube-input-test.mjs --offline
```

The original GameCube programs exercise rendering, disc reads and controller input. The 3DS homebrew probe has produced black video despite advancing ticks. Its startup checks cannot establish rendering quality. See the optional local-file tests below for the separate commercial-game observations.

The manual save test uses original homebrew programs. One reads and increments a byte on Slot A through the GameCube EXI interface. The other uses the 3DS filesystem service to format an archive, write a counter and increment it on the next launch. Both tests import a download in a fresh browser profile. The GameCube test also reloads the player and restores slot 9 while paused. The disc tests exercise F2 and F4 on generated ISO, GCM and RVZ images. These tests do not establish compatibility with individual commercial titles.

## Source and build provenance

Panda3DS browser frontend/patches: https://github.com/gagarinyury/panda3ds-webxr at 52a57e006416bbba997f8fd800af5bb868e93740 (GPL-3.0-or-later). Its former public core files and fork repositories are unavailable; the local build was reconstructed from retained patches. Original core: https://github.com/wheremyfoodat/Panda3DS at 92e53d2. Initialize its recursive submodules; Dynarmic must be at e77b1ba0b7da7cbe93021b01a663acfe7c4dd516. Place this checkout in the frontend's Panda3DS directory. Apply patches/panda3ds-emscripten.patch there and patches/dynarmic-wasm32.patch in third_party/dynarmic, using git apply --ignore-space-change. The sole additional local correction is adding `#include <vector>` to src/core/renderer_gl/textures.cpp.

Built using Emscripten 7.0.1 (SDK release 9146b21a8350e85c9934cf570f7a6ceb7470623b), CMake 3.31.6 and Ninja 1.12.1 on Ubuntu under WSL. With that toolchain on PATH, from the frontend root:

```sh
emcmake cmake -S Panda3DS -B build-core -G Ninja -DCMAKE_BUILD_TYPE=Release -DENABLE_VULKAN=OFF -DENABLE_METAL=OFF -DENABLE_DISCORD_RPC=OFF -DENABLE_LUAJIT=OFF -DENABLE_RENDERDOC_API=OFF -DENABLE_FASTMEM=OFF -DENABLE_GIT_VERSIONING=OFF -DENABLE_WAYLAND=OFF -DENABLE_OPENGL=ON -DOPENGL_PROFILE=OpenGLES -DDYNARMIC_USE_BUNDLED_EXTERNALS=ON
cmake --build build-core --target AlberWeb -j8
```

The default all-target build failed in unrelated SDL mappings code; the AlberWeb target linked successfully. Keep all upstream licenses and dependency notices with the corresponding source.

Gecko source: https://github.com/ioncodes/gecko, observed source HEAD 91950c6364d8a464d6eb0a666dbf3a6dec24d5bb (GPL-3.0). Public module: https://gecko.layle.dev/pkg/gecko_web.js, SHA-256 cb2c9efca18a96a4d80208ac7068d95e5623ee5a4dd25de19ef93b99ab02b0fc. WASM: https://gecko.layle.dev/pkg/gecko_web_bg.wasm, SHA-256 6148c5148b6ac072269ebefae220d119803dcff6a487e19357f08a78ceffbbd2. The exact relationship between this published binary and the observed source HEAD has not been established; hashes establish binary identity only. Confirm corresponding source before public redistribution of that build. This integration does not include proprietary IPL/firmware.

### Audio-unlock compatibility fix

The tested Panda3DS build exports miniaudio's unlock notification with C++ linkage (`__Z35ma_device__on_notification_unlockedP9ma_device`), but its WebAudio handler calls `_ma_device__on_notification_unlocked`. The adapter aliases the real function before engine initialization, preserving notification behavior. The browser regression test now clicks the 3DS canvas to exercise audio unlock and asserts that the engine remains running, online and in the offline export. This fixes the callback exception; it does not establish rendered gameplay or reliable audio support.

## GameCube disc build

The browser entry point now passes ISO/GCM images to image::load_dvd and GameCube::with_ipl_hle. The disc stays mounted; reads use the emulator's DVD interface. This does not merely extract and launch the DOL. Ownership of the incoming ROM buffer transfers into the parser, avoiding a second full-size WASM copy. The adapter releases the temporary JavaScript ROM reference after startup; hashing also avoids an unnecessary JavaScript copy.

Use Gecko revision 91950c6364d8a464d6eb0a666dbf3a6dec24d5bb and apply engines/gecko-disc.patch with the local Git CLI. Initialize the top-level submodules (recursive Dolphin build dependencies are not needed for this WASM target). The Solstice submodule is 9a44eeb775229e08ee80362e09e9fa29e16a41d0; it supplies the replacement IPL. The Dolphin submodule is 8d2ad1a662472955497e5bb79d7b9ec6999e1f0d; it supplies the free DSP replacement. No proprietary firmware dump was used. Preserve upstream notices; the pinned Solstice checkout has no top-level license file, so confirm redistribution permission for that component before publicly distributing compiled bundles.

Build from crates/web using Rust 1.96.0 and wasm-bindgen CLI 0.2.118, matching Cargo.lock. Add the wasm32-unknown-unknown Rust target. Set CC_wasm32_unknown_unknown and AR_wasm32_unknown_unknown to the local Emscripten SDK's clang and llvm-ar (the tested SDK is 7.0.1). Then run:

```sh
cargo +1.96.0 build --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir pkg --out-name gecko_web target/wasm32-unknown-unknown/release/web.wasm
```

The prepare command now requires this local Gecko build and does not fetch the old DOL-only public binary. engines/integrated-engines.lock.json records tested artifact hashes. The public Gecko hashes above describe the earlier DOL-only build.

Raw ISO/GCM imports validate magic, apploader and executable bounds, FST names/directories and file bounds before calling WASM. Wii, archives and oversized files remain unsupported. RVZ support is described below. The maximum accepted file size is 1,459,978,240 bytes; this permits full-size GameCube images but does not establish that a particular browser has sufficient memory. Expect several GiB of working memory and possible quota/allocation failures on constrained devices.

scripts/gamecube-disc-probe.mjs constructs an original miniature disc, including an original apploader and a separate pixel-data file. scripts/gamecube-disc-test.mjs tests ISO and GCM imports and verifies red/blue output changes to green when only that file changes. Both hosted and --offline integrated tests passed. These are disc I/O tests, not evidence of commercial-game compatibility, game-level saves or acceptable speed.

## Startup cancellation

Back to library cancels startup immediately, including asset download and a stalled core. Each launch has a generation guard; completion/failure from a cancelled launch cannot change the new player's state. Both engine adapters abort pending asset requests and ignore callbacks after disposal. scripts/startup-cancel-test.mjs covers a delayed N64 asset fetch, a deliberately stalled WASM initialization, library return and a subsequent successful GBA launch; the stalled initialization test also runs from the offline export.

## RVZ support

GameCube RVZ is now accepted with Zstandard compression or no compression. The patched browser crate enables the image crate's rvz feature and routes .rvz files through the mounted-disc loader. The patch includes the matching Cargo.lock change, so the documented --locked rebuild remains reproducible. Compressed chunks are decoded on demand; the app does not convert the entire RVZ into an ISO first.

The importer checks the signature, compatible version, compressed/logical sizes, GameCube disc type, compression mode, block size and metadata bounds. Supported block sizes are 32 KiB–32 MiB under the format's alignment rules. Bzip2, LZMA and LZMA2 RVZ files are rejected with instructions to use Zstd/uncompressed RVZ or ISO/GCM. Wii RVZ is not supported. Compressed files can still require substantial working memory and CPU.

The original disc fixture is packaged into RVZ using the layout documented in Dolphin's docs/WiaAndRvz.md, with correct header hashes, Zstd-compressed metadata and data blocks. The uncompressed variant is also tested. Run scripts/gamecube-disc-test.mjs --rvz, optionally with --offline. Tests verified boot, DVD reads, and changed output when the separate pixel-data file changes. This does not establish compatibility with all commercial RVZ images or performance on school devices.

### Large disc memory ceiling

The patched Gecko build raises its WASM memory ceiling from 512 MiB to 2 GiB while retaining 128 MiB initial memory. The old ceiling caused a 1 GiB RVZ buffer to trap in wasm-bindgen allocation before the Rust entry point or panic hook ran. The larger ceiling permits growth on demand; it does not guarantee sufficient browser memory or game compatibility.

scripts/gamecube-memory-test.mjs is an opt-in allocation regression using the original RVZ probe padded to 32 MiB and 1 GiB. It requires several GiB of free system memory and checks that both buffers reach engine startup. No commercial game data is included.

## Recovery, layout and controller updates

Restart now recreates the engine after a fatal error. Failed engines cannot resume; the library remains available. 3DS settings offer vertical and side-by-side screens with layout-aware bottom-screen touch input. Pointer capture loss releases touch, and the temporary ROM buffer is released after writing the engine file. The separate shader compatibility workaround is described below.

The locally rebuilt GameCube engine adds C-stick keyboard directions (T/G/F/H). Opposing directions neutralize an axis; releasing one restores the remaining held direction. The reproducible source patch and engine hashes include this change. Only one GameCube controller is currently supported.

## Large-ROM storage and GameCube frame-boundary fix

ROMs above 64 MiB are stored as IndexedDB Blobs, avoiding Chromium's serialized typed-array record limit (observed around 127 MiB). Existing byte-array records remain readable. This does not remove storage quota or runtime memory limits. The original 140 MiB storage regression verifies exact endpoint bytes, backward compatibility and deletion.

A local Sonic Adventure 2 Battle RVZ (1,151,284,868 bytes) reproduced a Gecko panic in backend-wgpu/render.rs: pending draws referenced vertices discarded at the next VSync. The browser frontend now flushes and submits pending draws before resetting its scratch-buffer epoch. The patched build reached the game's no-memory-card prompt during a 60-second observation, around 10 FPS on the test machine. This establishes progress beyond the reproduced panic, not full gameplay or save support. No game bytes are included in source or exports.

Run `node scripts/gamecube-file-test.mjs <local RVZ path>` for an optional 60-second engine-error check and screenshot. It requires the prepared local core and several GiB of free memory. The original RVZ disc and C-stick regressions remain available for tests without commercial games.

### Mario 3D Land compatibility check

The local 512 MiB Mario file now imports successfully. With GPU vertex acceleration, the setup-menu sequence reproduced a blank compiler log followed by WebGL context loss. With CPU vertex processing enabled before launch, the same sequence reached the rendered opening cutscene without the failure. The 3DS shader compatibility setting therefore defaults to enabled; existing explicit overrides are retained. Restart after changing it. This is a workaround for the observed sequence, not proof of complete gameplay or acceptable Chromebook speed. Run `node scripts/mario-startup-test.mjs <local Mario file>` for this optional local-file check.

## GameCube audio and performance

The browser core now sends real stereo PCM from the emulated audio DMA sink to WebAudio, preserving the 32/48 kHz source rate. Click the game or press a game control to unlock browser playback. Volume, mute, pause, restart and exit manage the audio lifecycle. Queues are bounded; samples are discarded while playback is suspended rather than building an unlimited backlog. Low emulation speed still causes audible gaps; this is not time-stretched audio or a full-speed guarantee.

The native WebAudio regression uses an original tone and checks the output waveform, volume mute and context closure. The optional `node scripts/gamecube-audio-test.mjs <local RVZ path>` checks non-silent game PCM, scheduling, gesture unlock, pause and exit. A local Sonic test delivered nonzero samples without engine failure.

The redundant engine performance overlay is skipped inside UnboundEMU. Native emulation/render submission timings are exposed for profiling. A Sonic startup observation showed approximately 99–121 ms spent emulating a frame versus 0.3–0.6 ms for measured renderer CPU work (not a GPU completion measurement), so presentation tuning alone cannot deliver full speed. The web port uses CPU interpretation; no browser JIT or frameskip is introduced.

The standalone web Cargo manifest now enables one codegen unit and fat link-time optimization (it does not inherit the top-level workspace profile). The tested WASM shrank from roughly 13.3 MB to 10.6 MB. This is a download/compilation-size improvement; runtime speed is measured separately and remains far below full speed in Sonic.

The optimized local Sonic audio run completed the same scripted observation with non-silent PCM and no engine error. It reported 672 scheduled engine ticks versus 604–642 in earlier runs, and a final emulation sample of 93 ms. These are noisy single-machine observations across startup scenes, not a controlled FPS benchmark or a promised percentage improvement. Full-speed playback remains out of reach in this test.

## 3DS memory and layout optimization

The 3DS adapter transfers the imported byte buffer to Emscripten MEMFS instead of allocating another full-ROM copy. For the 512 MiB Mario test file this avoids a 512 MiB duplicate at that handoff. The loader releases its own reference after handing ownership to the iframe, and repeated application of an unchanged screen layout no longer resizes/clears the canvas or resets touch. Offline tests verify shared buffer ownership and that unchanged layouts make no native layout call. These are memory/startup and settings-path improvements, not a measured gameplay FPS gain.

A player reported working 3DS gameplay after the compatibility fix. This is recorded separately from the automated Mario startup sequence. 3DS supports manual save files. It has no save states. Compatibility varies by game and device.
