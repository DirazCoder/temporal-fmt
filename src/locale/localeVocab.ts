/*
 * Copyright 2026 DirazCoder
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// Name lists for the locale-aware tokens (MMMM, MMM, EEEE, EEE, a). Each
// list is small and fixed (12 months, 7 weekdays, 2 day periods), so we
// generate the real Intl strings for a locale once and cache them.

import { InvalidLocaleError } from '../core/errors.js';

export interface LocaleVocab {
  monthLong: string[]; // index 0 = month 1 — January for Gregorian, Tishrei for Hebrew (12 or 13 entries)
  monthShort: string[];
  weekdayLong: string[]; // index 0 = Monday, per Temporal's dayOfWeek numbering
  weekdayShort: string[];
  dayPeriod: string[]; // typically [AM-ish, PM-ish], deduped
}

// Custom vocabs registered by callers for locales Intl doesn't cover well
// (e.g. a 13-month Hebrew leap year, where Intl's 12-month vocabulary
// silently loses a whole month). Keyed by canonical cache key so the
// same locale string spelling variants fold together — same convention
// as the Intl-derived vocab cache above.
const customVocabs = new Map<string, LocaleVocab>();
const MAX_CUSTOM_VOCABS = 500;
const MAX_LOCALE_TAG_LENGTH = 256;
const MAX_VOCAB_ENTRY_LENGTH = 256;

function assertValidVocab(vocab: Partial<LocaleVocab>, locale: string): void {
  // Strict shape validation at registration time, not lazily on first
  // use — the README's promise is that a malformed registration throws
  // descriptively here, rather than failing later inside format()/parse()
  // with a confusing "no month part" or wrong-month error the caller
  // can't trace back to the bad registration.
  //
  // Months are the one field whose length legitimately varies: every
  // calendar Temporal supports has 12 months, except the ones with a
  // leap month (Hebrew in a leap year, Chinese, Coptic/Ethiopian
  // always) which have 13. A custom vocab is indexed by the value's
  // ordinal month number (index 0 = month 1), so a 13-month calendar
  // needs 13 entries — rejecting those (the old behavior) made the
  // feature useless for exactly the Hebrew-leap-year case it was built
  // for. 12 or 13 are accepted; anything else still throws. monthLong
  // and monthShort must agree, or format() and parse() would disagree
  // about which name belongs to which month.
  const MONTH_ENTRY_COUNTS = [12, 13];
  const fixedLength: Array<{ key: keyof LocaleVocab; length: number; label: string }> = [
    { key: 'weekdayLong', length: 7, label: 'long weekday names' },
    { key: 'weekdayShort', length: 7, label: 'short weekday names' },
    { key: 'dayPeriod', length: 2, label: 'day period markers (AM/PM-equivalent)' },
  ];

  const monthLengthError = (key: 'monthLong' | 'monthShort'): Error => new Error(
    `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}" must have exactly 12 entries ` +
    `(or 13 for a leap-month calendar like Hebrew in a leap year) — got ${(vocab[key] as unknown[] | undefined)?.length}.`
  );

  for (const key of ['monthLong', 'monthShort'] as const) {
    const value = vocab[key];
    if (value === undefined) {
      throw new Error(
        `temporal-fmt: registerLocaleVocab for locale "${locale}" is missing required field "${key}".`
      );
    }
    if (!Array.isArray(value)) {
      throw new Error(
        `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}" must be an array, got ${typeof value}.`
      );
    }
    if (!MONTH_ENTRY_COUNTS.includes(value.length)) {
      throw monthLengthError(key);
    }
  }
  if (vocab.monthLong!.length !== vocab.monthShort!.length) {
    throw new Error(
      `temporal-fmt: registerLocaleVocab for locale "${locale}": "monthLong" (${vocab.monthLong!.length} entries) ` +
      `and "monthShort" (${vocab.monthShort!.length} entries) must be the same length, or format() and parse() ` +
      `would disagree about which name belongs to which month.`
    );
  }

  for (const { key, length, label } of fixedLength) {
    const value = vocab[key];
    if (value === undefined) {
      throw new Error(
        `temporal-fmt: registerLocaleVocab for locale "${locale}" is missing required field "${key}" (${label}).`
      );
    }
    if (!Array.isArray(value)) {
      throw new Error(
        `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}" must be an array, got ${typeof value}.`
      );
    }
    if (value.length !== length) {
      throw new Error(
        `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}" must have exactly ${length} entries (got ${value.length}) — ${label}.`
      );
    }
  }

  for (const key of ['monthLong', 'monthShort', 'weekdayLong', 'weekdayShort', 'dayPeriod'] as const) {
    // Indexed loop rather than forEach: forEach SKIPS holes in a sparse
    // array, so `Array(12)` passed as monthLong sailed through the
    // "every entry is a non-empty string" check and registered a vocab
    // full of undefined entries — poisoning every later format()/parse()
    // call for that locale process-wide. Reading val[i] directly turns a
    // hole into the same descriptive error a real undefined entry gets.
    const entries = vocab[key]!;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (typeof entry !== 'string' || entry.length === 0) {
        throw new Error(
          `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}[${i}]" must be a non-empty string, got ${String(entry)}.`
        );
      }
      if (entry.length > MAX_VOCAB_ENTRY_LENGTH) {
        throw new RangeError(
          `temporal-fmt: registerLocaleVocab for locale "${locale}": "${key}[${i}]" is too long (maximum ${MAX_VOCAB_ENTRY_LENGTH} characters).`
        );
      }
    }
  }

  // Reuse the same collision check the Intl-derived path uses — a
  // duplicate month name is just as ambiguous when supplied by a caller
  // as when produced by Intl.
  assertNoCollision(vocab.monthLong!, 'MMMM month', locale);
  assertNoCollision(vocab.monthShort!, 'MMM month', locale);
  assertNoCollision(vocab.weekdayLong!, 'EEEE weekday', locale);
  assertNoCollision(vocab.weekdayShort!, 'EEE weekday', locale);

  // dayPeriod entries must differ from each other, or parse()'s
  // isPM check (raw === vocab.dayPeriod[1]) can never return true and
  // every 12-hour parse silently resolves to AM. The Intl-derived path
  // dedupes a same-AM/PM collision to length 1, but a caller passing
  // both entries identical is a real bug to surface — not something to
  // dedupe around.
  if (vocab.dayPeriod![0] === vocab.dayPeriod![1]) {
    throw new Error(
      `temporal-fmt: registerLocaleVocab for locale "${locale}": dayPeriod entries must differ ` +
      `(both are "${vocab.dayPeriod![0]}"); otherwise parse() can't tell AM from PM.`
    );
  }
}

// Anything that caches a result derived from *which* vocabulary is
// active for a locale (right now: parse.ts's compiled pattern cache,
// whose MMMM/MMM/EEEE/EEE/a fragments embed the vocab's alternations)
// subscribes here so it gets invalidated when a registration swaps the
// vocab — mirrors temporalProvider.ts's subscribeToTemporalChanges.
const onVocabChanged: Array<() => void> = [];

export function subscribeToVocabChanges(listener: () => void): void {
  onVocabChanged.push(listener);
}

/**
 * Supply a custom month/weekday/day-period vocabulary for a locale key,
 * overriding the Intl-derived vocab this library would otherwise build
 * for that key. Useful for locales Intl doesn't cover well — the
 * Parsing section of the README ("MMMM/MMM assume a 12-month calendar")
 * calls out the Hebrew leap-month gap as a specific case this addresses.
 *
 * Throws descriptively on malformed input (wrong array lengths, empty
 * strings, duplicate entries, missing fields) rather than failing later
 * during format/parse.
 *
 * Registered vocab takes precedence over the Intl-derived vocab for that
 * locale key, including for already-cached entries — registering
 * invalidates the prior cache entry for that locale so the next call
 * picks up the new vocab.
 *
 * @example
 * // Indexed by the value's ordinal month number (index 0 = month 1 =
 * // Tishrei in the Hebrew calendar), so order by ordinal, not by the
 * // traditional Nisan-first sequence:
 * registerLocaleVocab('en-u-ca-hebrew-leap', {
 *   monthLong: ['Tishrei','Marcheshvan','Kislev','Tevet','Shevat','Adar I','Adar II','Nisan','Iyar','Sivan','Tammuz','Av','Elul'],
 *   monthShort: ['Tish','Chesh','Kis','Tev','Shv','Ad1','Ad2','Nis','Iyy','Siv','Tam','Av','Elu'],
 *   weekdayLong: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],
 *   weekdayShort: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
 *   dayPeriod: ['AM','PM'],
 * });
 */
