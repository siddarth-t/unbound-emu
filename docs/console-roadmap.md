# Console expansion roadmap

Update: non-threaded Panda3DS and Gecko now have experimental main-library adapters and optional single-file export. See [current capabilities and limitations](experimental-consoles.md). The hosted Azahar/Dolphin investigation below describes different engines.

Planning baseline: December 3, 2026. GBA, Nintendo DS, Genesis and Nintendo 64 are implemented. Genesis/N64 have original-probe validation; commercial gameplay and Chromebook results remain pending. Other systems below are proposed. Sequence is a recommendation; there are no calendar commitments or measured Chromebook performance claims.

## Direction

Build a reliable multi-brand library, starting with cartridge systems before disc systems and more demanding 3D platforms. Put Sega in the first expansion, and Sony in the first major follow-up. Preserve the same global/per-game settings, saves, keyboard controls, gamepad support, library images and selective HTML export across consoles.

The user supplied https://romsfun.com/roms/ as their browsing reference. That exact page could not be retrieved during research; no claim is made that its full catalogue was inspected, and similarly named domains were not substituted. A site's console catalogue is not evidence that our browser runtime supports those consoles. The roadmap concerns importing user-selected files, not integrating a download catalogue.

## Phase 0 — release foundation

Before another console ships:

- Confirm the pause/audio-start fix on the actual school Chromebook, both in Google Sites and as an exported file where permitted. Automated web/offline checks pass, but device confirmation is still needed.
- Add startup diagnostics distinguishing loading, awaiting an activation click, paused and failed. Do not infer ROM compatibility solely from a frame count.
- Make file import, size validation, save limits, button layouts and export selection fully registry-driven. Current import accepts uncompressed GBA/DS/Genesis/N64; it cannot identify arbitrary archives or disc images.
- Record exact core build/source provenance and licenses. Current documentation lists candidate cores, but does not establish availability or compatibility with our pinned EmulatorJS 4.2.3 assets. Verify that before adding each core; test runtime upgrades as separate milestones.

## Phase 1 — cartridge systems, including Sega

Recommended implementation order:

1. **Sega Genesis / Mega Drive — implemented.** Genesis Plus GX with three/six-button mappings, cartridge saves and standalone export. Region handling uses core defaults. Real-game and device validation remain.
2. **Game Boy / Game Boy Color.** Candidate: Gambatte. Add GB/GBC header identification, palette settings and clock-aware save testing. Present them clearly in the library even if they share a core.
3. **NES / Famicom.** Candidate: FCEUmm. Validate headers and supported mapper behaviour; defer Famicom Disk System firmware/disk handling to a separate task.
4. **SNES / Super Famicom.** Candidate: Snes9x. Test ordinary games and enhancement-chip games separately rather than assuming one working ROM proves the whole system.
5. **Sega Master System / Game Gear.** Evaluate shared Genesis Plus GX support versus a dedicated core in the pinned browser build. Add separate manifests, aspect ratios and controls; a shared core does not make identification automatic.

