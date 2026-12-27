/**
 * Plans the tour bus trips between the commitments of a schedule, and matches them with the transports already booked.
 * Every hour is on the absolute scale of the schedule sort keys; local times come from an offsetOf callback:
 * (local hour index) = (absolute hour) + offsetOf(cityId, absolute hour).
 *
 * @class TourPlanner
 */
class TourPlanner {

    // Item types that are commitments when their option is on; shows and the unknown types always are
    static OPTIONAL_TYPES = {
        tb_batch_commit_tv: ['TV_SHOW'],
        tb_batch_commit_jam: ['JAM_SESSION'],
        tb_batch_commit_recording: ['RECORDING_SESSION'],
        tb_batch_commit_video: ['VIDEO_SESSION'],
        // Spelled as ScheduleItem does
        tb_batch_commit_release_party: ['RELASE_PARTY'],
        // Each row of a flight, its departure and its arrival, is a commitment of its own
        tb_batch_commit_flight: ['FLIGHT_DEPARTURE', 'FLIGHT_ARRIVAL'],
        tb_batch_commit_manual: ['MANUAL_ENTRY'],
    };

    /**
     * Gets the commitments of a schedule: the items the bus cannot travel during, and whose city the band must be in.
     *
     * @static
     * @param {ScheduleItem[]} items
     * @param {string[]} enabledTypes The optional types switched on
     * @return {Array<{item: ScheduleItem, city: number, start: number, end: number}>} In time order
     * @memberof TourPlanner
     */
    static commitmentsOf(items, enabledTypes) {
        return items
            .filter(item => item.absoluteHour !== null && item.cityId
                && (item.type === 'SHOW' || item.type === 'UNKNOWN' || enabledTypes.includes(item.type)))
            // A row without a duration ("-") lasts 0 hours
            .map(item => ({ item, city: item.cityId, start: item.absoluteHour, end: item.absoluteHour + item.duration }))
            .sort((a, b) => a.start - b.start || a.end - b.end);
    }

    /**
     * Pairs the "transport leaves town" and "transport arrives" rows of a schedule (see BandSchedule.transportsOf()).
     *
     * @static
     * @param {ScheduleItem[]} items
     * @return {Array<{leaves: ScheduleItem|null, arrives: ScheduleItem|null}>} In time order
     * @memberof TourPlanner
     */
    static transportsOf(items) {
        return BandSchedule.transportsOf(items);
    }

    /**
     * Tells if a transport already left and has not arrived yet (see BandSchedule.isTravelling()).
     *
     * @static
     * @param {{leaves: ScheduleItem|null, arrives: ScheduleItem|null}} transport
     * @param {number} now
     * @return {boolean}
     * @memberof TourPlanner
     */
    static isTravelling(transport, now) {
        return BandSchedule.isTravelling(transport, now);
    }

    /**
     * Plans one trip for each pair of consecutive commitments in different cities, from the vehicle's position through
     * the commitments of the horizon and up to the first commitment after it.
     *
     * @static
     * @param {Object} input
     * @param {Array<{item: ScheduleItem, city: number, start: number, end: number}>} input.commitments In time order
     * @param {number} input.now
     * @param {number} input.horizonEnd
     * @param {{city: number, hour: number}} input.start Where the vehicle is, and the first whole hour it can leave
     * @param {Object<number, Object<number, number|null>>} input.routes Hours of each route, by departure and arrival city
     * @param {number} input.minAfter Hours between the end of a commitment and a departure
     * @param {number} input.minBefore Hours between an arrival and the next commitment
     * @param {string} input.strategy earliest, latest or middle
     * @param {{from: number, to: number}|null} input.avoid Departure hours to avoid (departure city local time, to excluded)
     * @param {function(number, number): (number|null)} input.offsetOf
     * @return {{considered: Object[], trips: Object[], flags: Object[], warnings: Object[], managedUntil: number}}
     *   flags: the gaps without a trip (code notFeasible, routeUnknown, routeRefused or noOffset);
     *   managedUntil: the transports leaving after now and up to this hour are matched with the plan
     * @memberof TourPlanner
     */
    static plan({ commitments, now, horizonEnd, start, routes, minAfter, minBefore, strategy, avoid, offsetOf }) {
        const upcoming = commitments.filter(commitment => commitment.end > now);
        const inside = upcoming.filter(commitment => commitment.start <= horizonEnd);
        const after = upcoming.find(commitment => commitment.start > horizonEnd) || null;
        const considered = after ? [...inside, after] : inside;

        const trips = [];
        const flags = [];
        // No commitment: the vehicle's position, where "min hours after" does not apply
        let previous = { city: start.city, end: start.hour, commitment: null };
        let leadsAfter = false;

        considered.forEach(next => {
            if (next.city === previous.city) {
                previous = { city: next.city, end: Math.max(previous.end, next.end), commitment: next };
                return;
            }

            const gap = { from: previous.city, to: next.city, after: previous.commitment, before: next };
            if (next === after) leadsAfter = true;
            const hours = routes[previous.city] ? routes[previous.city][next.city] : undefined;

            if (hours === undefined || hours === null) {
                flags.push({ ...gap, code: hours === null ? 'routeRefused' : 'routeUnknown' });
            } else {
                // Never before the vehicle is available (it can still be travelling when a commitment ends)
                const earliest = Math.max(previous.commitment ? previous.end + minAfter : previous.end, start.hour);
                const latest = next.start - minBefore - hours;
                const allowed = [];
                let offsetMissing = false;
                for (let hour = earliest; hour <= latest; hour++) {
                    if (avoid) {
                        const offset = offsetOf(previous.city, hour);
                        if (offset === null) {
                            offsetMissing = true;
                            break;
                        }
                        if (TourPlanner.inWindow(TourPlanner.hourOfDay(hour + offset), avoid.from, avoid.to)) continue;
                    }
                    allowed.push(hour);
                }

                const departure = allowed.length ? TourPlanner.pick(allowed, strategy) : null;
                const departureOffset = departure === null ? null : offsetOf(previous.city, departure);
                if (offsetMissing || (departure !== null && departureOffset === null)) {
                    flags.push({ ...gap, code: 'noOffset', hours });
                } else if (departure === null) {
                    flags.push({ ...gap, code: 'notFeasible', hours });
                } else {
                    const arrival = departure + hours;
                    const arrivalOffset = offsetOf(next.city, arrival);
                    trips.push({
                        ...gap, hours, departure, arrival,
                        localDeparture: departure + departureOffset,
                        localArrival: arrivalOffset === null ? null : arrival + arrivalOffset,
                    });
                }
            }
            previous = { city: next.city, end: next.end, commitment: next };
        });

        const warnings = considered.filter(commitment => commitment.item.type === 'UNKNOWN')
            .map(commitment => ({ code: 'unknownType', commitment }));

        // When a trip leads to the first commitment after the horizon, the transports leaving before it are managed too
        return { considered, trips, flags, warnings, managedUntil: leadsAfter ? after.start : horizonEnd };
    }

    /**
     * Matches the planned trips with the transports of the schedule. A transport is kept only when it is identical to a
     * planned trip (same cities and departure hour); every other transport that leaves after now and up to managedUntil
     * is cancelled, whoever booked it, and every planned trip that is not there is booked. A transport that already
     * left is never touched.
     *
     * @static
     * @param {Object[]} trips
     * @param {Array<{leaves: ScheduleItem|null, arrives: ScheduleItem|null}>} transports
     * @param {number} now
     * @param {number} managedUntil
     * @return {{keep: Array<{trip: Object, transport: Object}>, cancel: Object[], book: Object[]}}
     *   A trip to book that links the same cities as a transport to cancel gets it as its "replaces" property
     * @memberof TourPlanner
     */
    static reconcile(trips, transports, now, managedUntil) {
        const managed = transports.filter(transport => transport.leaves
            && transport.leaves.absoluteHour > now && transport.leaves.absoluteHour <= managedUntil);
        const kept = new Set();
        const keep = [];
        const book = [];

        trips.forEach(trip => {
            const same = managed.find(transport => !kept.has(transport) && transport.arrives
                && transport.leaves.cityId === trip.from && transport.arrives.cityId === trip.to
                && transport.leaves.absoluteHour === trip.departure);
            if (same) {
                kept.add(same);
                keep.push({ trip, transport: same });
            } else {
                book.push(trip);
            }
        });

        const cancel = managed.filter(transport => !kept.has(transport));
        const replaced = new Set();
        book.forEach(trip => {
            const old = cancel.find(transport => !replaced.has(transport) && transport.arrives
                && transport.leaves.cityId === trip.from && transport.arrives.cityId === trip.to);
            if (old) {
                replaced.add(old);
                trip.replaces = old;
            }
        });
        return { keep, cancel, book };
    }

    /**
     * Picks a departure hour among the allowed ones.
     *
     * @static
     * @param {number[]} hours In ascending order, at least one
     * @param {string} strategy earliest, latest or middle
     * @return {number}
     * @memberof TourPlanner
     */
    static pick(hours, strategy) {
        if (strategy === 'latest') return hours[hours.length - 1];
        // The middle of the hours left, the earlier one of two
        if (strategy === 'middle') return hours[Math.floor((hours.length - 1) / 2)];
        return hours[0];
    }