export function registerLocaleVocab(locale: string, vocab: Partial<LocaleVocab>): void {
  if (typeof locale !== 'string' || locale.length === 0) {
    throw new Error(`temporal-fmt: registerLocaleVocab requires a non-empty locale string, got ${String(locale)}.`);
  }
  if (locale.length > MAX_LOCALE_TAG_LENGTH) {
    throw new RangeError(`temporal-fmt: registerLocaleVocab locale is too long (maximum ${MAX_LOCALE_TAG_LENGTH} characters).`);
  }
  if (vocab === null || typeof vocab !== 'object' || Array.isArray(vocab)) {
    throw new Error(
      `temporal-fmt: registerLocaleVocab requires a vocab object with monthLong/monthShort/weekdayLong/weekdayShort/dayPeriod arrays, got ${String(vocab)}.`,
    );
  }
  assertValidVocab(vocab, locale);

  const cacheKey = canonicalCacheKey(locale);
  if (!customVocabs.has(cacheKey) && customVocabs.size >= MAX_CUSTOM_VOCABS) {
    throw new RangeError(`temporal-fmt: registerLocaleVocab reached the ${MAX_CUSTOM_VOCABS}-locale limit.`);
  }
  customVocabs.set(cacheKey, {
    monthLong: [...vocab.monthLong!],
    monthShort: [...vocab.monthShort!],
    weekdayLong: [...vocab.weekdayLong!],
    weekdayShort: [...vocab.weekdayShort!],
    dayPeriod: [...vocab.dayPeriod!],
  });
  // Invalidate the Intl-derived cache entry so any prior format/parse
  // result cached for this locale is rebuilt against the new vocab. Not
  // strictly necessary (getLocaleVocab checks customVocabs first), but
  // cheap and keeps the two caches from drifting out of sync.
  vocabCache.delete(cacheKey);
  // Also invalidate downstream caches that baked the previous vocab in
  // at build time (parse.ts's pattern cache is the one that matters:
  // without this, a cached pattern would keep matching the OLD month /
  // weekday names while format() renders the new ones, so the library's
  // own format() output would fail to parse back).
  for (const listener of onVocabChanged) listener();
}

