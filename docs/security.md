# Threat model and resilience

Untrusted inputs: ROMs, imported cartridge saves, state JSON, filenames and metadata. Core binaries and build dependencies are supply-chain inputs.

ROMs are bounded before allocation, identified by extension and header structure, and hashed. DS ARM executable ranges must be inside the file. Archives are not accepted by the platform importer. Saves are size-bounded; state envelopes additionally validate every byte, ROM hash, core and version. These checks reject obvious malformed files, not every exploit against an emulator.

Metadata is rendered with textContent. Emulator assets are pinned by version, byte length and SHA-256. The adapter only serves verified Blob URLs to the runtime; its iframe CSP blocks HTTP connections. A compromised same-origin core is still trusted code: the iframe is not a strong sandbox. WebAssembly does not make native emulation bugs harmless.

IndexedDB stores ROMs separately from metadata, so browsing does not load all ROMs. Import is transactional. Standard engines flush saves at the configured interval, on hiding and before exit/reset. 3DS and GameCube in-game saves stay in memory until manually exported. Import checks the ROM, console, size, folder names and file integrity before restarting. The checksum detects corruption and cannot establish who created a file. Sudden termination may lose the latest interval. Storage can be evicted or exhausted; export cartridge saves. Private mode, file origins and restrictive iframes may prohibit persistence.

GameCube snapshots are local compressed binary records. Loading checks ROM identity, the WASM build hash, payload size and a SHA-256 digest before passing data to Gecko. External snapshot imports are disabled for GameCube and 3DS.

Service workers cache the shell and requested core assets. Offline web startup requires a completed cache and prior core use. Fresh HTML exports embed all selected assets and do not require a service worker. Interrupted/corrupt asset downloads fail integrity validation; retry after restoring the asset or clearing the damaged cache.

No accounts, telemetry, ad services or runtime CDN requests are configured. No administrator/network-control circumvention is implemented.

Testing results are recorded in progress.md. Restricted Gamepad API is handled without disabling keyboard play. Remaining resilience work includes storage exhaustion, crash injection, interrupted-download recovery, Firefox, iframe policy permutations and long-duration save durability.
