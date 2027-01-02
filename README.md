# Popmundo Utils

A browser extension for **Google Chrome** and **Mozilla Firefox** that adds quality-of-life improvements to the [Popmundo](https://www.popmundo.com) browser game. Install it once and it works automatically in the background — no setup required to get started.

# Why Popmundo Utils?
Back in 2007, when it was initally released, I used to be an avid Popmundo player and I remember I always using an amazing extension for the Firefox browser (called popomungo)

After a very long break, I started playing popmundo again and I really missed some of the features that were originally available with the popmungo extension and the more close thing I could find is the [chromemundo](https://github.com/lahunoxnaakal/chromomundo) extension that has not been updated for many years and it is no longer working.

Rather that making chromemungo work again, I decided to create my own extension with a limited set of features that I like. This way I can have the features I miss and get some experience with the browser extension development eco-system.

---

## Installation

1. Install it from your browser's extension store:
   - **Google Chrome** (and other Chromium browsers such as Edge): search for "Popmundo Utils" in the Chrome Web Store and click **Add to Chrome**.
   - **Mozilla Firefox**: search for "Popmundo Utils" on Firefox Add-ons (addons.mozilla.org) and click **Add to Firefox**.
2. Navigate to any Popmundo page and the extension activates immediately.
3. To customise which features are on or off, open the in-game **Popmundo Utils** menu in the sidebar and click **Options**.

---

## Features

### Popups & Quick Information

Hover over a name or link anywhere in the game to see a summary without leaving the page.

| Popup | What it shows |
|---|---|
| **Character** | Status, location, and key stats for any character |
| **Song** | Composing progress, instruments, and band details |
| **Skill** | Recent learning history and current level |
| **Club / Venue** | Capacity, owner, rules, and other venue details |
| **Show** | Venue, date, time, audience size, and score requirement |

All popups automatically match your current game skin (light, dark, or retro).

---

### Enhanced Quick-Links

Small icon shortcuts appear next to character, band, city, locale, and crew links throughout the game, so you can jump straight to the action you want without navigating through extra pages.

**Characters:** Send a message · Call · Offer an item
**Bands:** Popularity page · Upcoming shows
**Cities:** Book a regular flight · Charter a VIP jet · Other vehicles · Find locales
**Locales:** Characters present · Move to locale · Reconnaissance
**Crew *(The Great Heist)*:** Top heists

Each shortcut can be enabled or disabled individually from Options.

---

### Score & Progress Display

- **Score highlight** — score values (e.g. 18/26) are colour-coded using a rainbow gradient so you can compare them at a glance.
- **Progress bar percentages** — every progress bar shows its numeric percentage as text so you no longer have to hover to read the value.
- Both work across character pages, artist pages, skill pages, locale pages, and charts.

---

### Searchable Tables

Any data table in the game gains a live search box. Type to filter rows instantly — useful on long repertoire lists, relations pages, charts, and anywhere else the game shows tabular data.

---

### Searchable Dropdowns

*Off by default; turn it on in Options.* Long dropdown menus throughout the game become type-to-filter inputs, so you can find an entry by typing part of its name instead of scrolling. The game's own dropdowns still work behind the scenes, so form submissions and cascading selections keep working.

---

### Missing Achievements

*Off by default; turn it on in Options.* On the Character Achievements page, a collapsible box lists every achievement your character does not have yet.

- Filter the list by category (Popmundo, The Great Heist, generic, passive). The extension remembers your filter choices.
- Achievements you can no longer get, because you already own a mutually exclusive one, are shown struck through.
- The box uses the game's own styling, so it matches your current skin.

*Credits: based on the "Popmundo Missing Achievement Tracker" user script by Ashly Fangorn.*

---

### Item Category Searcher

*Off by default; turn it on in Options.* On the Shopping Assistant page, type an item name to find which shop category it belongs to.

- Click a result to open the shop search with its category and item type already selected.

*Credits: based on the "Popmundo Item Category Searcher" user script by Appriapos.*

---

### Skill Category Searcher

*Off by default; turn it on in Options.* On the University Finder page, type a skill name to find which category it belongs to and where it is taught.

- Click a result to select its category and skill in the game's form and scroll to the universities that teach it.

---

### Popmundo Bible Export

*Off by default; turn it on in Options.* Adds export buttons that download your character's data as a JSON file you can import into [popmundo-bible.net](https://popmundo-bible.net).

- **Skills**: an "Export skills (JSON)" button on the Character Skills page.
- **Attributes**: an "Export attributes (JSON)" button on the Character Attributes page.
- Works for both Popmundo and The Great Heist characters.

---

### Open Houses

When you view a city page, an **Open Houses** menu appears in the sidebar. It links to the known public houses in that city, so you can jump straight to one.

---

### Fast Character Switch

Selecting a different character from the dropdown automatically switches without requiring a click on the "Switch character" button.

---

### Autograph Collector

Automates collecting autographs from characters across the game.

- Automatically navigates to available characters and collects using your autograph book.
- Respects the 6-minute per-book cooldown.
- Colour-coded log keeps a record of every collection attempt.
- You can configure which book item to use and how many log rows to keep.
- Optional keep-alive reloads the page at a set interval (5 minutes minimum), so the game doesn't log you out during long collection runs.

---

### Call All Friends

Calls all your friends on the Relations page in one click.

- Choose which interaction types to use: Wazzup, Prank, SMS Funny Pic, SMS Friendly Text, or Gossip.
- The extension randomly rotates through your selected options.
- Specific character IDs can be excluded.

---

### Mass Interact

Automatically performs interactions on every character present at a locale.

- Choose from over 50 interaction types across verbal, physical, romantic, and special categories.
- The extension randomly selects from your enabled interactions for each character.
- Set a maximum number of characters to interact with per run and maintain an exclusion list.
- Option to skip newly-acquainted characters.

---

### Mass Item Sender

Send multiple items to characters from the Offer Item page without repeating the process manually for each one.

- A checkbox list replaces the single-item dropdown, letting you select several items at once.
- Items that already have an active offer are automatically shown as unavailable.
- Progress is shown while the queue runs, and the list refreshes automatically when done.

---

### Tour Bus Helper

Fills in tour bus routes automatically based on your artist's schedule *(VIP accounts only)*.

- Analyses your existing schedule to suggest the next booking.
- Configurable: trigger after your previous event or your previous show, and set how many hours before it should book.
- **Batch scheduler**: a box on the band's Schedule page plans the tour bus trips between the commitments of the next days (14 by default) and books them in one go, with the measured duration of every route for the band's vehicle.
  - Commitments are the shows, plus the schedule items you choose: TV shows, jam, recording and video sessions, release parties, flights and manual entries.
  - Each trip leaves at the earliest, latest or middle hour that keeps the minimum hours you set after the previous commitment and before the next one, and can avoid some departure hours (in the departure city's local time).
  - Transports already booked that follow the plan are kept; every other transport leaving in the planned days is cancelled. Trips that cannot fit are listed with the reason.
  - Preview first (the default) lists what will be booked and cancelled before you press Apply, or plan and apply with a single button.
  - The plan is shown as a route strip of the cities and as a day-by-day itinerary, with coloured Book, Cancel, Keep and Gap tags; it can also be marked inside the schedule table itself. Each view can be turned on or off in the options.
  - When Apply is done the page reloads by itself and shows a summary, and the game's notifications for the bookings are dismissed when every step worked. Both can be turned off in the options.
  - Warns when the band's Automatic Transport Movement preference is on, with a button to turn it off.

---

### TV Appearance Checker

On the band's TV Appearances page, tells for every invitation whether it fits the band's schedule, before you accept or decline it.

- **Fits**, **Tight**, **Clash** or **Can't check**, with the reason: the band must be in the TV station's city for the whole slot, free of the schedule items you choose (shows, TV appearances already accepted, jam, recording and video sessions, release parties, flights, manual entries), and not travelling. Invitations that overlap each other are flagged too.
- Tight warns when the free time before or after the slot is shorter than the hours you set (1 by default, 0 to turn it off).
- Three layouts: a timeline bar of the day under each invitation (the default), the commitments before and after the slot, or a badge with the band's agenda in a pop-up.
- Extras: the scheduled appearances are checked too, a **Select clashes** button ticks the invitations that clash with the schedule (nothing is declined until you click Decline), and a summary line counts the verdicts. Each can be turned off in the options.
- Works with the date and time format of your account's Formatting Country, 12-hour clocks included. Five countries whose dates use another calendar or month names (Afghanistan, Iran, Kyrgyzstan, Saudi Arabia, Thailand) are not supported: choose another Formatting Country in the game's language settings to use this checker and the tour bus batch scheduler.

---

### Jam Helper

On the Repertoire page, one click selects all songs that are not yet at 100% jam level, so you can queue them all for jamming without scrolling through the full list.

---

### Item Timers

- On the Items page, a countdown shows how long until each item can be used again.
- When a cooldown expires, a browser notification reminds you the item is ready.

---

### Show Message Generator

On the Performance Details page, displays a suggested ticket price and a summary of the venue details (city, date, time, fame level, score requirement) to help you write your show announcement.

---

### Login Redirect

When the game logs you out and lands you on an awkward numbered login URL, the extension automatically redirects you to the standard login page — making password managers work reliably every time.

---

### Reminders

Displays a notification banner on your Character home page on specific in-game calendar days to remind you of recurring activities (e.g. visiting the Stockholm Graveyard monolith, The Great Heist card days).

---

## Configuration

Open the **Options** page from the Popmundo Utils menu in the game sidebar. Every feature can be toggled on or off, and the options sync automatically across your devices via your browser account (Chrome Sync or Firefox Sync), when syncing is enabled in your browser.

---

## Contributing

New feature ideas and pull requests are welcome. Please open an issue to discuss a feature before submitting a PR.
