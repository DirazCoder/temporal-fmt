import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBusinessCalendar,
  createFormatter,
  createHolidayCalendar,
  formatDistance,
  formatDistanceToNow,
  formatDuration,
  formatHTTPDate,
  formatISODuration,
  formatRFC2822,
  formatRelative,
  formatRelativeToNow,
  compileParser,
  getLocale,
  parse,
  parseISODuration,
  parseRelative,
  parseRRule,
  parseSQL,
  parseToParts,
  registerLocale,
  registerLocaleVocab,
  registerRelativeGrammar,
  round,
  roundDuration,
  safeParse,
  setTemporal,
  tokenizeFormat,
  translateDateFnsFormatString,
  translateDayjsFormatString,
  tryParse,
} from '../../dist/index.js';
import { Temporal as PolyfillTemporal } from 'temporal-polyfill/full';

setTemporal(PolyfillTemporal);

const d = (iso) => PolyfillTemporal.PlainDate.from(iso);
const long = (n, ch = 'x') => ch.repeat(n);

// ---------------------------------------------------------------------------
// Input-length and type gates on the parsers that previously had none.
// ---------------------------------------------------------------------------

test('security: parseISODuration caps input length and rejects non-strings', () => {
  assert.throws(() => parseISODuration(long(100_001)), /maximum length of 100000 characters/);
  assert.throws(() => parseISODuration(123), /expects a string/);
  assert.deepEqual(parseISODuration('P1Y2M'), { years: 1, months: 2, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('security: parseISODuration rejects digit runs that overflow to Infinity', () => {
  assert.throws(() => parseISODuration('P' + '9'.repeat(400) + 'Y'), /not a finite number/);
});

test('security: formatISODuration rejects a finite field that overflows when scaled to nanoseconds', () => {
  assert.throws(() => formatISODuration({ seconds: 1e308 }), /too large to serialize/);
  assert.equal(formatISODuration({ seconds: 1 }), 'PT1S');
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

test('security: formatRFC2822/formatHTTPDate reject non-finite epoch values', () => {
  assert.throws(() => formatRFC2822({ epochMilliseconds: NaN }), /finite epochMilliseconds/);
  assert.throws(() => formatRFC2822({ epochMilliseconds: Infinity }), /finite epochMilliseconds/);
  assert.throws(() => formatHTTPDate({ epochMilliseconds: NaN }), /finite epochMilliseconds/);
  const instant = PolyfillTemporal.Instant.from('2026-01-02T03:04:05Z');
  assert.match(formatRFC2822(instant), /\+0000$/);
  assert.match(formatHTTPDate(instant), /GMT$/);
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

// ---------------------------------------------------------------------------
// Locale registry: sparse arrays and prototype-pollution keys.
// ---------------------------------------------------------------------------

function validVocab(overrides = {}) {
  return {
    monthLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    weekdayLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    weekdayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    dayPeriod: ['AM', 'PM'],
    ...overrides,
  };
}

test('security: registerLocaleVocab rejects sparse month arrays instead of skipping their holes', () => {
  const sparse = Array(12);
  assert.throws(
    () => registerLocaleVocab('x-sparse', validVocab({ monthLong: sparse })),
    /"monthLong\[0\]" must be a non-empty string/,
  );
});

test('security: registerLocaleVocab/registerLocale reject null vocab objects', () => {
  assert.throws(() => registerLocaleVocab('x-null-vocab', null), /requires a vocab object/);
  assert.throws(() => registerLocale('x-null-locale', null), /requires a vocab object/);
});

test('security: registerLocale does not copy __proto__/constructor keys onto the cloned vocab', () => {
  // JSON.parse is the realistic way a caller ends up with an own
  // enumerable "__proto__" property (an object literal would set the
  // prototype instead).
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
  const out = getLocale('x-proto');
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(out.polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(out, '__proto__'), false);
});

// ---------------------------------------------------------------------------
// Other public entry points: null option objects and null data arguments.
// ---------------------------------------------------------------------------

test('security: registerRelativeGrammar rejects a null grammar', () => {
  assert.throws(() => registerRelativeGrammar(null), /requires a grammar object/);
});

test('security: createHolidayCalendar rejects a non-array spec list', () => {
  assert.throws(() => createHolidayCalendar(null), /expects an array of holiday specs/);
});

test('bugs: parse family tolerates an explicit null options object', () => {
  assert.equal(parse('yyyy-MM-dd', '2026-01-02', null).toString(), '2026-01-02');
  assert.equal(safeParse('yyyy-MM-dd', '2026-01-02', null).ok, true);
  assert.equal(tryParse('yyyy-MM-dd', '2026-01-02', null).toString(), '2026-01-02');
  assert.equal(parseToParts('yyyy-MM-dd', '2026-01-02', null).length, 3);
  assert.equal(compileParser('yyyy-MM-dd', null).parse('2026-01-02').toString(), '2026-01-02');
});

test('bugs: formatDistance/formatDuration/formatRelative/parseRelative tolerate null options', () => {
  const a = d('2026-01-01');
  const b = d('2026-01-04');
  assert.equal(typeof formatDistance(a, b, null), 'string');
  assert.equal(typeof formatDistanceToNow(a, null), 'string');
  assert.equal(formatDuration({ hours: 2 }, 'h', null), '2');
  assert.equal(typeof formatRelative(a, b, null), 'string');
  assert.equal(typeof formatRelativeToNow(a, null), 'string');
  assert.equal(parseRelative('today', a, null).toString(), '2026-01-01');
  assert.equal(typeof createFormatter(null).format(a, 'yyyy'), 'string');
  assert.equal(typeof createBusinessCalendar(null).weekend, 'object');
});

test('bugs: formatDuration rejects a null duration with a descriptive error', () => {
  assert.throws(() => formatDuration(null, 'h'), /expects a Temporal.Duration or a plain field bag/);
});

test('bugs: round/roundDuration reject null options with a descriptive unit error', () => {
  assert.throws(() => round(d('2026-01-01'), null), /unit must be one of/);
  assert.throws(() => roundDuration({ hours: 1 }, null), /unit must be one of/);
});