// Every locale-keyed cache in this library (this one, formatterCache in
// tokens.ts, patternCache/calendarCache in parse.ts) used to key on the
// exact locale string a caller passed in. Intl treats spelling variants of
// the same locale as equivalent ('en-US' / 'en-us' / 'en_US' all resolve
// the same way), but a plain string-keyed Map doesn't — so callers mixing
// spellings for what's really one locale would silently fragment across
// separate cache entries instead of sharing one, making the bounded
// eviction limits (MAX_*_CACHE_SIZE) less effective than they look. This
// doesn't change any cache's *correctness* (each entry is still built from
// -- and valid for -- whatever locale string produced it), only how many
// distinct entries equivalent spellings end up costing. Falls back to the
// original string on a malformed/unrecognized tag rather than throwing —
// cache-key normalization shouldn't be where a bad locale first surfaces
// as an error; whatever actually calls `new Intl.DateTimeFormat(locale)`
// downstream is the right place for that.
// Intl constructors (DateTimeFormat/NumberFormat/RelativeTimeFormat)
// reject underscore-separated tags like 'en_US' outright, while
// canonicalCacheKey and every locale-parsing path in this library
// tolerates them by normalizing to BCP-47 hyphens. Centralize that
// normalization so every `new Intl.*(locale)` construction site
// accepts the same spellings the cache keys do. Genuinely malformed
// tags still throw downstream, unchanged.
export function normalizeLocaleTag(locale: string): string {
  return locale.replace(/_/g, '-');
}

// Memoized so hot paths (parse()'s resolveCalendar keys off this on
// every call, and every locale-keyed cache re-derives it) don't build a
// fresh Intl.Locale per invocation — construction is comparatively
// expensive. Bounded like every other cache in this library.
const canonicalKeyCache = new Map<string, string>();
const MAX_CANONICAL_KEY_CACHE = 500;