    /**
     * @static
     * @param {number} localHour A local hour index
     * @return {number} The hour of the day, 0-23
     * @memberof TourPlanner
     */
    static hourOfDay(localHour) {
        return ((Math.floor(localHour) % 24) + 24) % 24;
    }

    /**
     * Tells if an hour of the day is in a window that can wrap past midnight.
     *
     * @static
     * @param {number} hour 0-23
     * @param {number} from Included
     * @param {number} to Excluded; the same as from means an empty window
     * @return {boolean}
     * @memberof TourPlanner
     */
    static inWindow(hour, from, to) {
        if (from === to) return false;
        return from < to ? hour >= from && hour < to : hour >= from || hour < to;
    }
}

/**
 * The batch scheduler box of the Artist Schedule page. It plans the tour bus trips of the next days with TourPlanner
 * and the route durations of BUS_SCHEDULE_HELPER_DB (features/bus-schedule-helper-data.js), shows the transports to
 * book, cancel and keep, and applies them: cancellations first, then bookings in time order.
 *
 * "Now" is the local time written on the City page of the city of the first schedule row, converted with that row's
 * offset. The offset of a city is (local time - sort key) of its schedule row closest in time or, for a city with no
 * row, the difference between its City page local time and now. Bookings and cancellations replay the page form, always
 * the one of the latest page, and their result is checked with the schedule rows.
 *
 * @class BatchScheduler
 */
class BatchScheduler {

    static BOX_ID = 'pm-tour-bus-batch-scheduler';
    static LOG_LABEL = 'Tour Bus Batch Scheduler';
    static SCHEDULE_PATH = BandSchedule.SCHEDULE_PATH;
    static PREFERENCES_PATH = '/World/Popmundo.aspx/Artist/Preferences';
    static ARTIST_ID_RE = /\/Artist\/Schedule\/(\d+)/;
    static SCHEDULE_TABLE_CSS = 'table#tableschedule';
    static DEPARTURE_CITY_CSS = "select[name$='ddlDepartureCity']";
    static ARRIVAL_CITY_CSS = "select[name$='ddlArrivalCity']";
    static BOOK_BUTTON_CSS = "input[name$='btnBookTransport']";
    static PREFERENCE_SELECT_CSS = "select[name$='ddlPreferenceOptions']";
    static PREFERENCE_BUTTON_CSS = "input[name$='btnSetPreference']";
    // Values of the "Automatic Transport Movement" select of the Preferences page
    static AUTO_MOVE_INACTIVE = '20';
    static AUTO_MOVE_ACTIVE = '22';

    static OPTION_DEFAULTS = {
        tb_batch_enable: true,
        tb_batch_mode: 'preview',
        tb_batch_days: 14,
        tb_batch_strategy: 'earliest',
        tb_batch_min_after: 2,
        tb_batch_min_before: 1,
        tb_batch_avoid_enable: false,
        tb_batch_avoid_from: 0,
        tb_batch_avoid_to: 6,
        tb_batch_commit_tv: true,
        tb_batch_commit_jam: true,
        tb_batch_commit_recording: true,
        tb_batch_commit_video: true,
        tb_batch_commit_release_party: true,
        tb_batch_commit_flight: true,
        tb_batch_commit_manual: true,
        tb_batch_view_route: true,
        tb_batch_view_itinerary: true,
        tb_batch_view_table: false,
        tb_batch_hide_notifications: true,
        tb_batch_auto_reload: true,
    };

    // The tags of the plan views: message of the tag and color ("r, g, b")
    static VIEW_ACTIONS = {
        book: { badge: 'tbBatchBadgeBook', color: '40, 167, 69' },
        cancel: { badge: 'tbBatchBadgeCancel', color: '220, 53, 69' },
        keep: { badge: 'tbBatchBadgeKeep', color: '128, 128, 128' },
        gap: { badge: 'tbBatchBadgeGap', color: '230, 145, 0' },
    };
    // Rows added to the schedule table of the page by the table view (skipped by ScheduleList), rows marked by it, marks
    // ScheduleList skips these rows
    static PREVIEW_ROW_CLASS = ScheduleList.ADDED_ROW_CLASS;
    static MARKED_ROW_CLASS = 'pm-batch-marked-row';
    static MARK_CLASS = 'pm-batch-mark';
    // The summary of an Apply, kept in sessionStorage for the page that the automatic reload loads in the same tab
    static LAST_APPLY_KEY = 'pm-tour-bus-batch-last-apply';
    static LAST_APPLY_MAX_AGE = 10 * 60 * 1000;

    #artistId;
    #options;
    // The last plan, until it is applied
    #plan = null;
    #box;
    #planButton;
    #applyButton = null;
    #reloadButton;
    // True once the current action has started to apply a plan
    #applyStarted = false;
    #autoMove;
    #status;
    #progress;
    #output;

    /**
     * Adds the box right above the schedule table, when transports can be booked from the page. The developer-only
     * crawler box, when there is one, goes above it.
     *
     * @static
     * @param {Object} items The options, as read from chrome.storage.sync with OPTION_DEFAULTS
     * @memberof BatchScheduler
     */
    static inject(items) {
        if (new CssSelectorHelper(`#${BatchScheduler.BOX_ID}`).exists()) return;

        const table = new CssSelectorHelper(BatchScheduler.SCHEDULE_TABLE_CSS).getSingle();
        const match = BatchScheduler.ARTIST_ID_RE.exec(location.pathname);
        if (!table || !match || !canBookTransports()) return;

        const scheduler = new BatchScheduler(Number(match[1]), BatchScheduler.readOptions(items));
        table.parentNode.insertBefore(scheduler.#box, table);
    }

    /**
     * Checks the options and keeps them in their ranges.
     *
     * @static
     * @param {Object} items
     * @return {{mode: string, days: number, strategy: string, minAfter: number, minBefore: number,
     *   avoid: {from: number, to: number}|null, enabledTypes: string[], views: {route: boolean, itinerary: boolean, table: boolean},
     *   hideNotifications: boolean, autoReload: boolean}}
     * @memberof BatchScheduler
     */
    static readOptions(items) {
        const defaults = BatchScheduler.OPTION_DEFAULTS;
        const integer = (key, min, max) => {
            const value = parseInt(items[key], 10);
            return isNaN(value) ? defaults[key] : Math.min(max, Math.max(min, value));
        };
        return {
            mode: items.tb_batch_mode === 'apply' ? 'apply' : 'preview',
            days: integer('tb_batch_days', 1, 60),
            strategy: ['earliest', 'latest', 'middle'].includes(items.tb_batch_strategy) ? items.tb_batch_strategy : defaults.tb_batch_strategy,
            minAfter: integer('tb_batch_min_after', 0, 12),
            minBefore: integer('tb_batch_min_before', 0, 12),
            avoid: items.tb_batch_avoid_enable ? { from: integer('tb_batch_avoid_from', 0, 23), to: integer('tb_batch_avoid_to', 0, 23) } : null,
            enabledTypes: Object.entries(TourPlanner.OPTIONAL_TYPES).filter(([key]) => items[key]).flatMap(([, types]) => types),
            views: { route: !!items.tb_batch_view_route, itinerary: !!items.tb_batch_view_itinerary, table: !!items.tb_batch_view_table },
            hideNotifications: !!items.tb_batch_hide_notifications,
            autoReload: !!items.tb_batch_auto_reload,
        };
    }

    /**
     * Builds the box.
     *
     * @param {number} artistId
     * @param {Object} options From readOptions()
     * @memberof BatchScheduler
     */
    constructor(artistId, options) {
        const { el, createButton } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        this.#artistId = artistId;
        this.#options = options;

        this.#box = el('div');
        this.#box.className = 'box';
        this.#box.id = BatchScheduler.BOX_ID;
        this.#box.appendChild(el('h2', msg('tbBatchTitle')));
        this.#box.appendChild(el('p', `${msg('tbBatchInfo', [String(options.days)])} `
            + msg(options.mode === 'apply' ? 'tbBatchInfoApply' : 'tbBatchInfoPreview')));

        this.#autoMove = el('div');
        this.#box.appendChild(this.#autoMove);

