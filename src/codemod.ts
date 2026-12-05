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

// Day.js / date-fns format-string translation — backs the CLI's
// `translate` subcommand. The mapping tables already live in
// ideData.ts for the IDE tooling, so this module builds the actual
// string translator on top of them rather than depending on anything
// external.
//
// Scope: format *strings* only (`"YYYY-MM-DD"` -> `"yyyy-MM-dd"`), not
// an AST codemod that rewrites call sites. Rewriting
// `dayjs(x).format(fmt)` call expressions across a codebase is a
// separate, bigger job — see `temporal-fmt-codemod` for that.

import { DAYJS_TO_TEMPORAL_FMT, DATE_FNS_TO_TEMPORAL_FMT, type TokenConversionHint } from './ideData.js';
import { MAX_FORMAT_LENGTH } from './constants.js';

interface SourcePiece {
  kind: 'token' | 'literal';
  value: string;
}

// Day.js and date-fns both escape literal text by wrapping it in
// square brackets (`[MM]` stays literal "MM"), unlike temporal-fmt's
// single-quote escaping. Splitting on that first keeps the token scan
// below from matching inside an escaped span.
function splitOnBrackets(source: string): SourcePiece[] {
  const pieces: SourcePiece[] = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] === '[') {
      const end = source.indexOf(']', i + 1);
      if (end === -1) {
        pieces.push({ kind: 'token', value: source.slice(i) });
        break;
      }
      pieces.push({ kind: 'literal', value: source.slice(i + 1, end) });
      i = end + 1;
    } else {
      let j = i;
      while (j < source.length && source[j] !== '[') j += 1;
      pieces.push({ kind: 'token', value: source.slice(i, j) });
      i = j;
    }
  }
  return pieces;
}

// Splits a "token" span (the non-bracketed parts of the source string)
// into runs of identical letters and everything else, greedy-longest
// against the known token table first — same overall approach as
// tokenize.ts, but here we're scanning the *source* library's
// vocabulary rather than temporal-fmt's own.
function splitIntoRuns(span: string, sortedFrom: string[]): SourcePiece[] {
  const pieces: SourcePiece[] = [];
  let i = 0;
  while (i < span.length) {
    const match = sortedFrom.find((tok) => span.startsWith(tok, i));
    if (match) {
      pieces.push({ kind: 'token', value: match });
      i += match.length;
      continue;
    }
    const last = pieces[pieces.length - 1];
    if (last && last.kind === 'literal') {
      last.value += span[i];
    } else {
      pieces.push({ kind: 'literal', value: span[i] });
    }
    i += 1;
  }
  return pieces;
}

function translate(source: string, table: TokenConversionHint[], sourceLibLabel: string): string {
  // Cap the source string before the splitter walks it. Both translate*()
  // functions are public exports; without this they were the only
  // format-string entry points that accepted an arbitrarily large input.
  if (source.length > MAX_FORMAT_LENGTH) {
    throw new RangeError(
      `temporal-fmt: format string exceeds maximum length of ${MAX_FORMAT_LENGTH} characters ` +
      `(got ${source.length}).`,
    );
  }
  const byFrom = new Map(table.map((hint) => [hint.from, hint.to]));
  const sortedFrom = [...byFrom.keys()].sort((a, b) => b.length - a.length);

  const bracketPieces = splitOnBrackets(source);
  let out = '';
  for (const piece of bracketPieces) {
    if (piece.kind === 'literal') {
      // Re-escape for temporal-fmt's quote syntax; a literal quote
      // character inside the escaped span needs doubling.
      out += `'${piece.value.replace(/'/g, "''")}'`;
      continue;
    }
    for (const run of splitIntoRuns(piece.value, sortedFrom)) {
      if (run.kind === 'token') {
        const mapped = byFrom.get(run.value);
        if (mapped === undefined || mapped === null) {
          throw new Error(
            `temporal-fmt: "${run.value}" has no ${sourceLibLabel} -> temporal-fmt mapping ` +
            `(in format string "${source}"). Write the equivalent temporal-fmt token in by hand, ` +
            `or wrap it in brackets if it was meant as literal text.`
          );
        }
        out += mapped;
      } else if (/[a-zA-Z]/.test(run.value)) {
        // Unrecognized letters can't pass through unescaped — temporal-fmt
        // would read them as its own tokens. Quote the whole run.
        out += `'${run.value.replace(/'/g, "''")}'`;
      } else {
        out += run.value;
      }
    }
  }
  return out;
}

/**
 * Translates a Day.js format string to the equivalent temporal-fmt
 * token string.
 *
 * ```js
 * translateDayjsFormatString('YYYY-MM-DD HH:mm:ss'); // "yyyy-MM-dd HH:mm:ss"
 * translateDayjsFormatString('[Q]Q YYYY');            // "'Q'Q yyyy" (bracketed text stays literal)
 * ```
 *
 * Throws if the format string uses a Day.js token with no temporal-fmt
 * equivalent (`Do`, `Mo`, `Qo`, `k`, `kk`, `X`, `x`, the localized
 * `L`-family tokens) — these need to be rewritten by hand, since
 * there's no single temporal-fmt token that means the same thing.
 *
 * Note: `Do`/`Mo`/`Qo`/`k`/`kk`/`X`/`x` only have meaning in Day.js
 * once the `AdvancedFormat` (and, for `X`/`x`, base) plugins are
 * loaded — without them Day.js silently glues the parts together or
 * passes the letters through unrendered instead of erroring. This
 * function assumes the plugin is loaded, since that's the common case
 * for anyone who put these tokens in a format string on purpose.
 */
export function translateDayjsFormatString(formatStr: string): string {
  return translate(formatStr, DAYJS_TO_TEMPORAL_FMT, 'Day.js');
}

/**
 * Translates a date-fns format string to the equivalent temporal-fmt
 * token string. date-fns already uses Unicode-style tokens close to
 * temporal-fmt's own, so most strings pass through with only a case
 * change on the weekday tokens; the notable divergences are date-fns's
 * `D`/`DD` (day-of-year, matches temporal-fmt already) versus its `d`/
 * `dd` (day-of-month, also matches already) and the locale-dependent
 * `P`/`p` composite tokens, which have no single temporal-fmt token
 * and throw.
 */
export function translateDateFnsFormatString(formatStr: string): string {
  return translate(formatStr, DATE_FNS_TO_TEMPORAL_FMT, 'date-fns');
}