export function canonicalCacheKey(locale: string): string {
  const hit = canonicalKeyCache.get(locale);
  if (hit !== undefined) return hit;
  let key: string;
  try {
    // Intl.Locale requires BCP-47 hyphens and rejects underscore-separated
    // tags like 'en_US' outright (RangeError), rather than normalizing
    // them — so without this replace, that spelling would just fall
    // through to the catch below and never fold with 'en-US'.
    key = new Intl.Locale(locale.replace(/_/g, '-')).toString().toLowerCase();
  } catch {
    // Malformed tag: key on the raw string. Callers that must reject
    // malformed tags do it via assertValidLocaleTag() before/instead of
    // relying on this function — cache-key normalization isn't where a
    // bad locale should surface as an error (unchanged behavior).
    key = locale;
  }
  if (canonicalKeyCache.size >= MAX_CANONICAL_KEY_CACHE) {
    const oldestKey = canonicalKeyCache.keys().next().value;
    /* c8 ignore next @preserve -- unreachable else-arm: canonicalKeyCache
       holds >= MAX_CANONICAL_KEY_CACHE entries here, and keys().next().value
       on a non-empty Map never yields undefined (only an exhausted/empty
       iterator does). The guard exists for TS's string | undefined
       narrowing of the iterator result. */
    if (oldestKey !== undefined) canonicalKeyCache.delete(oldestKey);
  }
  canonicalKeyCache.set(locale, key);
  return key;
}

// Single validation choke point for locale tags at public boundaries.
// Intl constructors reject malformed tags with a bare engine RangeError
// ("Incorrect locale information provided") that carries none of the
// library's structured error context; this rethrows as the typed
// InvalidLocaleError with the offending tag in its fields. Accepts the
// same spellings as canonicalCacheKey (underscore tags normalized).
export function assertValidLocaleTag(locale: string): void {
  try {
    new Intl.Locale(normalizeLocaleTag(locale));
  } catch {
    throw new InvalidLocaleError({
      actual: locale,
      reason: 'not a valid BCP-47 locale tag',
    });
  }
}

const vocabCache = new Map<string, LocaleVocab>();
const MAX_VOCAB_CACHE_SIZE = 500;

// Some locales (ja-JP) split a field across two parts — month "8" plus a
// counter suffix "月" as a separate sibling "literal" — while format()'s
// post-1582 tokens go through toLocaleString(), which concatenates
// everything into "8月", and the pre-1582 path in tokens.ts
// (preCutoverGregorianName) formats one field at a time the same way this
// does. Reading only the type-tagged part used to drop that suffix, so
// this locale's vocab never matched what format() actually produced.
// Only merges *adjacent* literals, not the whole string, since the
// dayPeriod/weekday formatters below carry an extra hour part that a
// join-everything approach would wrongly absorb.
export function partValue(formatter: Intl.DateTimeFormat, date: Date, type: Intl.DateTimeFormatPartTypes): string {
  const parts = formatter.formatToParts(date);
  const index = parts.findIndex((p) => p.type === type);
  /* c8 ignore start @preserve -- defensive guard against a real but
     unreproducible failure mode: an Intl implementation that omits the
     requested part type entirely for some locale. Checked every locale
     with unusual dayPeriod/weekday/month rendering available in this
     runtime's ICU data (ja-JP, zh-CN, th-TH, he-IL, ar-SA, ko-KR, fa-IR)
     against the exact formatter options getLocaleVocab uses (notably
     hour12: true for the dayPeriod formatter, which is what makes every
     locale here actually emit a dayPeriod part — omitting it is what
     produced a false "gap" during investigation). None omit their part
     on this runtime. A different ICU version or a non-Node Intl
     implementation could plausibly behave differently, so this stays a
     real check rather than an assertion. */
  /* c8 ignore start @preserve */
  if (index === -1) {
    throw new InvalidLocaleError({
      message: `temporal-fmt: locale produced no "${type}" part while building match vocabulary.`,
    });
  }
  /* c8 ignore stop @preserve */
  let value = parts[index]!.value;
  const prev = parts[index - 1];
  const next = parts[index + 1];
  // skip whitespace literals (the separator before "AM") — only a
  // no-space suffix like ja-JP's "月" should get folded in
  if (prev?.type === 'literal' && !/\s/.test(prev.value)) value = prev.value + value;
  if (next?.type === 'literal' && !/\s/.test(next.value)) value = value + next.value;
  return value;
}