        const buttons = el('p');
        if (options.mode === 'apply') {
            this.#planButton = createButton(msg('tbBatchPlanAndApply'));
            buttons.append(this.#planButton);
        } else {
            this.#planButton = createButton(msg('tbBatchPlan'));
            this.#applyButton = createButton(msg('tbBatchApply'));
            this.#applyButton.disabled = true;
            buttons.append(this.#planButton, ' ', this.#applyButton);
        }
        this.#reloadButton = createButton(msg('tbBatchReload'));
        this.#reloadButton.style.display = 'none';
        buttons.append(' ', this.#reloadButton);
        this.#box.appendChild(buttons);

        this.#status = el('p');
        this.#progress = el('div');
        this.#output = el('div');
        this.#box.append(this.#status, this.#progress, this.#output);
        // After the automatic reload: what the Apply before it did
        const lastApply = BatchScheduler.#takeLastApply(artistId);
        if (lastApply) this.#status.textContent = msg('tbBatchLastApply', [lastApply]);

        this.#planButton.addEventListener('click', () => this.#run(async () => {
            this.#plan = await this.#makePlan();
            if (options.mode === 'apply' && BatchScheduler.#hasChanges(this.#plan)) {
                const plan = this.#plan;
                this.#plan = null;
                await this.#apply(plan);
            } else {
                this.#showPlan(this.#plan);
            }
        }));
        if (this.#applyButton) {
            this.#applyButton.addEventListener('click', () => this.#run(async () => {
                const plan = this.#plan;
                // A plan is applied once
                this.#plan = null;
                await this.#apply(plan);
            }));
        }
        this.#reloadButton.addEventListener('click', () => location.reload());
    }

    /**
     * @static
     * @param {string} key
     * @param {string[]} [substitutions]
     * @return {string}
     */
    static #msg(key, substitutions) {
        return chrome.i18n.getMessage(key, substitutions);
    }

    /**
     * @static
     * @param {number} number
     * @return {string}
     */
    static #formatNumber(number) {
        return Number(number).toLocaleString(chrome.i18n.getUILanguage());
    }

    /**
     * @static
     * @param {Object} plan
     * @return {boolean} True when the plan books or cancels something
     */
    static #hasChanges(plan) {
        return plan.book.length + plan.cancel.length > 0;
    }

    /**
     * Runs an action with the buttons disabled; Apply is enabled afterwards only for a plan that changes something.
     *
     * @param {function(): Promise<void>} action
     */
    async #run(action) {
        const buttons = [this.#planButton, this.#applyButton].filter(Boolean);
        this.#applyStarted = false;
        await DbBuilderHelper.runExclusive(buttons, this.#status, action, BatchScheduler.LOG_LABEL);
        if (this.#applyStarted && this.#options.autoReload) {
            // The summary, or the error that stopped Apply, is shown again after the reload
            buttons.forEach(button => { button.disabled = true; });
            BatchScheduler.#saveLastApply(this.#artistId, this.#status.textContent);
            location.reload();
            return;
        }
        if (this.#applyButton) this.#applyButton.disabled = !(this.#plan && BatchScheduler.#hasChanges(this.#plan));
    }

    /**
     * Keeps the summary of an Apply for the next page of this tab.
     *
     * @static
     * @param {number} artistId
     * @param {string} text
     */
    static #saveLastApply(artistId, text) {
        try {
            sessionStorage.setItem(BatchScheduler.LAST_APPLY_KEY, JSON.stringify({ artistId, text, time: Date.now() }));
        } catch (error) {
            Logger.warn(`${BatchScheduler.LOG_LABEL}: the summary of Apply cannot be kept`, error);
        }
    }

    /**
     * Takes the summary of the last Apply of this artist, kept by #saveLastApply(), if it is recent.
     *
     * @static
     * @param {number} artistId
     * @return {string|null}
     */
    static #takeLastApply(artistId) {
        let saved = null;
        try {
            saved = JSON.parse(sessionStorage.getItem(BatchScheduler.LAST_APPLY_KEY));
        } catch (error) {
            saved = null;
        }
        if (!saved || saved.artistId !== artistId) return null;
        sessionStorage.removeItem(BatchScheduler.LAST_APPLY_KEY);
        return saved.text && Date.now() - saved.time <= BatchScheduler.LAST_APPLY_MAX_AGE ? String(saved.text) : null;
    }

    /**
     * Reads the Schedule page, fresh.
     *
     * @param {Object} [fetchOptions] For a POST
     * @return {Promise<Document>}
     * @throws {Error} When the game returns another page (e.g. after a logout)
     */
    async #fetchSchedule(fetchOptions) {
        const doc = await DbBuilderHelper.fetchDocument(`${BatchScheduler.SCHEDULE_PATH}/${this.#artistId}`, fetchOptions);
        if (!canBookTransports(doc)) throw new Error(BatchScheduler.#msg('tbBatchPageLost'));
        return doc;
    }

    /**
     * Posts the form of a Schedule page with some fields set.
     *
     * @param {Document} doc The latest Schedule page
     * @param {Object<string, string>} fields
     * @return {Promise<Document>} The Schedule page returned by the game
     */
    async #post(doc, fields) {
        const form = new CssSelectorHelper(DbBuilderHelper.FORM_SELECTOR, doc).getSingle();
        const body = new URLSearchParams(new FormData(form));
        Object.entries(fields).forEach(([name, value]) => body.set(name, value));
        return this.#fetchSchedule({ method: 'POST', body });
    }

    /**
     * Gets the date and time format of the account (GameTimeFormat), checked on the booking form of a Schedule page:
     * when the cached format does not read it, e.g. after a change of Formatting Country made elsewhere, it is learnt
     * again once.
     *
     * @param {Document} doc
     * @return {Promise<GameTimeFormat>}
     * @throws {Error} With the message to show
     */
    static async #loadFormat(doc) {
        const msg = BatchScheduler.#msg;
        try {
            let format = await GameTimeFormat.load({ doc });
            if (!format.readsBookingForm(doc)) format = await GameTimeFormat.load({ doc, refresh: true });
            if (!format.readsBookingForm(doc)) throw new GameTimeFormatError('unknownDate', format.data.date);
            return format;
        } catch (error) {
            throw new Error(msg('tbBatchDateFormat', [String(error && error.message || error)]));
        }
    }

    /**
     * Reads the "Automatic Transport Movement" preference of the band.
     *
     * @return {Promise<{doc: Document, select: HTMLSelectElement, active: boolean}|null>} null when it is not found
     */
    async #readAutoMove() {
        const doc = await DbBuilderHelper.fetchDocument(`${BatchScheduler.PREFERENCES_PATH}/${this.#artistId}`);
        // Found by its options: the index of its box can change
        const select = Array.from(new CssSelectorHelper(BatchScheduler.PREFERENCE_SELECT_CSS, doc).getAll()).find(node => {
            const values = Array.from(node.options).map(option => option.value);
            return values.includes(BatchScheduler.AUTO_MOVE_INACTIVE) && values.includes(BatchScheduler.AUTO_MOVE_ACTIVE);
        });
        return select ? { doc, select, active: select.value === BatchScheduler.AUTO_MOVE_ACTIVE } : null;
    }

    /**
     * Sets "Automatic Transport Movement" to Inactive with the form of the Preferences page, and reads it again.
     *
     * @return {Promise<boolean>} True when it is Inactive
     */
    async #setAutoMoveInactive() {
        const state = await this.#readAutoMove();
        if (!state) return false;

        if (state.active) {
            const box = new CssSelectorHelper('div.box').getClosest(state.select);
            const button = box ? new CssSelectorHelper(BatchScheduler.PREFERENCE_BUTTON_CSS, box).getSingle() : null;
            const form = new CssSelectorHelper(DbBuilderHelper.FORM_SELECTOR, state.doc).getSingle();
            if (!button || !form) return false;

            const body = new URLSearchParams(new FormData(form));
            body.set(state.select.name, BatchScheduler.AUTO_MOVE_INACTIVE);
            body.set(button.name, button.value);
            await DbBuilderHelper.fetchDocument(`${BatchScheduler.PREFERENCES_PATH}/${this.#artistId}`, { method: 'POST', body });
        }

        const check = await this.#readAutoMove();
        return !!check && !check.active;
    }

    /**
     * Warns when "Automatic Transport Movement" is Activated, with a button that sets it to Inactive.
     */
    async #showAutoMove() {
        const { el, createButton } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        this.#autoMove.replaceChildren();

        let state = null;
        try {
            state = await this.#readAutoMove();
        } catch (error) {
            Logger.warn(`${BatchScheduler.LOG_LABEL}: unable to read the Automatic Transport Movement preference`, error);
        }
        if (!state || !state.active) return;

        const paragraph = el('p');
        const button = createButton(msg('tbBatchSetInactive'));
        paragraph.append(el('strong', msg('tbBatchWarnAutoMove')), ' ', button);
        this.#autoMove.appendChild(paragraph);
        button.addEventListener('click', () => DbBuilderHelper.runExclusive([button], this.#status, async () => {
            if (await this.#setAutoMoveInactive()) {
                paragraph.replaceChildren(el('span', msg('tbBatchAutoMoveInactive')));
            } else {
                this.#status.textContent = msg('tbBatchAutoMoveFailed');
            }
        }, BatchScheduler.LOG_LABEL));
    }

    /**
     * Reads the schedule, the vehicle and the current time, and plans the trips.
     *
     * @return {Promise<Object>} The plan
     * @throws {Error} With the message to show, when nothing can be planned
     */
    async #makePlan() {
        const msg = BatchScheduler.#msg;
        this.#progress.replaceChildren();
        this.#output.replaceChildren();
        this.#reloadButton.style.display = 'none';

        this.#status.textContent = msg('tbBatchReadingSchedule');
        const doc = await this.#fetchSchedule();
        const format = await BatchScheduler.#loadFormat(doc);
        const items = ScheduleList.fromDocument(doc).scheduleItems;
        const optionsOf = selector => Array.from(new CssSelectorHelper('option', new CssSelectorHelper(selector, doc).getSingle()).getAll());
        const cityNames = new Map(optionsOf(BatchScheduler.DEPARTURE_CITY_CSS).map(option => [Number(option.value), option.text.trim()]));
        const dateOptions = optionsOf(GameTimeFormat.DATE_SELECT_CSS);
        const dateTexts = new Map(dateOptions.map(option => [option.value, option.text.trim()]));
        const timeTexts = new Map(optionsOf(GameTimeFormat.TIME_SELECT_CSS).map(option => [option.value, option.text.trim()]));
        const cityName = id => cityNames.get(Number(id)) || String(id);

        this.#status.textContent = msg('tbBatchReadingVehicle');
        const vehicle = await BandVehicle.read(this.#artistId);
        if (!vehicle || !vehicle.cityId) throw new Error(msg('tbBatchNoVehicle'));
        const routes = BUS_SCHEDULE_HELPER_DB[vehicle.speed];
        if (!routes) throw new Error(msg('tbBatchNoSpeedTable', [String(vehicle.speed), vehicle.type]));

        await this.#showAutoMove();

        // The offset of every row: (local hour index of its date and time) - (sort key)
        const offsets = BandSchedule.offsetsOf(items, format);
        const offsetOf = offsets.offsetOf;

        const reference = offsets.reference;
        if (!reference) throw new Error(msg('tbBatchEmptySchedule'));
        this.#status.textContent = msg('tbBatchReadingTime', [cityName(reference.item.cityId)]);
        const now = await BandSchedule.readNow(offsets, format);
        if (now === null) throw new Error(msg('tbBatchNoTime', [cityName(reference.item.cityId)]));

        // A transport already travelling is left alone: the vehicle is available where and when it arrives
        const transports = TourPlanner.transportsOf(items);
        const travelling = transports.find(transport => TourPlanner.isTravelling(transport, now)) || null;
        const start = travelling
            ? { city: travelling.arrives.cityId, hour: travelling.arrives.absoluteHour }
            : { city: vehicle.cityId, hour: Math.floor(now) + 1 };
        await BandSchedule.addCityOffset(offsets, start.city, now, format);

        const options = this.#options;
        const result = TourPlanner.plan({
            commitments: TourPlanner.commitmentsOf(items, options.enabledTypes),
            now,
            horizonEnd: now + options.days * 24,
            start,
            routes,
            minAfter: options.minAfter,
            minBefore: options.minBefore,
            strategy: options.strategy,
            avoid: options.avoid,
            offsetOf,
        });

        // The booking form only offers the dates of about the next two months
        const offeredDates = new Set(dateOptions.map(option => option.value));
        const trips = [];
        const flags = result.flags;
        result.trips.forEach(trip => {
            const slot = GameTimeFormat.isoDateHourOf(trip.localDeparture);
            if (offeredDates.has(slot.date)) trips.push({ ...trip, slot });
            else flags.push({ ...trip, code: 'dateNotOffered', slot });
        });
        flags.sort((a, b) => a.before.start - b.before.start);

        return {
            vehicle, now, start, travelling, offsetOf, cityNames, dateTexts, timeTexts,
            considered: result.considered, warnings: result.warnings, flags,
            ...TourPlanner.reconcile(trips, transports, now, result.managedUntil),
        };
    }

    /**
     * Shows a plan and what it would change.
     *
     * @param {Object} plan
     */
    #showPlan(plan) {
        const msg = BatchScheduler.#msg;
        const count = BatchScheduler.#formatNumber;
        this.#render(plan);
        this.#status.textContent = BatchScheduler.#hasChanges(plan)
            ? msg('tbBatchPlanned', [count(plan.book.length), count(plan.cancel.length), count(plan.keep.length), count(plan.flags.length)])
            : msg('tbBatchNothingToChange');
    }

    /**
     * Cancels and books the transports of a plan, then reads the schedule again to check the arrivals.
     *
     * @param {Object} plan
     */
    async #apply(plan) {
        const msg = BatchScheduler.#msg;
        const count = BatchScheduler.#formatNumber;
        const cityName = id => plan.cityNames.get(Number(id)) || String(id);
        const itemKey = item => `${item.type}|${item.absoluteHour}|${item.cityId}`;
        const results = new Map();
        const steps = [
            ...plan.cancel.map(transport => ({ transport })),
            ...[...plan.book].sort((a, b) => a.departure - b.departure).map(trip => ({ trip })),
        ];
        let booked = 0;
        let cancelled = 0;
        let failed = 0;
        this.#applyStarted = true;

        try {
            let doc = await this.#fetchSchedule();
            for (let index = 0; index < steps.length; index++) {
                const { transport, trip } = steps[index];
                this.#setProgress(index, steps.length);

                if (transport) {
                    this.#status.textContent = msg('tbBatchStepCancel', [count(index + 1), count(steps.length), cityName(transport.leaves.cityId),
                        transport.arrives ? cityName(transport.arrives.cityId) : '?', transport.leaves.dateTimeText]);
                    const key = itemKey(transport.leaves);
                    const row = ScheduleList.fromDocument(doc).scheduleItems.find(item => itemKey(item) === key);
                    if (!row || !row.deleteButtonName) {
                        results.set(transport, { text: msg('tbBatchResultMissing'), ok: false });
                        failed++;
                        continue;
                    }
                    // An image button posts the coordinates of the click
                    doc = await this.#post(doc, { [`${row.deleteButtonName}.x`]: '0', [`${row.deleteButtonName}.y`]: '0' });
                    const gone = !ScheduleList.fromDocument(doc).scheduleItems.some(item => itemKey(item) === key);
                    results.set(transport, { text: msg(gone ? 'tbBatchResultCancelled' : 'tbBatchResultNotCancelled'), ok: gone });
                    if (gone) cancelled++;
                    else failed++;
                } else {
                    this.#status.textContent = msg('tbBatchStepBook', [count(index + 1), count(steps.length), cityName(trip.from),
                        cityName(trip.to), BatchScheduler.#formatLocal(plan, trip.localDeparture)]);
                    const pick = selector => new CssSelectorHelper(selector, doc).getSingle();
                    const bookButton = pick(BatchScheduler.BOOK_BUTTON_CSS);
                    const before = new Set(ScheduleList.fromDocument(doc).scheduleItems.map(itemKey));
                    doc = await this.#post(doc, {
                        [pick(BatchScheduler.DEPARTURE_CITY_CSS).name]: String(trip.from),
                        [pick(GameTimeFormat.DATE_SELECT_CSS).name]: trip.slot.date,
                        [pick(GameTimeFormat.TIME_SELECT_CSS).name]: String(trip.slot.hour),
                        [pick(BatchScheduler.ARRIVAL_CITY_CSS).name]: String(trip.to),
                        [bookButton.name]: bookButton.value,
                    });
                    // The new row, wherever it is: its hour is checked with the arrival afterwards
                    const added = ScheduleList.fromDocument(doc).scheduleItems.find(item => !before.has(itemKey(item))
                        && item.type === 'TRANSPORT_LEAVES' && item.cityId === trip.from);
                    trip.booked = !!added;
                    trip.bookedHour = added ? added.absoluteHour : null;
                    results.set(trip, { text: msg(trip.booked ? 'tbBatchResultBooked' : 'tbBatchResultRefused'), ok: trip.booked });
                    if (trip.booked) booked++;
                    else failed++;
                }
            }
            this.#setProgress(steps.length, steps.length);

            // Each booked trip must arrive when the route data says
            this.#status.textContent = msg('tbBatchVerifying');
            const transports = TourPlanner.transportsOf(ScheduleList.fromDocument(await this.#fetchSchedule()).scheduleItems);
            let mismatches = 0;
            plan.book.filter(planned => planned.booked).forEach(planned => {
                const found = transports.find(transport => transport.leaves
                    && transport.leaves.cityId === planned.from && transport.leaves.absoluteHour === planned.bookedHour);
                if (!found || !found.arrives) {
                    results.set(planned, { text: msg('tbBatchResultNotFoundAfter'), ok: false });
                    mismatches++;
                } else if (found.leaves.absoluteHour !== planned.departure || found.arrives.cityId !== planned.to
                    || found.arrives.absoluteHour !== planned.arrival) {
                    const expected = planned.localArrival === null ? '?' : BatchScheduler.#formatLocal(plan, planned.localArrival);
                    results.set(planned, { text: msg('tbBatchResultArrivalMismatch', [found.arrives.dateTimeText, expected]), ok: false });
                    Logger.warn(`${BatchScheduler.LOG_LABEL}: ${planned.from} -> ${planned.to} arrives at ${found.arrives.absoluteHour}, `
                        + `expected ${planned.arrival}`);
                    mismatches++;
                } else {
                    results.set(planned, { text: msg('tbBatchResultArrivalOk'), ok: true });
                }
            });

            // The game keeps a message for each booking and cancellation and shows them all on the next page. They are
            // dismissed only when every step worked: after a failure they tell why the game refused it.
            if (!failed && this.#options.hideNotifications) {
                this.#status.textContent = msg('tbBatchClearingNotifications');
                await new Notifications().getPageNotifications(new TimedFetch());
            }

            this.#status.textContent = msg('tbBatchApplied', [count(booked), count(cancelled), count(failed)]);
            if (mismatches) this.#status.textContent += ' ' + msg('tbBatchMismatches', [count(mismatches)]);
        } finally {
            // Also after an error: what was done so far
            this.#render(plan, results);
            if (!this.#options.autoReload) this.#reloadButton.style.display = '';
        }
    }

    /**
     * @param {number} done
     * @param {number} total
     */
    #setProgress(done, total) {
        const percent = total ? Math.floor(done * 100 / total) : 0;
        // Same markup as the game's progress bars; only numbers go in it
        this.#progress.innerHTML = Utils.createProgressBar(null, percent, 'false', `${percent}%`, 'progressBar', 'true', `${percent}%`);
    }

    /**
     * Writes a local hour index as the game does, with the texts of the booking form selects.
     *
     * @static
     * @param {Object} plan
     * @param {number} localHour
     * @return {string}
     */
    static #formatLocal(plan, localHour) {
        const slot = GameTimeFormat.isoDateHourOf(localHour);
        const date = plan.dateTexts.get(slot.date) || slot.date;
        const time = plan.timeTexts.get(String(slot.hour)) || `${String(slot.hour).padStart(2, '0')}:00`;
        return `${date}, ${time}`;
    }

    /**
     * Gets the name of a schedule item: a manual entry has its text in the name cell, without a link.
     *
     * @static
     * @param {ScheduleItem} item
     * @return {string}
     */
    static #itemLabel(item) {
        if (item.name) return item.name;
        const cell = item.trNode && item.trNode.cells ? item.trNode.cells[3] : null;
        return cell ? cell.textContent.replace(/\s+/g, ' ').trim() : '';
    }

    /**
     * Shows a plan: the vehicle and the warnings, then the views chosen in the options (route strip, itinerary, marks in
     * the schedule table), or the lists of the transports to book, cancel and keep and of the gaps when every view is off.
     *
     * @param {Object} plan
     * @param {Map<Object, {text: string, ok: boolean}>} [results] After Apply: the result of each transport
     */
    #render(plan, results = null) {
        const { el } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        const view = BatchScheduler.#viewHelpers(plan, results);
        const views = this.#options.views;

        this.#output.replaceChildren();
        this.#output.appendChild(el('p', msg('tbBatchSummary', [plan.vehicle.type, String(plan.vehicle.speed), view.cityName(plan.start.city),
            view.localAt(plan.start.city, plan.start.hour), String(this.#options.days), BatchScheduler.#formatNumber(plan.considered.length)])));
        if (plan.travelling) {
            this.#output.appendChild(el('p', msg('tbBatchTravelling', [view.cityName(plan.travelling.arrives.cityId), plan.travelling.arrives.dateTimeText])));
        }
        plan.warnings.forEach(warning => {
            this.#output.appendChild(el('p', msg('tbBatchWarnUnknownType', [view.describe(warning.commitment), view.cityName(warning.commitment.city)])));
        });

        if (!views.route && !views.itinerary && !views.table) {
            this.#renderLists(plan, view);
        } else {
            this.#output.appendChild(BatchScheduler.#countsLine(plan));
            if (views.route) this.#output.append(el('h3', msg('tbBatchRouteHeading')), BatchScheduler.#routeStrip(plan, view));
            if (views.itinerary) this.#output.append(el('h3', msg('tbBatchItineraryHeading')), BatchScheduler.#itinerary(plan, view));
            if (views.table) this.#output.appendChild(el('p', msg('tbBatchTableMarked')));
        }
        BatchScheduler.#markTable(views.table ? plan : null, view);
    }

    /**
     * The helpers shared by the views of a plan.
     *
     * @static
     * @param {Object} plan
     * @param {Map<Object, {text: string, ok: boolean}>|null} results
     * @return {Object}
     */
    static #viewHelpers(plan, results) {
        const msg = BatchScheduler.#msg;
        const cityName = id => plan.cityNames.get(Number(id)) || String(id);
        const local = localHour => localHour === null || localHour === undefined ? '?' : BatchScheduler.#formatLocal(plan, localHour);
        const localOf = (cityId, hour) => {
            const offset = plan.offsetOf(cityId, hour);
            return offset === null ? null : hour + offset;
        };
        const dateOf = localHour => {
            const slot = GameTimeFormat.isoDateHourOf(localHour);
            return plan.dateTexts.get(slot.date) || slot.date;
        };
        const timeOf = localHour => {
            const slot = GameTimeFormat.isoDateHourOf(localHour);
            return plan.timeTexts.get(String(slot.hour)) || `${String(slot.hour).padStart(2, '0')}:00`;
        };
        const describe = commitment => msg('tbBatchCommitment', [BatchScheduler.#itemLabel(commitment.item) || cityName(commitment.city),
            commitment.item.dateTimeText]);
        const reason = flag => {
            switch (flag.code) {
                case 'notFeasible': return msg('tbBatchReasonNotFeasible', [String(flag.hours)]);
                case 'routeUnknown': return msg('tbBatchReasonRouteUnknown', [String(plan.vehicle.speed)]);
                case 'routeRefused': return msg('tbBatchReasonRouteRefused');
                case 'noOffset': return msg('tbBatchReasonNoOffset', [cityName(flag.from)]);
                case 'dateNotOffered': return msg('tbBatchReasonDateNotOffered', [local(flag.localDeparture)]);
                default: return flag.code;
            }
        };
        // A trip to book, or a transport of the schedule, with the same fields
        const tripOf = entry => {
            if (!entry.leaves) return entry;
            const { leaves, arrives } = entry;
            return {
                from: leaves.cityId,
                to: arrives ? arrives.cityId : null,
                departure: leaves.absoluteHour,
                localDeparture: localOf(leaves.cityId, leaves.absoluteHour),
                localArrival: arrives ? localOf(arrives.cityId, arrives.absoluteHour) : null,
                hours: arrives ? arrives.absoluteHour - leaves.absoluteHour : leaves.duration || null,
            };
        };
        // The arrival time alone when the trip arrives on the local date it leaves
        const arrivalText = trip => {
            if (trip.localArrival === null || trip.localArrival === undefined) return '?';
            if (trip.localDeparture !== null && dateOf(trip.localArrival) === dateOf(trip.localDeparture)) return timeOf(trip.localArrival);
            return local(trip.localArrival);
        };
        const result = (key, fallbackKey = 'tbBatchResultNotDone', fallbackOk = false) => results
            ? results.get(key) || { text: msg(fallbackKey), ok: fallbackOk }
            : null;

        return {
            cityName, local, localOf, dateOf, timeOf, describe, reason, tripOf, arrivalText, result,
            applied: !!results,
            localAt: (cityId, hour) => local(localOf(cityId, hour)),
            hoursText: hours => msg('tbBatchHours', [String(hours)]),
        };
    }

    /**
     * A colored tag: Book, Cancel, Keep or Gap.
     *
     * @static
     * @param {string} action book, cancel, keep or gap
     * @param {string} [text] The text of the tag, the name of the action by default
     * @return {HTMLSpanElement}
     */
    static #badge(action, text) {
        const badge = DbBuilderHelper.el('span', text || BatchScheduler.#msg(BatchScheduler.VIEW_ACTIONS[action].badge));
        const color = BatchScheduler.VIEW_ACTIONS[action].color;
        // Only the background and the border are colored: the text keeps the color of the game skin
        Object.assign(badge.style, {
            display: 'inline-block', minWidth: '4.5em', padding: '0 0.4em', textAlign: 'center', borderRadius: '3px',
            border: `1px solid rgba(${color}, 0.7)`, backgroundColor: `rgba(${color}, 0.18)`, whiteSpace: 'nowrap',
        });
        return badge;
    }

    /**
     * The result of a step after Apply, green or red.
     *
     * @static
     * @param {{text: string, ok: boolean}} result
     * @return {HTMLSpanElement}
     */
    static #resultText(result) {
        const span = DbBuilderHelper.el('span', result.text);
        span.style.fontWeight = 'bold';
        span.style.color = `rgb(${BatchScheduler.VIEW_ACTIONS[result.ok ? 'book' : 'cancel'].color})`;
        return span;
    }

    /**
     * The counts of the plan, as tags.
     *
     * @static
     * @param {Object} plan
     * @return {HTMLParagraphElement}
     */
    static #countsLine(plan) {
        const line = DbBuilderHelper.el('p');
        const count = BatchScheduler.#formatNumber;
        [['book', 'tbBatchCountBook', plan.book.length], ['cancel', 'tbBatchCountCancel', plan.cancel.length],
            ['keep', 'tbBatchCountKeep', plan.keep.length], ['gap', 'tbBatchCountGap', plan.flags.length]].forEach(([action, key, number]) => {
            line.append(BatchScheduler.#badge(action, BatchScheduler.#msg(key, [count(number)])), ' ');
        });
        return line;
    }

    /**
     * The route strip: the city of the vehicle, then one stop for each city of the commitments, with the trip that
     * reaches it (Book or Keep) or the gap.
     *
     * @static
     * @param {Object} plan
     * @param {Object} view
     * @return {HTMLDivElement}
     */
    static #routeStrip(plan, view) {
        const { el } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        const strip = el('div');
        Object.assign(strip.style, { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', margin: '0.5em 0' });

        // Consecutive commitments in the same city are one stop, as in the planner
        const stops = [{ city: plan.start.city, commitments: [], via: null }];
        plan.considered.forEach(commitment => {
            const last = stops[stops.length - 1];
            if (commitment.city === last.city) last.commitments.push(commitment);
            else stops.push({ city: commitment.city, commitments: [commitment], via: commitment });
        });
        const legs = [
            ...plan.book.map(trip => ({ trip, action: 'book', key: trip })),
            ...plan.keep.map(({ trip, transport }) => ({ trip, action: 'keep', key: transport })),
        ];

        stops.forEach((stop, index) => {
            if (stop.via) {
                const leg = legs.find(candidate => candidate.trip.before === stop.via);
                const flag = leg ? null : plan.flags.find(candidate => candidate.before === stop.via);
                const connector = el('span');
                Object.assign(connector.style, { display: 'inline-block', textAlign: 'center', fontSize: 'smaller' });
                if (leg) {
                    connector.append(BatchScheduler.#badge(leg.action), el('br'),
                        `${view.local(leg.trip.localDeparture)} · ${view.hoursText(leg.trip.hours)} →`);
                    const result = view.result(leg.key, leg.action === 'keep' ? 'tbBatchResultKept' : 'tbBatchResultNotDone', leg.action === 'keep');
                    if (result) connector.append(el('br'), BatchScheduler.#resultText(result));
                } else if (flag) {
                    connector.append(BatchScheduler.#badge('gap'), el('br'), '→');
                    connector.title = view.reason(flag);
                } else {
                    connector.append('→');
                }
                strip.appendChild(connector);
            }

            const box = el('span');
            Object.assign(box.style, { display: 'inline-block', border: '1px solid rgba(128, 128, 128, 0.6)', borderRadius: '4px', padding: '2px 6px' });
            // The first stop is where the vehicle is, or arrives
            box.appendChild(el('strong', (index === 0 ? '🚌 ' : '') + view.cityName(stop.city)));
            box.appendChild(el('br'));
            let detail;
            if (stop.commitments.length > 1) {
                detail = msg('tbBatchRouteMore', [stop.commitments[0].item.dateTimeText, BatchScheduler.#formatNumber(stop.commitments.length - 1)]);
            } else if (stop.commitments.length) {
                detail = stop.commitments[0].item.dateTimeText;
            } else if (plan.travelling) {
                detail = msg('tbBatchRouteArrives', [plan.travelling.arrives.dateTimeText]);
            } else {
                detail = msg('tbBatchRouteVehicle', [view.localAt(plan.start.city, plan.start.hour)]);
            }
            const small = el('span', detail);
            small.style.fontSize = 'smaller';
            box.appendChild(small);
            strip.appendChild(box);
        });
        return strip;
    }

    /**
     * The itinerary: the commitments, the trips to book, cancel and keep and the gaps in time order, under the local
     * date of each one. Every time is the local time of its city.
     *
     * @static
     * @param {Object} plan
     * @param {Object} view
     * @return {HTMLTableElement}
     */
    static #itinerary(plan, view) {
        const { el } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;

        // At the same hour: a gap before the commitment it leads to, a cancellation before a booking
        const entries = [
            ...plan.flags.map(flag => ({ hour: flag.before.start, rank: 0, city: flag.before.city, action: 'gap', flag })),
            ...plan.considered.map(commitment => ({ hour: commitment.start, rank: 1, city: commitment.city, commitment })),
            ...plan.cancel.map(transport => ({ hour: transport.leaves.absoluteHour, rank: 2, city: transport.leaves.cityId, action: 'cancel',
                key: transport, trip: view.tripOf(transport) })),
            ...plan.keep.map(({ transport }) => ({ hour: transport.leaves.absoluteHour, rank: 2, city: transport.leaves.cityId, action: 'keep',
                key: transport, trip: view.tripOf(transport) })),
            ...plan.book.map(trip => ({ hour: trip.departure, rank: 3, city: trip.from, action: 'book', key: trip, trip })),
        ].sort((a, b) => a.hour - b.hour || a.rank - b.rank);

        // Not a "data" table: global-content-script.js would make it a DataTable
        const table = el('table');
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        const tbody = el('tbody');
        let day = null;

        entries.forEach(entry => {
            const localHour = view.localOf(entry.city, entry.hour);
            const date = localHour === null ? '?' : view.dateOf(localHour);
            if (date !== day) {
                day = date;
                const dayRow = el('tr');
                const dayCell = el('td');
                dayCell.colSpan = 3;
                dayCell.appendChild(el('strong', date));
                Object.assign(dayCell.style, { borderBottom: '1px solid rgba(128, 128, 128, 0.5)', paddingTop: '0.5em' });
                dayRow.appendChild(dayCell);
                tbody.appendChild(dayRow);
            }

            const row = el('tr');
            const timeCell = el('td', entry.action === 'gap' || localHour === null ? '' : view.timeOf(localHour));
            timeCell.style.width = '4.5em';
            const badgeCell = el('td');
            badgeCell.style.width = '5.5em';
            if (entry.action) badgeCell.appendChild(BatchScheduler.#badge(entry.action));
            const textCell = el('td');

            if (entry.commitment) {
                const item = entry.commitment.item;
                const icon = item.trNode && item.trNode.cells && item.trNode.cells[0] ? item.trNode.cells[0].querySelector('img') : null;
                if (icon) {
                    const img = document.createElement('img');
                    img.src = icon.getAttribute('src');
                    img.alt = icon.getAttribute('alt') || '';
                    img.title = icon.getAttribute('title') || '';
                    textCell.append(img, ' ');
                }
                const label = BatchScheduler.#itemLabel(item);
                const city = view.cityName(entry.commitment.city);
                textCell.append((label ? msg('tbBatchItinCommitment', [label, city]) : city)
                    + (item.duration ? ` · ${view.hoursText(item.duration)}` : ''));
            } else if (entry.flag) {
                textCell.append(`⚠️ ${msg('tbBatchItinGap', [view.cityName(entry.flag.from), view.cityName(entry.flag.to), view.reason(entry.flag)])}`);
            } else {
                const trip = entry.trip;
                const text = el('span', `🚌 ${msg('tbBatchItinTrip', [view.cityName(trip.from), trip.to === null ? '?' : view.cityName(trip.to), view.arrivalText(trip)])}`
                    + (trip.hours ? ` · ${view.hoursText(trip.hours)}` : '')
                    + (trip.replaces ? ` (${msg('tbBatchReplaces', [trip.replaces.leaves.dateTimeText])})` : ''));
                if (entry.action === 'cancel') text.style.textDecoration = 'line-through';
                textCell.appendChild(text);
                const result = view.result(entry.key, entry.action === 'keep' ? 'tbBatchResultKept' : 'tbBatchResultNotDone', entry.action === 'keep');
                if (result) textCell.append(' — ', BatchScheduler.#resultText(result));
            }

            [timeCell, badgeCell, textCell].forEach(cell => { cell.style.padding = '2px 4px'; });
            row.append(timeCell, badgeCell, textCell);
            tbody.appendChild(row);
        });

        table.appendChild(tbody);
        return table;
    }

    /**
     * Marks a plan in the schedule table of the page: the rows of the transports to cancel and to keep get a tag, and
     * the trips to book and the gaps get rows of their own, in time order. The marks of the previous plan are removed
     * first. The added rows are skipped by ScheduleList, and they are gone when the page is reloaded.
     *
     * @static
     * @param {Object|null} plan null only removes the marks
     * @param {Object} view
     */
    static #markTable(plan, view) {
        const { el } = DbBuilderHelper;
        const table = new CssSelectorHelper(BatchScheduler.SCHEDULE_TABLE_CSS).getSingle();
        const tbody = table ? table.tBodies[0] : null;
        if (!tbody) return;

        // global-content-script.js makes it a DataTable: rows are added and removed with its API, or a redraw drops them
        const dataTable = typeof jQuery !== 'undefined' && jQuery.fn.dataTable && jQuery.fn.dataTable.isDataTable(table)
            ? jQuery(table).DataTable() : null;
        const allRows = () => dataTable ? Array.from(dataTable.rows().nodes()) : Array.from(tbody.rows);
        const { PREVIEW_ROW_CLASS, MARKED_ROW_CLASS, MARK_CLASS } = BatchScheduler;

        allRows().forEach(row => {
            if (row.classList.contains(PREVIEW_ROW_CLASS)) {
                if (dataTable) dataTable.row(row).remove();
                else row.remove();
            } else if (row.classList.contains(MARKED_ROW_CLASS)) {
                row.classList.remove(MARKED_ROW_CLASS);
                row.style.backgroundColor = '';
                row.style.textDecoration = '';
                row.querySelectorAll(`.${MARK_CLASS}`).forEach(mark => mark.remove());
            }
        });

        const template = allRows().find(row => !row.classList.contains(PREVIEW_ROW_CLASS) && row.cells.length >= 5);
        if (!plan || !template) {
            if (dataTable) dataTable.draw(false);
            return;
        }

        const itemKey = item => `${item.type}|${item.absoluteHour}|${item.cityId}`;
        const liveRows = new Map();
        allRows().forEach((row, index) => {
            if (row.cells.length) liveRows.set(itemKey(new ScheduleItem(row, index)), row);
        });

        const mark = (row, action, result) => {
            row.classList.add(MARKED_ROW_CLASS);
            row.style.backgroundColor = `rgba(${BatchScheduler.VIEW_ACTIONS[action].color}, 0.15)`;
            if (action === 'cancel') row.style.textDecoration = 'line-through';
            const tag = el('span');
            tag.className = MARK_CLASS;
            tag.append(BatchScheduler.#badge(action), ' ');
            if (result) tag.append(BatchScheduler.#resultText(result), ' ');
            row.cells[3].prepend(tag);
        };

        // A row in the format of the game's, so that it sorts with the others: the sort keys and the spacing of the
        // date cell are kept, every other content is replaced
        const added = [];
        const addRow = (sortHour, typeNumber, icon, dateText, duration, cityText) => {
            const row = template.cloneNode(true);
            row.removeAttribute('id');
            row.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
            row.classList.add(PREVIEW_ROW_CLASS);
            Array.from(row.cells).forEach((cell, index) => {
                if (index > 1) cell.textContent = '';
            });
            [[0, typeNumber, icon], [1, sortHour, dateText]].forEach(([index, key, text]) => {
                const cell = row.cells[index];
                let written = false;
                Array.from(cell.childNodes).forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE && node.matches('span.sortkey')) node.textContent = String(key);
                    else if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) return;
                    else if (node.nodeType === Node.TEXT_NODE && !written) {
                        node.textContent = text;
                        written = true;
                    } else node.remove();
                });
                if (!written) cell.appendChild(document.createTextNode(text));
            });
            row.cells[2].textContent = duration;
            row.cells[4].textContent = cityText;
            added.push({ row, sortHour });
            return row;
        };

        plan.cancel.forEach(transport => [transport.leaves, transport.arrives].filter(Boolean).forEach(item => {
            const row = liveRows.get(itemKey(item));
            if (row) mark(row, 'cancel', view.result(transport));
        }));
        plan.keep.forEach(({ transport }) => [transport.leaves, transport.arrives].filter(Boolean).forEach(item => {
            const row = liveRows.get(itemKey(item));
            if (row) mark(row, 'keep', view.result(transport, 'tbBatchResultKept', true));
        }));
        plan.book.forEach(trip => {
            const result = view.result(trip);
            mark(addRow(trip.departure, 8, '🚌', view.local(trip.localDeparture), view.hoursText(trip.hours), view.cityName(trip.from)), 'book', result);
            mark(addRow(trip.arrival, 9, '🚌', view.local(trip.localArrival), '', view.cityName(trip.to)), 'book', result);
        });
        plan.flags.forEach(flag => {
            // Right before the commitment that no trip reaches
            const row = addRow(flag.before.start - 1, 0, '⚠️', '', '', view.cityName(flag.from));
            mark(row, 'gap', null);
            row.cells[3].append(view.reason(flag));
        });

        if (dataTable) {
            added.forEach(({ row }) => dataTable.row.add(row));
            // The date cell starts with the hidden absolute hour sort key: sorting on it puts every row in time order
            dataTable.order([1, 'asc']).draw(false);
        } else {
            added.sort((a, b) => a.sortHour - b.sortHour).forEach(({ row, sortHour }) => {
                const next = Array.from(tbody.rows).find(other => !other.classList.contains(PREVIEW_ROW_CLASS)
                    && (ScheduleItem.readSortKey(other.cells[1]) ?? Infinity) > sortHour);
                tbody.insertBefore(row, next || null);
            });
        }
    }

    /**
     * Shows a plan as lists: the transports to book, cancel and keep, and the gaps without a trip.
     *
     * @param {Object} plan
     * @param {Object} view From #viewHelpers()
     */
    #renderLists(plan, view) {
        const { el } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        const withResult = view.applied;
        const result = (key, fallback = 'tbBatchResultNotDone', ok = false) => withResult ? [view.result(key, fallback, ok).text] : [];

        const tripCells = trip => [
            view.cityName(trip.from),
            view.local(trip.localDeparture) + (trip.replaces ? ` (${msg('tbBatchReplaces', [trip.replaces.leaves.dateTimeText])})` : ''),
            view.cityName(trip.to),
            view.local(trip.localArrival),
            view.hoursText(trip.hours),
        ];
        const transportCells = transport => [
            view.cityName(transport.leaves.cityId),
            transport.leaves.dateTimeText,
            transport.arrives ? view.cityName(transport.arrives.cityId) : '?',
            transport.arrives ? transport.arrives.dateTimeText : '?',
            transport.leaves.duration ? view.hoursText(transport.leaves.duration) : '',
        ];

        this.#section(msg('tbBatchSectionBook'), plan.book.map(trip => [...tripCells(trip), ...result(trip)]), withResult);
        this.#section(msg('tbBatchSectionCancel'), plan.cancel.map(transport => [...transportCells(transport), ...result(transport)]), withResult);
        this.#section(msg('tbBatchSectionKeep'),
            plan.keep.map(({ transport }) => [...transportCells(transport), ...result(transport, 'tbBatchResultKept', true)]), withResult);

        this.#output.appendChild(el('h3', msg('tbBatchSectionFlags')));
        if (!plan.flags.length) {
            this.#output.appendChild(el('p', msg('tbBatchNone')));
        } else {
            const list = el('ul');
            plan.flags.forEach(flag => list.appendChild(el('li', flag.after
                ? msg('tbBatchGap', [view.cityName(flag.from), view.cityName(flag.to), view.describe(flag.after), view.describe(flag.before), view.reason(flag)])
                : msg('tbBatchGapFirst', [view.cityName(flag.from), view.cityName(flag.to), view.describe(flag.before), view.reason(flag)]))));
            this.#output.appendChild(list);
        }
    }

    /**
     * Adds a titled table of transports to the output.
     *
     * @param {string} title
     * @param {string[][]} rows
     * @param {boolean} withResult Whether the rows have a result cell
     */
    #section(title, rows, withResult) {
        const { el } = DbBuilderHelper;
        const msg = BatchScheduler.#msg;
        this.#output.appendChild(el('h3', title));
        if (!rows.length) {
            this.#output.appendChild(el('p', msg('tbBatchNone')));
            return;
        }

        // Not a "data" table: global-content-script.js would make it a DataTable
        const table = el('table');
        table.style.width = '100%';
        const headRow = el('tr');
        ['tbBatchColumnFrom', 'tbBatchColumnDeparture', 'tbBatchColumnTo', 'tbBatchColumnArrival', 'tbBatchColumnDuration',
            ...(withResult ? ['tbBatchColumnResult'] : [])].forEach(key => {
            const cell = el('th', msg(key));
            cell.style.textAlign = 'left';
            headRow.appendChild(cell);
        });
        const thead = el('thead');
        thead.appendChild(headRow);
        const tbody = el('tbody');
        rows.forEach(cells => {
            const row = el('tr');
            cells.forEach(text => row.appendChild(el('td', text)));
            tbody.appendChild(row);
        });
        table.append(thead, tbody);
        this.#output.appendChild(table);
    }
}

