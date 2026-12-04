# Experimental 3DS and GameCube

These consoles now share the UnboundEMU library and per-game keymapping. Cards, player and export choices show **Experimental · High resource use**. Engines load only when selected. The normal four-console export stays available; experimental cores are unchecked by default in Export HTML.

| Console           | Engine             | Accepted files                  | Observed result                                                                                                                                       |
| ----------------- | ------------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nintendo 3DS      | Panda3DS WASM port | .3dsx, decrypted .3ds/.cci/.cxi | Homebrew loads and advances 120+ ticks; output remains black. Gameplay is not verified.                                                               |
| Nintendo GameCube | Gecko              | .dol executables                | Original framebuffer probe renders red and blue in the integrated player. ISO/GCM disc images are not supported by this engine's browser entry point. |

Both use separate iframe runtimes, ordinary ArrayBuffer memory and no cross-origin isolation requirement. A combined HTML with all six engines is approximately 38 MiB. It includes engines, not games. Imported games remain in the local browser database. Actual Google Sites paste limits, school-device policies and Chromebook performance have not been validated. Two nested iframes do not bypass hosting restrictions; these particular engine builds avoid the SharedArrayBuffer requirement instead.

## Features and limitations

Keyboard mapping, pause/resume, fullscreen and exit are integrated. 3DS also maps the circle pad and bottom-screen pointer input. GameCube keyboard events are forwarded to its built-in pad handler. Input dispatch is implemented, but game-level controller behaviour remains unverified. Experimental settings expose only supported options.

There are **no persistent game saves, save states, audio, fast-forward, automatic covers or in-place reset** in these adapters yet. Those player controls are disabled. Exit and reopen to restart. Do not rely on progress surviving a session. Imported ROMs and library metadata still persist. Render ticks in performance information are scheduling counters, not proof that a game is rendering correctly or running at full speed. Startup errors and runtime exceptions appear in the player; startup has a 60-second timeout. A synchronous emulator hang can still make its browser tab unresponsive.

## Prepare the optional engines

Normal builds and CI do not download these experimental binaries. With a local Panda3DS browser build prepared as below:

```powershell
node scripts/prepare-experimental.mjs C:/path/to/panda3ds-webxr
node scripts/build.mjs
node scripts/export.mjs mgba desmume genesis_plus_gx mupen64plus_next panda3ds gecko
$env:UNBOUND_PANDA_ROOT = 'C:/path/to/panda3ds-webxr'
node scripts/experimental-test.mjs
node scripts/experimental-test.mjs --offline
```

The prepare command reads AlberWeb.js/.wasm from build-core, downloads the pinned Gecko public build, verifies its hashes, and writes ignored public/vendor files plus public/experimental-assets.json. The normal build merges those assets into dist/assets.lock.json when present. The browser verifies each asset's size and SHA-256, including embedded assets. No binary is committed to this repository.

The tests use an original GameCube framebuffer program and the external port's ctr-hello homebrew. They check startup, disabled unsupported controls, pause/resume, teardown, and fully embedded operation with networking disabled. Screenshots are under .artifacts/engine-lab. A black 3DS screenshot is a known unresolved failure, not a rendering pass.

## Source and build provenance

Panda3DS browser frontend/patches: https://github.com/gagarinyury/panda3ds-webxr at 52a57e006416bbba997f8fd800af5bb868e93740 (GPL-3.0-or-later). Its former public core files and fork repositories are unavailable; the local build was reconstructed from retained patches. Original core: https://github.com/wheremyfoodat/Panda3DS at 92e53d2. Initialize its recursive submodules; Dynarmic must be at e77b1ba0b7da7cbe93021b01a663acfe7c4dd516. Place this checkout in the frontend's Panda3DS directory. Apply patches/panda3ds-emscripten.patch there and patches/dynarmic-wasm32.patch in third_party/dynarmic, using git apply --ignore-space-change. The sole additional local correction is adding `#include <vector>` to src/core/renderer_gl/textures.cpp.

Built using Emscripten 7.0.1 (SDK release 9146b21a8350e85c9934cf570f7a6ceb7470623b), CMake 3.31.6 and Ninja 1.12.1 on Ubuntu under WSL. With that toolchain on PATH, from the frontend root:

```sh
emcmake cmake -S Panda3DS -B build-core -G Ninja -DCMAKE_BUILD_TYPE=Release -DENABLE_VULKAN=OFF -DENABLE_METAL=OFF -DENABLE_DISCORD_RPC=OFF -DENABLE_LUAJIT=OFF -DENABLE_RENDERDOC_API=OFF -DENABLE_FASTMEM=OFF -DENABLE_GIT_VERSIONING=OFF -DENABLE_WAYLAND=OFF -DENABLE_OPENGL=ON -DOPENGL_PROFILE=OpenGLES -DDYNARMIC_USE_BUNDLED_EXTERNALS=ON
cmake --build build-core --target AlberWeb -j8
```

The default all-target build failed in unrelated SDL mappings code; the AlberWeb target linked successfully. Keep all upstream licenses and dependency notices with the corresponding source.

Gecko source: https://github.com/ioncodes/gecko, observed source HEAD 91950c6364d8a464d6eb0a666dbf3a6dec24d5bb (GPL-3.0). Public module: https://gecko.layle.dev/pkg/gecko_web.js, SHA-256 cb2c9efca18a96a4d80208ac7068d95e5623ee5a4dd25de19ef93b99ab02b0fc. WASM: https://gecko.layle.dev/pkg/gecko_web_bg.wasm, SHA-256 6148c5148b6ac072269ebefae220d119803dcff6a487e19357f08a78ceffbbd2. The exact relationship between this published binary and the observed source HEAD has not been established; hashes establish binary identity only. Confirm corresponding source before public redistribution of that build. This integration does not include proprietary IPL/firmware.

Next work: establish 3DS rendering, validate actual controller input with interactive homebrew, add durable save adapters, audit exact binary/source correspondence, and then test user-supplied games and the target Chromebook. Disc-image support requires a different or extended GameCube engine.

### Audio-unlock compatibility fix

The pinned Panda3DS build exports miniaudio's unlock notification with C++ linkage (`__Z35ma_device__on_notification_unlockedP9ma_device`), but its WebAudio handler calls `_ma_device__on_notification_unlocked`. The adapter aliases the real function before engine initialization, preserving notification behavior. The browser regression test now clicks the 3DS canvas to exercise audio unlock and asserts that the engine remains running, online and in the offline export. This fixes the callback exception; it does not establish rendered gameplay or reliable audio support.
