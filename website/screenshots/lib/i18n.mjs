// Read the extension's own strings from _locales, so button and option names in the images
// are exactly the ones the extension shows.
import fs from 'fs';
import path from 'path';
import { REPO, LANGS } from './config.mjs';

const cache = {};
function messages(lang) {
  const locale = LANGS[lang].locale;
  cache[locale] ??= JSON.parse(fs.readFileSync(path.join(REPO, '_locales', locale, 'messages.json'), 'utf8'));
  return cache[locale];
}

// msg('pt_BR', 'cafButton') -> 'Ligar para todos os relacionamentos'. Fails loudly on a missing key.
export function msg(lang, key, subs = []) {
  const entry = messages(lang)[key];
  if (!entry) throw new Error(`Missing message "${key}" in _locales/${LANGS[lang].locale}`);
  return entry.message.replace(/\$(\d)/g, (_, n) => subs[n - 1] ?? '');
}

// Replace every {msg:key} in a spec string with the extension's string, in bold.
export function resolve(lang, text) {
  return text.replace(/\{msg:([A-Za-z0-9_]+)\}/g, (_, key) => `<b>${escapeHtml(msg(lang, key))}</b>`);
}

export const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
