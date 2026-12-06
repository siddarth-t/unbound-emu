# UnboundEMU

Local-first GBA, Nintendo DS, Sega Genesis / Mega Drive and Nintendo 64 emulation, using a TypeScript application and pinned EmulatorJS/Libretro cores. No account or backend.

## Develop

Requires Node.js 22+ and npm.

```
npm ci
npm run assets:fetch
npm run build
npm run dev
```

Open http://127.0.0.1:4173. Import an uncompressed .gba, .nds, Genesis .md/.gen/.bin, or N64 .z64/.v64/.n64 file you are authorized to use. The library is stored in IndexedDB on this browser profile.

```
node scripts/test-roms.mjs
npm test
npm run typecheck
npm run export -- mgba desmume
npm run export -- genesis_plus_gx mupen64plus_next
```

Exports are written into dist/. The application also exports selected consoles through Export HTML. ROMs and personal saves are not included.

Cartridge saves and emulator states are separate. Back up cartridge saves before clearing browser storage. Save states are tied to the ROM SHA-256 and core version.

Global defaults and per-game overrides, including keyboard mappings and a fast-forward slider/toggle, are available in Settings. See [settings and references](docs/settings.md). Settings and saves stay in this browser profile; HTML export does not synchronize them between devices.

Status and limitations: [docs/progress.md](docs/progress.md). Architecture and integration: [docs/architecture.md](docs/architecture.md). Licensing: [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

This is an initial implementation, not a claim of compatibility with the commercial games in the project brief.

Supported formats, controls and limitations: [console support](docs/console-support.md).

Planned console expansion: [console roadmap](docs/console-roadmap.md).

Game Boy and Game Boy Color now share the existing mGBA export engine with GBA. Experimental 3DS includes vertical/side-by-side layouts and restart recovery; GameCube includes C-stick controls. See [console support](docs/console-support.md) and [experimental limitations](docs/experimental-consoles.md). Commercial 3DS/GameCube compatibility remains unverified.