const tourBusHelperOptionsValues = { 'tb_enable': true, 'tb_book_after': 'previous_event', 'tb_hour_range': 2, 'enhanced_links_font_size': 16,
        'searchable_selects': false };

let isEnabled = true;
let bookAfter = 'previous_event';
let bookRange = 2;
let enhancedLinksFontSize = 16;
let searchable_selects = false;

/**
 * Tells if transports can be booked from a Schedule page: it must be the page of a band you are part of, and the
 * account must be VIP. Also used by the developer-only crawler (features/tour-bus-routes-db-builder.js).
 *
 * @param {Document|Element} [contextNode=document] The Schedule page, the live one or a fetched one
 * @return {boolean}
 */
function canBookTransports(contextNode = document) {
    // Selectors used to check if we the functionality shoud be available or not
    const BOOKING_ASSISTANT_CSS = "a[href*='/Artist/BookingAssistant']";
    const BOOK_TRANSPORT_CSS = "input[type='submit'][name*='BookTransport']";

    // We only apply this content script to a band you are part of
    let isBand = new CssSelectorHelper(BOOKING_ASSISTANT_CSS, contextNode).getSingle() !== null;

    // The booking feature is only available for VIPs, so we make sure the book transport button is there...
    let canBook = new CssSelectorHelper(BOOK_TRANSPORT_CSS, contextNode).getSingle() !== null;

    return isBand && canBook;
}

