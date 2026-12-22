// Switch the game's own language (an account setting) for each docs language, and always put
// the owner's original language back, also when a capture fails.
//
// Not implemented yet: the Language Settings page has to be inspected on the live game first,
// so nothing here guesses its form fields. Until then, live captures stop before they start.
export async function withGameLanguage(_ctxInfo, _langs, _run) {
  throw new Error('Game language switching is not implemented yet (lib/game-language.mjs).');
}
