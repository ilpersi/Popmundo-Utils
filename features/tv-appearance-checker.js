/**
 * TV Appearance Checker
 *
 * On the Artist TV Appearances page of the current character's band (the one whose side menu links to its Schedule;
 * the pages of other bands are left alone), tells for every invitation (and, as an option, every scheduled appearance) whether
 * it fits the band's schedule:
 *   - Clash: the slot overlaps a counted schedule item (its type switched on in the options; items of unknown type
 *     always count), the band is not in the station's city for the whole slot (travelling, elsewhere, the bus or a
 *     flight leaves or arrives during the slot), or it overlaps another pending invitation. Every reason is listed;
 *   - Tight: no clash, but the free hours before or after the slot are fewer than the "Tight" option;
 *   - Fits: neither;
 *   - Can't check: the verdict cannot be computed, with the reason.
 *
 * A TV slot lasts 2 hours; a scheduled appearance lasts as long as its schedule row. Times are read with the date and
 * time format of the account (GameTimeFormat, common/utils.js) and put on the absolute hour scale of the schedule sort
 * keys with the offset of the station's city (BandSchedule, common/schedule.js). Where the band is comes from its bus
 * trips and flights, and from its vehicle when the schedule has none.
 *
 * The verdicts are shown with one of three layouts (option tv_layout): a badge with an agenda pop-up (badge), before /
 * after lines under the row (inline), or a day timeline bar under the row (timeline, the default). Extras: the
 * scheduled appearances can be checked too, a "Select clashes" button ticks the invitations that clash with the
 * schedule (it never submits anything), and a summary line counts the verdicts.
 *
 * Every request goes through TimedFetch: the Schedule page, the Locale page of each station, and, when needed, a City
 * page and the band's Transport page.
 */