/**
 * Tells if a date or a time of the schedule is the one of a booking form option. The game writes both in the format of
 * the account, so their texts are compared, not parsed. Spaces don't count: ScheduleItem removes them from its date and
 * time, but the options have them in some formats ("4:00 PM", "2026. 12. 27.").
 *
 * @param {HTMLOptionElement} option An option of the departure date or time select
 * @param {string} text The date or the time of a ScheduleItem
 * @return {boolean}
 */
function isScheduleOption(option, text) {
    const withoutSpaces = value => String(value || '').replace(/\s+/g, '');
    return withoutSpaces(option.textContent) === withoutSpaces(text);
}

function manageTourBusHelper() {
    // If feature is disabled, we do nothing.
    if (!isEnabled) return;

    if (canBookTransports()) {
        let scheduleItems = ScheduleList.fromDocument();

        const DEPARTURE_CITY_CSS = "select[name*='DepartureCity']";
        const ARRIVAL_CITY_CSS = "select[name*='ArrivalCity']";
        const DEPARTURE_DATE_CSS = "select[name*='DepartureDate']";
        const DEPARTURE_TIME_CSS = "select[name*='DepartureTime']";
        const DEPARTURE_TIME_VALUE_CSS = "select[name*='DepartureTime'] option";

        // Departure select element
        let departureNode = new CssSelectorHelper(DEPARTURE_CITY_CSS).getSingle();

        // Arrival select element
        let arrivalNode = new CssSelectorHelper(ARRIVAL_CITY_CSS).getSingle();

        // Departure date element
        let departureDateNode = new CssSelectorHelper(DEPARTURE_DATE_CSS).getSingle();

        // Departure time element
        let departureTimeNode = new CssSelectorHelper(DEPARTURE_TIME_CSS).getSingle();

        // We loop trough all the shows
        scheduleItems.getShows().forEach(currentShow => {
            // If index is 0, it is the first show and we want to skip it
            if (currentShow.index > 0) {

                // We get previous shows
                let previousShows = scheduleItems.getPastShows(currentShow.index);
                if (previousShows.length > 0) {

                    // We only get the last previous show
                    let previousShow = previousShows.at(-1);

                    // If the shows are in different cities....
                    if (currentShow.cityId !== previousShow.cityId) {

                        // We get the booked transports
                        let transports = scheduleItems.getTransports(previousShow.index, currentShow.index, previousShow.cityId, currentShow.cityId);

                        // Transport is not booked
                        if (transports.length == 0 && currentShow.appendNode != null) {
                            // Departure date value
                            let departureDateValue = '', departureDateTxt = '';
                            let depDateOptions = new CssSelectorHelper('option', departureDateNode).getAll();
                            let departureOptionNodeValue = Array.from(depDateOptions).find(opt => isScheduleOption(opt, previousShow.date));

                            if (departureOptionNodeValue) {
                                departureDateValue = departureOptionNodeValue.getAttribute('value');
                                departureDateTxt = departureOptionNodeValue.textContent;
                            }

                            // Departure time value
                            let departureTimeValue = '', departureTimeTxt = '';
                            let timeOptionValueNodes = new CssSelectorHelper(DEPARTURE_TIME_VALUE_CSS).getAll();

                            // We get events between the two shows so that if there is none, we always use the previous_show logic
                            let eventsBetween = scheduleItems.getEventsBetweenShows(previousShow.index, currentShow.index);

                            if (bookAfter === 'previous_show' || (bookAfter === 'previous_event' && eventsBetween.length === 0)) {
                                for (let i = 0; i < timeOptionValueNodes.length; i++) {
                                    let timeOptionNode = timeOptionValueNodes[i];
                                    if (isScheduleOption(timeOptionNode, previousShow.time)) {
                                        let valueIndex = i + bookRange;

                                        // This may happen if previous show is at 22:00
                                        if (valueIndex >= timeOptionValueNodes.length) valueIndex = i + 1;

                                        let valueNode = timeOptionValueNodes[valueIndex];
                                        if (valueNode) {
                                            departureTimeValue = valueNode.getAttribute('value');
                                            departureTimeTxt = valueNode.textContent;
                                        }
                                        break;
                                    }
                                }
                            } else if (bookAfter === 'previous_event' && eventsBetween.length > 0) {
                                let lastEvent = eventsBetween.at(-1);

                                for (let i = 0; i < timeOptionValueNodes.length; i++) {
                                    let timeOptionNode = timeOptionValueNodes[i];
                                    if (isScheduleOption(timeOptionNode, lastEvent.time)) {
                                        let valueIndex = i + bookRange;

                                        // This may happen if previous show is at 22:00
                                        if (valueIndex >= timeOptionValueNodes.length) valueIndex = timeOptionValueNodes.length - 1;

                                        let valueNode = timeOptionValueNodes[valueIndex];
                                        if (valueNode) {
                                            departureTimeValue = valueNode.getAttribute('value');
                                            departureTimeTxt = valueNode.textContent;
                                        }
                                        break;
                                    }
                                }
                            } else {
                                console.error(`Uknown relative logic: ${bookAfter}\n\neventsBetween ${eventsBetween.join('\n')}`)
                            }

                            // We finally check all the conditions and if they are true, we show the book image in the left TD element
                            if (departureNode && arrivalNode && departureDateNode && departureDateValue !== '' && departureTimeNode && departureTimeValue !== '') {

                                // Travel Icon
                                let iconElem = document.createElement('span');
                                iconElem.textContent = '🚌';
                                iconElem.setAttribute('title', chrome.i18n.getMessage('bshBookTransport', [previousShow.cityName, currentShow.cityName, departureDateTxt, departureTimeTxt]));
                                iconElem.style.cssText = `font-size:${enhancedLinksFontSize}px; cursor:pointer; margin-left:5px; user-select:none;`;
                                iconElem.classList.add('bsh-book-transport');
                                iconElem.dataset.departureCity = previousShow.cityId;
                                iconElem.dataset.arrivalCity = currentShow.cityId;
                                iconElem.dataset.departureDate = departureDateValue;
                                iconElem.dataset.departureTime = departureTimeValue;

                                currentShow.appendNode.appendChild(iconElem);

                            }
                        }
                        // Something is wrong with transports?!?!
                        else if (transports.length != 2) {
                            console.log(`Wrong number of booked transports? ${transports.length}\n\n${transports.join("\n")}`);
                        }
                    }
                }
            }
        });
    }

}

