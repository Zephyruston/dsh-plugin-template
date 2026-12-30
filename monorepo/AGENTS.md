# dsh-plugin-template-monorepo

A DeepSeek Harness plugin template as a pnpm monorepo: one root bundle composes a host package and a client-only panel package.

## Background

- DeepSeek Harness (dsh): an open-source agent harness by DeepSeek AI, built on the Cordis framework.
  - GitHub: https://github.com/deepseek-ai/deepseek-harness ; npm: `@deepseek-ai/dsh`
  - When a dsh behavior is unclear, verify it against the actual dsh source or its published docs before coding; never guess APIs.
- Repository shape (the agentero model): the root package `dsh-plugin-template-monorepo` is a bundle — its `cordis.patch.yml` inserts one loader row per sub-package, and its `dependencies` pull the sub-packages into the user's profile. `packages/host` is the Node-side plugin (tool + HTTP route). `packages/panel` is a client-only plugin: its Node half (`src/index.ts`) is an empty shell, its browser half (`src/client/`) is the panel.

## Coding standard

### Priorities

- User experience, data accuracy, and data integrity come first. Nothing outranks them.
- Make the smallest change that fully solves the problem. Keep code and tests small, modular, and loosely coupled.
- Verify every change against reality with real tests. No assumptions.

### Package boundaries

- Sub-packages never import each other's runtime code. They collaborate through the HTTP contract (host route ↔ panel fetch) and through cordis services. Shared logic goes into the package that owns it.
- The root package carries the pinned `@deepseek-ai/*` devDependencies and the TypeScript bases (`tsconfig.base.json`, `tsconfig.client.base.json`); sub-packages only declare peerDependencies for what they import at runtime.
- Client code must not value-import host packages (`react` and `react/jsx-runtime` excepted — esbuild keeps them external for the shell's `require`). The build's sentinel check (`lib/client.js` starts with `window.__ModuleLoader__.load(`) plus `node --check` guard the contract.
- Relative imports use explicit `.ts` extensions with `allowImportingTsExtensions` + `rewriteRelativeImportExtensions`, so `node --test` can run TS sources directly (Node >= 24.9) while tsc emit rewrites to `.js`.

### Language

- English only: code, comments, tests, docs, commit messages. Commits follow Conventional Commits, one concern per commit, no emoji.

### Source rules

- No explanatory comments in source or tests; public contracts are self-describing via types and schema `.description()`. Tooling directives (`/// <reference types="node" />`) are exempt.
- Every source and test file stays under 1000 lines.
- Temporary files go to `./.tmp` and are deleted after use.
- All registrations are effects: disposers from `ctx.tools.register` / `ctx.webServer.register` go through `ctx.effect`, so unloading unwinds everything.
- Misconfiguration fails loud at load. Optional services are consumed through shape guards: without the capability the feature stays off — no throw, no pending fiber.
- Do not add `as unknown` assertions; narrow with concrete types. Read `.volatile()` config through `.get()` at call time, never cache it.
- No hardcoded tunables: deployment-dependent choices are validated `Config` fields; user-editable live settings are `.volatile()` fields.

### I18n

- zh and en share the same key set (enforced by `packages/panel/tests/panel.test.mjs`). Reuse terms the harness itself uses. Drop unused keys.

### Compatibility

- The plugin must install and work on every supported `@deepseek-ai/dsh` release. `compatibility.json` is the source of truth; the root `engines.dsh`, the host package's dsh peer ranges and the exact devDependency pins mirror it. Ranges are closed per line, never open-ended. Follow `UPGRADING.md` when a dsh line lands.
- npm's `latest` dist-tag for `@deepseek-ai/*` is a placeholder — never install it; pin exact versions.

## Commands

- `pnpm run check` — the pre-commit gate: lint (oxlint, type-aware) + typecheck (tsc, both tsconfigs per package) + duplication (jscpd) + manifest lockstep (`scripts/check-manifest.mjs`) + tests (node:test over TS sources), concurrent, logs in `.tmp/check-logs/`. A green run stamps the worktree tree hash into `.tmp/check.stamp` (60-minute TTL); unchanged content skips the gate, `--full` forces a rerun.
- `pnpm build` — per package: `tsc` (Node half) → `tsc -p tsconfig.client.json` (declarations) → esbuild client bundle → sentinel + `node --check` verification.
- `pnpm test` — `node --test packages/*/tests/*.test.mjs`: pure-logic tests over TS sources, no build step, no DOM (component-level browser tests live in the single-package template).
- `pnpm run manifest` — the publication lockstep gate: exact `@deepseek-ai/*` pins, `engines.dsh` equality with the `compatibility.json` union, probe admission/refusal, per-line source markers in `packages/host/src/route.ts`, one shared version across all packages, peer/pin agreement, exports targets existing and covered by `files`. It goes red when a dsh line or a package boundary changes; fix via `UPGRADING.md`.
- `pnpm -r exec publint` — validates each package's npm publication view (run after build; CI runs it).
- `pnpm run template:check` — read-only drift report against a template checkout: `UPGRADING.md`, skills, newer `compatibility.json` lines, and local engines/pins/peers/source markers. Pass `--template <path>` or set `DSH_TEMPLATE_HOME`; it never writes.
- `pnpm run bump <version>` — atomic version bump across the root and every sub-package; versions always move together.
- `pnpm run register web` / `pnpm run register desktop` / `scripts/dev-sandbox.sh` / `pnpm run release` — install into a local web profile / DeepSeek Harness Desktop's managed `desktop` profile (app fully quit, Desktop-installed `dsh` command, no sandbox) / an isolated `DSH_HOME` sandbox that never touches `~/.dsh` / build and publish all packages (`pnpm -r publish` orders sub-packages before the root).
- `pnpm run unregister web` / `pnpm run unregister desktop` — remove this bundle (and any directly installed sub-packages) from the profile through `dsh plugin remove`, then clean residual state: dependency fields, `dsh.profile.bundles`, `node_modules`, `pnpm-lock.yaml`, plugin overrides in the profile and home `cordis.patch.yml`, `compatibility.json` exemptions, and `pnpm-workspace.yaml` `allowBuilds` entries. It is idempotent and exits nonzero when any residue remains.

## Pre-commit checks

Complete ALL of these before ANY commit:

1. Close out the todo list; every item is completed, cleaned up, or explicitly closed.
2. Review the full diff independently: every change necessary, correct, and not over-engineered.
3. Remove generated temporary files and leftover debug code.
4. Run `pnpm run check` and fix every finding. The lefthook pre-commit hook re-runs staged lint (fast, `typeAware: false` via `.oxlintrc.staged.json`) and whitespace checks; the pre-push hook runs typecheck. Do not repeat a passing check solely because commit or push follows — CI owns the exhaustive run.

## Git

- Commit mixed changes separately, one purpose per commit. Push after committing.

## Releasing

- Tag-driven: `pnpm run bump X.Y.Z`, commit, `git tag vX.Y.Z`, `git push --follow-tags`; CI verifies the tag matches every package version, attaches the packed bundle tgz to the GitHub Release, and publishes all packages (`pnpm -r publish`) only when `NPM_TOKEN` is set; prerelease versions go to the `next` dist-tag (see the dsh-plugin-publish skill).