(function () {
    'use strict';

    const LOG_LABEL = 'TV Appearance Checker';
    // The page can be served at /Artist/TVAppearances with no ID: the ID is read from the side menu's General
    // information link (/Artist/<id>) instead of the URL
    const ARTIST_PAGE_RE = /\/Artist\/(\d+)$/;
    const SIDEMENU_ARTIST_LINK_CSS = '#ppm-sidemenu a[href*="/Artist/"]';
    const LOCALE_ID_RE = /\/Locale\/(\d+)(?:[/?#]|$)/;
    const CITY_ID_RE = /\/City\/(\d+)$/;
    const LOCALE_PATH = '/World/Popmundo.aspx/Locale';
    const INVITATION_CHECKBOX_CSS = 'input[type="checkbox"][name$="$chkAction"]';
    const CANCEL_BUTTON_CSS = 'input[type="submit"][name$="$btnCancel"]';
    const DECLINE_BUTTON_CSS = 'input[type="submit"][name$="$btnDecline"]';
    // Only the band of the current character has a link to its Schedule in the side menu
    const SCHEDULE_LINK_CSS = '#ppm-sidemenu a[href*="/Artist/Schedule/"]';
    // A TV slot lasts 2 hours (decided); a scheduled appearance lasts as long as its schedule row
    const TV_HOURS = 2;
    const PREFIX = 'pm-tv';

    const OPTION_DEFAULTS = {
        tv_enable: true,
        tv_layout: 'timeline',
        tv_tight_hours: 1,
        tv_clash_show: true,
        tv_clash_tv: true,
        tv_clash_jam: true,
        tv_clash_recording: true,
        tv_clash_video: true,
        tv_clash_release_party: true,
        tv_clash_flight: true,
        tv_clash_manual: true,
        tv_annotate_scheduled: true,
        tv_select_clashes: true,
        tv_summary: true,
    };
    // The schedule item types counted when their switch is on; items of unknown type always count
    const CLASH_TYPES = {
        tv_clash_show: ['SHOW'],
        tv_clash_tv: ['TV_SHOW'],
        tv_clash_jam: ['JAM_SESSION'],
        tv_clash_recording: ['RECORDING_SESSION'],
        tv_clash_video: ['VIDEO_SESSION'],
        // Spelled as ScheduleItem does
        tv_clash_release_party: ['RELASE_PARTY'],
        tv_clash_flight: ['FLIGHT_DEPARTURE', 'FLIGHT_ARRIVAL'],
        tv_clash_manual: ['MANUAL_ENTRY'],
    };
    const VERDICTS = ['fits', 'tight', 'clash', 'unknown'];

    const msg = (key, substitutions) => chrome.i18n.getMessage(key, substitutions);
    const formatNumber = number => Number(number).toLocaleString(chrome.i18n.getUILanguage());

    /**
     * Raised when a verdict cannot be computed: its message is the reason shown to the player.
     */
    class CantCheck extends Error {
        constructor(key, substitutions) {
            super(msg(key, substitutions) || key);
            this.name = 'CantCheck';
        }
    }

    // ── DOM helpers ────────────────────────────────────────────────────────

    /**
     * Creates an element.
     *
     * @param {string} tag
     * @param {string} [className]
     * @param {string} [text]
     * @return {HTMLElement}
     */
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    /**
     * The icon of a verdict pill: a check, an exclamation mark, a cross or a question mark.
     *
     * @param {string} verdict
     * @return {SVGElement}
     */
    function icon(verdict) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 10 10');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-width', '1.8');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('d', {
            fits: 'M1.5 5.2 4 7.6 8.5 2.4',
            tight: 'M5 1.5V6M5 8.3v.2',
            clash: 'M2 2l6 6M8 2 2 8',
            unknown: 'M3.2 3.4a1.9 1.9 0 1 1 2.6 1.7c-.6.3-.8.6-.8 1.3M5 8.4v.1',
            checking: 'M2 5h.1M5 5h.1M8 5h.1',
        }[verdict]);
        svg.appendChild(path);
        return svg;
    }

    /**
     * Creates the pill of a verdict.
     *
     * @param {string} verdict fits, tight, clash, unknown or checking
     * @return {HTMLElement}
     */
    function pill(verdict) {
        const node = el('span', `${PREFIX}-pill ${PREFIX}-${verdict}`);
        const key = { fits: 'tvBadgeFits', tight: 'tvBadgeTight', clash: 'tvBadgeClash', unknown: 'tvBadgeUnknown', checking: 'tvBadgeChecking' }[verdict];
        node.append(icon(verdict), msg(key));
        return node;
    }

    /**
     * Adds the styles of the checker once.
     */
    function injectStyles() {
        if (document.getElementById(`${PREFIX}-styles`)) return;
        const style = el('style');
        style.id = `${PREFIX}-styles`;
        style.textContent = `
            .${PREFIX}-skin-retro { --${PREFIX}-box: #eaf2f4; --${PREFIX}-border: #9fb5be; --${PREFIX}-text: #000; --${PREFIX}-lane-band: #c3d0d5;
                --${PREFIX}-lane-tv: #dfe8eb; --${PREFIX}-city: #f4f8f9; --${PREFIX}-travel-a: #6f828b; --${PREFIX}-travel-b: #a9b8bf;
                --${PREFIX}-away: #8e9aa0; --${PREFIX}-item: #33647d; --${PREFIX}-ok: #1f6b33; --${PREFIX}-warn: #7a4a00; --${PREFIX}-bad: #b3261e;
                --${PREFIX}-hl: #fff2bf; --${PREFIX}-muted: #4d5b61; --${PREFIX}-popup: #fff; --${PREFIX}-popup-border: #7d8f98; --${PREFIX}-footer: #f4f4f4; }
            .${PREFIX}-skin-default { --${PREFIX}-box: #f4f4f4; --${PREFIX}-border: #b5b5b5; --${PREFIX}-text: #000; --${PREFIX}-lane-band: #d4d4d4;
                --${PREFIX}-lane-tv: #e6e6e6; --${PREFIX}-city: #fff; --${PREFIX}-travel-a: #767676; --${PREFIX}-travel-b: #b4b4b4;
                --${PREFIX}-away: #9a9a9a; --${PREFIX}-item: #2f5f8a; --${PREFIX}-ok: #1f6b33; --${PREFIX}-warn: #7a4a00; --${PREFIX}-bad: #b3261e;
                --${PREFIX}-hl: #fff2bf; --${PREFIX}-muted: #555; --${PREFIX}-popup: #fff; --${PREFIX}-popup-border: #999; --${PREFIX}-footer: #ececec; }
            .${PREFIX}-skin-dark { --${PREFIX}-box: #2b3033; --${PREFIX}-border: #555f66; --${PREFIX}-text: #e8e8e8; --${PREFIX}-lane-band: #3d464c;
                --${PREFIX}-lane-tv: #343c41; --${PREFIX}-city: #6f8794; --${PREFIX}-travel-a: #8d9ba2; --${PREFIX}-travel-b: #4f5b61;
                --${PREFIX}-away: #565c60; --${PREFIX}-item: #6aa9d8; --${PREFIX}-ok: #8fd6a3; --${PREFIX}-warn: #f2c230; --${PREFIX}-bad: #ff8a80;
                --${PREFIX}-hl: #5a4a12; --${PREFIX}-muted: #b9c2c7; --${PREFIX}-popup: #222; --${PREFIX}-popup-border: #555f66; --${PREFIX}-footer: #2b3033; }
            .${PREFIX}-pill { display: inline-flex; align-items: center; gap: 3px; padding: 1px 8px; border-radius: 10px; font-size: 10px;
                font-weight: bold; line-height: 14px; white-space: nowrap; vertical-align: middle; }
            .${PREFIX}-pill svg { width: 9px; height: 9px; flex: none; }
            .${PREFIX}-fits { background: #1f7a3a; color: #fff; }
            .${PREFIX}-tight { background: #f2c230; color: #000; }
            .${PREFIX}-clash { background: #b3261e; color: #fff; }
            .${PREFIX}-unknown { background: #5f6b72; color: #fff; }
            .${PREFIX}-checking { background: #5f6b72; color: #fff; font-weight: normal; }
            .${PREFIX}-badge-cell { margin-top: 3px; cursor: default; }
            .${PREFIX}-box { margin: 2px 8px 4px 10px; padding: 6px 8px; background: var(--${PREFIX}-box); border: 1px solid var(--${PREFIX}-border);
                border-radius: 3px; color: var(--${PREFIX}-text); font-size: 11px; }
            td.${PREFIX}-cell { padding: 0 !important; background: transparent !important; }
            .${PREFIX}-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
            .${PREFIX}-day { margin-top: 6px; }
            .${PREFIX}-day-label { font-size: 9px; color: var(--${PREFIX}-muted); margin-left: 34px; }
            .${PREFIX}-bar { position: relative; margin: 2px 0 0 34px; }
            .${PREFIX}-lane { position: relative; height: 14px; background: var(--${PREFIX}-lane-band); margin-bottom: 1px; }
            .${PREFIX}-lane-tv { background: var(--${PREFIX}-lane-tv); }
            .${PREFIX}-lane-label { position: absolute; left: -34px; top: 0; width: 30px; text-align: right; font-size: 9px; line-height: 14px;
                color: var(--${PREFIX}-muted); }
            .${PREFIX}-seg { position: absolute; top: 0; bottom: 0; }
            .${PREFIX}-seg-city { background: var(--${PREFIX}-city); }
            .${PREFIX}-seg-travel { background: repeating-linear-gradient(135deg, var(--${PREFIX}-travel-a) 0 3px, var(--${PREFIX}-travel-b) 3px 6px); }
            .${PREFIX}-seg-away { background: var(--${PREFIX}-away); }
            .${PREFIX}-seg-item { background: var(--${PREFIX}-item); min-width: 2px; }
            .${PREFIX}-seg-slot { background: #f2a900; border: 1px solid #7a5200; box-sizing: border-box; min-width: 2px; }
            .${PREFIX}-overlap { position: absolute; top: -2px; bottom: -2px; border: 2px solid #b3261e; background: rgba(179, 38, 30, .18);
                box-sizing: border-box; pointer-events: none; min-width: 4px; }
            .${PREFIX}-ticks { position: relative; height: 11px; margin-left: 34px; font-size: 9px; color: var(--${PREFIX}-muted); }
            .${PREFIX}-ticks span { position: absolute; top: 0; transform: translateX(-50%); }
            .${PREFIX}-note { margin-top: 3px; }
            .${PREFIX}-note-fits { color: var(--${PREFIX}-ok); }
            .${PREFIX}-note-tight { color: var(--${PREFIX}-warn); font-weight: bold; }
            .${PREFIX}-note-clash { color: var(--${PREFIX}-bad); font-weight: bold; }
            .${PREFIX}-note-unknown { color: var(--${PREFIX}-muted); }
            /* The time and the gap columns fit their longest text: a date and a 12-hour time do not fit in a fixed width */
            .${PREFIX}-lines { display: grid; grid-template-columns: 54px max-content 1fr max-content; gap: 1px 6px; margin-top: 4px; align-items: baseline; }
            .${PREFIX}-tag { font-size: 9px; text-transform: uppercase; font-weight: bold; color: var(--${PREFIX}-muted); }
            .${PREFIX}-line-tv { font-weight: bold; }
            .${PREFIX}-line-bad, .${PREFIX}-line-bad .${PREFIX}-tag { color: var(--${PREFIX}-bad); font-weight: bold; }
            .${PREFIX}-gap-ok { color: var(--${PREFIX}-ok); }
            .${PREFIX}-gap-warn { color: var(--${PREFIX}-warn); font-weight: bold; }
            .${PREFIX}-gap-bad { color: var(--${PREFIX}-bad); font-weight: bold; }
            .${PREFIX}-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 4px 8px 8px 10px; font-size: 10px; color: var(--${PREFIX}-text); }
            .${PREFIX}-legend span { display: inline-flex; align-items: center; gap: 4px; }
            .${PREFIX}-swatch { display: inline-block; position: relative; width: 14px; height: 9px; outline: 1px solid var(--${PREFIX}-border); }
            .${PREFIX}-summary, .${PREFIX}-question { margin: 4px 0; }
            .${PREFIX}-question { padding: 6px 8px; border: 1px solid var(--${PREFIX}-border); background: var(--${PREFIX}-box);
                color: var(--${PREFIX}-text); border-radius: 3px; }
            .${PREFIX}-popup { min-width: 260px; max-width: 420px; background: var(--${PREFIX}-popup); color: var(--${PREFIX}-text);
                border: 1px solid var(--${PREFIX}-popup-border); font-size: 11px; }
            .${PREFIX}-popup-title { padding: 5px 8px; font-weight: bold; border-bottom: 1px solid var(--${PREFIX}-popup-border); }
            .${PREFIX}-popup-verdict { padding: 5px 8px; }
            .${PREFIX}-agenda { display: grid; grid-template-columns: auto auto 1fr; gap: 1px 8px; padding: 2px 8px 6px; }
            .${PREFIX}-agenda > div { padding: 1px 2px; }
            .${PREFIX}-agenda .${PREFIX}-line-tv { background: var(--${PREFIX}-hl); }
            .${PREFIX}-popup-footer { padding: 4px 8px; background: var(--${PREFIX}-footer); border-top: 1px solid var(--${PREFIX}-popup-border); }
        `;
        document.head.appendChild(style);
    }

    // ── The TV Appearances page ────────────────────────────────────────────

    /**
     * Reads the text nodes of a cell: other content (links added by other features, spans) is left out.
     *
     * @param {Element} cell
     * @return {string}
     */
    function cellText(cell) {
        if (!cell) return '';
        const text = Array.from(cell.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join(' ');
        return (text.trim() ? text : cell.textContent).replace(/\s+/g, ' ').trim();
    }

    /**
     * Reads the station link of a row.
     *
     * @param {Element} cell
     * @return {{id: number, name: string}|null}
     */
    function stationOf(cell) {
        for (const link of cell ? Array.from(cell.querySelectorAll('a[href]')) : []) {
            const match = LOCALE_ID_RE.exec(link.getAttribute('href') || '');
            if (match) return { id: Number(match[1]), name: link.textContent.trim() };
        }
        return null;
    }

    /**
     * Reads the invitations and the scheduled appearances of the page. The headings are translated: the tables are
     * found by their inputs.
     *
     * @return {{invitationsTable: HTMLTableElement|null, scheduledTable: HTMLTableElement|null, entries: Object[]}}
     */
    function readPage() {
        const tables = Array.from(document.querySelectorAll('#ppm-content table.data'));
        const invitationsTable = tables.find(table => table.querySelector(INVITATION_CHECKBOX_CSS)) || null;
        const scheduledTable = tables.find(table => table.querySelector(CANCEL_BUTTON_CSS)) || null;
        const entries = [];

        if (invitationsTable) {
            Array.from(invitationsTable.rows).forEach(row => {
                const checkbox = row.querySelector(INVITATION_CHECKBOX_CSS);
                if (!checkbox || row.cells.length < 3) return;
                const info = row.cells[1];
                const strong = info.querySelector('strong');
                entries.push({
                    kind: 'invitation', row, table: invitationsTable, checkbox,
                    dateText: cellText(row.cells[0]),
                    name: strong ? strong.textContent.trim() : '',
                    station: stationOf(info),
                });
            });
        }
        if (scheduledTable) {
            Array.from(scheduledTable.rows).forEach(row => {
                if (!row.querySelector(CANCEL_BUTTON_CSS) || row.cells.length < 3) return;
                entries.push({
                    kind: 'scheduled', row, table: scheduledTable, checkbox: null,
                    dateText: cellText(row.cells[0]),
                    name: row.cells[1].textContent.replace(/\s+/g, ' ').trim(),
                    station: stationOf(row.cells[2]),
                });
            });
        }
        return { invitationsTable, scheduledTable, entries };
    }

    // ── The band's schedule ────────────────────────────────────────────────

    /**
     * Gets the date and time format of the account.
     *
     * @param {Object} context For GameTimeFormat.load()
     * @return {Promise<GameTimeFormat>}
     * @throws {CantCheck}
     */
    async function loadFormat(context) {
        try {
            return await GameTimeFormat.load(context);
        } catch (error) {
            if (!(error instanceof GameTimeFormatError)) throw error;
            Logger.warn(`${LOG_LABEL}: the date format cannot be learnt`, error);
            switch (error.code) {
                case 'noSettings': throw new CantCheck('tvCantFormatNoSettings');
                case 'unsupported': throw new CantCheck('tvCantFormatUnsupported', [error.detail]);
                case 'ambiguousDate': throw new CantCheck('tvCantFormatAmbiguous', [error.detail]);
                case 'unknownTime': throw new CantCheck('tvCantFormatTime', [error.detail]);
                default: throw new CantCheck('tvCantFormatDate', [error.detail]);
            }
        }
    }

    /**
     * Builds where the band is over time, on the absolute scale: stays in a city and trips (bus and flights).
     *
     * @param {ScheduleItem[]} items
     * @param {function(): Promise<number|null>} vehicleCity Reads the city of the vehicle, for a schedule with no trip
     * @return {Promise<Array<{type: string, from: number, to: number, city: number|null, trip: Object|null}>>}
     *   type stay (city null: unclear) or travel (city: where it goes, null when unknown), in time order
     */
    async function locationsOf(items, vehicleCity) {
        const trips = [
            ...BandSchedule.transportsOf(items, BandSchedule.BUS_TYPES).map(trip => ({ ...trip, kind: 'bus' })),
            ...BandSchedule.transportsOf(items, BandSchedule.FLIGHT_TYPES).map(trip => ({ ...trip, kind: 'flight' })),
        ].map(trip => ({
            ...trip,
            from: trip.leaves ? trip.leaves.absoluteHour : -Infinity,
            to: trip.arrives ? trip.arrives.absoluteHour : Infinity,
        })).sort((a, b) => a.from - b.from || a.to - b.to);

        if (!trips.length) {
            const city = await vehicleCity();
            if (!city) throw new CantCheck('tvCantLocation');
            return [{ type: 'stay', from: -Infinity, to: Infinity, city, trip: null }];
        }

        const segments = [];
        let city = trips[0].leaves ? trips[0].leaves.cityId : null;
        let since = -Infinity;
        trips.forEach(trip => {
            if (trip.leaves) {
                // Where the band waits for the departure: the city of the leaves row, unless it disagrees with the arrival
                const stayCity = city === null || city === trip.leaves.cityId ? trip.leaves.cityId : null;
                if (trip.from > since) segments.push({ type: 'stay', from: since, to: trip.from, city: stayCity, trip: null });
            }
            segments.push({ type: 'travel', from: trip.from, to: trip.to, city: trip.arrives ? trip.arrives.cityId : null, trip });
            city = trip.arrives ? trip.arrives.cityId : null;
            since = trip.to;
        });
        if (since < Infinity) segments.push({ type: 'stay', from: since, to: Infinity, city, trip: null });
        // The trip that ends each stay, and the one that starts it
        segments.forEach((segment, index) => {
            if (segment.type !== 'stay') return;
            const before = segments[index - 1];
            const after = segments[index + 1];
            segment.arrival = before && before.type === 'travel' ? before.trip : null;
            segment.departure = after && after.type === 'travel' ? after.trip : null;
        });
        return segments;
    }

    /**
     * Reads the city of a TV station from its Locale page: the first link of the page content to a City page.
     *
     * @param {number} stationId
     * @return {Promise<{id: number, name: string}|null>}
     */
    async function readStationCity(stationId) {
        const doc = await BandSchedule.fetchDocument(`${LOCALE_PATH}/${stationId}`);
        for (const link of new CssSelectorHelper('#ppm-content a[href]', doc).getAll()) {
            const match = CITY_ID_RE.exec(link.getAttribute('href') || '');
            if (match) return { id: Number(match[1]), name: link.textContent.trim() };
        }
        return null;
    }

    /**
     * Reads everything the verdicts need, once for the page.
     *
     * @param {number} artistId
     * @param {Object} options
     * @return {Promise<Object>} The context of the checks
     * @throws {CantCheck} When nothing can be checked
     */
    async function readContext(artistId, options) {
        let doc;
        try {
            doc = await BandSchedule.fetchDocument(`${BandSchedule.SCHEDULE_PATH}/${artistId}`);
        } catch (error) {
            Logger.warn(`${LOG_LABEL}: unable to read the Schedule page`, error);
            throw new CantCheck('tvCantSchedule');
        }
        if (!new CssSelectorHelper('table#tableschedule', doc).exists()) throw new CantCheck('tvCantSchedule');

        const items = ScheduleList.fromDocument(doc).scheduleItems;
        const rows = items.filter(item => item.absoluteHour !== null && item.cityId)
            .map(item => ({ text: item.dateTimeText, hour: item.absoluteHour, group: item.cityId }));
        let format = await loadFormat({ doc, rows });
        let offsets = BandSchedule.offsetsOf(items, format);
        let refreshed = false;
        // A cached format of another Formatting Country (changed elsewhere) reads no row: learnt again once
        const refresh = async () => {
            if (refreshed || !format.meridiemKnown) return false;
            refreshed = true;
            format = await loadFormat({ doc, rows, refresh: true });
            offsets = BandSchedule.offsetsOf(items, format);
            return true;
        };
        if (offsets.unread.length) await refresh();

        const cityNames = new Map();
        items.forEach(item => {
            if (item.cityId && item.cityName) cityNames.set(item.cityId, item.cityName);
        });
        const enabledTypes = Object.entries(CLASH_TYPES).filter(([key]) => options[key]).flatMap(([, types]) => types);

        let vehiclePromise = null;
        const vehicleCity = () => {
            vehiclePromise = vehiclePromise || BandVehicle.read(artistId).then(vehicle => {
                if (vehicle && vehicle.cityId) return vehicle.cityId;
                return null;
            }).catch(error => {
                Logger.warn(`${LOG_LABEL}: unable to read the band's vehicle`, error);
                return null;
            });
            return vehiclePromise;
        };
        let locations = null;
        let locationError = null;
        try {
            locations = await locationsOf(items, vehicleCity);
        } catch (error) {
            if (!(error instanceof CantCheck)) throw error;
            locationError = error;
        }

        const stations = new Map();
        let nowPromise = null;
        const pageOffsetTried = new Set();

        const context = {
            items, cityNames, enabledTypes, options,
            get format() {
                return format;
            },
            get locations() {
                if (locationError) throw locationError;
                return locations;
            },
            refresh,
            cityName: id => cityNames.get(id) || String(id),

            /**
             * @param {{id: number, name: string}} station
             * @return {Promise<{id: number, name: string}>}
             */
            async stationCity(station) {
                if (!stations.has(station.id)) {
                    stations.set(station.id, readStationCity(station.id).catch(error => {
                        Logger.warn(`${LOG_LABEL}: unable to read the Locale page of ${station.name}`, error);
                        return null;
                    }));
                }
                const city = await stations.get(station.id);
                if (!city) throw new CantCheck('tvCantStation', [station.name]);
                if (!cityNames.has(city.id)) cityNames.set(city.id, city.name);
                return city;
            },

            /**
             * Gets the offset of a city for a local hour index: from its schedule row closest in time, else from its
             * City page.
             *
             * @param {number} cityId
             * @param {number} localHour
             * @return {Promise<number>}
             */
            async offsetAt(cityId, localHour) {
                if (!offsets.has(cityId) && !pageOffsetTried.has(cityId)) {
                    pageOffsetTried.add(cityId);
                    try {
                        // With no dated row, nothing else is on the absolute scale: the UTC hour is a scale as good
                        nowPromise = nowPromise || (offsets.reference ? BandSchedule.readNow(offsets, format) : Promise.resolve(Date.now() / 3600000));
                        const now = await nowPromise;
                        if (now !== null) await BandSchedule.addCityOffset(offsets, cityId, now, format);
                    } catch (error) {
                        Logger.warn(`${LOG_LABEL}: unable to read the local time of city ${cityId}`, error);
                    }
                }
                const anchor = offsets.reference ? offsets.reference.hour : 0;
                const guess = offsets.offsetOf(cityId, anchor);
                if (guess === null) throw new CantCheck('tvCantOffset', [context.cityName(cityId)]);
                // The row closest in time to the slot: an offset can change with daylight saving time
                return offsets.offsetOf(cityId, localHour - guess);
            },

            /**
             * @param {number} cityId
             * @param {number} hour On the absolute scale
             * @return {number} The local hour index in that city, with the offset of the nearest row
             */
            localOf(cityId, hour) {
                const offset = offsets.offsetOf(cityId, hour);
                return offset === null ? null : hour + offset;
            },
        };
        return context;
    }

    // ── Verdicts ───────────────────────────────────────────────────────────

    /**
     * Gets the label of a schedule item: a manual entry has its text in the name cell, without a link.
     *
     * @param {ScheduleItem} item
     * @return {string}
     */
    function itemLabel(item) {
        if (item.name) return item.name;
        const cell = item.trNode && item.trNode.cells ? item.trNode.cells[3] : null;
        return cell ? cell.textContent.replace(/\s+/g, ' ').trim() : '';
    }

    /**
     * Tells if a span overlaps a slot; a span of 0 hours (a moment) overlaps it when it is inside.
     *
     * @return {boolean}
     */
    function overlaps(start, end, slotStart, slotEnd) {
        return end > start ? start < slotEnd && end > slotStart : start >= slotStart && start < slotEnd;
    }

    /**
     * Places the slot of an entry on the absolute scale.
     *
     * @param {Object} context
     * @param {Object} entry
     * @return {Promise<Object>} {city, offset, local, start, end, own}
     * @throws {CantCheck}
     */
    async function slotOf(context, entry) {
        if (!entry.station) throw new CantCheck('tvCantStation', [entry.name]);
        let local = context.format.parse(entry.dateText);
        if (local === null && await context.refresh()) local = context.format.parse(entry.dateText);
        if (local === null) {
            throw context.format.meridiemKnown ? new CantCheck('tvCantDate', [entry.dateText]) : new CantCheck('tvCantMeridiem');
        }
        const city = await context.stationCity(entry.station);
        const offset = await context.offsetAt(city.id, local);
        const start = local - offset;

        // A scheduled appearance is a TV row of the schedule: same station and hour
        let own = null;
        if (entry.kind === 'scheduled') {
            own = context.items.find(item => item.type === 'TV_SHOW' && item.absoluteHour === start
                && LOCALE_ID_RE.test(item.nameHref) && Number(LOCALE_ID_RE.exec(item.nameHref)[1]) === entry.station.id) || null;
        }
        const hours = own && own.duration ? own.duration : TV_HOURS;
        return { city, offset, local, start, end: start + hours, hours, own };
    }

    /**
     * Computes the verdict of an entry whose slot is known.
     *
     * @param {Object} context
     * @param {Object} entry
     * @param {Object[]} invitations The other pending invitations with their slot, for an invitation
     * @return {Object} The verdict
     */
    function verdictOf(context, entry, invitations) {
        const { format } = context;
        const slot = entry.slot;
        const { start, end, city } = slot;
        const localTime = hour => {
            const local = context.localOf(city.id, hour);
            if (local === null) return '?';
            const sameDay = Math.floor(local / 24) === Math.floor(slot.local / 24);
            return sameDay ? format.formatTime(local) : format.formatDateTime(local);
        };

        // Counted items: the switched-on types, the unknown type always; transports are where the band is
        const counted = context.items.filter(item => item.absoluteHour !== null && item !== slot.own
            && (item.type === 'UNKNOWN' || context.enabledTypes.includes(item.type)))
            .map(item => ({ item, start: item.absoluteHour, end: item.absoluteHour + item.duration }));

        const reasons = [];
        const conflicts = [];
        const overlapping = counted.filter(span => overlaps(span.start, span.end, start, end));
        overlapping.forEach(span => {
            reasons.push(msg(span.item.type === 'UNKNOWN' ? 'tvReasonUnknownItem' : 'tvReasonItem', [itemLabel(span.item), span.item.dateTimeText]));
            conflicts.push({ from: Math.max(span.start, start), to: Math.min(Math.max(span.end, span.start + 0.25), end) });
        });

        // Where the band is
        const locations = context.locations;
        const during = locations.filter(segment => segment.from < end && segment.to > start);
        if (during.some(segment => segment.type === 'stay' && segment.city === null)) throw new CantCheck('tvCantLocation');
        const home = during.find(segment => segment.type === 'stay' && segment.city === city.id) || null;
        const locationReasons = [];
        if (home) {
            if (home.from > start && home.arrival) {
                const key = home.arrival.kind === 'flight' ? 'tvReasonFlightArrives' : 'tvReasonBusArrives';
                locationReasons.push(msg(key, [city.name, localTime(home.from)]));
                conflicts.push({ from: start, to: home.from });
            }
            if (home.to < end && home.departure) {
                const key = home.departure.kind === 'flight' ? 'tvReasonFlightLeaves' : 'tvReasonBusLeaves';
                locationReasons.push(msg(key, [city.name, localTime(home.to)]));
                conflicts.push({ from: home.to, to: end });
            }
        } else {
            during.forEach(segment => {
                if (segment.type === 'travel') {
                    locationReasons.push(segment.city ? msg('tvReasonTravelling', [context.cityName(segment.city)]) : msg('tvReasonTravellingUnknown'));
                } else {
                    locationReasons.push(msg('tvReasonElsewhere', [context.cityName(segment.city)]));
                }
            });
            conflicts.push({ from: start, to: end });
        }
        reasons.push(...locationReasons);

        // Other pending invitations (an invitation only)
        const invitationReasons = [];
        if (entry.kind === 'invitation') {
            invitations.filter(other => other !== entry && other.slot && overlaps(other.slot.start, other.slot.end, start, end)).forEach(other => {
                invitationReasons.push(msg('tvReasonInvitation', [other.name, other.dateText]));
            });
        }
        reasons.push(...invitationReasons);

        // The free hours: from the previous counted item or the arrival in town, to the next one or the departure
        const previous = counted.filter(span => !overlaps(span.start, span.end, start, end) && Math.max(span.end, span.start) <= start)
            .reduce((best, span) => !best || span.end > best.end ? span : best, null);
        const next = counted.filter(span => !overlaps(span.start, span.end, start, end) && span.start >= end)
            .reduce((best, span) => !best || span.start < best.start ? span : best, null);
        const stay = home || null;
        const beforeBound = Math.max(previous ? previous.end : -Infinity, stay ? stay.from : -Infinity);
        const afterBound = Math.min(next ? next.start : Infinity, stay ? stay.to : Infinity);
        const before = beforeBound === -Infinity ? Infinity : start - beforeBound;
        const after = afterBound === Infinity ? Infinity : afterBound - end;
        const beforeRef = !Number.isFinite(before) ? null
            : (previous && previous.end >= (stay ? stay.from : -Infinity) ? { item: previous.item, at: previous.end } : { arrival: stay.arrival, at: stay.from });
        const afterRef = !Number.isFinite(after) ? null
            : (next && next.start <= (stay ? stay.to : Infinity) ? { item: next.item, at: next.start } : { departure: stay.departure, at: stay.to });

        const tight = context.options.tv_tight_hours;
        let verdict = 'fits';
        if (reasons.length) verdict = 'clash';
        else if (tight > 0 && (before < tight || after < tight)) verdict = 'tight';

        return {
            verdict, reasons, conflicts, overlapping, stay, before, after, beforeRef, afterRef, localTime,
            onlyInvitations: reasons.length > 0 && reasons.length === invitationReasons.length,
        };
    }

    // ── Texts ──────────────────────────────────────────────────────────────

    /**
     * The free hours of a verdict: "3 h free before, 2 h after".
     *
     * @param {Object} result
     * @return {string}
     */
    function freeText(result) {
        const hours = value => formatNumber(Math.round(value * 10) / 10);
        const before = Number.isFinite(result.before);
        const after = Number.isFinite(result.after);
        if (before && after) return msg('tvFreeBoth', [hours(result.before), hours(result.after)]);
        if (before) return msg('tvFreeBefore', [hours(result.before)]);
        if (after) return msg('tvFreeAfter', [hours(result.after)]);
        return msg('tvFreeNone');
    }

    /**
     * The one-line sentence of a verdict: the slot times and the free hours, or the reasons.
     *
     * @param {Object} entry
     * @return {string}
     */
    function noteText(entry) {
        const result = entry.result;
        if (entry.error) return entry.error;
        if (result.verdict === 'clash') return result.reasons.join(' · ');
        const { format } = entry.context;
        const slot = entry.slot;
        return msg('tvNoteSlot', [format.formatTime(slot.local), format.formatTime(slot.local + slot.hours), freeText(result)]);
    }

    /**
     * The local date and time of an hour of the slot's city, or the open end of the schedule.
     *
     * @param {Object} entry
     * @param {number} hour
     * @param {boolean} isStart
     * @return {string}
     */
    function boundText(entry, hour, isStart) {
        if (!Number.isFinite(hour)) return msg(isStart ? 'tvOpenStart' : 'tvOpenEnd');
        const local = entry.context.localOf(entry.slot.city.id, hour);
        return local === null ? '?' : entry.context.format.formatDateTime(local);
    }

    // ── Layout A: badge and agenda pop-up ──────────────────────────────────

    /**
     * Builds the agenda pop-up of an entry.
     *
     * @param {Object} entry
     * @return {HTMLElement}
     */
    function agendaPopup(entry) {
        const { context, slot, result } = entry;
        const { format } = context;
        const box = el('div', `${PREFIX}-popup ${PREFIX}-skin-${entry.skin}`);
        box.appendChild(el('div', `${PREFIX}-popup-title`, msg('tvCityDate', [slot.city.name, format.formatDate(slot.local)])));

        const verdictLine = el('div', `${PREFIX}-popup-verdict`);
        verdictLine.append(pill(result.verdict), ' ');
        const sentences = {
            clash: () => result.reasons.join(' · '),
            tight: () => msg('tvVerdictTight', [formatNumber(context.options.tv_tight_hours)]),
            fits: () => msg('tvVerdictFits', [slot.city.name, format.formatTime(slot.local), format.formatTime(slot.local + slot.hours)]),
        };
        const sentence = el('span', `${PREFIX}-note-${result.verdict}`, sentences[result.verdict]());
        verdictLine.appendChild(sentence);
        box.appendChild(verdictLine);

        // From the arrival before the slot to the departure after it, or a day around the slot
        const from = result.stay && Number.isFinite(result.stay.from) ? result.stay.from : slot.start - 24;
        const to = result.stay && Number.isFinite(result.stay.to) ? result.stay.to : slot.end + 24;
        const lines = context.items.filter(item => item.absoluteHour !== null && item !== slot.own && item.absoluteHour >= from && item.absoluteHour <= to)
            .map(item => ({ at: item.absoluteHour, item }));
        lines.push({ at: slot.start, tv: true });
        lines.sort((a, b) => a.at - b.at || (a.tv ? -1 : 0));

        // In red: the items the slot overlaps, and the trips that take the band out of town during it
        const isLeaving = item => [BandSchedule.BUS_TYPES.leaves, BandSchedule.FLIGHT_TYPES.leaves].includes(item.type);
        const isArriving = item => [BandSchedule.BUS_TYPES.arrives, BandSchedule.FLIGHT_TYPES.arrives].includes(item.type);
        const isBad = item => result.overlapping.some(span => span.item === item)
            || (isLeaving(item) && item.absoluteHour >= slot.start && item.absoluteHour < slot.end)
            || (isArriving(item) && item.absoluteHour > slot.start && item.absoluteHour < slot.end);
        const agenda = el('div', `${PREFIX}-agenda`);
        lines.forEach(line => {
            const bad = line.item && isBad(line.item);
            const className = line.tv ? `${PREFIX}-line-tv` : (bad ? `${PREFIX}-line-bad` : '');
            const cells = line.tv
                ? [`${format.formatDateTime(slot.local)}`, msg('tvHours', [formatNumber(slot.hours)]), msg('tvSlotLabel', [entry.name])]
                : [line.item.dateTimeText, line.item.duration ? msg('tvHours', [formatNumber(line.item.duration)]) : '–', itemLabel(line.item)];
            cells.forEach(text => agenda.appendChild(el('div', className, text)));
        });
        box.appendChild(agenda);
        if (result.verdict !== 'clash') box.appendChild(el('div', `${PREFIX}-popup-footer`, freeText(result)));
        return box;
    }

    /**
     * Shows the badge of an entry under its date, with the agenda pop-up.
     *
     * @param {Object} entry
     */
    function renderBadge(entry) {
        const holder = el('div', `${PREFIX}-badge-cell ${PREFIX}-added`);
        const badge = pill(entry.error ? 'unknown' : entry.result.verdict);
        badge.id = `${PREFIX}-badge-${entry.index}`;
        holder.appendChild(badge);
        if (entry.error) holder.appendChild(el('div', `${PREFIX}-note-unknown`, entry.error));
        entry.row.cells[0].appendChild(holder);
        if (entry.error) return;

        // The pop-up box has the colours of the skin itself (see injectStyles())
        new PmPopup(`#${badge.id}`, {
            content: agendaPopup(entry).outerHTML,
            allowHTML: true,
            theme: 'transparent',
            placement: 'bottom-start',
            maxWidth: 440,
        });
    }

    // ── Layout B: before / after lines ─────────────────────────────────────

    /**
     * Builds the before / after lines of an entry.
     *
     * @param {Object} entry
     * @return {HTMLElement}
     */
    function inlineBox(entry) {
        const { context, slot, result } = entry;
        const { format } = context;
        const box = el('div', `${PREFIX}-box ${PREFIX}-skin-${entry.skin}`);
        const head = el('div', `${PREFIX}-head`);
        head.appendChild(pill(entry.error ? 'unknown' : result.verdict));
        box.appendChild(head);
        if (entry.error) {
            head.appendChild(el('span', `${PREFIX}-note-unknown`, entry.error));
            return box;
        }
        head.appendChild(el('span', '', result.stay
            ? msg('tvInCity', [slot.city.name, boundText(entry, result.stay.from, true), boundText(entry, result.stay.to, false)])
            : msg('tvCityDate', [slot.city.name, format.formatDate(slot.local)])));

        const tight = context.options.tv_tight_hours;
        const gapClass = hours => hours < 0 ? 'bad' : (tight > 0 && hours < tight ? 'warn' : 'ok');
        const lines = el('div', `${PREFIX}-lines`);
        const addLine = (tag, time, text, gap, className = '') => {
            const cells = [el('span', `${PREFIX}-tag`, tag), el('span', '', time), el('span', '', text), el('span', '', '')];
            if (gap !== null && gap !== undefined) {
                const hours = formatNumber(Math.round(Math.abs(gap) * 10) / 10);
                cells[3].textContent = gap < 0 ? msg('tvOverlapHours', [hours]) : msg('tvFreeHours', [hours]);
                cells[3].className = `${PREFIX}-gap-${gapClass(gap)}`;
            }
            cells.forEach(cell => {
                if (className) cell.classList.add(className);
                lines.appendChild(cell);
            });
        };
        // The time only on the day of the slot
        const when = local => Math.floor(local / 24) === Math.floor(slot.local / 24) ? format.formatTime(local) : format.formatDateTime(local);
        const itemWhen = item => {
            const local = format.parse(item.dateTimeText);
            return local === null ? item.dateTimeText : when(local);
        };
        const refText = ref => {
            if (ref.item) return [itemWhen(ref.item), itemLabel(ref.item)];
            const local = Number.isFinite(ref.at) ? context.localOf(slot.city.id, ref.at) : null;
            const time = local === null ? boundText(entry, ref.at, true) : when(local);
            if (ref.arrival) return [time, msg(ref.arrival.kind === 'flight' ? 'tvFlightArrives' : 'tvBusArrives', [slot.city.name])];
            return [time, msg(ref.departure && ref.departure.kind === 'flight' ? 'tvFlightLeaves' : 'tvBusLeaves', [slot.city.name])];
        };

        const overlapLines = result.overlapping.map(span => [itemWhen(span.item), itemLabel(span.item), span.start]);
        if (result.beforeRef) addLine(msg('tvLineBefore'), ...refText(result.beforeRef), result.before);
        else addLine(msg('tvLineBefore'), '', msg('tvNothingBefore'), null);
        overlapLines.filter(line => line[2] < slot.start).forEach(([time, text]) => addLine(msg('tvLineOverlap'), time, text, null, `${PREFIX}-line-bad`));
        addLine(msg('tvLineTv'), `${format.formatTime(slot.local)}–${format.formatTime(slot.local + slot.hours)}`, entry.name, null, `${PREFIX}-line-tv`);
        overlapLines.filter(line => line[2] >= slot.start).forEach(([time, text]) => addLine(msg('tvLineOverlap'), time, text, null, `${PREFIX}-line-bad`));
        if (result.afterRef) addLine(msg('tvLineAfter'), ...refText(result.afterRef), result.after);
        else addLine(msg('tvLineAfter'), '', msg('tvNothingAfter'), null);
        box.appendChild(lines);

        // The reasons that are not an overlapping item
        const others = result.reasons.slice(result.overlapping.length);
        if (others.length) box.appendChild(el('div', `${PREFIX}-note ${PREFIX}-note-clash`, others.join(' · ')));
        return box;
    }

    // ── Layout C: day timeline bar ─────────────────────────────────────────

    /**
     * Builds the timeline box of an entry: one 24-hour bar of the slot's day, two when the slot crosses midnight.
     *
     * @param {Object} entry
     * @return {HTMLElement}
     */
    function timelineBox(entry) {
        const { context, slot, result } = entry;
        const box = el('div', `${PREFIX}-box ${PREFIX}-skin-${entry.skin}`);
        const head = el('div', `${PREFIX}-head`);
        head.appendChild(pill(entry.error ? 'unknown' : result.verdict));
        box.appendChild(head);
        if (entry.error) {
            head.appendChild(el('span', `${PREFIX}-note-unknown`, entry.error));
            return box;
        }
        const { format } = context;
        head.appendChild(el('span', '', msg('tvCityDate', [slot.city.name, format.formatDate(slot.local)])));

        const firstDay = Math.floor(slot.local / 24) * 24;
        const lastDay = Math.floor((slot.local + slot.hours - 1e-6) / 24) * 24;
        const days = lastDay > firstDay ? [firstDay, lastDay] : [firstDay];
        days.forEach(day => box.appendChild(dayBar(entry, day, days.length > 1)));

        box.appendChild(el('div', `${PREFIX}-note ${PREFIX}-note-${result.verdict}`, noteText(entry)));
        return box;
    }

    /**
     * Builds the bar of one local day of the slot's city.
     *
     * @param {Object} entry
     * @param {number} day The local hour index of the day's 00:00
     * @param {boolean} labelled Whether to write the date above the bar
     * @return {HTMLElement}
     */
    function dayBar(entry, day, labelled) {
        const { context, slot, result } = entry;
        const cityId = slot.city.id;
        // The day on the absolute scale, with the offset of the slot (a daylight saving change inside the day is ignored)
        const dayStart = day - slot.offset;
        const dayEnd = dayStart + 24;
        const position = (from, to) => {
            const left = Math.max(0, Math.min(24, from - dayStart));
            const right = Math.max(0, Math.min(24, to - dayStart));
            return { left: `${left / 24 * 100}%`, width: `${(right - left) / 24 * 100}%`, visible: right > left || (from >= dayStart && from < dayEnd) };
        };
        const segment = (lane, className, from, to, title) => {
            const place = position(from, to);
            if (!place.visible) return;
            const node = el('div', `${PREFIX}-seg ${className}`);
            node.style.left = place.left;
            node.style.width = place.width;
            if (title) node.title = title;
            lane.appendChild(node);
        };

        const wrapper = el('div', `${PREFIX}-day`);
        if (labelled) wrapper.appendChild(el('div', `${PREFIX}-day-label`, context.format.formatDate(day)));
        const bar = el('div', `${PREFIX}-bar`);
        const band = el('div', `${PREFIX}-lane`);
        band.appendChild(el('span', `${PREFIX}-lane-label`, msg('tvLaneBand')));
        const tv = el('div', `${PREFIX}-lane ${PREFIX}-lane-tv`);
        tv.appendChild(el('span', `${PREFIX}-lane-label`, msg('tvLaneTv')));

        context.locations.forEach(location => {
            if (location.to <= dayStart || location.from >= dayEnd) return;
            const className = location.type === 'travel' ? `${PREFIX}-seg-travel` : (location.city === cityId ? `${PREFIX}-seg-city` : `${PREFIX}-seg-away`);
            const title = location.type === 'travel'
                ? (location.city ? msg('tvReasonTravelling', [context.cityName(location.city)]) : msg('tvReasonTravellingUnknown'))
                : context.cityName(location.city);
            segment(band, className, location.from, location.to, title);
        });
        context.items.filter(item => item.absoluteHour !== null && item !== slot.own
            && (item.type === 'UNKNOWN' || context.enabledTypes.includes(item.type)))
            .forEach(item => segment(band, `${PREFIX}-seg-item`, item.absoluteHour, item.absoluteHour + item.duration,
                `${item.dateTimeText} ${itemLabel(item)}`));
        segment(tv, `${PREFIX}-seg-slot`, slot.start, slot.end, entry.name);
        bar.append(band, tv);

        result.conflicts.forEach(conflict => {
            const place = position(conflict.from, conflict.to);
            if (!place.visible) return;
            const node = el('div', `${PREFIX}-overlap`);
            node.style.left = place.left;
            node.style.width = place.width;
            bar.appendChild(node);
        });
        wrapper.appendChild(bar);

        const ticks = el('div', `${PREFIX}-ticks`);
        ['00', '06', '12', '18', '24'].forEach((label, index) => {
            const tick = el('span', '', label);
            tick.style.left = `${index * 25}%`;
            ticks.appendChild(tick);
        });
        wrapper.appendChild(ticks);
        return wrapper;
    }

    /**
     * The legend of the timeline colours.
     *
     * @param {string} skin
     * @return {HTMLElement}
     */
    function legend(skin) {
        const box = el('div', `${PREFIX}-legend ${PREFIX}-skin-${skin} ${PREFIX}-added`);
        [['tvLegendCity', `${PREFIX}-seg-city`], ['tvLegendTravel', `${PREFIX}-seg-travel`], ['tvLegendAway', `${PREFIX}-seg-away`],
            ['tvLegendItem', `${PREFIX}-seg-item`], ['tvLegendSlot', `${PREFIX}-seg-slot`], ['tvLegendOverlap', `${PREFIX}-overlap`]].forEach(([key, className]) => {
            const item = el('span');
            const swatch = el('span', `${PREFIX}-swatch`);
            const fill = el('span', `${className.includes('overlap') ? '' : `${PREFIX}-seg `}${className}`);
            fill.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;';
            swatch.appendChild(fill);
            item.append(swatch, msg(key));
            box.appendChild(item);
        });
        return box;
    }

    // ── Rendering ──────────────────────────────────────────────────────────

    /**
     * Adds a full-width row right under the row of an entry. When the table is a working DataTable, the box goes in the
     * entry's info cell instead, so that a redraw does not drop it. The tables of this page have no thead: the DataTable
     * init of global-content-script.js fails on them half way, leaving plain tables that only look like DataTables.
     *
     * @param {Object} entry
     * @param {HTMLElement} content
     */
    function addUnderRow(entry, content) {
        const table = entry.table;
        const isDataTable = !!table.closest('.dataTables_wrapper') && typeof jQuery !== 'undefined' && jQuery.fn.dataTable
            && jQuery.fn.dataTable.isDataTable(table);
        if (isDataTable) {
            content.classList.add(`${PREFIX}-added`);
            entry.row.cells[1].appendChild(content);
            return;
        }
        const row = el('tr', `${PREFIX}-added ${PREFIX}-row`);
        const cell = el('td', `${PREFIX}-cell`);
        cell.colSpan = entry.row.cells.length;
        cell.appendChild(content);
        row.appendChild(cell);
        entry.row.parentNode.insertBefore(row, entry.row.nextSibling);
    }

    /**
     * Shows the verdict of an entry with the layout chosen in the options.
     *
     * @param {Object} entry
     * @param {string} layout
     */
    function renderEntry(entry, layout) {
        document.querySelectorAll(`[data-${PREFIX}-entry="${entry.index}"]`).forEach(node => node.remove());
        const mark = node => {
            node.setAttribute(`data-${PREFIX}-entry`, String(entry.index));
            return node;
        };
        if (layout === 'badge') {
            renderBadge(entry);
            entry.row.cells[0].querySelectorAll(`.${PREFIX}-badge-cell`).forEach(mark);
            return;
        }
        addUnderRow(entry, layout === 'inline' ? inlineBox(entry) : timelineBox(entry));
        const added = entry.row.nextSibling && entry.row.nextSibling.classList && entry.row.nextSibling.classList.contains(`${PREFIX}-row`)
            ? entry.row.nextSibling : entry.row.cells[1].lastChild;
        if (added) mark(added);
    }

    /**
     * Shows "Checking…" for an entry.
     *
     * @param {Object} entry
     * @param {string} layout
     */
    function renderChecking(entry, layout) {
        const holder = el('div', layout === 'badge' ? `${PREFIX}-badge-cell` : `${PREFIX}-box ${PREFIX}-skin-${entry.skin}`);
        holder.appendChild(pill('checking'));
        holder.setAttribute(`data-${PREFIX}-entry`, String(entry.index));
        if (layout === 'badge') {
            holder.classList.add(`${PREFIX}-added`);
            entry.row.cells[0].appendChild(holder);
        } else {
            addUnderRow(entry, holder);
            const added = entry.row.nextSibling;
            if (added && added.classList && added.classList.contains(`${PREFIX}-row`)) added.setAttribute(`data-${PREFIX}-entry`, String(entry.index));
        }
    }

    /**
     * The summary line: "2 invitations: 1 fits, 1 clash".
     *
     * @param {Object[]} invitations
     * @return {string}
     */
    function summaryText(invitations) {
        const counts = {};
        invitations.forEach(entry => {
            const verdict = entry.error ? 'unknown' : entry.result.verdict;
            counts[verdict] = (counts[verdict] || 0) + 1;
        });
        const keys = { fits: 'tvSummaryFits', tight: 'tvSummaryTight', clash: 'tvSummaryClash', unknown: 'tvSummaryUnknown' };
        const details = VERDICTS.filter(verdict => counts[verdict]).map(verdict => msg(keys[verdict], [formatNumber(counts[verdict])]));
        return invitations.length === 1
            ? msg('tvSummaryOne', [details.join(', ')])
            : msg('tvSummaryMany', [formatNumber(invitations.length), details.join(', ')]);
    }

    /**
     * Asks the player which 12-hour clock word means afternoon, above the invitations table, and reloads the page with
     * the answer.
     *
     * @param {GameTimeFormat} format
     * @param {Element} anchor The element to put the question before
     * @param {string} skin
     */
    function askMeridiem(format, anchor, skin) {
        const box = el('div', `${PREFIX}-question ${PREFIX}-skin-${skin} ${PREFIX}-added`);
        const words = format.words;
        const answer = async (am, pm) => {
            box.querySelectorAll('input').forEach(button => { button.disabled = true; });
            await GameTimeFormat.saveMeridiem({ am, pm });
            window.location.reload();
        };
        const button = (label, onClick) => {
            const node = el('input', 'round');
            node.type = 'button';
            node.value = label;
            node.addEventListener('click', onClick);
            return node;
        };
        if (words.length >= 2) {
            box.append(el('strong', '', msg('tvMeridiemQuestionTwo')), ' ');
            words.slice(0, 2).forEach((word, index) => {
                const other = words[1 - index];
                box.append(button(word, () => answer(other, word)), ' ');
            });
        } else {
            // A 12-hour clock is only told by its word: there is always one
            box.append(el('strong', '', msg('tvMeridiemQuestionOne', [words[0]])), ' ',
                button(msg('tvMeridiemMorning'), () => answer(words[0], null)), ' ',
                button(msg('tvMeridiemAfternoon'), () => answer(null, words[0])));
        }
        anchor.parentNode.insertBefore(box, anchor);
    }

    /**
     * Adds the "Select clashes" button next to Decline / Accept: it ticks the invitations that clash with the schedule.
     *
     * @param {Object[]} invitations
     */
    function addSelectClashes(invitations) {
        const decline = document.querySelector(`#ppm-content ${DECLINE_BUTTON_CSS}`);
        if (!decline) return;
        const targets = invitations.filter(entry => !entry.error && entry.result.verdict === 'clash' && !entry.result.onlyInvitations);
        const button = el('input', `round ${PREFIX}-added`);
        button.type = 'button';
        button.value = msg('tvSelectClashes');
        button.title = targets.length ? msg('tvSelectClashesTitle') : msg('tvSelectClashesNone');
        button.disabled = !targets.length;
        button.addEventListener('click', () => {
            targets.forEach(entry => {
                if (!entry.checkbox.checked) entry.checkbox.click();
            });
        });
        decline.parentNode.insertBefore(button, decline);
        decline.parentNode.insertBefore(document.createTextNode(' '), decline);
    }

    /**
     * The skin of the game: retro, default or dark.
     *
     * @return {string}
     */
    function currentSkin() {
        const theme = Utils.getPopupTheme().DATA_THEME;
        return ['dark', 'default', 'retro'].includes(theme) ? theme : 'retro';
    }

    // ── Main ───────────────────────────────────────────────────────────────

    /**
     * Reads the band's ID from the General information link of the side menu.
     *
     * @return {number|null}
     */
    function readArtistId() {
        for (const link of new CssSelectorHelper(SIDEMENU_ARTIST_LINK_CSS).getAll()) {
            const match = ARTIST_PAGE_RE.exec(link.pathname);
            if (match) return Number(match[1]);
        }
        return null;
    }

    /**
     * Checks the page.
     *
     * @param {Object} options
     */
    async function run(options) {
        const artistId = readArtistId();
        if (!artistId) return;
        // The page of another band: its schedule is not ours to check
        if (!new CssSelectorHelper(SCHEDULE_LINK_CSS).exists()) return;
        const page = readPage();
        const layout = ['badge', 'inline', 'timeline'].includes(options.tv_layout) ? options.tv_layout : OPTION_DEFAULTS.tv_layout;
        const skin = currentSkin();
        const entries = page.entries.filter(entry => entry.kind === 'invitation' || options.tv_annotate_scheduled);
        if (!entries.length) return;

        injectStyles();
        entries.forEach((entry, index) => {
            entry.index = index;
            entry.skin = skin;
            renderChecking(entry, layout);
        });
        const invitations = entries.filter(entry => entry.kind === 'invitation');

        let summary = null;
        if (options.tv_summary && page.invitationsTable && invitations.length) {
            summary = el('p', `${PREFIX}-summary ${PREFIX}-added`);
            summary.appendChild(pill('checking'));
            page.invitationsTable.parentNode.insertBefore(summary, page.invitationsTable);
        }

        let context = null;
        try {
            context = await readContext(artistId, options);
        } catch (error) {
            const reason = error instanceof CantCheck ? error.message : msg('tvCantError', [String(error && error.message || error)]);
            if (!(error instanceof CantCheck)) Logger.error(`${LOG_LABEL} failed`, error);
            entries.forEach(entry => { entry.error = reason; });
        }

        if (context) {
            // The slots first: the invitations are checked against each other
            for (const entry of entries) {
                entry.context = context;
                try {
                    entry.slot = await slotOf(context, entry);
                } catch (error) {
                    if (!(error instanceof CantCheck)) Logger.error(`${LOG_LABEL}: unable to check ${entry.name}`, error);
                    entry.error = error instanceof CantCheck ? error.message : msg('tvCantError', [String(error && error.message || error)]);
                }
            }
            entries.forEach(entry => {
                if (entry.error) return;
                try {
                    entry.result = verdictOf(context, entry, invitations);
                } catch (error) {
                    if (!(error instanceof CantCheck)) Logger.error(`${LOG_LABEL}: unable to check ${entry.name}`, error);
                    entry.error = error instanceof CantCheck ? error.message : msg('tvCantError', [String(error && error.message || error)]);
                }
            });
            if (!context.format.meridiemKnown) {
                const anchor = page.invitationsTable || page.scheduledTable;
                if (anchor) askMeridiem(context.format, summary || anchor, skin);
            }
        }

        entries.forEach(entry => renderEntry(entry, layout));
        if (summary) summary.replaceChildren(document.createTextNode(summaryText(invitations)));
        if (options.tv_select_clashes && invitations.length) addSelectClashes(invitations);
        if (layout === 'timeline') {
            const table = page.invitationsTable && invitations.length ? page.invitationsTable : page.scheduledTable;
            if (table) table.parentNode.insertBefore(legend(skin), table.nextSibling);
        }
    }

    chrome.storage.sync.get(OPTION_DEFAULTS, options => {
        if (!options.tv_enable) return;
        const tight = parseInt(options.tv_tight_hours, 10);
        options.tv_tight_hours = Number.isNaN(tight) ? OPTION_DEFAULTS.tv_tight_hours : Math.min(12, Math.max(0, tight));
        const start = () => run(options).catch(error => Logger.error(`${LOG_LABEL} failed`, error));
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
        else start();
    });

    // The page shows the options of when it was loaded: a change reloads it
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'sync' && Utils.getChangedOptions(changes, OPTION_DEFAULTS).length) window.location.reload();
    });
})();
