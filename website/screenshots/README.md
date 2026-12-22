# Docs screenshots

The scripts here make the annotated pictures of the docs site. They load the real extension in a
throwaway Chrome profile, open the page of a feature (in the live game or in the extension), and
take a screenshot. Then they draw the numbered marks and the steps on it. The finished pictures go
to `../src/assets/guides/<language>/<feature>-<shot>.png`.

There are three steps: **login** (once), **capture**, and **annotate**. `shot` runs capture and
annotate in one go.

## Setup

```bash
cd website/screenshots
npm install
npx playwright install chromium
```

## 1. Log in (once)

```bash
npm run login
```

A browser window opens on popmundo.com. Log in by hand, then quit the browser
(Cmd+Q). Your login cookies are saved in `.auth-state.json`. That file is like a password: it is
git-ignored, never commit it or share it. Run `npm run login` again when the game logs you out.

## 2. Capture

```bash
POPMUNDO_CHAR_ID=<id> POPMUNDO_HOST=<server>.popmundo.com node capture.mjs <feature> --live --lang en
```

- `POPMUNDO_CHAR_ID` and `POPMUNDO_HOST` are your character id and the game server you logged in
  on. Give them on the command line only, never in a file in git.
- `--lang en|pt_BR|tr|all` picks the docs language. For each language the script switches your
  game language and the extension language, and it always puts your own game language back at the
  end, also when a capture fails. Check the last line: `Checked: game language is ...`.
- `--shot <name>` captures only that picture of the feature. Give a comma-separated list for more than one.
- `<feature>` can be a comma-separated list, to switch the game language once for all of them.
- Pages of the extension itself (the options page) need no `--live` and no login.

The captures are written to `out/<feature>/<lang>/` (git-ignored).

Things the scripts do for you:

- Requests to the game are sent one at a time, at least one second apart, so the game does not log
  you out.
- The debug panel is off (the log level is set to Error).
- Every character name that is a link is replaced with a made-up name. Your own name, nickname and
  band name, and the other names that show as plain text, are replaced by the feature scripts.
- Options changed for a picture are set in the throwaway profile only, never in your own browser.

Always look at every picture before you publish it, to make sure no real name or id is left.

## 3. Annotate

```bash
node annotate.mjs <feature> --lang en
```

This reads the capture and `specs/<feature>.json` (title, steps, tip, in every language) and
writes the finished picture. Button and option names in `{msg:key}` come from the extension's own
`_locales` files.

## Shots that act in the game

Some pictures need a real run of a feature. Those shots are skipped unless you add `--run`:

| Feature | Shot | What the run does |
|---|---|---|
| `mass-interact` | `run` | Clicks **Mass Interact** on the Characters present page of your locale: interacts with every character present (Greet, Smile, Talk to). |
| `call-all-friends` | `run` | Clicks **Call all relationships** on your Relations page: calls every friend who can be called. With `--part 1/2` it calls only the first half of your friends (`2/2`: the second half), so two languages don't call anyone twice. |
| `autograph-collector` | `run` | Clicks **Start** on your Items page: moves your character to famous characters in your city and uses your autograph books, then stops. |

## One command per feature

Add `--lang pt_BR` or `--lang tr` (or `--lang all`) for the other languages. `L` stands for
`POPMUNDO_CHAR_ID=<id> POPMUNDO_HOST=<server>.popmundo.com`.

| Docs page | Capture | Notes |
|---|---|---|
| Introduction | `L node capture.mjs introduction --live` | |
| Options page | `node capture.mjs options-page` | Extension page, no login. |
| Pop-up options | `L node capture.mjs skill-popup --live` | |
| Always on | `L node capture.mjs always-on --live` | Your character must be in a city with known open houses, in a band, with usable items. |
| Autograph Collector | `L node capture.mjs autograph-collector --live` | `--book "<name>"` if your book has another name; `--run` for the log. |
| Call All Friends | `L node capture.mjs call-all-friends --live` | `--run` for the status line. |
| Enhanced Links | `L node capture.mjs enhanced-links --live` | |
| Mass Interact | `L node capture.mjs mass-interact --live` | `--run` for the status line. |
| Misc Options | `POPMUNDO_RECIPIENT=<id> L node capture.mjs misc-options --live` | `POPMUNDO_RECIPIENT` is the character the Offer item page is for. Nothing is offered. |
| Reminders | `L node capture.mjs reminders --live` | |
| Tour Bus Helper | `L node capture.mjs tour-bus-helper --live` | VIP account, band Schedule page. Nothing is booked. |
| TV Appearances | `L node capture.mjs tv-appearances --live` | Your band needs TV invitations. |
| Developer options | `node capture.mjs developer-options` | Extension page, no login. |

Then `node annotate.mjs <feature> --lang <lang>` for each one.

## Files

| Path | What it is |
|---|---|
| `capture.mjs`, `annotate.mjs`, `shot.mjs`, `login.mjs` | The commands. |
| `features/<feature>.mjs` | How each picture is taken: page, clicks, what is hidden, what is marked. |
| `specs/<feature>.json` | The text of each picture, in every docs language. |
| `lib/` | Shared helpers: browser, pacing, game language, page helpers, marks. |
| `fixtures/` | Made-up pages, for trying the pipeline without the game (no `--live`). These pictures never go to the docs. |
