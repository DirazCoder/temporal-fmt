# Changelog

All notable changes to this project are documented here, newest first.
Format loosely follows [Keep a Changelog](https://keepachangelog.com).
For which lines are currently supported, see [VERSIONS.md](VERSIONS.md).

## 0.9.95 - 2026-12-19 (`65b09ed`)

Docs-only release for end users. No source changes, so nothing about runtime behavior differs from 0.9.94.

### Fixed (docs)

- **The README and website said `parse()` takes its arguments in the same order as date-fns and Day.js. It doesn't.** `parse(formatStr, input)` takes the format string first; date-fns `parse(input, formatStr, referenceDate)` and Day.js `dayjs(input, formatStr)` take the input first. Anyone porting calls one-to-one would have hit confusing errors. The intro now flags the order, and "swapped `parse` arguments" is the first item under "What will bite you" in the migration guide. There's no reference date argument, which the guide now says too.
- **The `Date` → Temporal migration snippet gave the wrong day near midnight.** `Temporal.PlainDate.from(jsDate.toISOString().slice(0, 10))` produces the *UTC* date, so a local time just after midnight east of Greenwich landed on the previous day. The snippet now builds the date from `getFullYear()`, `getMonth() + 1` and `getDate()`. The README test covers exactly this case (`00:30` local).
- **The `isDST` entry described an older approach.** It said the check compared the current offset to the January offset and could read backwards in the Southern Hemisphere. The function has long compared against the smaller of the Jan 1 and Jul 1 offsets, which is hemisphere-correct, and the README now says that.
- **The interval example imported from the wrong entry point.** It now uses `temporal-fmt/interval`. The README also notes that `contains` is exported as `intervalContains` from the main entry.

### Changed (docs)

- **The Day.js wrapper example in the migration guide is rewritten.** It now takes a `Date` and a Day.js format string, builds a local `PlainDateTime`, and runs the format through `translateDayjsFormatString()`. `translateDayjsFormatString` throws on tokens it can't map. Offset tokens (`Z`, `ZZ`) translate, but `format()` then throws because a `PlainDateTime` has no offset; use a `ZonedDateTime` for those.
- 2 README example tests updated or added to cover the local-date conversion and the Day.js wrapper.

### Changed (dev)

- Dev dependency bumps: `typescript` 7.0.2 → 7.1.2, `@playwright/test` 1.65.2 → 1.66.1, `@arethetypeswrong/cli` 0.18.5 → 0.18.6. `semver` is pinned to 7.8.6 in `overrides`, and `package-lock.json` is regenerated. None of this ships in the published package.

## 0.8.991 - 2026-12-19 (`348ea72`)

Dev dependency bump only. No source or docs changes, so nothing about runtime behavior differs from 0.8.990.

### Changed (dev)

- Dev dependency bumps: `typescript` 7.0.2 → 7.1.2 and `@arethetypeswrong/cli` 0.18.5 → 0.18.6. `semver` is pinned to 7.8.6 in `overrides`, and `package-lock.json` is regenerated. None of this ships in the published package.

## 0.9.94 - 2026-12-05 (`014248b`)

Full re-audit. Mostly security hardening, plus a pile of "pass `null`, get a raw `TypeError`" bugs. Valid input behaves the same as before, and `undefined` options still fall back to defaults.

### Security

- **The release workflow had a command-injection sink.** `${{ github.ref_name }}`
  was interpolated straight into `run:` scripts, and git happily allows `"`, `$()`
  and backticks in tag and branch names. Anyone who could push a tag or dispatch the
  workflow could run commands in the release job. Expression values now go through
  `env:` and the scripts read plain shell variables. The `npm publish` step does the
  same with the dist-tag. Nothing in the published package changes.
- **Six public entry points had no input cap.** `parseISODuration()`, `parseRRule()`
  and `parseSQL()` now enforce `MAX_INPUT_LENGTH`; `tokenizeFormat()`,
  `translateDayjs()` and `translateDateFns()` enforce `MAX_FORMAT_LENGTH`. Every
  other parser already did, so these were the odd ones out: a multi-megabyte string
  got uppercased, split and regex-scanned before anything rejected it, which is a
  cheap memory/CPU hit for any service that feeds user text to them. Non-string
  input now gets a descriptive error too.
- **`registerLocale()` copied `__proto__`, `constructor` and `prototype` keys** onto
  the cloned vocab. A vocab parsed from JSON can carry those as own keys, and
  `clone["__proto__"] = value` re-points the clone's prototype instead of creating a
  property. They're skipped now.

### Fixed

- **A sparse array could poison a locale for the whole process.**
  `registerLocaleVocab()` validated entries with `forEach`, which skips holes, so
  `Array(12)` as `monthLong` passed the "every entry is a non-empty string" check and
  registered a vocab full of `undefined`. Every later `format()`/`parse()` for that
  locale then broke. It's an indexed loop now, so a hole gets the same error as an
  explicit `undefined`.
- **ISO durations could overflow to `Infinity`.** `Number("999...9")` goes to
  `Infinity` long before the regex objects, and `parseISODuration()` handed that back
  as a field, which fed NaN into `balanceDuration`, `totalDuration` and
  `compareDuration`. It now throws `InvalidDurationError`. The serializer had the
  mirror problem: `seconds: 1e308` is finite, but scaled to nanoseconds it isn't, and
  `formatISODuration()` produced `PTInfinity.000000NaNS`, a string its own parser
  rejects. That throws now as well.
- **`formatRFC2822()` and `formatHTTPDate()` accepted non-finite epochs.** A duck-typed
  value returning `NaN` or `Infinity` came out as `undefined, NaN undefined NaN
  NaN:NaN:NaN +0000`. Both throw `FormatSyntaxError` instead.
- **Explicit `null` options threw a raw `TypeError`.** Default parameters only cover
  `undefined`, so `null` slipped past them in `parse()`, `parseToParts()`,
  `compileParser()`, `parseRelative()`, `formatDistance()`, `formatDistanceToNow()`,
  `formatRelative()`, `formatRelativeToNow()`, `formatDuration()`, `round()`,
  `roundDuration()`, `createBusinessCalendar()` and `createFormatter()`. `null` is
  treated as `{}` now, same as `format()` already did.
- **Bad arguments get a descriptive error instead of a random crash.** `round()` and
  `roundDuration()` reject a missing or unknown `unit` and list the allowed ones.
  `formatDuration(null)`, `registerLocale(null)`, `registerLocaleVocab(null)`,
  `registerRelativeGrammar(null)` and `createHolidayCalendar()` with a non-array all
  say what they expected.

### Changed (dev)

- Dev dependency bumps: `vitest` and `@vitest/*` 5.1.1 → 5.1.2, `@playwright/test`
  1.65.1 → 1.65.2, `temporal-polyfill` 1.0.8 → 1.0.9, `rollup` 4.68.8 → 4.70.0,
  `@rollup/plugin-terser` 1.0.2 → 1.1.0. `glob` (^15) and `minimatch` (^11) were added
  to `package.json`.
- 17 new regressions in `test/quality/security-audit.test.js`, mirrored in
  `vitest/quality/security-audit.unit.test.ts`.

## 0.8.990 - 2026-12-05 (`50f1b94`)

Backports part of the 0.9.94 re-audit to the 0.8.x line. Only the fixes below made it
over. The `null`-options handling, the `registerLocale()` prototype-key skip, the
`round()` unit checks, the RFC 2822/HTTP-date guards and the workflow change are
0.9.94 only.

- Same input-length caps as 0.9.94 on `parseISODuration()`, `parseRRule()`,
  `parseSQL()`, `tokenizeFormat()` and `translateDayjs()`/`translateDateFns()`, and
  non-strings are rejected with a descriptive error.
- `parseISODuration()` throws `InvalidDurationError` when a field overflows to
  `Infinity`, instead of returning it. The `formatISODuration()` overflow guard is not
  in this release.
- Locale vocab validation uses an indexed loop, so sparse arrays (`Array(12)`) are
  rejected rather than registered with holes in them.
- `parse()` now rejects `-13:00` and `-14:00` with the specific "maximum negative UTC
  offset of -12:00" error. They used to pass the per-piece checks and only died later
  as a generic Temporal zone error. 0.9.x already had this, so 0.8.x now matches.
- Dev dependency bumps: `vitest` 5.1.1 → 5.1.2, `temporal-polyfill` 1.0.8 → 1.0.9, plus
  `glob` (^15) and `minimatch` (^11) added to `package.json`.
- 8 new regressions in `test/security-audit.test.js`, mirrored in
  `vitest/security-audit.unit.test.ts`.

## 0.9.93 - 2026-11-23 (`e9c8574`)

### Fixed

- **`temporal-fmt/duration` didn't export `formatDuration`.** The duration
  subpath entry stub only re-exported `./ops/duration.js`, while
  `formatDuration` lives in `./format/formatDuration.js` — so the
  README-documented `import { formatDuration } from 'temporal-fmt/duration'`
  threw `formatDuration is not a function` even though the main entry
  exported it fine. The stub now re-exports both halves, and a new
  package-level test imports every documented subpath through the package
  name so a missing re-export fails CI instead of only failing consumers.
- **`registerLocaleVocab` rejected 13-month vocabularies**, defeating the
  feature's own documented purpose ("a 13-month Hebrew leap year is the
  standing example" — the README example itself threw `must have exactly 12
  entries`). Month arrays now accept 12 or 13 entries (13 for leap-month
  calendars: Hebrew in a leap year, Coptic, Ethiopian), with `monthLong` and
  `monthShort` required to agree in length. The README example was also
  reordered Tishrei-first, since custom vocabs are indexed by the value's
  ordinal month number (Tishrei = 1), not by the traditional Nisan-first
  sequence.
- **Fractional-second tokens rejected short input on parse.** The README
  documents "parse right-pads short input (`SSSSSSSSS` reading `.5` gives
  you 500ms worth of nanoseconds)" and `applyGroup()` already right-pads,
  but the S-family regex fragments were exactly-N-digit (`\d{9}`), so
  `.5` under `SSSSSSSSS` threw a `PARSE_MISMATCH`. Fragments are now
  `\d{1,N}` — short fractions parse and right-pad; more than N digits is
  still a mismatch. Variable width is charged against the pattern builder's
  ambiguity budget when the token sits next to another digit consumer, so
  the ReDoS guard still holds.

### Changed (docs)

- README: the `formatDistance` examples had `date1`/`date2` swapped, so the
  claimed outputs read backwards (`formatDistance(today, yesterday)` is
  "tomorrow", not "yesterday"). Arguments corrected; the French example now
  passes `numeric: 'always'` because `auto` renders "après-demain".
- README: "`HH`/`H` with `a` is allowed and cross-checked" was stale — the
  combination throws outright (matching the conformance note about
  `shape-mixing-H-and-a-rejected`). Rewritten.
- README: offset tokens without `zzz` now throw (was stale: "the result's
  `timeZoneId` is the offset string itself", contradicting the library's
  own "Fixed divergences" section).
- README: the Hebrew examples constructed dates via
  `'5784-05-10[u-ca=hebrew]'`, which is an ISO (Gregorian) year-5784 date
  rendered in the Hebrew calendar (year 9544!) — not a Hebrew-calendar
  date. Both examples now use field-bag construction
  (`{ year: 5784, month: 10, day: 10, calendar: 'hebrew' }` → "Sivan 10, 5784").
- README: `zzzz` renders the generic long zone name ("Eastern Time"), not
  "Eastern Standard Time"; the recurrence rule property is `frequency`, not
  `freq` (the documented example threw `rule.frequency must be one of...`);
  `formatDistanceToNow(tomorrow)` is "tomorrow" under the default
  `numeric: 'auto'`; `formatDuration(..., 'h:mm')` is "2:30m" (`mm` is the
  short-form token — the numeric-minutes pair is `h:m`); the fuzzy+locale
  error fires only when a non-English phrase doesn't match exactly; and the
  polyfill section now notes that non-Gregorian calendar examples need
  `temporal-polyfill/full/global`. Website content pages that mirrored the
  stale examples were updated to match.

## 0.9.92 - 2026-11-22 (`28a7160`)

### Changed

- **Published package is now 88% smaller** — unpacked size down from 4.3 MB to ~508 KB,
  tarball down from 1.1 MB to 141 KB. The build pipeline now uses rollup + terser instead
  of tsup for publish builds: rollup's chunk sharing avoids duplicating shared code across
  the 11 entry points in both ESM and CJS, and terser with top-level mangling squeezes
  more than esbuild's minifier alone. Sourcemaps are no longer shipped in the tarball
  (they were 3.2 MB of the old 4.8 MB dist). All 1528 tests pass against the minified
  output. CJS is unchanged. (`d4c59f6`)
- The release workflow now runs `build:publish` after `test:all`, so every npm release
  ships the minified build automatically. A sanity check step blocks the release if
  minification didn't actually run. (`28a7160`)


## 0.9.90 - 2026-11-22 (`37ba11d`)

Security hotfix release.

- Hardened serialization and date-format parsing against
  polynomial-regex-style CodeQL alerts and unbounded input:
  added bounded input length guards (100,000 characters) and replaced
  vulnerable suffix/date-shape regex checks with linear, fixed-width
  character parsing.
- Added serialization regressions for oversized inputs, malformed RFC
  3339/RFC 2822/HTTP-date values, and numeric offset suffixes.

## 0.8.989 - 2026-11-22 (`f49b0e2`)

Backported the serialization availability/security
hardening 

- Added bounded 100,000-character input guards to the serialization
  parsers.
- Replaced polynomial-regex-prone serialization suffix/date-shape checks
  with linear fixed-width parsing.
- Updated the 0.8.x package homepage to
  https://dirazcoder.github.io/temporal-fmt/.

## 0.8.988 - 2026-11-21 (`66af78f`)

  The two availability/security fixes 
  (the `parseDuration()` ReDoS and the `splitInterval()`/`take()` OOM
  caps) are also backported to the 0.8.x LTS line.
  - Dev dependency bumps: `vitest` 5.1.0 → 5.1.1.

## 0.9.89 — 2026-11-21 (`4f4169f`)

Full-codebase security/correctiness audit fixes. Every change below is
covered by a regression test (`test/quality/audit-fixes.test.js`) and the
full suites pass.

### Security

- **CRITICAL — ReDoS in `parseDuration()`.** The per-token fragment
  `(\d+)\s*\w*` made every token boundary a regex ambiguity point: a
  66-character near-miss input against a 32-token long-form format hung
  for 116 seconds, scaling exponentially (~2^8 per 8 tokens). The
  fragment is now unambiguous (digits + a fixed alternation of known
  unit words), compiled patterns are cached per (format, locale), format
  and input are length-capped, and glued value tokens without a
  separator (`'hhmm'`) are rejected as ambiguous. The audit payload now
  parses-or-rejects in ~4 ms (was 116 s).
- **DoS caps on `splitInterval()` / `take()`.** `splitInterval(day, 1e8)`
  killed the process with an uncatchable heap-OOM abort; both functions
  now throw a `RangeError` past 100,000 items, matching `skip()`.
- **Website supply-chain hardening.** The npm registry's
  `dist-tags.latest` (and the `sessionStorage`-cached packument) was
  interpolated unvalidated into a dynamic `import()` URL; the version is
  now validated as strict semver before use, and `npx serve` is pinned.

### Fixed

- **`ZonedDateTime` comparisons ignored the timezone.** `compare()`
  (and `isEqual`/`isBefore`/`isAfter`/`min`/`max`/`clamp`/`isBetween`)
  compared wall-clock fields only — the same instant in two zones
  compared unequal and ordering inverted across zones. Both-zoned
  comparisons now use the instant (epoch nanoseconds).
- **`parseISO()` silently dropped zones and offsets.** Bracketed IANA
  zones (`...+05:30[Asia/Kolkata]`) and offset-seconds suffixes now
  route to `ZonedDateTime.from` instead of a `PlainDateTime` with the
  zone discarded; `parseISO(formatISO(zdt))` round-trips. Lowercase `t`
  separators and >9-digit fractional seconds are accepted (RFC 3339).
- **Recurrence 2000-step cap silently truncated valid rules.** The
  step cap is replaced by a semantic 400-year Gregorian-cycle distance
  bound (any BYMONTH x BYMONTHDAY x BYDAY combination that can occur,
  repeats within it), plus a day-granularity fast-forward for
  sub-daily frequencies under date constraints.
  `FREQ=DAILY;BYMONTHDAY=29;BYMONTH=2` from 2097 now finds 2104-02-29.
- **`getNextTransition()` returned the wrong day and instant.** The
  day-scan now anchors on the value's own time-of-day and bisects the
  detection window, so New York's 2026 spring-forward returns
  `2026-03-08T02:00` (was `2026-03-09T00:01`). `getTransitions()` is
  bounded by its `end` argument instead of a silent 5-year cap and
  throws past ~400 years.
- **Codemod corrupted date-fns quoted literals.** date-fns escapes
  with `'...'` (not `[...]`); `translateDateFnsFormatString("yyyy 'at'
  HH:mm")` now round-trips instead of emitting a string the library
  itself rejects. Adjacent Day.js bracket literals no longer produce a
  spurious apostrophe at the seam, `[]` translates to nothing (not an
  apostrophe), and unterminated brackets are kept as literal text.
- **`parseRRule()` without `FREQ` returned an unbounded daily rule.**
  `parseRRule('')`/`('GARBAGE')`/`(';;')` now throw (RFC 5545 requires
  FREQ); `recurrence()` likewise rejects missing/unknown frequencies,
  and scalar `BY*` values (`byMonthDay: 29`) are accepted instead of
  crashing with a raw TypeError.
- **`formatRRule()` emitted `UNTIL=[object Object]`.** UNTIL now
  serializes to RFC 5545's `YYYYMMDD[THHMMSSZ]` form and round-trips
  through `parseRRule()`.
- **`rDates` (inclusions) were documented but ignored.** They now
  merge into the occurrence stream: sorted, deduplicated against
  generated occurrences, bounded by `until`, excluded by `exDates`,
  and counted against `count`.
- **`BYDAY` ordinals with `FREQ=WEEKLY` silently dropped the whole
  BYDAY constraint** (`FREQ=WEEKLY;BYDAY=2MO` yielded the start's own
  weekday forever) — now rejected per RFC 5545 SS3.3.10.
- **`formatISODuration()` sign and precision.** Mixed-sign bags threw
  away the sign of some fields (`{days:-1, hours:2}` round-tripped as
  -P1DT2H); they now throw, since ISO 8601 cannot express them.
  Sub-second fields were dropped entirely (`{milliseconds:500}` →
  "P0D"); they now serialize as fractional seconds ("PT0.5S").
- **`compareDuration()` ignored calendar units**
  (`{years:1}` vs `{seconds:1}` answered -1). A `relativeTo` reference
  is now required when either side has years/months/weeks and the
  comparison delegates to `Temporal.Duration.compare`.
- **`balanceDuration()` rejected `PT1.1H` with a bogus "too large"
  error** — the product 1.1 x 3.6e12 is an integer with float dust;
  near-integer products are now accepted (balances to 1h 6m).
- **`add()` accepted fractional/NaN amounts**
  (`add(date, 0.5, 'days')` → `{day: 1.5}`); amounts must now be whole
  numbers.
- **Locale registry.** `registerLocale()` validated after mutating (a
  failed call leaked a partial registration process-wide) — it is now
  atomic; `getLocale()` returned live internal arrays (one mutation
  poisoned all later format()/parse()) — it now returns deep copies.
- **`formatDistance()` rounded the half-boundary asymmetrically**
  (90 s past = "1 minute ago", 90 s future = "in 2 minutes") — halves
  now round away from zero on both sides.
- **`parseHTTPDate()` accepted anything `Date.parse` understands.**
  Only the three RFC 7231 formats pass now, and asctime (zone-less) is
  parsed as UTC instead of the host timezone.
- **`formatRFC3339(zdt)` always threw** on the natural input type (the
  trailing `[Zone]` bracket); the bracket is stripped and ZDTs format
  correctly.
- **Business-day search window.** `nextBusinessDay()`/
  `previousBusinessDay()` threw on legitimate month-long closures (14-day
  cap); the window is now two years. `workingHours` docs no longer claim
  `addBusinessDays()` uses it (it never did).
- **Various.** `matchesFormat()` now validates captured `zzz` zones and
  offset ranges (and caps input length) instead of accepting
  `Bogus/Zone`/`+9999`; `formatToParts()` and compiled formats guard
  null options/input like `format()` does; `formatDuration()` rejects
  overlong token runs (`'yyyy'` rendered "2 years2"); `setTemporal(42)`
  throws at the call site instead of crashing later; registered
  relative grammars match language subtags case-insensitively and
  third-party matcher/`resolve()` failures are isolated;
  `parseOffsetString()` rejects -13:00/-14:00 with a specific error;
  epoch helpers throw typed range errors; `daysInMonth({month:13})`
  throws instead of returning undefined; `weekOfYear`/`getWeekday`
  reject JS-convention `dayOfWeek: 0`; `startOf`/`endOf` support
  `'quarter'` and reject unknown units; inverted hand-built intervals
  fail fast instead of making `isBefore()` and `isAfter()` both true;
  `isDST()` propagates probe failures instead of silently answering
  false.

## 0.9.88 — 2026-11-21 (`7a15900`)

### Added

- **Separate translated conformance suite.** `npm run test:conformance` runs curated reference vectors independently of `npm test`; `npm run test:all` runs both. Coverage includes date-fns-style format tokens, representative CLDR/Intl locale output, Temporal boundaries, IANA time-zone transitions, the supported RFC 5545 recurrence subset, relative-date phrases, RFC 3339/RFC 2822/HTTP-date parsing, and ISO 8601 durations. These are adapted vectors, not full upstream suites.

### Fixed

- **Yearly ordinal `BYDAY` recurrence rules.** Ordinals without `BYMONTH` now rank matching weekdays across the year; mixed plain and ordinal weekday terms are combined as a union without duplicate occurrences.
- **RFC 3339 `Z` timestamps.** UTC-suffixed timestamps now pass through ISO parsing as an offset, producing the expected zoned result.

### Tests

- Restored the Vitest coverage gate to 100% across statements, branches, functions, and lines.

## 0.9.87 — 2026-11-21 (`42d0937`)

### Changed

- **Optimised common parsing and formatting hot paths.** Numeric date, time, 12-hour time, ISO datetime, and zoned offset parsing now use fast paths before the general token parser. `formatRFC2822()` uses direct UTC field formatting instead of constructing and scanning `Intl.DateTimeFormat` on every call.
- **Optimised arithmetic and comparison helpers.** Added direct field-view reads and faster sub-day, month, clamp, and weekend paths while preserving existing wall-clock and Temporal overflow behavior.
- Package metadata now links the package homepage to https://dirazcoder.github.io/temporal-fmt/.

## 0.9.86 — 2026-11-21 (`e8405a5`)

### Fixed

- **`formatDistance` compared wall-clock time across time zones.** When both inputs were `ZonedDateTime`, the library reconstructed milliseconds from each value's local `year`/`month`/`day`/`hour`/… fields, discarding the UTC offset. The same absolute instant shown in `America/Chicago` vs `Asia/Tokyo` could differ by a full calendar day's worth of local time, pushing the result into the wrong unit bucket — "1 day ago" instead of "18 hours ago". Fixed by reading `epochMilliseconds` directly from `ZonedDateTime` (a UTC-anchored instant the spec guarantees), bypassing local-field reconstruction entirely. `formatDistanceToNow` updated to match: when the input is a `ZonedDateTime` it now compares against `Date.now()` as an epoch value rather than rebuilding "now" from the server's local wall-clock fields.
- **`z` and `zzzz` tokens returned the full formatted date string instead of just the zone name.** On the polyfill (Node 22/24), `intlPart()` called `temporal.toLocaleString()` with only `{ timeZoneName: 'short' }` set. `toLocaleString` doesn't isolate a single field — it falls back to ICU's default date+time resolution and appends the zone name to the whole string, returning e.g. `"11/20/2026, 2:32:16 PM CST"` where `"CST"` was expected. Fixed by routing through `Intl.DateTimeFormat.formatToParts()` with an epoch-millisecond value, the same path the native-Temporal branch already used.
- **`intlSupportsNativeTemporal` probe was never called after the `z`/`zzzz` fix**, breaking the M-02 regression guard (`setTemporal()` must invalidate the memoized probe). The refactored `intlPart()` collapsed all paths into a single try/catch that never reached the probe. Restored by replacing the try/catch with an explicit three-way branch: ZonedDateTime → epoch-ms, native Temporal → pass object directly, polyfill → `toLocaleString` fallback. The probe fires on the middle branch decision for every locale-aware format call against a plain type.

### Changed

- **Website hover titles use `z` instead of `zzz`** now that the token works correctly.
- The website's `useLibForDates()` no longer carries a workaround comment explaining the cross-zone comparison bug; the zone conversion for display is still there but is no longer a correctness workaround.

## 0.9.85 — 2026-11-20 (`277715a`)

### Added

- **Browser test suite via Playwright.** CI now runs against Chromium, Firefox, and WebKit across Ubuntu, Windows, and macOS (23 engine combinations). Tests bundle the library with esbuild, inject it into a real page, and run `format()` and `parse()` against an actual DOM runtime. New scripts: `test:browser` (Playwright) and `test:browser:unit` (Vitest browser mode).
- **Expanded Node smoke-test suite.** 7 new Vitest-based files covering core formatting, duration/relative, intervals, timezone/recurrence, locale output, subpath exports, and CJS require.

### Fixed

- **Polyfill objects crashing when native Intl Temporal support is active**: `intlPart()` forwarded values straight to `formatToParts()` whenever it detected native Temporal support. `formatToParts()` rejects anything with its own `toLocaleString` — which is exactly what polyfill objects have. Now checks `Object.hasOwn(temporal, 'toLocaleString')` and falls back to the polyfill path when true. Only bites in browsers where native Intl Temporal is live; the new browser suite caught it.
- **`zzzz` token assumed `"GMT+00:00"` for UTC**: WebKit on Windows returns `"Coordinated Universal Time"` for `longGeneric` UTC where Chrome and Firefox return `"GMT+00:00"`. The test now asks `Intl.DateTimeFormat` for whatever the platform produces rather than hardcoding the Chrome/Firefox string. No library code changed.

### Internal

- **Vitest unit suite at 100% coverage** — 9,286 lines of new tests, 40 files, 258 new describe blocks. 10 files added from scratch, every existing file expanded to hit previously-untested branches.
- `/* c8 ignore */` annotations added to structurally-unreachable guards across 12 source files — all TypeScript-narrowing `if (key !== undefined)` checks on non-empty Maps, plus two dead helper functions with no call sites. No behavior change.

Tests: 23 browser/engine combinations (Chromium, Firefox, WebKit × Ubuntu, Windows, macOS) all green, plus Node 20/22/24/26 × 3 OSes. Coverage holds at 100%.

## 0.9.84 — 2026-11-20 (`8ffbfbf`)

### Added

- 51 more numbering systems for `numberingSystem` and `parseNumberingSystem`, 13 → 64 in
  total (`SUPPORTED_NUMBERING_SYSTEMS` and the `NumberingSystem` type grew to match). New
  ones include `adlm`, `thai`, `laoo`, `khmr`, `mymr`, `tibt`, `java`, `bali`, `nkoo`, `sinh` and the
  Unicode math digit sets; the README lists all of
  them. Contributed by @pmwmedia in #13.
  - No digit tables were added. Digits still come from `Intl.NumberFormat` at runtime, so
    only the allowlist got longer, and the new tests check literal digit strings
    (`convertDigits('2026', 'adlm')` → `"𞥒𞥐𞥒𞥖"`) rather than asking Intl what it thinks.
  - Still unsupported, on purpose: algorithmic systems (roman, hebrew, ...), which need
    their own logic rather than a digit swap, and the newest decimal sets Intl already
    reports (`tnsa`, `kawi`, `nagm` and 11 more). The list follows MDN's table, which
    lags newer ICU. Locales that default to one of those still fall back to `'latn'` under
    `'auto'`, same as before.

### Changed

- `numberingSystem: 'auto'` now gives native digits for locales whose default system was
  newly added. The two you'll actually notice are Burmese and Dzongkha:

  ```js
  format(date, 'yyyy-MM-dd', { numberingSystem: 'auto', locale: 'my-MM' });
  // 0.9.83: "2026-08-04"
  // 0.9.84: "၂၀၂၆-၀၈-၀၄"
  ```

  Nothing changes if you don't pass `numberingSystem` (still `'latn'`), if you pass an
  explicit system, or if the locale already resolved to a supported one (`ar-EG`, `bn-BD`,
  `mr-IN`, ...). `th-TH`, `lo-LA` and `km-KH` also stay ASCII, because current ICU gives
  them `latn` as their default. The README's old "Thai, Lao, Myanmar fall back to latn"
  note is updated to match.
- Dev dependency bump: `vitest` 5.1.0 → 5.1.1. No public API changes.

### Fixed

- `format()` threw `RangeError: Mismatched calendars` for a `PlainYearMonth` with
  locale-aware month tokens, e.g. `format(ym, 'MMMM yyyy', { locale: 'de-DE' })` (#12).
  Root cause: for iso8601 objects we force `calendar: 'gregory'` on the formatter so the
  output stays anchored to ISO. `PlainDate` tolerates that, but Intl only accepts a
  `PlainYearMonth` when the formatter's calendar equals its own exactly, and iso8601 never
  equals gregory. An iso8601 `PlainYearMonth` is now formatted as the first of its month,
  which has the same month and year names:

  ```js
  format(new Temporal.PlainYearMonth(1999, 12), 'MMMM yyyy', { locale: 'de-DE' });
  // "Dezember 1999"
  ```

  Pre-1582 year-months keep going through the existing Julian-cutover lookup.
- Every month token (`M`, `MM`, `MMM`, `MMMM`, `L`/`LLL`/`LLLL`, `Q`, `QQQ`) threw
  `requires "month"` for a `PlainMonthDay`, even though the token metadata already listed
  it as supported. Root cause: a `PlainMonthDay` has `monthCode` (`"M12"`) but no numeric
  `month`, so the field check failed before any handler ran. For iso8601 and gregory the
  month is now read from `monthCode`, and names are looked up by month number rather than
  by handing the object to Intl, so no year is needed (Feb 29 works):

  ```js
  format(new Temporal.PlainMonthDay(12, 25), 'MMMM d', { locale: 'de-DE' }); // "Dezember 25"
  format(new Temporal.PlainMonthDay(2, 29), 'MMMM d', { locale: 'fr-FR' });  // "février 29"
  ```

  - Still throws, by design: year tokens (a month-day has no year), and calendars whose
    `monthCode` isn't a plain number, like hebrew `M05L`, where there's no month number
    to show without a year.
  - `createFormatter` with custom tokens keeps its stricter field check, so `MMMM` on a
    `PlainMonthDay` still throws there. A custom token that reads `t.month` would otherwise
    get `undefined`.
- A `RangeError` from `toLocaleString` was always reported as
  `InvalidLocaleError: "xx" is not a valid BCP-47 tag`, whatever the real cause. That's why
  the `PlainYearMonth` bug above looked like a locale problem. `InvalidLocaleError` is now
  thrown only when the locale really is malformed; anything else rethrows the original
  error. This only affects runtimes without native Temporal support in Intl, since the
  native path never mapped formatting errors to `InvalidLocaleError` in the first place.

Tests: 1,532 passing with coverage still at 100%, and CI is green on Node 20, 22, 24 and 26
across Ubuntu, Windows and macOS. 10 of the new tests cover the three fixes; the rest are
the numbering-system tests from #13.

## 0.9.83 — 2026-11-16 (`81fc177`)

### Fixed

- `recurrence()` now correctly expands `BYDAY` in `MONTHLY` and `YEARLY` rules. Two
  separate root causes:
  - **Plain weekdays in monthly/yearly context** (`BYDAY=TU` on a `FREQ=MONTHLY` rule):
    `fillNextPeriod()` fell through to `anchor.day` when `byWeekday` was set but
    `byWeekdayOrdinal` wasn't, so only the anchor date was ever emitted as a candidate.
    `matches()` then filtered it by weekday — meaning only the anchor's own weekday
    ever produced occurrences. Fixed by expanding every day in the period that falls on
    a named weekday, same as `byWeekdayOrdinal` already did for ordinal entries.
  - **Ordinal BYDAY without BYMONTH on a yearly rule** (`BYDAY=20MO` on `FREQ=YEARLY`):
    RFC 5545 §3.3.10 says the ordinal counts across the whole year when no BYMONTH is
    present — the 20th Monday of the year, not of a specific month. The old code searched
    only `anchor.month`, so `nthWeekdayDay()` was looking for the 20th Monday of
    September, which never exists, and the period came back empty every time. Fixed by
    collecting all occurrences of the target weekday across all 12 months and resolving
    the ordinal as a rank into that flat list.
  - Both fixes covered by new tests: `FREQ=MONTHLY;INTERVAL=2;BYDAY=TU` and
    `FREQ=YEARLY;BYDAY=20MO` now match the RFC 5545 §3.8.5.3 examples exactly.

### Changed

- Dev dependency bumps: `temporal-polyfill` 1.0.6 → 1.0.8, `vitest` 5.0.5 → 5.1.0.
  No public API changes.

## 0.8.987 — 2026-11-16 (`bbb9c09`)

### Changed
- Dev dependency bumps: `temporal-polyfill` 1.0.6 → 1.0.8, `vitest` 5.0.5 → 5.1.0.
  No public API changes.

## 0.8.986 — 2026-10-24 (`eb23959`)

### Changed
- Dev dependency bumps: `publint` 0.3.24 → 0.3.25, `tsup` 8.5.1 → 9.0.0
  (major — no config changes needed for this package), `vitest` 5.0.0 → 5.0.5,
  and optional dep `temporal-polyfill` 1.0.5 → 1.0.6. No public API changes;
  nothing about what the package exports or how it behaves at runtime is affected.

## 0.9.82 — 2026-10-22 (`f6d5d71`)

> **0.9.80 and 0.9.81 were deprecated shortly after release.** This entry covers everything from those two versions plus 0.9.82's own fix — 0.9.82 is the correct release to use.

### Restored

- `matchesFormat(formatStr, input, options?)` — back, same function as before 0.6.0 dropped it, not a reversal of that decision. It's a pure compatibility restore, for the same reason as the `/legacy` subpath below: the 0.9.0 error-type change broke code that checked `err.constructor === Error`, and `matchesFormat` is part of what that code needs to keep working. Its behavior isn't a byte-for-byte match of the pre-0.6.0 version — it now builds its pattern through the same `buildCapturingPattern` path `parse()` uses, so whatever's landed there since (ReDoS hardening included) applies here too. Still checks shape and locale vocabulary, not date validity, and new code should use `parse()` instead. Available from the package root and from `temporal-fmt/legacy` (also exported as `legacyMatchesFormat` from the root for symmetry with the other legacy re-exports). Cache-backed (up to 500 compiled patterns, LRU-evicted) so repeated calls against the same format string don't recompile.

### Added

- `temporal-fmt/legacy` subpath — re-exports `formatToParts`, `compileFormat`, `safeParse`, `tryParse`, `parseToParts`, `compileParser`, and `matchesFormat` with plain-`Error` behavior instead of typed `TemporalFmtError`. Exists for code that still depends on `err.constructor === Error` or `err.name === 'Error'` after the 0.9.0 error-type change. These functions aren't going away, but new code that doesn't need the plain-Error contract should import from the main entry point — the typed errors carry more information and compose better with `instanceof` checks.
- The root entry point now also re-exports the full legacy surface as `legacyFormat`, `legacyFormatToParts`, `legacyCompileFormat`, `legacyParse`, `legacySafeParse`, `legacyTryParse`, `legacyParseToParts`, `legacyCompileParser`, and `legacyMatchesFormat` — so code that only needs one or two legacy-error functions can import them without pulling in the whole `/legacy` subpath.

### Removed

- **Mod support** — the mod loader, sandbox, permission system, packaging tools, and mod-only runtime overrides are gone. Mods loaded and executed code from project-local files (`.tfmod` archives, `main.mjs` inside them), which was an unnecessary attack surface for a date-formatting library. Nothing the package actually does required it, and no load-time isolation made it safe. Removing it also cuts the loader, sandbox worker, wire protocol, permission manager, and mod config resolver — around 2,600 lines that had no business being here.
- **Package CLI** (`scripts/cli.mjs`) — removed alongside mod support, which it was built around. All formatting, parsing, and other APIs are still available through the package exports as before; the CLI just isn't one of them.

### Fixed

- `setTemporal()` is now shared across separately-bundled entry points (e.g. the main entry and `temporal-fmt/legacy` loaded as distinct modules in the same process). Previously, each entry point held its own `injectedTemporal` variable in module scope, so a `setTemporal()` call through one entry didn't reach the other. Fixed by hoisting the provider state onto `globalThis` under a `Symbol.for('temporal-fmt.temporal-provider')` key — all entry points share the same slot regardless of how many times the module graph instantiates them. The change also moves the change-listener array onto the same shared object, so subscribers registered through any entry point fire correctly when `setTemporal()` is called through any other. This mostly bit environments that load multiple entry points in the same process (certain test runners, some bundler configurations, and the `temporal-fmt/legacy` + main import combination) — if `setTemporal()` was working for you before, nothing changes.

### Docs

- Moved previous mod guides (`API_DOCS/LEVEL_1.md`, `LEVEL_2.md`, `LEVEL_3.md`, `MODS.md`) to `LEGACY_VERSION_MODS/` for historical reference. Those docs describe APIs that no longer exist in 0.9.80 and later — don't use them as current guidance. The folder will be dropped from `main` once 0.10.x ships, but stays on the `0.9.x` branch after it's cut.
- README trimmed: removed the long rationale section, the `temporal-fmt-lite` pitch block, and several paragraphs that repeated information already in the subpath and API sections. The short description and quick-start example are unchanged; the content that was removed was background explanation that didn't help someone using the library day-to-day.
- VERSIONS.md updated to document the mod/CLI removal and the plain-`Error` compat note for `temporal-fmt/legacy`.

### Tests

- `temporalProvider.test.js` gains a cross-entry-point test: `setTemporal()` called through the main entry, then `legacyParse` imported from `temporal-fmt/legacy` — verifies both use the same provider state after the globalThis fix.

## 0.9.71 — 2026-09-16 (`e3ed2af`)

### Added
- `numberingSystem` / `parseNumberingSystem` accept `'auto'` — instead of
  hardcoding a numbering-system code, resolve whichever one the call's
  own locale actually uses, via
  `Intl.NumberFormat(locale).resolvedOptions().numberingSystem`. `ar-EG`
  gets Arabic-Indic digits, `bn-BD` gets Bengali, `en-US` stays ASCII,
  all from the same `{ numberingSystem: 'auto' }` — no per-locale
  branching in caller code. Works identically on the parse side, and
  through `createConfig()`: a config's `numberingSystem: 'auto'`
  resolves per call against whichever locale that call ends up using,
  so one config can drive different digits for different callers
  instead of pinning a single system. When a locale's native system
  isn't one this library can transliterate (Thai, Lao, Myanmar, ...),
  `'auto'` falls back to `'latn'` rather than throwing — only a
  malformed locale tag throws. Unset still means `'latn'` everywhere;
  this is purely opt-in, existing calls are unaffected.
- Locale-aware month/weekday tokens (`MMMM`/`MMM`/`EEEE`/`EEE`/stand-alone
  `LLLL`/`cccc`) now render correctly for dates before the Gregorian
  calendar's adoption. The bug: ICU's `gregory` calendar applies a
  Julian cutover at October 15, 1582, so handing `Intl.DateTimeFormat` a
  pre-cutover date got it silently reinterpreted under Julian rules —
  `1500-07-05` (proleptic Gregorian, which is what `Temporal` actually
  uses) would come back as Julian `1500-06-25`, landing on the wrong
  month and a weekday shifted by 10 days. Numeric tokens were never
  touched by this, since they don't go through `Intl` at all — only the
  name lookups did. Fixed by never handing Intl the historical date in
  the first place: the month/weekday number comes straight off
  `Temporal`'s own proleptic-Gregorian fields, then that number gets
  looked up against a safe modern reference date (the same reference
  dates the locale vocab is already built from, so format output still
  round-trips through parse). Non-Gregorian-calendar objects (Hebrew,
  Islamic, ...) are untouched — ICU doesn't apply this cutover to them,
  so the existing path was already correct.

### Docs
- README's old "Known limitations" section is gone — each item turned
  out to already have a fuller writeup living elsewhere (ambiguous glued
  tokens under Parsing, offset tokens under Offset tokens, numbering
  systems under its own section), so the summary list was just a stale
  duplicate. Folded a couple of gaps into those existing sections
  instead: unpadded/separated tokens as the actual fix for parse
  ambiguity, and why `xxx` is the one offset token that can carry a
  sub-minute historical offset (`Europe/London` pre-1847) through
  verbatim instead of throwing.

### Tests
- New `pre1582.test.js` pins the cutover fix — the 1582-10-04/10-14/10-15
  boundary, BCE dates, `ZonedDateTime`, a non-Gregorian calendar object
  left alone, and a full format/parse round-trip.
- `numberingSystem.wiring.test.js` and the Vitest unit suite gain
  `'auto'` coverage: `ar-EG`/`bn-BD` resolution, the `latn` fallback for
  unsupported native systems, underscore-locale normalization, and the
  malformed-locale error path.
- `caches.test.js` extends its eviction stress test to a fourth cache
  (`autoNumberingCache`), confirming `'auto'` resolution survives past
  500 entries.

## 0.9.70 — 2026-09-14 (`a91510d`)

Temporal-Fmt Mod API Level 3.

### Added
- `ctx.registerFormatToken(token)` — adds a custom token into the real,
  shared token table `format()`/`parse()` both read from, everywhere in
  the process. `createFormatter()`'s own `options.tokens` only ever
  affected the standalone `Formatter` object it returned; this is the
  fix for the common case that couldn't cover — one new token (say
  `PIRATE`) available to every `format()` call, not just callers who
  specifically ask for one mod's own formatter. Last-write-wins by name
  (same rule as `registerLocale`), including against a built-in token
  name — `Mod.priority` is the tiebreak, same as every other
  registration kind. Runs host-side like `createFormatter`'s tokens do:
  the handler crosses the sandbox boundary as source text, gets revived
  with `new Function`, and is checked against the original by calling
  both with the same probe value before the mod's load is accepted.
- `ctx.log(level, message, meta?)` — structured logging shown in the
  load report instead of vanishing into a sandboxed mod's own stderr
  (which isn't the terminal's — see `MODS.md`'s sandbox section). Falls
  back to the matching `console` method when there's no load report to
  attach to.
- `ctx.reportIssue(issue)` — non-fatal problem reporting for a mod
  that's degrading gracefully rather than crashing, shown next to
  permission grants in the load report. `severity` defaults to
  `'warning'`.
- `"minApiLevel"` in `mod.json` — the lowest mod API level a `.tfmod`
  needs. A mod declaring a level higher than the host provides now
  fails cleanly at load time, before `register()` runs, naming both
  numbers — previously this would run right up to the first missing
  `ctx` function and fail with a raw "is not a function." A mod
  declaring a level the host meets or exceeds loads normally; the
  level system stays additive, same as it's always been.
- `API_DOCS/LEVEL_3.md` — a fully self-contained guide to this level
  (same self-contained treatment `LEVEL_1.md`/`LEVEL_2.md` already got),
  covering everything above plus a full restatement of the sandbox,
  permissions, load order, packaging, config, and override mechanics
  from earlier levels, so there's no level-to-level hopping required to
  write a Level 3 mod.

### Changed
- `ctx.hasPermission(capability)` is now typed as the literal union
  `'fs:read' | 'fs:write' | 'child-process' | 'worker'` instead of a
  bare `string`. A typo like `hasPermission('fs:reed')` is now a
  compile-time error in a TypeScript-authored mod, instead of a
  capability that silently and permanently read `false`. No runtime
  behavior change — the check underneath still accepts (and still
  correctly returns `false` for) anything outside the union, since a
  loose `.mjs` mod has no compiler to catch the same mistake.
- `createFormatter()`'s doc comments (JSDoc and `ModContext`) now
  explicitly point at `registerFormatToken` for the "I want this token
  everywhere" case, since that's never been something `createFormatter`
  itself could do.

### Fixed
- `registerFormatToken` didn't actually do anything. `tokens.ts` had a
  full mod-registration/rebuild-listener mechanism
  (`onTokenTableChange`, `getEffectiveTokens`, `registerToken`), but
  neither `tokenize.ts`'s token-matching table nor `format.ts`'s
  handler lookup table ever subscribed to it — both were built once
  from the static built-in token list at module load time and never
  updated. A mod calling `ctx.registerFormatToken(...)` had its
  registration silently accepted and then ignored by every `format()`
  call. Both modules now rebuild from the live, mod-aware token table
  whenever a registration happens; `format.ts`'s tokenize cache is also
  cleared on rebuild, since a format string already tokenized (and
  cached) as literal text before a token was registered would otherwise
  never re-tokenize for the rest of the process.

## 0.9.61 — 2026-09-12 (`e8ab517`)

Fixes `checkVersionRange` in `scripts/semverRange.mjs` comparing host and range versions by raw patch-number arithmetic, which misordered releases like `0.9.41` and `0.9.5` (patch 41 > patch 5 numerically, despite 0.9.5 shipping later). Comparisons are now resolved against `scripts/versions.json`, a table generated from this changelog's actual release order via `scripts/generateVersionTable.mjs`. Also adds `scripts/versions.json` to the package's published `files`, which had been omitted — installs were hitting `MODULE_NOT_FOUND` on it since `semverRange.mjs` requires it at load time.

## 0.9.6 — 2026-09-12 (`00bb0c4`)

Temporal-Fmt Mod API Level 2.

### Security
- Mods no longer run in the host process. Every mod — loose `.mjs` and
  `.tfmod` alike — now loads inside its own subprocess started with
  Node's permission model (`--permission` on Node 22.13+,
  `--experimental-permission` before that), with zero capabilities
  granted by default. `register()` can no longer touch the filesystem,
  spawn a process, or start a worker thread unless the user explicitly
  grants it — previously any mod could read/write anywhere or shell out,
  because `import()` gave it the same access as the CLI itself.
- The subprocess never receives the host's environment variables.
  `process.env` inside a mod is scrubbed down to `PATH`/`TZ`/`LANG` and a
  couple of Windows bootstrap variables — CI tokens, database URLs, etc.
  never reach mod code, and there's no permission that can grant them
  back (the permission model has no flag for env vars, so this is
  enforced by just not passing them in).
- A runaway mod can no longer take the CLI down with it: `register()` is
  killed after 10s, a runtime override call after 5s, and a subprocess is
  killed if its RSS crosses 512MB (watched from the parent, so it isn't
  fooled by `--max-old-space-size` or by allocations outside the V8
  heap). Each of these fails only that mod — the rest of the load pass
  and the command you ran are unaffected.

### Added
- `.tfmod` mods can now declare a `"permissions"` array in `mod.json`
  (`fs:read`, `fs:write`, `child-process`, `worker`), each marked
  required or optional. The user is prompted once per `name@version` on
  first load; answers are cached in `.temporal-fmt-permissions.json`
  next to `mods/`. A denied *required* permission fails the mod outright
  before any of its code runs; a denied *optional* one just runs the mod
  with less, reported as `downgraded` instead of `loaded`. Loose `.mjs`
  mods have no manifest to ask from, so they always run with nothing
  granted.
- `ctx.hasPermission(capability)` lets a mod check what it actually got
  and degrade gracefully instead of crashing on a denied optional
  capability.
- `scripts/managePermissions.mjs` — `list` / `grant` / `deny` / `reset`
  for editing the permission cache without re-triggering a load.
- The load report now shows sandboxing detail per mod: which
  capabilities were granted or denied, and — for mods with a runtime
  override — the timeout and memory ceiling it's running under.
- New `MODS.md` with the full guide (previously the README's "Mods"
  section); the README now just links to it.

### Changed
- Network access still isn't restricted — Node's permission model has no
  `net` capability on any supported version, so this was never on the
  table. Now documented explicitly in `MODS.md` rather than left
  implicit.
- `formatRange()` batches its two endpoint calls into one subprocess
  round trip when the active override lives in a mod, instead of paying
  two round trips for one range.
- `overrideFormat`/`overrideParse` (and the other `override*` points): a
  mod's impl still runs as a closure, but that closure now lives in the
  mod's subprocess. Every `format()`/`parse()` call forwards to it over a
  synchronous pipe (a private scratch-dir file pair on Windows, since the
  host has no fd for its end of a named pipe there) and blocks for the
  reply — a couple of milliseconds per call instead of nanoseconds. The
  loader tracks, per format string, whether the mod's impl just forwards
  to the built-in, so a format string the mod never actually changes
  stops paying the round trip after its first call.
- `createFormatter()` custom token handlers are the one exception: they
  still run host-side, rebuilt from source text shipped out of the
  subprocess at `register()` time. A hot `format()` path can't afford a
  round trip per token, so a token handler has to be self-contained (no
  closing over outer state) — the loader verifies this by reviving the
  handler from source and comparing its output to the original's, and
  refuses the mod if they don't match.

## 0.9.5 — 2026-09-11 (`16a438e`)

### Security
- `.tfmod` mod archives: `mod.json`'s `"main"` and the mod name are now
  path-validated before any filesystem use. A malicious archive could
  previously declare `"main": "../../../some/file.mjs"` and have the
  loader `import()` code from OUTSIDE its extraction directory,
  breaking the "archive contents == executed code" containment the mod
  system documents (plus a config-read traversal of the same shape).
  Absolute paths, `..` segments, and symlink escapes are all rejected
  before stat/import/read; extraction itself is unaffected (system tar
  already refuses `..` members on this platform, the checks close the
  manifest-controlled paths tar can't see).
- `formatDistance`/`formatDistanceToNow` reject years outside
  [-271821, 275760] (Temporal's representable range) instead of walking
  a year-per-iteration day-count loop toward them — a hostile
  duck-typed field bag (e.g. `{year: 2e8}` from parsed user data) was a
  cheap CPU-denial primitive (~380ms/call at 2e8, ~linear beyond). The
  day-count itself is now O(1) via the Hinnant closed form.
- Out-of-range month/day in `formatDistance` field bags now throw the
  typed `InvalidDateError` (month 0 hit a V8-internal Intl error; Feb 31
  silently compared as "now").

### Fixed
- `interval`: `contains()` had the two half-open bound labels swapped —
  `'half-open-end'` excluded its start and included its end (the exact
  behavior `'half-open-start'` documents, and vice versa). `intersects`
  / `intersection` / `union` / `difference` now derive endpoint
  ownership correctly (the old versions could call two point-disjoint
  open intervals "overlapping" and return non-null empty
  intersections), `splitInterval` now produces a true partition (the
  original end point was dropped and interior boundaries were
  double-covered), and `mergeIntervals` no longer aliases caller input
  objects.
- `round`/`floor`/`ceil`/`truncate`: floor and ceil were literally
  swapped for every pre-1970 date (negative epoch-ms) —
  `floor(1969-12-31T12:00, 'day')` returned Jan 1 1970 — and
  `'nearest'` broke ties asymmetrically across the epoch.
  `roundDuration` floor/ceil on negative durations matched Temporal
  semantics now, and fractional `roundingIncrement` throws the typed
  `InvalidDurationError` instead of a raw V8 BigInt RangeError.
- Proleptic-Gregorian day counts: the `Math.floor((y2 >= 0 ? y2 :
  y2-399) / 400)` era form (Hinnant's truncating-division idiom ported
  to JS's flooring division) double-corrected for negative years,
  shifting every pre-year-0 date by one day in `difference`,
  `splitInterval`, and `compare`-family consumers; replaced with the
  correct closed form and verified against Temporal over 34,320
  round-trip cases.
- `add()`-family weekday recomputation used `Date.UTC(year, month-1,
  day)`, which remaps years 0-99 to 1900-1999 per the ECMAScript spec —
  first-century dates (including genuine `Temporal.PlainDate` input)
  got the wrong `dayOfWeek`, so `isBusinessDay` counted Sundays as
  business days. All four sites now use an O(1) proleptic formula.
- Month arithmetic across year 0 double-borrowed the year:
  `add(PlainDate('0001-01-15'), -13, 'months')` returned year -2 /
  month 12 instead of Temporal's -0001-12-15.
- Recurrence: `FREQ=WEEKLY;BYDAY=…` never matched when the start
  wasn't itself on a BYDAY weekday (whole-week stepping preserves the
  weekday); RRULE `UNTIL` was stored as the raw string so the first
  `next()` threw; BYDAY ordinals (`2MO`, `-1FR`) were silently dropped;
  negative `BYMONTHDAY` never matched; monthly rules drifted
  day-of-month after the first short-month clamp (Jan 31 → 28 forever;
  RFC says skip the month); `skip()`'s skip phase and `between()` had
  unbounded iteration; a rule `interval` of `undefined` poisoned
  candidates with NaN (documented default 1, now actually applied);
  programmatic rules validate their BY* lists.
- `isDST` assumed northern hemisphere and was inverted year-round for
  Australia/NZ/South America/southern Africa; standard offset is now
  min(Jan, Jul). `getNextTransition`/`getPreviousTransition` bisect to
  the actual transition minute (they used to return the day
  reconstructed at the input's wall-clock time — the right day, up to
  10 hours late); `getTransitions` validates its `end` argument.
- Codemod tables: date-fns `S`/`SS` (fractional seconds) and `y`
  existed in temporal-fmt but were missing from the table, silently
  translating to quoted literal text / throwing; `ww` locale-vs-ISO
  week mismatches now refuse with a note instead of silently printing
  different numbers; a large batch of real-but-unmapped tokens now
  fail loudly instead of silently literalizing.
- `analyzeFormat` token positions now track source indices (quoted
  spans and `''` escapes under-counted, mis-positioning every token
  after any quote); `previewFormat`'s default sample is a real
  `PlainDateTime` so locale-aware tokens render; `ww`/`RRRR`/`D`-family
  validate all fields they read (NaN output before); the token metadata
  no longer claims `Instant` supports time tokens or `PlainMonthDay`
  supports day-of-year.
- `compileFormat().pieces` is now served frozen — a caller mutating the
  (shared, cached) array poisoned every subsequent `format()` for that
  string process-wide. `DEFAULT_CONFIG` is frozen (one import site
  could change every later `createConfig()`'s defaults).
  `registerRelativeGrammar` validates matchers are functions and
  isolates throwing matchers; `parseRelative` rejects contradictory
  "in N units ago" input instead of silently resolving it as future;
  the CLI rejects prototype-chain subcommand lookups
  (`temporal-fmt toString …` crashed with a raw TypeError);
  `formatISODuration` emits valid ISO for negative durations
  (`-PT30S`, previously the unparseable `PT-30S`) and
  `parseISODuration` accepts the leading-minus form; the holiday
  calendar's per-year cache is bounded (1000 entries, FIFO);
  `format(null, …)` throws the typed error instead of a raw TypeError.

- `interval`: the end-inclusivity ownership checks inside `intersection()`
  and `union()` compared in the wrong direction, making the
  "other interval strictly extends further" arm unreachable and computing
  end bounds from the wrong interval. `union((1,5], [3,10))` reported an
  inclusive end even though 10 is in neither interval; the mirror bug made
  `intersect([1,10), [3,5])` exclude 5 even though 5 is in both. Found by
  the line-by-line coverage audit (an unreachable branch on a live code
  path is a bug report wearing a disguise).
- `timezone`: `isDST()`'s string-offset fallback (used when the installed
  Temporal implementation doesn't expose `offsetNanoseconds`) compared
  seconds against nanoseconds, so the comparison could never come out
  equal — every DST-observing zone read as "in DST" year-round on such
  implementations. Both arms are now normalized to seconds.
- `recurrence`: the next-match safety cap didn't count iterations that
  hit a `continue` (empty period, candidate at/before the start), so a
  rule whose every period is empty — e.g. `FREQ=MONTHLY;BYDAY=-6MO`,
  which no month can satisfy — spun the loop forever instead of
  terminating with "no more occurrences". The cap now counts every
  iteration.
- `recurrence`: `parseRRule()`'s BYDAY pattern accepted only single-digit
  ordinals, but RFC 5545 ordinals run -53..53 — valid rules like
  `BYDAY=53MO` threw "invalid weekday", and out-of-range ordinals never
  reached the range check that exists for them. Two digits now parse.
- `recurrence`: `formatRRule()` emitted `INTERVAL=undefined` for
  programmatic rules that omit `interval` (a documented default), which
  `parseRRule()` itself rejects — the round-trip is broken. Omitted
  interval is now omitted from the output.
- `recurrence`: a plain field-bag start without `dayOfWeek` made every
  BYDAY-dependent rule silently yield nothing (Temporal starts worked,
  because their `dayOfWeek` getter seeds the chain). The iterator now
  derives dayOfWeek for bag starts, so both start shapes behave the
  same.

### Tests
- `npm run test:coverage` is back to 100% lines/branches/functions/
  statements (the audit's new guards had left it at 98.94%): ~60 new
  tests in `test/cov-audit.test.js` cover the live paths, and the
  handful of genuinely unreachable defensive arms (documented at each
  site) carry `/* c8 ignore ... @preserve */` hints so they survive the
  esbuild bundle, following the repo's existing convention.

## 0.8.985 — 2026-09-11 (`f0b6154`)

### Security
- `formatDistance`/`formatDistanceToNow` reject years outside
  [-271821, 275760] (Temporal's representable range) instead of walking
  a year-per-iteration day-count loop toward them — a hostile
  duck-typed field bag (e.g. `{year: 2e8}` from app-parsed user data)
  was a cheap CPU-denial primitive (~380ms/call at year 2e8, roughly
  linear beyond). Real Temporal values always pass the check.
- `format(…, 'ww'/'RRRR')` with a duck-typed field bag whose `year` is
  outside the same range now throws instead of walking the ISO-week
  Jan-1 weekday computation year-by-year (~360ms/call at year 2e8,
  same class). Security fix only — the 0.9.x behavioral changes (O(1)
  closed forms, broader field validation) are deliberately not
  backported to this LTS line.

## 0.9.41 — 2026-09-07 (`b518814`)
### Changed
- License switched from MIT to Apache-2.0. `package.json`'s `license`
  field, `package-lock.json`'s cached copy of it, the root `LICENSE`
  file, and the README's license section are all updated to match —
  there's no longer a file anywhere in the repo still claiming MIT.
- Every file under `src/` now carries an Apache-2.0 header comment
  (copyright line, grant, and the "AS IS" disclaimer). Same
  one-header-per-file convention as before, just under the new
  license.

## 0.8.984 — 2026-09-07 (`ae7e215`)
### Changed
- Same relicensing as 0.9.41, backported to the 0.8.x line: MIT to
  Apache-2.0 across `package.json`, `package-lock.json`, the root
  `LICENSE` file, and the README, plus Apache-2.0 headers added to
  every file under `src/`.

## 0.9.4 — 2026-08-30 (`ac66e77`)
### Added
- A `mods/` folder, loaded by the CLI on startup — drop a `.mjs` file
  in it and it's registered against the library automatically, no
  publishing or build step required. Modeled on the Minecraft mods-
  folder convention: the host looks for files and runs them, rather
  than depending on a package. A mod default-exports `{ name,
  register(ctx, config) }`, where `ctx` is the same registration API
  (`registerLocale`, `registerLocaleVocab`, `registerRelativeGrammar`,
  `createFormatter`, `createHolidayCalendar`) already documented under
  Locales, Business calendars, and Extending with custom tokens.
- `.tfmod` packaging for mods bigger than one file: a gzipped tar
  containing `mod.json` (name/version/main/requires/priority/
  temporalFmtVersion/config) plus `main.mjs` and an optional `data/`
  directory. The manifest is readable without executing any code,
  which is what makes dependency resolution happen before `main.mjs`
  is ever imported. Extraction shells out to the system `tar` binary
  rather than adding a parsing dependency.
- `requires`/`priority` fields for controlling load order across
  mods, resolved as a real dependency graph (Kahn's algorithm) rather
  than just sorting by filename. Missing dependencies and circular
  dependencies each fail only the mods involved; everything else still
  loads.
- Conflict reporting: if two mods register the same locale tag,
  relative-time grammar, or custom token name, the load report says
  which mod won (last-loaded wins, same as calling `registerLocale`
  twice already did — this just makes it visible).
- `ctx.overrideFormat` / `ctx.overrideParse`, plus the same
  `overrideXxx()` shape for 79 more functions that have no internal
  call sites in this library — the full list is in the README under
  "Which functions are overridable." Unlike the additive registration
  functions, only one mod may hold a given override point; a second
  attempt fails immediately and names the mod that already owns it.
- `temporalFmtVersion` in `mod.json` (exact version or `^` caret
  range, same semantics as npm) — checked before `main.mjs` is
  imported, so a mod built against a newer override surface fails
  cleanly instead of throwing from inside `register()`.
- Per-mod user settings: a `config` array in `mod.json` (string/
  number/boolean/enum, with optional min/max/choices) resolved
  against an optional `config/<mod-name>.json` file kept as a sibling
  of `mods/`, not inside it, so re-downloading a `.tfmod` never
  touches a user's settings. Unknown keys and out-of-range values are
  reported and fall back to the schema default rather than failing
  the whole mod.
- `loadMods()` and `formatModLoadReport()` in `scripts/loadMods.mjs`
  (CLI-only, not published — needs `fs`/`path`) for anyone embedding
  `temporal-fmt` outside the CLI who wants the same loader; the
  published, Node-agnostic pieces it depends on (`buildModContext()`,
  `isMod()`) are exported from the library itself.

### Changed
- `src/index.ts`'s exports for `format`, `parse`, and 79 other
  previously-direct re-exports now route through a small override
  registry (`src/runtime.ts`) instead of re-exporting straight from
  their source modules. This is what makes a mod's override reach
  every internal caller — `formatRange()`'s own use of `format()`,
  for instance — not just whoever imports `format` from the package
  root.
- `mergeWithConfig()`'s return type no longer asserts the merged
  object back into the generic `T` it was called with; it now returns
  its own actual shape (`T` plus the five config fields, each
  optional). The old `as T & {...}` cast wasn't a guarantee a spread
  could honestly make for an arbitrary caller-supplied `T`, and
  `tsc` caught it once this generic got exercised through a real call
  site (the override wrapper in `modApi.ts`).

## 0.9.32 — 2026-08-27 (`68963e1`)
### Docs
- README quickstart was steering people into the expensive import
  path. Every code sample under "Providing `Temporal`", "Formatting",
  and "Parsing" imported `format`/`parse` from the bare `temporal-fmt`
  entry point — which works, but the main entry re-exports everything
  in the package, so a bundler pulls the whole graph in regardless of
  which function you actually call. Those samples now import from
  `temporal-fmt/format` and `temporal-fmt/parse` instead. Measured
  with esbuild: ~27KB for `format` alone via the subpath, versus
  ~68KB for the same single function through the bare import — the
  subpath imports aren't new, they just weren't what the docs led
  with.
- Added a "Get started" section right after Install: a four-line
  working example (one `format()` call, one `parse()` call, both via
  subpaths) before any discussion of package size or scope. Previously
  the fastest path to running code was scattered across three
  sections (Install → Providing `Temporal` → Formatting); now it's
  one.
- Added the measured 27KB/68KB numbers directly to the Subpath
  imports section, so the tree-shaking claim isn't just asserted —
  `sideEffects: false` is set in `package.json`, and this documents
  what it actually gets you.
- Added two bundlephobia badges (`format` and `parse` subpaths) next
  to the existing coverage badge, so subpath size is visible without
  digging into the docs.
- Rewrote the top-of-file description to match what the library
  actually does now (`format` + `parse`, real validation, locale
  support) instead of the original one-liner, which only mentioned
  formatting and predated the parse API entirely.

### Changed
- `package.json`'s `description` field was still the pre-parse
  wording (`"Format Temporal.PlainDate/PlainDateTime/PlainTime/
  ZonedDateTime objects using date-fns-style token strings."`) —
  stale since parsing shipped. Updated to match the README's
  description.

## 0.9.31 — 2026-08-26 (`3de711c`)
### Changed
- `temporal-polyfill` moved from `optionalDependencies` to
  `devDependencies`. It was never imported by anything under `src/` —
  the two hits there were a JSDoc example and a string in an error
  message, not real code — so the library itself has no runtime
  coupling to it. The CLI (`scripts/cli.mjs`) is the one place that
  genuinely needs it, as a fallback for `globalThis.Temporal` on Node
  below 26; `temporal-fmt` now ships with zero dependencies of any
  kind, and the CLI installs the polyfill lazily instead. Socket.dev's
  supply-chain score for `temporal-fmt` was inheriting an alert from a
  benign URL string in `temporal-polyfill`'s own README (a CDN
  `<script src>` example, flagged by a scanner that can't tell
  documentation from code that runs) — dropping the dependency removes
  that inheritance, at the cost of Node <26 users now needing to
  install a polyfill themselves before running the CLI for the first
  time, rather than it happening for them silently.
- `scripts/cli.mjs` no longer auto-imports `temporal-polyfill/full`
  when `globalThis.Temporal` is missing. It now tries the import,
  and if that fails (nothing installed), prints an explicit
  `npm install temporal-polyfill` instruction and exits, instead of
  the import throwing an opaque module-not-found error.
- Publish builds are unminified. `prepublishOnly` now runs the plain
  `build` script instead of `build:publish`, and the release
  workflow's minified rebuild + verify-minified gate are commented out
  rather than removed. Socket.dev flags minified npm packages as a
  Quality issue regardless of accompanying source maps, and the ~20KB
  saved wasn't worth that hit. `build:publish` (`TSUP_MINIFY=true`)
  is untouched and still runnable directly — re-enabling minified
  publishes is a two-line revert: point `prepublishOnly` back at
  `build:publish`, uncomment the two workflow steps.

### Docs
- README's CLI section now notes that Node <26 users need to
  `npm install temporal-polyfill` themselves; the CLI no longer pulls
  it in automatically.

## 0.9.3 — 2026-08-24 (`050e5e7`)
### Fixed
- `formatOffset()` assumed every offset string was exactly 6 characters
  (sign, `HH`, `:`, `MM`) and never checked for a seconds component.
  Verified against a real `Temporal.ZonedDateTime` for a pre-1900
  `America/New_York` date: the actual offset is `-04:56:02`, 9
  characters, because pre-1883 New York ran on local mean time. The old
  code read that string's middle two digits as minutes regardless, so
  `X` silently produced `-0402` — plausible-looking, wrong — instead of
  refusing. `X`/`XX`/`XXX`/`x`/`xx` now throw when the offset carries
  seconds (none of them have anywhere to put it); `xxx` passes the full
  value through unchanged, since it's the one variant wide enough to
  represent it.
- `isValidTimeZone()` only checked membership in
  `Intl.supportedValuesOf('timeZone')`, which lists canonical IANA zone
  ids but not every link/alias name — `Asia/Kolkata`, a legitimate,
  commonly-used alias for `Asia/Calcutta`, was rejected by `zzz` even
  though `Temporal.ZonedDateTime.from()` itself resolves it without
  complaint. Confirmed against `temporal-polyfill` directly before
  changing anything. `isValidTimeZone()` now falls back to a real
  `ZonedDateTime.from()` probe when the fast-path `Intl` lookup misses,
  rather than trusting the `Intl` list alone.

### Changed
- Parsing a pattern with an offset token (`X`/`XX`/`XXX`/`x`/`xx`/`xxx`)
  and no `zzz` used to build a `ZonedDateTime` from the offset alone —
  deliberate, not an oversight, but an offset identifies a moment's
  distance from UTC, not a time zone, and building a `ZonedDateTime`
  from one alone papered over that distinction. This now throws; add
  `zzz` to the pattern, or parse into `PlainDateTime`/`PlainDate`/
  `PlainTime` if a zone genuinely isn't needed.
- `H` combined with `a` used to cross-check instead of blanket-reject:
  `13:05 PM` was accepted because 13:00 is consistent with PM, and only
  a genuine contradiction like `01:05 PM` threw. `H` and `a` are now
  refused together outright, unconditionally, matching `H`'s existing
  behavior against `h`.

### Added
- `y` — an unpadded, variable-width year token. Existing `yyyy` (fixed
  4 digits) and `yy` (2-digit, truncated) don't cover a bare year at
  its natural width; `y` formats and parses one at any width, sign
  preserved for years before ISO year 0. It has no bounded fallback the
  way `yyyy` does when a digit-consuming token follows — unpadded width
  is the entire point of `y`, so there's no narrower shape that still
  means the same thing. `buildCapturingPattern()` refuses at build time
  to place `y` directly next to another digit-reading token or a
  digit-leading literal, rather than estimating an ambiguity cost for
  an unbounded fragment.

## 0.9.2 — 2026-08-23 (`2a2bd05`)
- **ReDoS: three related classes of catastrophic backtracking in
  `parse()`'s compiled regex are closed**, all found by a full security
  audit that exploited each one against the real build before fixing it.
  The performance suite's structural claim ("never a nested or
  overlapping quantifier like `(a+)+`, which is the actual precondition
  for catastrophic backtracking") turned out to be half right — nested
  quantifiers aren't the only exponential engine. Multiple
  *variable-width digit fragments* whose digit consumption is mutually
  ambiguous blow up just as hard, and none of the shapes were tested
  against near-miss input:
  - glued unpadded numeric token runs — `parse('Md'.repeat(k), ...)` was
    exponential in k (measured 2.7 s at k=13, ~3.3x per extra token, on
    a 26-char format string and a 40-char input; k=15+ hangs
    indefinitely). A run of R glued unpadded tokens (M/d/H/h/m/s) is now
    emitted as ONE bounded `\d{R,2R}` group in `buildCapturingPattern()`,
    and the per-token split is resolved after the match by the same
    `enumerateValidSplits()` machinery that already powered the
    ambiguity check — so the documented semantics (unique split
    resolves, 2+ valid splits throws in strict mode / heuristic-picks in
    lenient mode, 0 splits is a mismatch) are preserved exactly, pinned
    by the pre-existing combinatorial and lenient-mode suites. Matching
    is now flat milliseconds at any run length.
  - `yyyy` glued to a digit-starting literal — `"yyyy1"` repeated 8
    times (a 48-char format string) took 26.4 s, because the open-ended
    `-?\d{4,}` year fragment traded digits with the adjacent literal
    with unbounded width choices. `yyyy` now uses the exact 4-digit
    fragment not only next to digit-leading *tokens* (the pre-existing
    rule) but also next to digit-starting *literals*.
  - unpadded tokens separated by digit literals — `"M1"` repeated k
    times grew ~5x per two repetitions (555 ms at k=24). A
    pattern-build-time **ambiguity budget** now charges log2 of the
    width choices at every boundary where a variable-width digit
    consumer meets a digit-consuming successor, and rejects patterns
    over 12 bits (a 4,096-path hard ceiling) with a `FormatSyntaxError`
    advising separators or padded forms. Realistic format strings score
    0-3.
  All three shapes are pinned by the new `test/redos.test.js` (21
  regression tests reproducing every original exploit), and the `zzz`,
  `X`/`x` offset, custom-vocab prefix-chain, and `parseDuration` regex
  shapes were probed and confirmed NOT exploitable (structure-delimited,
  linear).
- `skip()` on an unbounded recurrence rule (no `count`, no `until`) used
  to call `take(iter, Number.MAX_SAFE_INTEGER)` — an iterator over
  `{ frequency: 'daily', interval: 1 }` never returns done, so the call
  looped forever pushing into a growing array until the process OOM'd.
  `skip()` now collects at most 100,000 occurrences and throws a
  descriptive `RangeError` when the rule is still producing, matching
  the traversal-cap convention `businessCalendar.ts` already used.
- `holidaysBetween()` walked from `start.year` to `end.year` with no
  validation and no cap, caching a holiday list per visited year — a
  300,000-year range drove 300k iterations and 300k cache entries in one
  call. Endpoints must now carry year/month/day (descriptive error
  otherwise), and ranges beyond 5,000 years throw a `RangeError`
  suggesting smaller queries.

### Fixed
- `compare()`/`isEqual()`/`isBefore()`/`isAfter()`/`min()`/`max()`/
  `clamp()`/`isBetween()` — and through them the whole `interval`
  module — compared dates via a sort key that multiplied the year offset
  by an average 365.2425 days/year. The code's own comment claimed the
  error "cancels out in a diff", but it only cancels *within* a year:
  across a year boundary the error term differs by up to 0.7575 days,
  which is larger than the interval being measured. Demonstrated:
  `isAfter(2025-01-01T00:00, 2024-12-31T18:12)` returned `false` (truth:
  ~5.8 h after), and `isEqual(2025-01-01T00:00:00,
  2024-12-31T05:49:12)` returned `true` for instants ~18.2 h apart.
  Replaced with exact proleptic-Gregorian day arithmetic (Howard
  Hinnant's `days_from_civil`, the same algorithm arithmetic.ts and
  interval.ts already used), verified against
  `Temporal.PlainDateTime.compare` across the boundary.
- `registerLocaleVocab()` left `parse()`'s compiled-pattern cache stale:
  the cached regex kept matching the OLD month/weekday vocabulary while
  `format()` rendered the new one, so the library's own `format()` output
  failed to parse back after a registration (until 500 more patterns
  evicted the entry). `localeVocab.ts` now exposes
  `subscribeToVocabChanges()` (mirroring
  `subscribeToTemporalChanges()`), and `parse.ts` clears its pattern
  cache on any vocab registration.
- `mergeIntervals()` merged overlapping intervals by writing
  `last.end = current.end` directly into the caller's interval objects —
  merging `[Jan 1-Jan 10]` with `[Jan 5-Jan 20]` silently rewrote the
  caller's first interval to end Jan 20. The merged result now carries a
  shallow copy of the interval it extends.
- `createBusinessCalendar()` filled weekday default hours by writing them
  into the caller's `options.workingHours` object: a caller's `{ 1: 6 }`
  grew keys 2-7 as a side effect of "creating" a calendar, and an object
  shared between calendars cross-contaminated them with the first
  calendar's defaults. The factory now copies before defaulting.
- `formatRange()` ignored its `formatStr` parameter on its primary code
  path: it called `Intl.DateTimeFormat.formatRange()` with empty options
  and never touched the token format string, so
  `formatRange(iv, 'yyyy-MM-dd')` returned locale-default output like
  `"8/4/2026 - 8/6/2026"` instead of `"2026-08-04 - 2026-08-06"`. The
  token-format path (which honors the contract) now runs first;
  Intl's native range collapsing is kept as a fallback for inputs the
  token path can't render.
- `parse()` threw a raw `RangeError: Incorrect locale information
  provided` for underscore-separated locale tags like `'en_US'`, while
  `format()` accepted them — the cache-key helper normalizes underscores
  but the `Intl` construction sites didn't. A shared
  `normalizeLocaleTag()` now runs at every `new Intl.*()` boundary
  (vocab builders, formatter caches in tokens.ts, formatDuration,
  formatDistance, relativeTime, and interval's fallback).
- `registerRelativeGrammar()` was a dead extension point: exported,
  documented ("lets a caller add a new language without modifying
  parseRelative.ts"), and unit-tested in isolation — but
  `parseRelative()` never consulted the registered grammars, so callers
  got the English fallback silently. `parseRelative()` now dispatches to
  registered grammars for the locale's language before the built-ins,
  exactly as documented.
- `parseRFC2822()` accepted far more than RFC 2822, because it delegated
  straight to `Date.parse` — `parseRFC2822('2026-08-04')` (ISO 8601)
  succeeded against the function's own contract. A strict shape
  pre-check mirroring RFC 2822 §3.3 (optional day-of-week, month name,
  2-4 digit year, optional seconds, numeric or alphabetic zone) now
  gates the delegation; a shape-valid but semantically invalid date
  (e.g. day 99) still surfaces the same typed error rather than an
  Invalid Date instant.
- `difference()`'s output intervals carried wrong bounds metadata for
  open/half-open inputs: the lossy `flipEndBounds` helper re-included
  endpoints the original interval excluded — the after-piece of a
  `[Jan 1, Dec 31)` interval came back `closed`. Each piece's bounds are
  now derived from the original endpoint it inherits (start inclusivity
  from `a.bounds` on the before-piece, end inclusivity on the
  after-piece) with the cut endpoints always exclusive. Endpoints were
  already correct and are unchanged.
- `formatDurationToParts()` could mis-slice parts: it re-derived part
  boundaries by searching the rendered string with `indexOf` for the
  next literal anchor, which matched inside an earlier token's rendered
  value (e.g. a quoted `'sec'` literal against `"5 seconds"` split the
  token to just `"5"`). It now consumes the same piece renderer
  `formatDuration()` uses, so the joined string and the parts can never
  disagree.
- Fractional duration fields (legal from `parseISODuration` — `"P1.5D"`
  parses to `days: 1.5`, pinned by tests) crashed
  `balanceDuration`/`totalDuration`/`compareDuration`/`roundDuration`
  with an opaque `TypeError: Cannot convert 1.5 to a BigInt`. A shared
  `fieldToNs()` now scales fractional fields exactly in floating point
  when the product is a safe integer — so `"P1.5D"` balances to exactly
  1 day + 12 hours and `totalDuration({ days: 1.5 }, 'hours')` is 36 —
  and throws the typed `InvalidDurationError` (naming the field) when a
  fractional value is too large to convert exactly.
- `splitInterval()` silently produced `Invalid Date` endpoints (NaN
  year/month/day fields) when an endpoint fell outside JS Date's
  representable range (~±275,760 years), because the slice math flows
  through `Date`. Out-of-range endpoints now throw a descriptive
  `RangeError`.
- The type guards (`isPlainDate` et al.) crashed on objects with
  hostile getters — a throwing `year` getter turned `isPlainDate(obj)`,
  whose whole contract is returning a boolean, into an exception
  factory. Every guard now runs through a shared wrapper that treats a
  throw during probing as "not one of ours"; the `assert*` helpers
  degrade to their descriptive errors.
- `format()` with a plain field bag and a locale-aware token rendered
  `"[object Object]"`: a `{ year, month, day }` object's
  `toLocaleString` is `Object.prototype.toLocaleString`, which ignores
  both arguments. The polyfill path now detects the inherited method and
  throws a descriptive error asking for a real Temporal object.
- Malformed locale tags surfaced as bare engine `RangeError`s at several
  boundaries. `parse()` (via `resolveCalendar`), the vocab builder, the
  `DateTimeFormat`/`NumberFormat`/`RelativeTimeFormat` caches, and the
  polyfill `toLocaleString` path now all rethrow the typed
  `InvalidLocaleError` with the offending tag in its structured fields.

### Changed
- `roundDuration()`'s internal distribution loop was rewritten while
  removing dead code: the tautological `if (u === options.unit ||
  isLargerUnit(...) || u === options.unit)` block and the always-false
  `isLargerUnit()` helper are gone, and units finer than the rounding
  target are zeroed explicitly while the rounded total is re-derived
  from the largest unit down. Output is unchanged (pinned by the
  rounding suite); the code no longer lies about what it keeps.
- `serialization.ts` no longer imports from `./index.js` (the barrel it
  is itself re-exported through) — it imports `parse`/`format` from
  their defining modules, like every other file. The never-called
  `temporal()` helper is deleted.
- Dead code removed: `duration.ts`'s `void getTemporal` import-shim,
  `extensibility.ts`'s `void builtinFormat` / `void builtinFormatToParts`
  / `void tokenize` shims and their now-unused imports.
- `createFormatter()`'s private tokenizer now rejects overlong token
  runs (`"MMMMM"`, `"ddddd"`) with the same `UnknownTokenError`
  tokenize.ts throws, instead of silently splicing the run into a token
  plus a literal — the exact misreading the main tokenizer's guard
  exists to prevent.
- `registerRelativeGrammar()` caps new-language registrations at 100
  grammars (`RangeError` past it, replacement still allowed) — the
  registry and `tryRegisteredGrammar`'s per-language scan previously
  grew without bound. `localeRegistry`'s extended-vocab map is bounded
  indirectly (every entry passes `registerLocaleVocab`'s existing
  500-locale cap first); that invariant is now documented where the map
  lives.
- `canonicalCacheKey()` is memoized (bounded at 500 entries, same
  eviction shape as every other cache here), and `resolveCalendar()`
  keys off it — repeated `parse()` calls with the same locale no longer
  construct a fresh `Intl.Locale` per call just to compute the cache key.
- Line endings normalized to LF across `src/` (four files were CRLF, one
  mixed), with a `.gitattributes` (`*.ts`/`*.js`/`*.mjs`/`*.json`/
  `*.md` `text eol=lf`) so it stays that way.

### Added
- `test/redos.test.js`: 21 regression tests pinning every exploit from
  the audit (the three ReDoS shapes, the comparison corruption and its
  `Temporal.compare` cross-check, the stale pattern cache, the input
  mutations, the unbounded traversals, the grammar wiring, and the
  locale normalization).
- `test/hardening.test.js`: 23 regression tests pinning the low-severity
  fixes above (typed locale errors across all six boundaries, fractional
  duration arithmetic, strict RFC 2822, exact formatDurationToParts
  slicing, the grammar cap, hostile getters, the field-bag guard,
  splitInterval's range check, difference()'s corrected bounds,
  createFormatter's overlong-run guard, and the canonical-key cache
  eviction).
- `assertValidLocaleTag()` / `normalizeLocaleTag()` /
  `subscribeToVocabChanges()` / `fieldToNs()` internal helpers, exported
  from their modules for cross-module reuse.

## 0.8.983 — 2026-08-23 (`5db7ff3`)
### Security
Backport of the three security fixes from 0.9.2's audit. 0.8.x is LTS
and only takes security fixes — see [VERSIONS.md](VERSIONS.md) — so the
0.9.2 entry's `### Fixed`/`### Changed`/`### Added` items (year-boundary
comparison, stale locale-vocab cache, the two mutation bugs, and so on)
are 0.9.x-only and not included here.

- **ReDoS: the same three catastrophic-backtracking classes in
  `parse()`'s compiled regex, closed the same way.** A run of 2+ glued
  unpadded numeric tokens (`"Md"`, `"Hms"`) now compiles to one bounded
  `\d{R,2R}` group instead of R separate variable-width fragments, with
  the per-token split resolved after the match by
  `enumerateValidSplits()` — same documented semantics, flat milliseconds
  instead of exponential. `yyyy` glued to a digit-starting literal
  (`"yyyy1"` repeated) now uses the exact 4-digit fragment. And a
  pattern-build-time ambiguity budget rejects format strings whose
  glued-token adjacencies exceed a 4,096-path ceiling before a regex
  ever runs. One behavioral difference from 0.9.2: 0.8.x keeps its
  pre-existing plain-`Error` throw convention throughout (no typed
  `FormatSyntaxError`/`ParseMismatchError`) — 0.8.x doesn't carry the
  typed-error surface 0.9.0 introduced, so the budget rejection and the
  new "0 valid splits" mismatch case both throw plain `Error` with the
  same message text 0.9.2 uses.
- `skip()` on an unbounded recurrence rule (no `count`, no `until`) no
  longer loops forever building an array until the process OOMs — it
  now caps at 100,000 occurrences and throws a `RangeError` telling you
  to use `count`/`until` or a bounded `take()` instead.
- `holidaysBetween()` no longer walks an unvalidated, uncapped year
  range. Endpoints must carry year/month/day, and ranges beyond 5,000
  years throw a `RangeError` suggesting smaller queries.

## 0.9.1 — 2026-08-22 (`c38fdc4`)
### Added
- `tsup.config.ts` minification is back, gated behind a `TSUP_MINIFY` env
  var instead of the hardcoded `false` it's had since 0.8.96 raised the
  coverage gate to 100% and disabled it.
  Turns out esbuild's inlining breaks c8's function-coverage attribution
  — reported coverage on a minified build dropped to 30.94% against a
  real ~90%, since `test:all`/`test:coverage` and the published package
  were both building from the same unminified `tsup` output. New
  `build:publish` script sets the env var and is what `prepublishOnly`
  now calls, so `npm publish` ships a minified `dist/`, while `build`,
  `dev`, and every test script stay on the plain unminified build — same
  as before this change, coverage numbers are unaffected. Added
  `cross-env` as a devDependency so the env var sets consistently across
  shells.
- `.github/workflows/release.yml` runs `build:publish` as its own step
  before publishing, then greps the built chunks for a known function
  name to confirm minification actually happened, so a broken
  minification config fails CI loudly instead of silently shipping an
  unminified — or wrongly minified — tarball.
- `codemod.unit.test.ts` (vitest) covers `codemod.ts` cases the existing
  `codemod_test.js` (node:test, run against `dist/`) doesn't: a token
  absent from a table falls through as quoted literal text, while a
  token present with `to: null` throws — those are different code paths
  and easy to conflate. Also locks in the error message's inclusion of
  the full source string, and empty/literal-only input.

## 0.9.0 — 2026-08-22 (`f15542f`)
### Changed
- **Breaking:** `parse()`, `safeParse()`, `tryParse()`, `parseToParts()`,
  `format()`, and `formatToParts()` now throw the typed `TemporalFmtError`
  subclasses (`FormatSyntaxError`, `UnknownTokenError`, `ParseMismatchError`,
  `InvalidDateError`, `InvalidOffsetError`, `InvalidLocaleError`, etc.)
  directly instead of plain `new Error(message)`. This lands on every
  reachable throw site in `tokenize.ts`, `pattern.ts`, `format.ts`,
  `parse.ts`, and the two data-path throws in `localeVocab.ts`
  (`partValue`/`assertNoCollision` on the `getLocaleVocab` side).
- Every migrated message string is unchanged, byte for byte. Since
  `TemporalFmtError` extends `Error`, code doing `instanceof Error` or
  matching on `err.message` with a regex sees no difference — that's why
  this didn't need to be a rewrite of the error text, just a rewrap of
  the throw. What *does* change: `err.constructor` and `err.name` are no
  longer plain `'Error'` (e.g. `FormatSyntaxError` now reports its own
  name), so code checking `err.constructor === Error` or
  `err.name === 'Error'` specifically will see different results. That's
  the actual breaking change, and the reason this is a minor bump on a
  pre-1.0 package rather than a patch.
- `wrapUntypedError()` (the regex-based classifier `safeParse()` used to
  lean on for every failure) is still there, but now only does real work
  for `localeVocab.ts`'s registration-time throws and for errors a caller
  hands into `safeParse`/`tryParse` from outside the package. On the
  parse/format data path, every throw already arrives as a
  `TemporalFmtError`, so `safeParse`'s `instanceof TemporalFmtError` check
  passes it straight through and the classifier's regex branches for that
  path are now dead code (kept around rather than deleted, since it's
  still live for the registration and external-error cases).
- Fixed two small pre-existing classification gaps while migrating, both
  cases `wrapUntypedError` had no regex branch for and fell back to a
  generic `ParseMismatchError`: a format-only token used in a parse
  pattern (e.g. formatting-only tokens hit during pattern parsing) now
  reports `UnknownTokenError`, and a locale-vocabulary rendering collision
  now reports `InvalidLocaleError`. Neither had a pinned test locking in
  the old generic behavior — checked the full suite for that before
  changing either.
### Not changed, on purpose
- `localeVocab.ts`'s registration-time throws (`assertValidVocab`,
  `registerLocaleVocab`'s own guards, including its `RangeError`s) are
  untouched. These fire when a developer registers malformed locale data
  at startup, not when an end user's input fails to parse — a different
  failure class that doesn't fit the existing `TemporalFmtErrorCode`
  taxonomy without adding a new code for it, which is separate follow-up
  work, not part of this migration.
- `0.8.x` is now the LTS line: plain `Error`/string-message throws stay
  exactly as they've always been, and it keeps receiving fixes. If you
  don't want the typed-error behavior, or can't move off exact
  `err.constructor === Error` checks yet, stay on `0.8.x` — nothing about
  it changes here.
### Testing
- 1273/1273 (node test runner) + 271/271 (vitest) passing after the full
  migration. Two real regressions turned up during the process and got
  fixed before landing: a throw classified against my own judgment call
  instead of an existing pinned test (`errors.test.js` expects
  `PARSE_MISMATCH` for a "has no tokens" format string; I'd guessed
  `FormatSyntaxError`), and two sites where I set a custom `message` but
  forgot the `reason` field, breaking a `.reason`-matching assertion on
  `safeParse`'s error output.

## 0.8.982 — 2026-08-22 (`c1c2e1c` — HOTFIX)
### Fixed
- Offset tokens (`X`/`XX`/`XXX`/`x`/`xx`/`xxx`) threw a generic error on
  numeric-offset ISO input (`+02:00`) instead of explaining that the
  offset is intentionally dropped during parsing and that offset tokens
  only work on `Z`-suffixed input.

## 0.8.981 — 2026-08-22 (`481cbde`)
### Changed
- Comment cleanup across ~30 files, no logic touched. The concrete
  change in `index.ts`: dropped the `// Section A/V —`, `// Section D —`
  style labels in front of each export group (type guards, typed errors,
  analyzer, calendar utilities, etc.) down to a plain one-line comment
  naming the group, no lettered/numbered section markers. Other files
  got smaller wording trims of the same kind.

## 0.8.98 — 2026-08-22 (`e13d3ca`)
### Added
- CLI `translate` subcommand is now a real in-repo implementation
  (previously depended on an external `temporal-fmt-codemod` package).
- Rebuilt the Day.js/date-fns token mapping tables — the date-fns table
  had been a copy-paste of the Day.js one and was wrong (`D`/`DD` mean
  different things in each). Unsupported tokens now throw instead of
  silently producing garbage.
- `temporal-fmt` with no arguments starts an interactive REPL.
- Package is now installable as a CLI (`bin` field, executable
  `scripts/cli.mjs`). `temporal-polyfill` moved to `optionalDependencies`.
### Fixed
- CLI's ISO-input detection blindly appended `Z` even to input that
  already had a numeric offset, producing malformed strings.

## 0.8.97 — 2026-08-22 (`fc8d800`)
### Fixed
- `addBusinessDays()` / `differenceInBusinessDays()` now validate input
  (reject non-finite, fractional, unsafe-integer values) and bound large
  operations.
- `differenceInBusinessDays()` no longer fabricates a result when the
  target date is a weekend/holiday.
- `parseRelative({ fuzzy: true })` now has its own input-size limits.
- `parseRRule()` validates input at runtime instead of trusting TS types.
- Recurrence iterators no longer keep unbounded history in memory.
- Locale registration is now bounded (custom vocab can't grow unbounded).
### Security
- Hardened public APIs against resource-exhaustion input generally.
- Bumped esbuild 0.28.1 → 0.28.2.

## 0.8.96 — 2026-08-21 (`8b87fc3`)
### Fixed
- Same `add()` dayOfWeek carry-over as 0.8.95's `startOf()`/`endOf()`
  fix, applied to `arithmetic.ts`, plus null-safety guards and edge-case
  coverage on the original fix (`3c45848`, landed right after).
- `splitInterval()` could land tens of thousands of days off — `fromMs()`
  was double-counting the day offset.
- Unrecognized time zones in `parse()`/`parseToParts()` now throw
  `InvalidTimeZoneError` naming the bad zone instead of a generic error.
- Spanish `parseRelative` grammar read the wrong regex capture group for
  the "N units hace" past-tense form.
- `recurrence()` no longer hands back a non-matching value as a real
  occurrence when a safety counter/cutoff is hit — reports `done: true`.
- `serialization.ts`: `parseISO()` now handles numeric UTC offsets;
  `getInstant()` prefers `epochNanoseconds` over `epochMilliseconds`;
  removed a call to a non-existent `Instant.fromEpochMicroseconds`.
- `timezone.ts`: DST-transition detection was comparing `.offset` on a
  plain field bag that never carries one, always reporting a transition
  on day one. `possibleInstantsFor()` rewritten to correctly distinguish
  gaps/overlaps/normal times.
### Testing
- c8 coverage gate raised to 100% (statements/branches/functions/lines)
  across `src/` and `dist/`, enforced via `package.json`.

## 0.8.95 — 2026-08-21 (`e2266e9`)
### Fixed
- `startOf()`/`endOf()` didn't recompute `dayOfWeek` after a month/year
  boundary change — a plain `{ ...view }` spread carried over the stale
  value from the input instead.

## 0.8.94 — 2026-08-21 (`f9acd1f`)
### Added
- `format()`/`parse()` now actually apply the `numberingSystem` /
  `parseNumberingSystem` options — the conversion helpers existed but
  were never wired into any entry point, so the option silently did
  nothing before this.
- `getQuarter()` accepts a `startMonth` option for non-January fiscal
  years.
- `formatDistanceToNow()` — `formatDistance(date, now)` convenience.
- `parseRelative({ fuzzy: true })` — typo-tolerant matching, English-only,
  opt-in, max edit distance 2.

## 0.8.93 — 2026-08-20 (`dbb39a4`)
### Changed
- Added an intro paragraph clarifying that most of the library's
  surface (locales, recurrence, business calendars, the analyzer, etc.)
  is optional depth, not required reading — the core is just
  `format()`/`parse()` — plus a new "Testing" section describing the
  `node:test`/`vitest`/conformance/smoke-test split.

## 0.8.92 — 2026-08-20 (`7fdd426`)
### Changed
- README fully restructured (588 insertions, 684 deletions) — new
  Contents/table of contents, sections renamed for clarity
  (`Usage` → `Formatting`, `Parsing a string` → `Parsing`, `Locale
  support` → `Locales`), and new sections added for features that had
  shipped in prior releases but were never documented on their own:
  Intervals, Recurrence, Business calendars and holidays, Time zones,
  Config, Numbering systems, Type guards, and CLI.

## 0.8.91 — 2026-08-20 (`2734169`, `0d4fb41`)
### Security
- `wrapUntypedError()`'s locale-error classification used a regex with
  unbounded `.*` between two alternated words
  (`/locale.*produced no|locale.*not a valid/i`) — flagged by CodeQL as
  polynomial ReDoS-prone on adversarial input. Replaced with plain
  substring checks (`.includes(...)`), same classification, no regex
  backtracking risk (`2734169`).
### Fixed
- `cli.mjs` was missing from `package.json`'s `files` (`0d4fb41`).

## 0.8.82 — 2026-08-20 (`87d4623`, `c79d01e`)
### Fixed
- DST overlap: `offset: 'prefer'` could silently resolve to the wrong
  occurrence when an explicit offset token disagreed with it — now throws
  instead of quietly returning the wrong hour.
- DST gaps: a wall-clock time that never happened could silently resolve
  to the nearest real instant — now throws when an offset token is
  present to disagree with the shift.
  _(Reported in #8; `87d4623` landed the initial fix, `c79d01e` reworked
  the disagreement check to compare the resolved `ZonedDateTime` fields
  directly instead of pattern-matching on Temporal's error message text,
  which isn't part of the spec and differs between the native `Temporal`
  global and userland polyfills.)_

## 0.8.81 — 2026-08-20 (`ba6935e`)
### Added
- `conformance/` test suite — a fixtures-based test file
  (`conformance.test.js`) plus a README explaining the format, added
  after an issue on the repo raised the idea.
- `smoke-test/` folder replacing the old ad-hoc smoke scripts — probes
  for CJS `require`, ESM `import`, deep-import blocking, the no-Temporal
  case, and a TypeScript types check, run via a single `run.mjs`.
- CI now runs the full matrix across Ubuntu, Windows, and macOS (Node
  20/22/24/26 × 3 OSes), not just Ubuntu — added specifically because
  `smoke-test/`'s real npm-pack-and-install checks broke three separate
  ways on Windows (`ENOENT`, `EINVAL`, `DEP0190`) that Ubuntu-only CI
  never surfaced; those were only caught by someone running it locally
  on Windows.
### Security
- Fixed unescaped backslashes in `smoke-test/run.mjs`.
### Docs
- README tool links point at package pages instead of GitHub.

## 0.8.9 — 2026-08-20 (`8fa86d2`)
### Added
Large feature pass — biggest release since 0.8.82. Highlights:
- New format-only tokens: `LLLL`/`LLL` (standalone month), `cccc`/`ccc`
  (standalone weekday), `GGGG`/`G` (era), `zzzz`/`z` (localized tz name).
  Every token now carries explicit metadata.
- Analyzer: `analyzeFormat()`, `tokenizeFormat()`, `tokenInfo()`,
  `listTokens()`, `explainFormat()`, `formatToParts()`, `compileFormat()`.
- Parsing: `safeParse()`, `tryParse()`, `compileParser()`,
  `parseToParts()`, plus structured error classes
  (`FormatSyntaxError`, `UnknownTokenError`, `ParseMismatchError`, and others).
- Duration: `formatDurationToParts()`, `parseDuration()`,
  `parseISODuration()`/`formatISODuration()`, `balanceDuration()`,
  `roundDuration()`, `totalDuration()`, `compareDuration()`,
  `addDuration()`/`subtractDuration()`.
- Relative time: `formatRelative()`, `formatRelativeToNow()`,
  `registerRelativeGrammar()`.
- Calendar/arithmetic: `daysInMonth/Year()`, `monthsInYear()`,
  `isLeapYear/Month()`, `dayOfYear()`, `weekOfYear/Year()`,
  `getQuarter/Month/Weekday()`, `startOf()`/`endOf()`, full
  `add()`/`subtract()`/`difference()` per-unit wrappers.
- Rounding: `round()`, `floor()`, `ceil()`, `truncate()`.
- Comparison: `compare()`, `isEqual/Before/After()`, `min/max/clamp()`,
  `isBetween()`, `isToday/Tomorrow/Yesterday()`,
  `isSameDay/Week/Month/Quarter/Year()`, `isWeekend/Weekday()`.
- Intervals: `interval()` with `contains/overlaps/intersects/
  intersection/union/difference/subtract/mergeIntervals/splitInterval/
  formatRange/formatRangeToParts()`.
- Time zones: `getTimeZone/Offset/OffsetNanoseconds()`, `isDST()`,
  `getNext/PreviousTransition()`, `getTransitions()`,
  `possibleInstantsFor()`, `resolveZoned()`.
- Business calendars & holidays: `createBusinessCalendar()`,
  `isBusinessDay()`, `add/subtractBusinessDays()`,
  `differenceInBusinessDays()`, `next/previousBusinessDay()`,
  `createHolidayCalendar()`, `isHoliday()`, `next/previousHoliday()`,
  `holidaysBetween()`.
- Recurrence: `recurrence()`, `next/previous/between/take/skip()`,
  `parseRRule()`/`formatRRule()`.
- Serialization: ISO/RFC3339/RFC2822/HTTP-date/SQL parse+format pairs,
  full epoch conversions.
- Locale & extensibility: `registerLocale()`, `getLocale()`,
  `hasLocale()`, vocab registration for quarters/eras/ordinals/
  duration-units/relative-time, 13 numbering systems,
  `createFormatter()`, `createConfig()`.
- Tooling: CLI (`format|parse|inspect|validate|translate`), IDE data
  exports, subpath exports (`temporal-fmt/format`, `/parse`, etc.).
- All additive — no existing behavior changed.
### Changed
- Build now emits root-level re-export shims (`format.d.ts`,
  `parse.d.ts`, etc.) for every subpath — TypeScript's older `node10`
  module resolution predates `package.json#exports` entirely and
  resolves `temporal-fmt/format` by looking for a physical `format.d.ts`
  at the package root, so without the shim those consumers would get a
  resolution failure even though modern resolvers (`node16`, `bundler`)
  were fine.

## 0.8.8 — 2026-08-19 (`4fea356`)
### Changed
- Removed a leftover README note about a botched npm publish on a
  related tool (`eslint-plugin-temporal-fmt`) that had since been
  republished and was no longer blocked.

## 0.8.7 — 2026-08-19 (`1e91e99`)
### Added
- Six UTC offset tokens: `X`, `XX`, `XXX`, `x`, `xx`, `xxx`. Uppercase
  emits `Z` at UTC; lowercase always writes the numeric offset.
- Offset tokens now parse back, with real range validation.
- `zzz` and an offset token can coexist in one pattern; cross-checked
  against each other, mismatch throws.

## 0.8.6 — 2026-08-19 (`5da93b6`)
### Added
- Locale-aware `formatDuration` — word-form tokens now route through
  `Intl.NumberFormat`'s `style: 'unit'` mode. Default locale unchanged,
  output byte-identical without the option.
- `parseRelative` now understands Spanish, French, and German in
  addition to English.
- `formatDistance` takes a `cutoffs` option to override any subset of
  the seconds/minutes/hours/days/months boundaries per call.
### Fixed
- `monthIndexFromName` only checked long month names — short forms
  ("Feb", "Dec") silently failed to match in `parseRelative`.
- French duration/distance output correctly uses NBSP per typographic
  convention (was previously flagged as a test mismatch).

## 0.8.5 — 2026-08-19 (`d8e50a1`)
### Added
- `S` through `SSSSSSSSS` — fractional-second tokens now go to full
  nanosecond precision, not just fixed 3-digit `SSS`. Format truncates,
  parse right-pads.
### Fixed
- Coverage misattribution for the shared fraction-formatting helper
  (bundler minification decoupled call sites from the declaration) —
  moved the helper onto `pad()` (`pad.fraction`). No behavior change.

## 0.8.4 — 2026-08-19 (`5398b73`)
### Fixed
- The `a` (AM/PM) token was case-sensitive with no real reason —
  `parse('h:mm a', '3:45 pm')` now succeeds instead of throwing.
  Scoped to `a` only; `MMMM`/`EEEE` name matching is still case-sensitive.
### Documented
- `HH`/`H` combined with `a` was already supported/cross-checked but
  undocumented — now written down and directly tested (`0c9aa8f`,
  landed right after — the author forgot to copy the edited README
  over on the first pass).

## 0.8.3 — 2026-08-18 (`f5f20d1`)
### Added
- `do` ordinal-day token (English-only suffix rules).
- `Q`/`QQQ` quarter tokens, cross-checked against month/date tokens
  on parse.
- `ww`/`RRRR` ISO week tokens (format-only, real ISO 8601 week-1 rule).
- `formatDuration(duration, formatStr, options?)`.
- `formatDistance(date1, date2, options?)`, built on
  `Intl.RelativeTimeFormat`.
- `lenient` option on `parse()` — opt-in heuristic for ambiguous glued
  numeric input; default behavior (throw) unchanged.
- `registerLocaleVocab(locale, vocab)` for locales `Intl` covers poorly.
- `parseRelative(input, referenceDate, options?)` — separate grammar
  from the token-based parser.
### Changed
- First `c8` coverage gate wired into `test:coverage` (90% lines / 75%
  branches / 88% functions on `dist/index.js` and `dist/index.cjs`).
  `test:pack` also gained `publint` alongside the existing `attw` check.
  Test runner switched from the plain `node --test` glob to a dedicated
  `scripts/run-tests.mjs`.

## 0.8.2 — 2026-08-16 (`6fc4136`)
### Fixed
- `require()` resolved to an ESM-shaped `.d.ts` for a CJS file, which
  Node16+ TypeScript resolution flagged as "masquerading as ESM." Build
  now generates a matching `.d.cts` twin.

## 0.8.1 — 2026-08-16 (`819f935`)
### Security
- Same `zzz` regex-expansion DoS as the 0.7.98 backport (see below),
  fixed the same way in the 0.8.x line.
### Fixed
- `yyyy` could format a year `parse()` then refused to read back
  (negative years, years past 9999) when glued to a literal separator.
- `setTemporal()` didn't invalidate the cached native-Intl-support probe,
  so swapping Temporal implementations mid-session could use a stale
  answer.
- Formatting an ISO object with a locale carrying a calendar extension
  (`en-u-ca-hebrew`) mixed fields from two calendars at once. ISO objects
  now always format in Gregorian regardless of the locale's calendar tag.
### Changed
- Locale-keyed caches now canonicalize locale strings (`en-US` /
  `en-us` / `en_US` → one cache key) instead of three separate slots.

## 0.7.98 — 2026-08-16 (`da23e0d` — backport of 0.8.1's security fix)
### Security
- `zzz` built its regex by inlining the entire `Intl.supportedValuesOf
  ('timeZone')` list per occurrence — repeating `zzz` enough times in a
  format string could expand into a multi-megabyte regex. Fixed via a
  bounded zone-id shape matched first, validated against the real list
  after. ~760ms → <100ms for 160 repeated `zzz` tokens.

## 0.8.0 — 2026-08-15 (`214a776`)
### Fixed
- `parse()` now caps input at 100,000 characters.
- Unknown day-period (`a`) strings now throw immediately instead of
  failing silently downstream.
- Locale calendar resolution now canonicalizes via `Intl.Locale` instead
  of a plain `.includes('-u-ca-')` string check.
- `enumerateValidSplits` (glued numeric token runs) is now memoized and
  capped at 2 valid splits per branch.
- `HH` + `a` conflict check now verifies the day period actually agrees
  with the hour value, not just that both are present.
### Security
- CI pins `actions/checkout`/`actions/setup-node` to commit SHAs.
- Removed the unpinned `npm install -g npm@latest` release step.

## 0.7.97 — 2026-08-15 (`9ebd41c`, `bffc296` — backport of two 0.8.0 hardening fixes)
### Fixed
- `parse()` 100,000-character input cap.
- Memoized, capped `enumerateValidSplits`.
### Security
- Same CI SHA-pinning and npm-install removal as 0.8.0.
### Docs
- `VERSIONS.md` wording tightened: `0.7.x` and `0.6.x` entries no longer
  say "bug fixes" alongside "security fixes," since both lines are
  security-fixes-only at this point (`bffc296`).

## 0.7.96 — 2026-08-14 (`806b3da`, `61d65e1`, `1639e97`, `d2aaed7`, `43f1825`)
### Added
- `vitest/` test suite added alongside the existing `node:test` suite,
  targeting bugs the latter alone wasn't catching (`806b3da`).
### Changed
- CI workflow and README now point at `npm run test:all` instead of
  `npm test`, so both suites actually run (`61d65e1`).
- `0.6.x` support policy tightened further (`1639e97`); unused CI
  comments cleaned up (`d2aaed7`).
- Dependency bump: `temporal-polyfill` 1.0.3 → 1.0.4 (`43f1825`).

## 0.7.95 — 2026-08-11 (`2861c7e`)
### Changed
- TypeScript upgraded from 6 to 7. `.d.ts` generation disabled as a
  result — TS 7.0.2 doesn't have a stable declaration-emit API yet;
  the plan is to re-enable it once 7.1 ships. README updated to match.

## 0.7.9 — 2026-08-10 (`cfcb962`, `077b4fa`, `56f830b`, `dd1bba6`)
### Fixed
- The README's glued-numeric-token ambiguity example used a bare `Md`
  format string, which throws anyway (missing year) regardless of the
  ambiguity it was meant to demonstrate — fixed to use `yyyy-Md`, with a
  note explaining why a standalone `Md`/`dM`/`Hm` always throws
  (`cfcb962`). One-character emoji tweak in the README right after
  (`077b4fa`).
### Changed
- Comments in the adversarial (`dd1bba6`) and combinatorial (`56f830b`)
  test suites refactored for clarity, no test-behavior change.

## 0.7.8 — 2026-08-09 (`ff4e921`)
### Added
- New adversarial/perf test suites (pathological Unicode, malformed
  BCP47 tags, ReDoS/catastrophic-backtracking checks).
- Fuzz testing scaled up two orders of magnitude; failing seeds now
  auto-shrink to a minimal repro.
### Fixed
- `parse()` now throws on genuinely ambiguous glued numeric input
  (e.g. `Md` against `"121"`) instead of silently picking a reading via
  regex alternation order.
- Reordered unpadded-numeric regex alternations to try the longer
  branch first, fixing some silent mis-splits even in unambiguous cases.

## 0.7.7 — 2026-08-09 (`643e276`)
### Fixed
- `MMMM`/`MMM` produced text `parse()` couldn't read back for locales
  that render months with a separate suffix part (e.g. `ja-JP`'s 月).
- `parse()` silently misread Gregorian dates in locales whose *default*
  calendar isn't Gregorian (e.g. `th-TH` → Buddhist) unless the locale
  tag carried an explicit `-u-ca-` extension.
- Colliding locale month/weekday names could silently resolve to the
  wrong month with no error — `getLocaleVocab()` now checks for
  duplicates at build time.
### Known limitations
- On native-Temporal engines (Node 26+), locale-aware tokens can render
  the wrong month/weekday for dates before ~1582 CE — an ICU/Julian-
  Gregorian cutover limitation (tc39/ecma402#1003), not fixable here.

## 0.7.6 — 2026-08-09 (`04cbaca`)
### Fixed
- `yyyy` produced a malformed string for negative years — `pad()` was
  padding the sign into the digit width. Sign now split off before
  padding.

## 0.7.5 — 2026-08-09 (`88eab87`)
### Fixed
- `vocabCache` had no size cap, unlike the other three internal caches.
  Now capped the same way.
### Changed
- `0.6.x` support policy changed from "critical fixes only" to "fixes
  only, if backportable."

## 0.7.4 — 2026-08-09 (`5a6d8d6`)
### Added
- `setTemporal()` (PR #6, FoxxMD) — an optional top-level export letting
  consumers inject their own Temporal implementation instead of relying
  on the global namespace; falls back to the global if none is provided.
  Fully backward compatible. Lets a library like pino-roll depend on
  `temporal-fmt` without forcing a global polyfill on its own consumers:
  ```js
  import { Temporal } from 'temporal-polyfill/full';
  import { parse, setTemporal } from 'temporal-fmt';
  setTemporal(Temporal);
  parse(...);
  ```
### Docs
- New `VERSIONS.md`, splitting the supported-versions table out of
  `SECURITY.md` into its own file, with a fuller explanation: `0.6.x`
  is the first line to get a fixes-only grace period instead of going
  dead the instant the next version ships — everything before `0.6.0`
  had no such window and is fully EOL.

## 0.6.3 — 2026-08-09 (`8205912`)
### Fixed
- Backport of the 0.7.6 `pad()` negative-year fix.

## 0.6.2 — 2026-08-09 (`a7f32bb`)
### Fixed
- Backport of the 0.7.5 `vocabCache` size-cap fix.
### Docs
- `SECURITY.md` gets its first supported-versions table: `0.7.x` fully
  supported, `0.6.x` kept alive as a critical-fixes-only backport line,
  anything older unsupported.

## 0.7.3 — 2026-08-08 (`6d82ef2`)
### Changed
- Comments trimmed in `format.ts`, `parse.ts`, `tokens.ts`,
  `localeVocab.ts`, and `tokenize.ts` — mostly cutting redundant
  wrapping and merging multi-line JSDoc blocks into shorter prose (e.g.
  `resolveYear()`'s POSIX-year explanation went from an 8-line JSDoc
  block to two comment lines with the same `strptime` reference).
  `parse()`'s top-level doc comment also fixed a typo ("escribes an
  impossible date" → "describes an impossible date"). No logic changed.

## 0.7.2 — 2026-08-08 (`227deab`)
### Changed
- `parse()` now throws whenever a format string mixes 24-hour (`HH`) and
  12-hour (`hh`/`a`) tokens (PR #5, jameswilloton2-hash) — regardless of
  whether the two values actually agree. Resolves an open question about
  `resolveHour`'s behavior on mixed tokens by treating having both token
  types present at all as the problem, rather than silently letting `HH`
  win.

## 0.7.1 — 2026-08-08 (`459b98c`)
### Fixed
- Type-safety fix: added an `unknown as` cast in `temporalGlobal.ts`.
### Docs
- `SECURITY.md`'s supported-versions table (0.7.x supported, 0.6.x
  critical-fixes-only) restored here after being accidentally reverted
  in 0.7.0.

## 0.7.0 — 2026-08-08 (`af11274`)
### Added
- Support for Node 20+ without native Temporal (PR #4, FoxxMD) — removed
  the hard requirement for native `Intl`/Temporal interop on locale-aware
  tokens. A memoized `intlSupportsNativeTemporal()` check picks the fast
  cached-`Intl.DateTimeFormat` path when available, and falls back to the
  polyfilled Temporal object's own `toLocaleString()` when not.
  Non-locale tokens keep the fast path regardless. Verified against Node
  20 with no native Temporal present: full suite passed, every README
  example checked manually against the fallback path, output matched
  exactly including the Hebrew calendar case.
### Changed
- CI now matrix-tests Node 20, 22, 24, and 26.
- `SECURITY.md`'s supported-versions table (added on the `0.6.x` line in
  0.6.2) got reverted on `main` back to its earlier single-paragraph
  form here — likely a stale merge rather than an intentional change,
  since the table reappears again by 0.7.5 with the same content.

## 0.6.1 — 2026-08-08 (`c6c1a8a`)
### Fixed
- Backport of the 0.7.1 unsafe-cast fix.
### Changed
- Release workflow now publishes old-line backports (like this one)
  under a dedicated npm dist-tag (`0.6-lts`) instead of `latest` —
  npm would likely refuse the publish anyway once a newer version
  exists, but this makes sure people pinned to `0.6.x` still get a
  real, installable tag rather than a failed publish.

## 0.6.0 — 2026-08-06 (`eaea4a7`)
### Added
- Real `parse()` function (PR #2, FoxxMD), superseding `matchesFormat()`.
  Returns an actual Temporal object instead of a plausibility guess, and
  throws both on shape mismatches and on input that would build an
  invalid date — `matchesFormat()` could do neither. Supports the
  `locale` option the same way `format()` does. Ships a stubbed Temporal
  namespace (`temporalGlobal.ts`) for type-checking, since the library
  only relies on a possible polyfill rather than a guaranteed global,
  plus a `getTemporal()` check for a clearer error when Temporal isn't
  available at all.
### Changed
- 2-digit years now resolve via a POSIX-style `strptime` convention
  (`00`–`68` → 2000–2068, `69`–`99` → 1900–1999) instead of date-fns's
  reference-date approach — deterministic and independent of the current
  date, at the cost of being a fixed, opinionated window rather than a
  sliding one.

### Removed
- `matchesFormat()` — dropped entirely, replaced by `parse()` above. It
  only ever checked plausibility (does this string look like it came
  from `format()`), never validity, so it couldn't be fixed into a real
  parser without becoming one. Anyone still on `matchesFormat()` needs
  `parse()` and a try/catch instead of a boolean check.

## 0.5.4 — 2026-08-06 (`582536d`)
### Changed
- `tsup.config.ts` gets `minify: true` — output bundles are now
  minified, cutting install/download size.

## 0.5.3 — 2026-08-06 (`3b48a0a`)
### Changed
- `LICENSE`'s copyright holder updated from `NovaByte Official` to
  `DirazCoder`, matching the GitHub username change from 0.5.2.

## 0.5.2 — 2026-08-06 (`ff30ae3`)
### Added
- First `SECURITY.md` — private vulnerability reporting via GitHub
  security advisories instead of public issues, plus a "credited in
  release notes unless you'd rather stay anonymous" note. Not mentioned
  in the original release notes, which only covered the rename below.
### Changed
- GitHub username changed from `NovaByteOfficial` to `DirazCoder` —
  `package.json`'s author/repository/homepage URLs and the GitHub
  profile updated to match. npm username stays `novabyteofficial`
  permanently, since npm doesn't allow renaming an existing account;
  the npm package page will keep showing that name regardless of the
  GitHub-side rename. Dev dependencies pinned to exact versions in the
  same commit.

## 0.5.1 — 2026-08-06 (`6a05c28`)
### Added
- New "Thanks" section in the README, crediting FoxxMD for
  `matchesFormat()` — built to drop a `date-fns` dependency in
  [pino-roll](https://github.com/mcollina/pino-roll).

## 0.5.0 — 2026-08-06 (`43c91e8`)
### Added
- `matchesFormat()` (PR #1, FoxxMD) — a heuristic, regex-based check for
  whether a string could plausibly have come from `format()`, as a
  lighter alternative to writing a full `parse()`. Reuses the tokenizer
  and generates locale vocab from `Intl` rather than hardcoding it.
### Fixed
- `zzz` rejected the timezone id `'UTC'` even though `format()` can
  produce it — `Intl.supportedValuesOf('timeZone')` doesn't list `'UTC'`,
  so it never made it into the token's alternation. Found by round-
  tripping a real `ZonedDateTime` through `format()` and back through
  `matchesFormat()`, which came back `false` on the library's own valid
  output. Other non-IANA-but-valid ids (fixed offsets) may have the same
  gap but weren't confirmed.

## 0.3.2 — 2026-08-04 (`1b38fa1`)
### Changed
- Trimmed the over-explained comments from 0.3.0 down to their point:
  `tokens.ts`'s JSDoc for `TemporalLike` used to spend three sentences
  justifying why `calendarId`/`toInstant` are optional — cut to one line
  ("not every field exists on every Temporal type"). The formatter-cache
  comment dropped its aside about the eviction policy being "defensive
  rather than fixing an observed leak" and just states what it does. The
  LRU-eviction comment on `getFormatter()` went from a three-line
  justification to a single inline note ("not real LRU, just evicts
  oldest insertion — fine for this key space"). No logic changed;
  briefly reverted to 0.2.5 mid-fix before landing on the actual bug fix.

## 0.3.1 — 2026-08-04 (`624fbb2`)
### Added
- Release workflow can now be triggered manually (`workflow_dispatch`)
  in addition to pushing a version tag; the tag/package.json version
  match check is skipped when triggered manually on a branch, since
  there's no tag to compare against.
### Changed
- Dropped a stray blank comment line in `tokens.ts` (`deba61e`), no
  content change.

## 0.3.0 — 2026-08-04 (`7340f60`)
### Breaking
- `yy` now throws on negative years instead of silently mangling them
  (`t.year % 100` on a negative year produced a malformed, over-width
  string). Use `yyyy` for BCE dates.
### Fixed
- `intlPart`'s `temporal` param was typed `any`; now `TemporalLike` with
  one narrow cast at the `Intl.DateTimeFormat` boundary.
### Changed
- `Intl.DateTimeFormat` instances now cached with a 500-entry FIFO cap.
- Tokenizer coalesces runs of plain characters into one literal piece.
- Build target bumped to `ESNext` (was `ES2022`).

_All of the above landed in one commit; the author noted using a Claude
audit to help catch the bugs it fixes._

## 0.2.5 — 2026-08-04 (`ee1413a`)
### Changed
- Dev dependencies un-pinned from caret ranges to exact versions:
  `temporal-polyfill`, `tsup`, and `typescript` in both `package.json`
  and `package-lock.json` went from `^1.0.3`/`^8.5.1`/`^6.0.3` to
  `1.0.3`/`8.5.1`/`6.0.3`.

## 0.2.4 — 2026-08-04 (`a1ef182`)
### Fixed
- `test/format.test.js` had a 5-line regression-test comment duplicating
  the full explanation already in `tokens.ts`'s `intlPart()` — trimmed
  to a one-line pointer at that function instead. No behavior change.

## 0.2.3 — 2026-08-04 (`9ff8d03`)
### Changed
- README wording tightened in two places — the "numeric fields stay
  Western-digit" note and the dev-notes section on the `tsconfig.json`
  `ignoreDeprecations` workaround and the `temporal-polyfill/full`
  test dependency. No factual change, just terser phrasing.

## 0.2.2 — 2026-08-04 (`b7b0c18`)
### Changed
- `package.json` gets an `author` field for the first time:
  `NovaByte Official` (`https://github.com/NovaByteOfficial`).

## 0.2.1 — 2026-08-04 (`4528255`)
### Changed
- Releases now go out via GitHub Actions instead of manual `npm publish`;
  publishes now carry Sigstore provenance attestation.

## 0.2.0 — 2026-08-04 (`aa26113`)
### Added
- `format()` takes a third argument for BCP 47 locale tags (default
  `'en-US'`, existing calls unaffected). Localizes month/weekday names,
  day period, and non-Gregorian calendars already on the object.
  Numeric fields stay Western-digit always. Requires native Temporal
  (Node 26+) for locale-aware tokens.
### Fixed
- `ZonedDateTime` now works with locale-aware tokens (convert to
  `Instant` + pass timezone via the formatter's `timeZone` option,
  since `Intl.DateTimeFormat.formatToParts()` rejects `ZonedDateTime`
  directly per spec).
- Non-Gregorian calendar objects no longer throw `Mismatching
  Calendars`; the default `iso8601` calendar is no longer passed
  explicitly to `Intl` (was silently producing zero parts).

## 0.1.1 — 2026-08-04 (`5a6dc0e`)
### Fixed
- Doubled single-quotes inside a literal span (`''`) broke the
  tokenizer — `'it''s'` used to leave dangling unparsed text. Scanner
  now walks character-by-character inside an open quote.
### Added
- Tokenizer test suite, including the doubled-quote regression case.
- `repository` field in `package.json`.

## 0.1.0 — 2026-08-04 (`8e301d5`)
### Added
- Initial tagged release. The tag itself didn't exist at the time — it
  was created retroactively. Pointing this at the MIT License commit
  rather than `7563b83`/`5a6dc0e`, since those two are really the start
  of 0.1.1's work (repository field, test suite, tokenizer fix) — the
  license commit is the last thing that landed before that work began.
  Everything up to and including it is untagged repo history.