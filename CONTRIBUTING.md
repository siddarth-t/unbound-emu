# Contributing to UnboundEMU

For a bug, include the console, browser version, operating system and launch method. Say whether you used the local server, an exported HTML file or an embedded page. For a new console, identify the proposed engine, its license and a small test program you can share.

**Keep private files out of issues and commits.** Share minimal reproduction steps and redacted error text. Leave out ROMs, game download links, firmware, keys, saves, states, private paths and generated HTML. Use the ignored `roms/` folder for local game files. Genesis cartridges can end in `.md`, just like Markdown documents. Check the staged file list carefully.

## Run the checks

Use Node.js 24 and npm. From the repository root, install dependencies and fetch the pinned runtime assets once.

```sh
npm ci
npm run assets:fetch
```

Run these commands before submitting a change. The first command generates original test programs under `.artifacts/roms/`.

```sh
node scripts/test-roms.mjs
npm run typecheck
npm test
npm run build
npm run export
```

For UI, storage or engine changes, close anything using port 4173 and run the browser checks. The Windows tests use Microsoft Edge. On Linux, install Playwright Chromium and its system dependencies first with `npx playwright install --with-deps chromium`.

```sh
npm run test:browser
```

For the optional engines, follow the [3DS and GameCube build and test instructions](docs/experimental-consoles.md). State which checks you ran and any limitations in your pull request.

## Submit a focused change

- Describe the behavior before and after the change. Add a regression test with original or freely redistributable data when practical.
- Exercise both hosted and offline paths when changing export, storage or input. Avoid migrations that discard existing libraries or saves.
- Document upstream revisions, licenses, build steps and patches for engine changes. Read the [distribution checklist](docs/deployment.md#distribution-checklist) before proposing compiled assets.
- Review `git diff --cached --stat` and `git diff --cached --check`. Stage only the files you intend to publish.
