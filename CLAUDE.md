# CLAUDE.md

Guidance for Claude Code when working in this repository: Plant Care Assistant, an app on the Isaly App Foundation.

## Isaly App Foundation

The rules every Isaly app follows (shared account, sign-in, feedback and support, help centre, legal pages, installable app, email, webhooks, domains, analytics, PRs and CI) are kept in one place: [`FOUNDATION.md`](https://github.com/Isaly-web/isaly-app-foundation/blob/main/FOUNDATION.md) in `Isaly-web/isaly-app-foundation`. Read it before changing any of those areas, and fill in the Foundation checklist in `.github/pull_request_template.md` on every PR. **Do not copy the list into this file**: change it there.

Legal text is not ours to invent: a `<Todo>` marker on the privacy and terms pages stays until Isaly has supplied the fact behind it.

The shared code is the package `@isaly/app-foundation` (installed from git by release tag in `package.json`): the sign-in rules come from it. Change them in that repository, release a new version and move this app to it.

## Commands

CI (`.github/workflows/ci.yml`, on pull requests) runs these, all blocking:

```bash
npm ci --ignore-scripts   # package-lock.json is the only lockfile (Vercel installs with npm)
npm run dev               # vite dev
npm run build             # vite build
npx prettier --check .    # CI: formatting
npx eslint . --max-warnings 0
npx vitest run            # tests
npm run typecheck         # tsc -b --noEmit
node scripts/smoke-server.mjs   # CI: smoke test of the built server (after a build)
scripts/db/verify-ai-usage.sh   # CI: AI allowance migration, against a throw-away local Postgres
```
