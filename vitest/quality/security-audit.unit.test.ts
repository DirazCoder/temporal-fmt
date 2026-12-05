import { describe, expect, it } from 'vitest';
import { Temporal } from 'temporal-polyfill/full';
import { setTemporal } from '../../src/core/temporalProvider.js';
import { parseISODuration, formatISODuration } from '../../src/ops/duration.js';
import { parseRRule } from '../../src/calendar/recurrence.js';
import { parseSQL, formatRFC2822, formatHTTPDate } from '../../src/ops/serialization.js';
import { tokenizeFormat } from '../../src/tools/analyze.js';
import { translateDateFnsFormatString, translateDayjsFormatString } from '../../src/tools/codemod.js';
import { registerLocaleVocab } from '../../src/locale/localeVocab.js';
import { registerLocale, getLocale } from '../../src/locale/localeRegistry.js';
import { registerRelativeGrammar } from '../../src/parse/relativeGrammar.js';
import { createHolidayCalendar } from '../../src/calendar/holidays.js';
import { parse, safeParse, tryParse, parseToParts, compileParser } from '../../src/parse/parse.js';
import { formatDistance, formatDistanceToNow } from '../../src/format/formatDistance.js';
import { formatDuration } from '../../src/format/formatDuration.js';
import { formatRelative, formatRelativeToNow } from '../../src/format/relativeTime.js';
import { parseRelative } from '../../src/parse/parseRelative.js';
import { createFormatter } from '../../src/core/extensibility.js';
import { round, roundDuration } from '../../src/ops/rounding.js';
import { createBusinessCalendar } from '../../src/calendar/businessCalendar.js';

setTemporal(Temporal);

const d = (iso: string) => Temporal.PlainDate.from(iso);
const long = (n: number, ch = 'x') => ch.repeat(n);

