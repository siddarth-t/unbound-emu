# Console expansion roadmap

The standard build includes GB, GBC, GBA, DS, Genesis and N64. Optional Panda3DS and Gecko builds add experimental 3DS and GameCube support. See the [console guide](console-support.md) for current features. The proposals below have no fixed release dates.

## Phase 0 — release foundation

Before another console ships:

- Confirm the pause/audio-start fix on a Chromebook, both in Google Sites and as an exported file where permitted. Automated web/offline checks pass, but device confirmation is still needed.
- Add startup diagnostics distinguishing loading, awaiting an activation click, paused and failed. Do not infer ROM compatibility solely from a frame count.
- Make file import, size validation, save limits, button layouts and export selection fully registry-driven. The importer supports the [listed formats](../README.md#consoles) directly. Archive support would need separate extraction limits.
- Record exact core build/source provenance and licenses. Current documentation lists candidate cores, but does not establish availability or compatibility with our pinned EmulatorJS 4.2.3 assets. Verify that before adding each core; test runtime upgrades as separate milestones.

## Phase 1 — cartridge systems, including Sega

Recommended implementation order:

1. **Sega Genesis / Mega Drive — implemented.** Genesis Plus GX with three/six-button mappings, cartridge saves and standalone export. Region handling uses core defaults. Real-game and device validation remain.
2. **Game Boy / Game Boy Color — implemented.** mGBA handles both systems. Validate clock-sensitive saves and consider palette options.
3. **NES / Famicom.** Candidate: FCEUmm. Validate headers and supported mapper behaviour; defer Famicom Disk System firmware/disk handling to a separate task.
4. **SNES / Super Famicom.** Candidate: Snes9x. Test ordinary games and enhancement-chip games separately rather than assuming one working ROM proves the whole system.
5. **Sega Master System / Game Gear.** Evaluate shared Genesis Plus GX support versus a dedicated core in the pinned browser build. Add separate manifests, aspect ratios and controls; a shared core does not make identification automatic.

Expected relative integration effort: low to medium, compared with later phases. Chromebook suitability is a hypothesis to validate, not an FPS guarantee. [Candidate browser cores](https://emulatorjs.org/docs4devs/cores/), [Genesis Plus GX systems and formats](https://docs.libretro.com/library/genesis_plus_gx/).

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

**Nintendo 64 — implemented** with pinned Mupen64Plus-Next, analog stick/C-button mappings and standalone export. Controller-pak durability and representative game testing remain. Keep resolution modest initially. Availability of a browser core does not predict performance on a Chromebook. [N64 core documentation](https://docs.libretro.com/library/mupen64plus/).

Additional smaller expansions can be prioritized based on user interest: **PC Engine / TurboGrafx-16 cartridge games, Neo Geo Pocket/Color, WonderSwan/Color and Atari 2600**. Candidates include the corresponding Beetle/Mednafen-family cores and Stella. Verify the exact browser build, rotation/control requirements and firmware needs independently. Prioritize these based on user interest and validation cost. [Browser-core catalogue](https://emulatorjs.org/docs4devs/cores/).

## Phase 4 — disc add-ons and arcade

- **Sega CD:** reuse the disc/firmware infrastructure from PS1, with its own firmware validation, CD audio, region and save checks.
- **Sega 32X:** evaluate PicoDrive separately; Genesis support does not automatically cover 32X.
- **Neo Geo / selected arcade systems:** evaluate FinalBurn Neo. Preserve archive structure and validate the exact set, parent and BIOS dependencies. Start with a documented subset, not an undifferentiated promise of all arcade games. Provide a missing-file report instead of a blank screen. [FinalBurn Neo requirements](https://docs.libretro.com/library/fbneo/).
- **Sega Saturn:** a later feasibility prototype. A listed Yabause browser core is a starting point, not a compatibility or Chromebook-performance commitment.

Phase exit: multi-file imports, durable saves and selective offline exports must work without increasing the requirements of already-supported consoles.

## Phase 5 — research only, with explicit blockers

**PSP:** evaluate PPSSPP only after a hosting feasibility test. Current EmulatorJS documentation requires threads; its thread mode needs SharedArrayBuffer and COOP/COEP headers. Our adapter deliberately uses threads:false. A Google Sites embed or local HTML file cannot be assumed to satisfy these requirements. Do not promise PSP until the intended deployment works; if it needs a separate hosted mode, that is a product decision, not a silent loss of offline export. [PSP requirements](https://emulatorjs.org/docs/systems/psp/), [threading and headers](https://emulatorjs.org/docs/options/#ejs_threads).

**Dreamcast** needs a maintained browser engine and a prototype with measured graphics, input and memory use. The [Azahar and Dolphin lab](browser-engine-feasibility.md) documents alternative engines for 3DS and GameCube. Current experimental builds use Panda3DS and Gecko.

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

## Next validation priorities

Test clock-sensitive handheld saves, N64 storage, 3DS graphics stability and GameCube disc compatibility. Persistent saves remain a priority for [both experimental engines](experimental-consoles.md). Compare desktop and Chromebook behavior separately.
