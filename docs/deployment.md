# Deployment and standalone HTML

Build with npm run build. Serve dist/ using any static server. Relative assets support a repository subpath such as /unbound-emu/. A backend and COOP/COEP headers are unnecessary for these single-threaded cores.

npm run export -- mgba desmume produces a combined file. Use mgba or desmume alone for a selective build. The application Export HTML dialog uses the same packaging logic.

The offline file contains UI, selected runtime/core assets, asset lock and license notices. It contains no ROMs or user saves. It decodes assets into Blob URLs at runtime and verifies their hashes. Its saved library belongs to that browser/file origin; moving the file may change storage identity. Export saves before moving it.

The initial local Edge check ran GBA and DS framebuffer probes from file:// with the browser context offline and zero HTTP(S) requests. This is not a claim that all browsers or embedding hosts support local-file execution.

Embedding: use the deployed HTTPS URL in an authorized iframe. Permit scripts, storage, autoplay, fullscreen and gamepad where the host allows them. Google Sites authoring and platform-specific iframe behavior have not been tested in an authorized site; do not claim compatibility yet.

GitHub Pages workflow is supplied for manual deployment. Public distribution is held until exact corresponding source for the pinned compiled cores is identified/provided. The upstream reports identify dates and settings, but omit source commit IDs. Setting a workflow input does not establish license compliance; verify source provenance first. The source repository itself contains no downloaded emulator binaries.

## Local toolchain

On the initial workstation Node was available but npm was absent. A project-local copy of npm 11.6.2 was installed in ignored .tools/package. Use node .tools/package/bin/npm-cli.js in place of npm there. No global Git identity or Node installation was changed.
