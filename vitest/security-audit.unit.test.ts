import { describe, expect, it } from 'vitest';
import { Temporal } from 'temporal-polyfill/full';
import { setTemporal } from '../src/temporalProvider.js';
import { parseISODuration } from '../src/duration.js';
import { parseRRule } from '../src/recurrence.js';
import { parseSQL } from '../src/serialization.js';
import { tokenizeFormat } from '../src/analyze.js';
import { translateDateFnsFormatString, translateDayjsFormatString } from '../src/codemod.js';
import { registerLocaleVocab } from '../src/localeVocab.js';
import { parse } from '../src/parse.js';

setTemporal(Temporal);

const long = (n: number, ch = 'x') => ch.repeat(n);

describe('0.8.x security audit backport', () => {
  it('parseISODuration caps input length and rejects non-strings', () => {
    expect(() => parseISODuration(long(100_001))).toThrow(/maximum length of 100000 characters/);
    expect(() => parseISODuration(123 as never)).toThrow(/expects a string/);
    expect(parseISODuration('P1Y2M')).toEqual({ years: 1, months: 2, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it('parseISODuration rejects digit runs that overflow to Infinity', () => {
    expect(() => parseISODuration('P' + '9'.repeat(400) + 'Y')).toThrow(/not a finite number/);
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

  it('registerLocaleVocab rejects sparse month arrays instead of skipping their holes', () => {
    const vocab = {
      monthLong: Array(12),
      monthShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      weekdayLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      weekdayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      dayPeriod: ['AM', 'PM'],
    };
    expect(() => registerLocaleVocab('x-sparse', vocab as never)).toThrow(
      /"monthLong\[0\]" must be a non-empty string/,
    );
  });

  it('parse() rejects -13:00/-14:00 offsets with the specific diagnostic', () => {
    expect(() => parse('xxx', '-13:00')).toThrow(/exceeds the maximum supported negative UTC offset/);
    expect(() => parse('xxx', '-14:00')).toThrow(/exceeds the maximum supported negative UTC offset/);
  });
});
