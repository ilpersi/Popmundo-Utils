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

// A RegExp source that matches a message on a page, whatever its placeholders ($NAME$) hold.
// Not just the text before the first placeholder: a message may start with one (Turkish
// "$CHARS$ karakterle…"), and an empty text would match every status line.
export const msgPattern = (lang, key) => msg(lang, key).trim().split(/\$[A-Za-z0-9_]+\$/)
  .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\S]*?');

// Replace every {msg:key} in a spec string with the extension's string, in bold.
export function resolve(lang, text) {
  return text.replace(/\{msg:([A-Za-z0-9_]+)\}/g, (_, key) => `<b>${escapeHtml(msg(lang, key))}</b>`);
}

export const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