document.addEventListener('click', event => {
    if (!event.target.classList.contains('bsh-book-transport')) return;

    let iconElem = event.target;

    let departureNode = new CssSelectorHelper("select[name*='DepartureCity']").getSingle();
    let arrivalNode = new CssSelectorHelper("select[name*='ArrivalCity']").getSingle();
    let departureDateNode = new CssSelectorHelper("select[name*='DepartureDate']").getSingle();
    let departureTimeNode = new CssSelectorHelper("select[name*='DepartureTime']").getSingle();

    if (departureNode && arrivalNode && departureDateNode && departureTimeNode) {
        departureNode.value = iconElem.dataset.departureCity;
        arrivalNode.value = iconElem.dataset.arrivalCity;
        departureDateNode.value = iconElem.dataset.departureDate;
        departureTimeNode.value = iconElem.dataset.departureTime;

        // When Searchabe selects is enabled, the select with the arrival node is not visible.
        if (!searchable_selects)
            arrivalNode.scrollIntoView({ behavior: "smooth" });
        else {
            departureNode.dispatchEvent(new Event('change', { bubbles: true }));
            arrivalNode.dispatchEvent(new Event('change', { bubbles: true }));
            departureDateNode.dispatchEvent(new Event('change', { bubbles: true }));
            departureTimeNode.dispatchEvent(new Event('change', { bubbles: true }));
            arrivalNode.parentNode.scrollIntoView({ behavior: "smooth" });
        }
            
    }
});