describe('security audit regression', () => {
  it('parseISODuration caps input length and rejects non-strings', () => {
    expect(() => parseISODuration(long(100_001))).toThrow(/maximum length of 100000 characters/);
    expect(() => parseISODuration(123 as never)).toThrow(/expects a string/);
    expect(parseISODuration('P1Y2M')).toEqual({ years: 1, months: 2, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it('parseISODuration rejects digit runs that overflow to Infinity', () => {
    expect(() => parseISODuration('P' + '9'.repeat(400) + 'Y')).toThrow(/not a finite number/);
  });

  it('formatISODuration rejects a finite field that overflows when scaled to nanoseconds', () => {
    expect(() => formatISODuration({ seconds: 1e308 })).toThrow(/too large to serialize/);
    expect(formatISODuration({ seconds: 1 })).toBe('PT1S');
  });

  it('parseRRule caps input length and rejects non-strings', () => {
    expect(() => parseRRule('FREQ=DAILY;' + 'X=1;'.repeat(25_000))).toThrow(/maximum length of 100000 characters/);
    expect(() => parseRRule(123 as never)).toThrow(/must be a string/);
    expect(parseRRule('FREQ=DAILY;INTERVAL=2').interval).toBe(2);
  });

  it('parseSQL caps input length before trimming/scanning and rejects non-strings', () => {
    expect(() => parseSQL(long(100_001))).toThrow(/maximum length of 100000 characters/);
    expect(() => parseSQL(123 as never)).toThrow(/expects a string/);
    expect(parseSQL('2026-01-02').toString()).toBe('2026-01-02');
  });

  it('formatRFC2822/formatHTTPDate reject non-finite epoch values', () => {
    expect(() => formatRFC2822({ epochMilliseconds: NaN })).toThrow(/finite epochMilliseconds/);
    expect(() => formatRFC2822({ epochMilliseconds: Infinity })).toThrow(/finite epochMilliseconds/);
    expect(() => formatHTTPDate({ epochMilliseconds: NaN })).toThrow(/finite epochMilliseconds/);
    const instant = Temporal.Instant.from('2026-01-02T03:04:05Z');
    expect(formatRFC2822(instant)).toMatch(/\+0000$/);
    expect(formatHTTPDate(instant)).toMatch(/GMT$/);
  });

  it('tokenizeFormat caps the format string like the runtime tokenizer', () => {
    expect(() => tokenizeFormat(long(1001))).toThrow(/maximum length of 1000 characters/);
    expect(tokenizeFormat('yyyy-MM-dd')).toHaveLength(5);
  });

  it('translateDayjs/translateDateFns cap the source format string', () => {
    expect(() => translateDayjsFormatString(long(1001))).toThrow(/maximum length of 1000 characters/);
    expect(() => translateDateFnsFormatString(long(1001))).toThrow(/maximum length of 1000 characters/);
    expect(translateDayjsFormatString('YYYY')).toBe('yyyy');
    expect(translateDateFnsFormatString('yyyy')).toBe('yyyy');
  });
});

function validVocab(overrides: Record<string, unknown> = {}) {
  return {
    monthLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    weekdayLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    weekdayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    dayPeriod: ['AM', 'PM'],
    ...overrides,
  };
}

describe('security audit: locale registry', () => {
  it('registerLocaleVocab rejects sparse month arrays instead of skipping their holes', () => {
    const sparse = Array(12);
    expect(() => registerLocaleVocab('x-sparse', validVocab({ monthLong: sparse }) as never)).toThrow(
      /"monthLong\[0\]" must be a non-empty string/,
    );
  });

  it('registerLocaleVocab/registerLocale reject null vocab objects', () => {
    expect(() => registerLocaleVocab('x-null-vocab', null as never)).toThrow(/requires a vocab object/);
    expect(() => registerLocale('x-null-locale', null as never)).toThrow(/requires a vocab object/);
  });

  it('registerLocale does not copy __proto__/constructor keys onto the cloned vocab', () => {
    const vocab = JSON.parse(JSON.stringify(validVocab({
      durationUnits: {
        years: ['year', 'years'],
        months: ['month', 'months'],
        weeks: ['week', 'weeks'],
        days: ['day', 'days'],
        hours: ['hour', 'hours'],
        minutes: ['minute', 'minutes'],
        seconds: ['second', 'seconds'],
        milliseconds: ['millisecond', 'milliseconds'],
      },
    })).replace('"durationUnits"', '"__proto__":{"polluted":true},"durationUnits"'));
    registerLocale('x-proto', vocab);
    const out = getLocale('x-proto')!;
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect((out as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(out, '__proto__')).toBe(false);
  });
});

describe('security audit: null option objects', () => {
  it('registerRelativeGrammar rejects a null grammar', () => {
    expect(() => registerRelativeGrammar(null as never)).toThrow(/requires a grammar object/);
  });

  it('createHolidayCalendar rejects a non-array spec list', () => {
    expect(() => createHolidayCalendar(null as never)).toThrow(/expects an array of holiday specs/);
  });

  it('parse family tolerates an explicit null options object', () => {
    expect(parse('yyyy-MM-dd', '2026-01-02', null as never).toString()).toBe('2026-01-02');
    expect(safeParse('yyyy-MM-dd', '2026-01-02', null as never).ok).toBe(true);
    expect(tryParse('yyyy-MM-dd', '2026-01-02', null as never)!.toString()).toBe('2026-01-02');
    expect(parseToParts('yyyy-MM-dd', '2026-01-02', null as never)).toHaveLength(3);
    expect(compileParser('yyyy-MM-dd', null as never).parse('2026-01-02').toString()).toBe('2026-01-02');
  });

  it('formatDistance/formatDuration/formatRelative/parseRelative tolerate null options', () => {
    const a = d('2026-01-01');
    const b = d('2026-01-04');
    expect(typeof formatDistance(a, b, null as never)).toBe('string');
    expect(typeof formatDistanceToNow(a, null as never)).toBe('string');
    expect(formatDuration({ hours: 2 }, 'h', null as never)).toBe('2');
    expect(typeof formatRelative(a, b, null as never)).toBe('string');
    expect(typeof formatRelativeToNow(a, null as never)).toBe('string');
    expect(parseRelative('today', a, null as never).toString()).toBe('2026-01-01');
    expect(typeof createFormatter(null as never).format(a, 'yyyy')).toBe('string');
    expect(typeof createBusinessCalendar(null as never).weekend).toBe('object');
  });

  it('formatDuration rejects a null duration with a descriptive error', () => {
    expect(() => formatDuration(null as never, 'h')).toThrow(/expects a Temporal.Duration or a plain field bag/);
  });

  it('round/roundDuration reject null options with a descriptive unit error', () => {
    expect(() => round(d('2026-01-01'), null as never)).toThrow(/unit must be one of/);
    expect(() => roundDuration({ hours: 1 }, null as never)).toThrow(/unit must be one of/);
  });
});