// Two entries rendering identically means parse()'s reverse lookup
// (indexOf) can never tell them apart. Weekday collisions already surface
// via parse()'s dayOfWeek cross-check, but with a confusing same-string
// error; months have no equivalent cross-check, so a collision there would
// otherwise resolve silently to the wrong month. Catching both here, once
// at build time, gives one clear error instead.
function assertNoCollision(names: string[], label: string, locale: string): void {
  const seen = new Map<string, number>();
  for (let i = 0; i < names.length; i++) {
    const prior = seen.get(names[i]!);
    if (prior !== undefined) {
      // Not migrated to a typed error: this function is shared between
      // getLocaleVocab's Intl-derived path (data-path error, would be a
      // good InvalidLocaleError candidate) and assertValidVocab's
      // registration-time check (out of scope for this pass — see the
      // localeVocab.ts registration-error follow-up). Splitting this into
      // two near-duplicate functions just to route error types
      // differently isn't worth it for one throw; revisit together with
      // the registration-error work instead.
      throw new Error(
        `temporal-fmt: locale "${locale}" renders ${label} index ${prior} and ${i} identically ` +
        `("${names[i]}"). parse() can't reliably tell these apart for this locale/token, so this ` +
        `combination isn't supported.`
      );
    }
    seen.set(names[i]!, i);
  }
}

// Exposed for tokens.ts: when a custom vocab is registered for this
// locale, format()'s locale-aware tokens (MMMM/MMM/EEEE/EEE/a) read
// straight from the registered array instead of going through
// Intl.DateTimeFormat. Without this override, format() would silently
// keep producing Intl's strings while parse() matched against the
// registered vocab — the two would round-trip-fail.
export function getCustomVocab(locale: string): LocaleVocab | undefined {
  const cacheKey = canonicalCacheKey(locale);
  return customVocabs.get(cacheKey);
}

export function getLocaleVocab(locale: string): LocaleVocab {
  // Validate before building vocab: a malformed tag used to surface as a
  // raw RangeError from the first new Intl.DateTimeFormat below.
  assertValidLocaleTag(locale);
  const cacheKey = canonicalCacheKey(locale);
  // Registered vocabs take precedence over the Intl-derived one — this
  // is the override mechanism registerLocaleVocab() promises. Checking
  // here, before the Intl cache lookup, means a registration that
  // happens *after* the first Intl-derived vocab was built still takes
  // effect on the next call.
  const custom = customVocabs.get(cacheKey);
  if (custom) {
    return custom;
  }
  const cached = vocabCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const intlLocale = normalizeLocaleTag(locale);
  const monthLongFmt = new Intl.DateTimeFormat(intlLocale, { month: 'long', timeZone: 'UTC' });
  const monthShortFmt = new Intl.DateTimeFormat(intlLocale, { month: 'short', timeZone: 'UTC' });
  const monthLong: string[] = [];
  const monthShort: string[] = [];
  for (let m = 0; m < 12; m++) {
    const date = new Date(Date.UTC(2020, m, 1));
    monthLong.push(partValue(monthLongFmt, date, 'month'));
    monthShort.push(partValue(monthShortFmt, date, 'month'));
  }
  assertNoCollision(monthLong, 'MMMM month', locale);
  assertNoCollision(monthShort, 'MMM month', locale);

  const weekdayLongFmt = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', timeZone: 'UTC' });
  const weekdayShortFmt = new Intl.DateTimeFormat(intlLocale, { weekday: 'short', timeZone: 'UTC' });
  const weekdayLong: string[] = [];
  const weekdayShort: string[] = [];
  // 2024-01-01 is a Monday (UTC) — walk 7 days from there for weekday names
  for (let d = 0; d < 7; d++) {
    const date = new Date(Date.UTC(2024, 0, 1 + d));
    weekdayLong.push(partValue(weekdayLongFmt, date, 'weekday'));
    weekdayShort.push(partValue(weekdayShortFmt, date, 'weekday'));
  }
  // redundant with parse()'s dayOfWeek cross-check, but gives a clearer error
  assertNoCollision(weekdayLong, 'EEEE weekday', locale);
  assertNoCollision(weekdayShort, 'EEE weekday', locale);

  const dayPeriodFmt = new Intl.DateTimeFormat(intlLocale, { hour: 'numeric', hour12: true, timeZone: 'UTC' });
  const am = partValue(dayPeriodFmt, new Date(Date.UTC(2020, 0, 1, 1)), 'dayPeriod');
  const pm = partValue(dayPeriodFmt, new Date(Date.UTC(2020, 0, 1, 13)), 'dayPeriod');
  const dayPeriod = [...new Set([am, pm])];

  const vocab: LocaleVocab = { monthLong, monthShort, weekdayLong, weekdayShort, dayPeriod };
  if (vocabCache.size >= MAX_VOCAB_CACHE_SIZE) {
    const oldestKey = vocabCache.keys().next().value;
    if (oldestKey !== undefined) vocabCache.delete(oldestKey);
  }
  vocabCache.set(cacheKey, vocab);
  return vocab;
}