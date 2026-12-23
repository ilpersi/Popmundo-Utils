// Paths and language tables shared by every script in the pipeline.
import { fileURLToPath } from 'url';
import path from 'path';

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = path.resolve(HERE, '../..');           // the unpacked extension is the repository root
export const AUTH_STATE = path.join(HERE, '.auth-state.json');
export const OUT = path.join(HERE, 'out');                 // raw captures and boxes (git-ignored)
export const ASSETS = path.resolve(HERE, '../src/assets/guides'); // finished infographics used by the docs

// Docs languages. `locale` is the extension's _locales folder, `browser` the Chromium UI language,
// `docs` the Starlight locale folder used for the output path.
export const LANGS = {
  en: { locale: 'en', browser: 'en', docs: 'en' },
  pt_BR: { locale: 'pt_BR', browser: 'pt-BR', docs: 'pt-br' },
  tr: { locale: 'tr', browser: 'tr', docs: 'tr' },
};

// Options that take a value (--name value). Every other --name is an on/off flag.
const VALUE_OPTS = new Set(['lang', 'char', 'host', 'rows', 'shot', 'skill', 'part', 'entries', 'minutes', 'ticks', 'book']);

// Command-line helpers: flag('live'), opt('lang', 'all'), positional = the feature names
export function parseArgs(argv = process.argv.slice(2)) {
  const values = {}, flags = new Set(), positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const name = a.slice(2);
    if (VALUE_OPTS.has(name)) values[name] = argv[++i];
    else flags.add(name);
  }
  // Only the feature name is positional: anything else is a value given to an unknown option.
  if (positional.length > 1) throw new Error(`Unexpected argument "${positional[1]}". Options that take a value: ${[...VALUE_OPTS].map(o => '--' + o).join(', ')}`);
  return { flag: n => flags.has(n), opt: (n, d) => values[n] ?? d, positional };
}

// --lang en|pt_BR|tr|all (default all)
export function langsFromArgs(opt) {
  const v = opt('lang', 'all');
  if (v === 'all') return Object.keys(LANGS);
  const list = v.split(',');
  for (const l of list) if (!LANGS[l]) throw new Error(`Unknown --lang ${l}. Use one of: ${Object.keys(LANGS).join(', ')}, all`);
  return list;
}
