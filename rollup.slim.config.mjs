import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { transform } from 'esbuild';
import terser from '@rollup/plugin-terser';

// keep in sync with the entry list in tsup.config.ts and the package.json exports
const input = {
  index: 'src/index.ts',
  format: 'src/format.ts',
  parse: 'src/parse.ts',
  legacy: 'src/legacy.ts',
  duration: 'src/duration.ts',
  relativeTime: 'src/relativeTime.ts',
  interval: 'src/interval.ts',
  calendarUtils: 'src/calendarUtils.ts',
  timezone: 'src/timezone.ts',
  recurrence: 'src/recurrence.ts',
  localeRegistry: 'src/localeRegistry.ts',
};

const tsconfigRaw = readFileSync('tsconfig.json', 'utf8');
const RESOLVE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs'];

const esbuildPlugin = ({ target = 'esnext' } = {}) => ({
  name: 'esbuild-ts',
  resolveId(source, importer) {
    if (!importer || (!source.startsWith('./') && !source.startsWith('../'))) {
      return null;
    }

    const base = resolve(dirname(importer), source.split('?')[0]);

    if (existsSync(base)) return base;

    const swapped = base.replace(/\.(c|m)?js$/, '.$1ts');
    if (swapped !== base && existsSync(swapped)) return swapped;

    for (const ext of RESOLVE_EXTENSIONS) {
      if (existsSync(`${base}${ext}`)) return `${base}${ext}`;
    }
    for (const ext of RESOLVE_EXTENSIONS) {
      const indexCandidate = resolve(base, `index${ext}`);
      if (existsSync(indexCandidate)) return indexCandidate;
    }

    return null;
  },
  async transform(code, id) {
    const cleanId = id.split('?')[0];
    if (!/\.(?:m?[jt]sx?|cts)$/.test(cleanId)) return null;

    const loader =
      cleanId.endsWith('.cts') || cleanId.endsWith('.mts') || cleanId.endsWith('.ts')
        ? 'ts'
        : cleanId.endsWith('.tsx')
          ? 'tsx'
          : cleanId.endsWith('.jsx')
            ? 'jsx'
            : 'js';

    const res = await transform(code, {
      loader,
      target,
      tsconfigRaw,
      sourcemap: false,
    });

    return { code: res.code, map: res.map || null };
  },
});

// No unsafe/pure_getters here: the full unsafe set saved 5KB but broke
// formatRFC3339 and formatISO. Top-level mangling alone gets ~23KB.
const terserOptions = (esm) => ({
  ecma: 2022,
  module: esm,
  toplevel: true,
  compress: { passes: 3 },
  mangle: { toplevel: true },
  format: { comments: false },
});

const build = (format, ext, esm) => ({
  input,
  // relies on "sideEffects": false in package.json
  treeshake: { moduleSideEffects: false },
  plugins: [esbuildPlugin({ target: 'esnext' }), terser(terserOptions(esm))],
  output: {
    dir: 'dist',
    format,
    entryFileNames: `[name].${ext}`,
    chunkFileNames: `chunk-[hash].${ext}`,
    exports: 'named',
    // maps were 3.2MB of the 4.8MB dist
    sourcemap: false,
    ...(esm ? {} : { interop: 'auto' }),
  },
});

export default [build('es', 'js', true), build('cjs', 'cjs', false)];