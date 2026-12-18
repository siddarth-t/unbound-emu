# Architecture

The application owns the registry, library, storage, save envelopes and export system. EmulatorJS supplies a browser Libretro frontend and compiled mGBA, DeSmuME, Genesis Plus GX, Mupen64Plus-Next and PCSX ReARMed engines. CPU, DMA, interrupts, graphics and sound emulation are upstream work.

```mermaid
flowchart LR
 UI[Portal] --> Library[IndexedDB library]
 UI --> Adapter[Core adapter]
 Registry[Console manifests] --> Adapter
 Adapter --> Runtime[Local EmulatorJS / Libretro]
 Runtime --> GBA[mGBA for GB, GBC and GBA]
 Adapter --> Optional[Optional engine iframe]
 Optional --> Panda[Panda3DS]
 Optional --> Gecko[Gecko]
 Runtime --> DS[DeSmuME]
 Runtime --> Genesis[Genesis Plus GX]
 Runtime --> N64[Mupen64Plus-Next]
 Registry --> Export[Single HTML packager]
 Assets[Hash-locked assets] --> Adapter
 Assets --> Export
```

Libretro was evaluated first: its lifecycle, frame execution, input, video/audio callbacks and serialization remain inside the proven runtime. The browser adapter exposes session controls; it does not pretend to provide instruction stepping or registers. Each run gets a new iframe so removing it tears down the runtime.

The iframe permits scripts and same-origin access for storage and host controls. It is lifecycle isolation, not a security boundary against a compromised core. Asset requests are restricted to verified Blob URLs; no runtime CDN fallback is permitted by the transport adapter or iframe CSP.

The registry describes screens, size limits, extensions, core names, controls and capabilities. Native core version is additionally pinned by the asset lock. Change the manifest state version when updating core assets.

Standard builds load the chosen core only at launch. Exports embed selected asset bytes, shell, stylesheet, app bundle, lock and notices. Both use the same adapter and UI. Local-file execution requires a browser allowing IndexedDB and WebAssembly for file origins.

N64 imports normalize all three supported byte orders before hashing and storage so equivalent dumps share a library identity and saves. Genesis accepts raw cartridges with a SEGA header; interleaved SMD and disc formats are excluded. Core-specific input IDs come from the registry; analog directions use the runtime full-scale value.

## Add a console

Implement an engine adapter or adapt the existing Libretro runtime. Add a ConsoleManifest and identification/bounds validation. Pin all required assets and corresponding-source provenance. Declare only supported capabilities. Add legal test ROMs and test web + selective HTML export, saves, teardown and malformed inputs. Do not add future-console placeholders to the UI.

## Research decisions

- https://docs.libretro.com/development/cores/developing-cores/ — existing core lifecycle, callbacks and serialization.
- https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3 — inspected loader, core transport and GameManager source.
- https://github.com/mgba-emu/mgba — GBA reference; mature compatibility and replacement BIOS.
- https://github.com/melonDS-emu/melonDS — DS alternative for a later adapter.
- https://github.com/44670/desmume-wasm — direct WASM alternative inspected; chose a common runtime to reduce duplicated glue.
- https://github.com/aciderix/portable-retro-games — standalone packaging reference; no source copied.
- https://github.com/nba-emu/NanoBoyAdvance and https://problemkaputt.de/gbatek.htm — further accuracy/hardware references, not independently validated in this milestone.

No performance comparison between these cores has been conducted.