Expected relative integration effort: low to medium, compared with later phases. Chromebook suitability is a hypothesis to validate, not an FPS guarantee. [Candidate browser cores](https://emulatorjs.org/docs4devs/cores/), [Genesis Plus GX systems and formats](https://docs.libretro.com/library/genesis_plus_gx/), [Gambatte](https://docs.libretro.com/library/gambatte/).

Phase exit: each system passes the common release checklist below. Ship one console milestone at a time rather than waiting for the whole wave.

## Phase 2 — Sony PlayStation 1

**PS1 is the next major platform**, with PCSX ReARMed as the initial candidate. It needs more than an extension added to the importer:

- User-supplied firmware import and a clear missing/invalid-firmware message. The core has an HLE fallback, but upstream documents reduced compatibility; do not silently promise equivalent results.
- A game bundle containing its cue sheet and referenced tracks. Validate paths and missing tracks; never flatten arbitrary BIN files into unrelated library entries.
- Evaluate CHD support in the actual browser build, not just the native core. Add multi-disc identity and disc switching only after single-disc loading works.
- Memory-card save/export behaviour, digital and analog controls, and native-resolution defaults.
- Measure memory use and startup with disc-sized data. Our current full-file reads, copies and JSON-array state encoding need review before larger systems.

Expected effort: medium to high. First demonstrate a stable desktop session, then test the Chromebook before claiming support there. [PCSX ReARMed firmware, formats and memory cards](https://docs.libretro.com/library/pcsx_rearmed/).

## Phase 3 — broader hardware and selective 3D

**Nintendo 64 — implemented** with pinned Mupen64Plus-Next, analog stick/C-button mappings and standalone export. Controller-pak durability and representative game testing remain. Keep resolution modest initially. Availability of a browser core does not predict performance on the user's Chromebook. [N64 core documentation](https://docs.libretro.com/library/mupen64plus/).

Additional smaller expansions can be prioritized based on user interest: **PC Engine / TurboGrafx-16 cartridge games, Neo Geo Pocket/Color, WonderSwan/Color and Atari 2600**. Candidates include the corresponding Beetle/Mednafen-family cores and Stella. Verify the exact browser build, rotation/control requirements and firmware needs independently. Prioritize these based on user interest and validation cost. [Browser-core catalogue](https://emulatorjs.org/docs4devs/cores/).

## Phase 4 — disc add-ons and arcade

- **Sega CD:** reuse the disc/firmware infrastructure from PS1, with its own firmware validation, CD audio, region and save checks.
- **Sega 32X:** evaluate PicoDrive separately; Genesis support does not automatically cover 32X.
- **Neo Geo / selected arcade systems:** evaluate FinalBurn Neo. Preserve archive structure and validate the exact set, parent and BIOS dependencies. Start with a documented subset, not an undifferentiated promise of all arcade games. Provide a missing-file report instead of a blank screen. [FinalBurn Neo requirements](https://docs.libretro.com/library/fbneo/).
- **Sega Saturn:** a later feasibility prototype. A listed Yabause browser core is a starting point, not a compatibility or Chromebook-performance commitment.

Phase exit: multi-file imports, durable saves and selective offline exports must work without increasing the requirements of already-supported consoles.

## Phase 5 — research only, with explicit blockers

**PSP:** evaluate PPSSPP only after a hosting feasibility test. Current EmulatorJS documentation requires threads; its thread mode needs SharedArrayBuffer and COOP/COEP headers. Our adapter deliberately uses threads:false. A Google Sites embed or local HTML file cannot be assumed to satisfy these requirements. Do not promise PSP until the intended deployment works; if it needs a separate hosted mode, that is a product decision, not a silent loss of offline export. [PSP requirements](https://emulatorjs.org/docs/systems/psp/), [threading and headers](https://emulatorjs.org/docs/options/#ejs_threads).

**3DS (requested), Dreamcast and other demanding platforms:** separate prototypes only, with a suitable maintained browser core, graphics/input support and measured device results before scheduling implementation. A 3DS core appears in current upstream documentation, but is not thereby available in our pinned runtime.

**GameCube (requested):** experimental wasm-dolphin is now a credible candidate outside EmulatorJS. The local lab boots an original CPU-only DOL. Rendering, real gameplay, memory cards, input integration and Chromebook feasibility remain unvalidated. **3DS:** the local Azahar lab boots Craftus Reloaded and saves/loads a state. See [browser-engine feasibility](browser-engine-feasibility.md).

**Wii, PS2, PS3, Xbox/Xbox 360, Wii U, Switch and PS Vita:** outside the committed browser roadmap. Do not imply support from matching file extensions.

## Release checklist for every console

1. Pin and hash the core and required assets; document corresponding source and attribution. No ROMs, proprietary firmware or personal saves in Git.
2. Validate identification, malformed/oversized inputs and required companion files. Add format-specific archive support only with bounded extraction.
3. Verify real boot, moving frames, controls, pause/resume and audio activation using redistributable homebrew/probes. Add user-provided gameplay checks without committing the files.
4. Test cartridge saves or memory cards across close/reopen/export/import, and state slots 0–9 with core-version guards. A video-only probe is not a cartridge-save test.
5. Test game-specific settings, default controls, remapping, reset and cleanup when switching games.
6. Test the normal site and selective single-file export with networking disabled. Keep ROMs and personal firmware outside exported app HTML.
7. Record Chromebook and desktop results separately: browser/version, startup time, frame progression, sustained play, audio and save durability. Test Google Sites separately from direct hosting.
8. Keep CI green and publish limitations with the feature. Do not claim support from upstream documentation alone.

## Recommended next milestone

Validate Genesis/N64 with real games and the target Chromebook, then add **GB/GBC**. Continue the isolated 3DS/GameCube engine lab. Keep the four stable cores pinned while testing separate hosted adapters. Google Sites must link to the top-level host unless embedding can independently satisfy isolation requirements.

## Current implementation update

GB/GBC are now implemented using mGBA, superseding the Gambatte proposal above. Next validation priorities are clock-sensitive handheld saves, commercial 3DS graphics stability, and GameCube disc compatibility and persistent saves. Experimental integration and current limitations are tracked in experimental-consoles.md.
