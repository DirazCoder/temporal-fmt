import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parse,
  parseISODuration,
  parseRRule,
  parseSQL,
  registerLocaleVocab,
  tokenizeFormat,
  translateDateFnsFormatString,
  translateDayjsFormatString,
  setTemporal,
} from '../dist/index.js';
import { Temporal as PolyfillTemporal } from 'temporal-polyfill/full';

setTemporal(globalThis.Temporal ?? PolyfillTemporal);

// Regression tests for the 0.8.x security audit backport. Only
// security-relevant hardening lives on this maintenance line; the bug
// fixes from the same audit stay on main.

const long = (n, ch = 'x') => ch.repeat(n);

test('security: parseISODuration caps input length and rejects non-strings', () => {
  assert.throws(() => parseISODuration(long(100_001)), /maximum length of 100000 characters/);
  assert.throws(() => parseISODuration(123), /expects a string/);
  assert.deepEqual(parseISODuration('P1Y2M'), { years: 1, months: 2, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('security: parseISODuration rejects digit runs that overflow to Infinity', () => {
  assert.throws(() => parseISODuration('P' + '9'.repeat(400) + 'Y'), /not a finite number/);
});

test('security: parseRRule caps input length and rejects non-strings', () => {
  assert.throws(() => parseRRule('FREQ=DAILY;' + 'X=1;'.repeat(25_000)), /maximum length of 100000 characters/);
  assert.throws(() => parseRRule(123), /must be a string/);
  assert.equal(parseRRule('FREQ=DAILY;INTERVAL=2').interval, 2);
});

test('security: parseSQL caps input length before trimming/scanning and rejects non-strings', () => {
  assert.throws(() => parseSQL(long(100_001)), /maximum length of 100000 characters/);
  assert.throws(() => parseSQL(123), /expects a string/);
  assert.equal(parseSQL('2026-01-02').toString(), '2026-01-02');
});

test('security: tokenizeFormat caps the format string like the runtime tokenizer', () => {
  assert.throws(() => tokenizeFormat(long(1001)), /maximum length of 1000 characters/);
  assert.equal(tokenizeFormat('yyyy-MM-dd').length, 5);
});

test('security: translateDayjs/translateDateFns cap the source format string', () => {
  assert.throws(() => translateDayjsFormatString(long(1001)), /maximum length of 1000 characters/);
  assert.throws(() => translateDateFnsFormatString(long(1001)), /maximum length of 1000 characters/);
  assert.equal(translateDayjsFormatString('YYYY'), 'yyyy');
  assert.equal(translateDateFnsFormatString('yyyy'), 'yyyy');
});

test('security: registerLocaleVocab rejects sparse month arrays instead of skipping their holes', () => {
  const vocab = {
    monthLong: Array(12),
    monthShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    weekdayLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    weekdayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    dayPeriod: ['AM', 'PM'],
  };
  assert.throws(
    () => registerLocaleVocab('x-sparse', vocab),
    /"monthLong\[0\]" must be a non-empty string/,
  );
});

test('security: parse() rejects -13:00/-14:00 offsets with the specific diagnostic', () => {
  assert.throws(() => parse('xxx', '-13:00'), /exceeds the maximum supported negative UTC offset/);
  assert.throws(() => parse('xxx', '-14:00'), /exceeds the maximum supported negative UTC offset/);
});