// When page is loaded we get value from settings and start the logic.
chrome.storage.sync.get({ ...tourBusHelperOptionsValues, ...BatchScheduler.OPTION_DEFAULTS }, items => {
    isEnabled = items.tb_enable;
    bookAfter = items.tb_book_after;
    bookRange = items.tb_hour_range;
    enhancedLinksFontSize = items.enhanced_links_font_size;
    searchable_selects = items.searchable_selects;

    manageTourBusHelper();
    if (items.tb_batch_enable) BatchScheduler.inject(items);
});

// When settings are changed, we update the global varialbes
chrome.storage.onChanged.addListener(function (changes, namespace) {
    let reload = false;

    if (namespace == 'sync') {
        for (let [key, { oldValue, newValue }] of Object.entries(changes)) {
            if (key.startsWith('tb_')) {
                reload = true;

                switch (key) {
                    case 'tb_enable':
                        isEnabled = newValue
                        break;
                    case 'tb_book_after':
                        bookAfter = newValue
                        break;
                    case 'tb_hour_range':
                        bookRange = newValue;
                        break;
                    default:
                        // The batch scheduler reads its options when the page is loaded
                        if (!Object.hasOwn(BatchScheduler.OPTION_DEFAULTS, key)) reload = false;
                        break;
                }
            }
        }
    }

    if (reload) location.reload();

});