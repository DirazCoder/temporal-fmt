## Staying up to date

**Recommended right now:**

```
npm install temporal-fmt@latest
```

`0.8-lts` only exists because of how the LTS policy works — when `0.9.x` went active, `0.8.x` became LTS instead of dying. But LTS means security-only, so dozens of bugs fixed in `0.9.x` were never backported. You're not getting a stable, battle-hardened release; you're getting an older one frozen in place with known bugs unfixed. Use `latest`.

**When `0.10.x` ships, switch to `0.9-lts`:**

```
npm install temporal-fmt@0.9-lts
```

Once `0.10.x` goes active there'll be two LTS lines, and the newer one (`0.9-lts`) gets bug fixes on top of security patches. That's when LTS is actually worth it.

Pin whichever one you're on in `package.json` so every install matches:

```json
"dependencies": {
  "temporal-fmt": "latest"
}
```

## Supported versions

| Version | Status |
| ------- | ------ |
| 0.9.x   | ✅ active |
| 0.8.x   | ✅ LTS |
| 0.7.x   | ❌ dead |
| < 0.7   | ❌ dead |

- **0.9.x** — active. New stuff lands here first.
- **0.8-lts** — LTS. Security fixes only, nothing new. Good if you want the older stable line or fewer changes.
- **0.7.x and older** — dead. No fixes. Upgrade.

## How LTS works

Every time a new version line goes active, the old active line becomes LTS instead of dying. That's how `0.8.x` became `0.8-lts` when `0.9.x` shipped.

**What LTS actually gets:** normally just security fixes. But once there are two LTS lines at once, the newer one also gets bug fixes — the older one stays security-only. Right now there's only one LTS line so this doesn't apply yet.

**`0.10.x` is a one-off:** when it ships, we go from 2 supported lines to 3 for one release only (0.10.x active, 0.9-lts, and 0.8-lts sticks around instead of dying). After that it goes back to normal: 1 active + 2 LTS, oldest one drops each time a new version goes active.

## Versioning

The minor version is the breaking-change line, the way a major would be. This project stays on 0.x by design and has no plans for 1.0. npm's semver ranges already treat it this way, so `^0.9.0` stops before `0.10.0`. Sites that flag this package as "pre-1.0" or "no stable release" are only checking whether the number is below 1.0.0. Breaking changes are rare, and every one is listed in "What changed and might break you."

## Compatibility policy

Within a supported line, public APIs keep working. If something needs a redesign or a behavior change, the new version goes in alongside the old one, the docs point people to it, and the old path keeps running for existing code.

The exception is when something shouldn't have been in scope to begin with — a date-formatting library doesn't need a CLI or a mod-loading system, and those get cut even if it breaks whoever was using them. Mod loading also ran project-local code, so on top of being out of scope, it was a standing security risk — there's no version of "keep it for compatibility" that doesn't bring that back.

## What changed and might break you

- **0.3.0** — `format()` throws on strings over 1000 characters. `yy` throws on negative years instead of quietly mangling them.
- **0.7.2** — `parse()` throws if you mix 24-hour and 12-hour tokens in one format string, instead of just guessing.
- **0.8.0** — parser now caps how much ambiguity it'll chew through, and rejects giant input before it even tries. If you were feeding it weird or huge input before, it might throw now instead of grinding forever.
- **0.8.3** — `QQQ` now checks that the quarter you gave it actually matches the month/date in the same string, and throws if they don't agree.
- **0.8.3** — `registerLocaleVocab()` checks your locale data right when you register it, so bad data throws immediately instead of later when you try to use it.
- **0.9.0** — errors from the main API are typed (`TemporalFmtError` and subclasses) instead of plain `Error`. `try/catch` and `instanceof Error` continue to work, but strict checks such as `err.constructor === Error` or `err.name === 'Error'` do not. Use the `temporal-fmt/legacy` subpath to retain plain-`Error` behavior while continuing to upgrade.
- **0.9.82** — mod loading and the package CLI were removed. Neither belongs in a date-formatting library's scope, and mod loading also ran project-local code, which made it an active risk on top of that. Historical mod documentation remains in `LEGACY_VERSION_MODS/` for now — it'll be dropped from `main` once 0.10.x ships, but stays available on the `0.9.x` branch after that branch is cut.

## History

LTS as a concept started with `0.6.x` — it was the first line to get the LTS label, when `0.7.x` went active.
