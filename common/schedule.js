/**
 * The schedule of a band, as read from its Artist Schedule page: shared by features/bus-schedule-helper.js, the
 * developer-only crawler features/tour-bus-routes-db-builder.js and features/tv-appearance-checker.js. Every request
 * goes through TimedFetch, to avoid being logged out.
 */

/**
 * Use this class to manage schedules item from the Artist Schedule page
 *
 * @class ScheduleItem
 */
class ScheduleItem {

    trNode;
    type = 'UNKNOWN';
    // The game's own number for the item type (1 = show, 8 = transport leaves town, 9 = transport arrives), null when missing
    typeNumber = null;
    time = '';
    date = '';
    // The date and time as displayed, spaces kept: the format depends on the account settings (see GameTimeFormat in common/utils.js)
    dateTimeText = '';
    // Hour counter on the same absolute scale for every city, null when missing
    absoluteHour = null;
    duration = 0;
    name = '';
    // The href of the link of the name cell (e.g. the Locale page of a TV station), '' when missing
    nameHref = '';
    cityName = '';
    cityId = 0;
    // Name of the row's Delete image button (only the "transport leaves town" rows have one), null when missing
    deleteButtonName = null;
    appendNode = null;

    /**
     * Creates an instance of ScheduleItem.
     * @param {XPathResult} trScheduleNode The XPathResult containing the node to the table row with the shows
     * @param {Number} index The numeric indec of the item
     * @memberof ScheduleItem
     */
    constructor(trScheduleNode, index) {
        this.trNode = trScheduleNode;
        this.index = index;

        const tds = new CssSelectorHelper('td', this.trNode).getAll();

        // Item Type logic
        let imgNode = new CssSelectorHelper('img', tds[0]).getSingle();
        if (imgNode) {
            let imgSrc = imgNode.getAttribute('src');

            if (imgSrc.includes('TinyIcon_Schedule_Show.png'))
                this.type = "SHOW";
            else if (imgSrc.includes('TinyIcon_Truck.png'))
                this.type = "TRANSPORT_LEAVES";
            else if (imgSrc.includes('TinyIcon_Truck_Reversed.png'))
                this.type = "TRANSPORT_ARRIVES";
            else if (imgSrc.includes('tv.png'))
                this.type = "TV_SHOW";
            else if (imgSrc.includes('TinyIcon_Schedule_JamSession.png'))
                this.type = "JAM_SESSION";
            else if (imgSrc.includes('TinyIcon_Schedule_RecordingSession.png'))
                this.type = "RECORDING_SESSION";
            else if (imgSrc.includes('TinyIcon_Schedule_Videosession.png'))
                this.type = "VIDEO_SESSION";
            else if (imgSrc.includes('TinyIcon_Schedule_Flight.png'))
                this.type = "FLIGHT_DEPARTURE";
            else if (imgSrc.includes('TinyIcon_Schedule_Flight_Arrival.png'))
                this.type = "FLIGHT_ARRIVAL";
            else if (imgSrc.includes('glass.png'))
                this.type = "RELASE_PARTY";
            else if (imgSrc.includes('TinyIcon_Schedule_ManualEntry.png'))
                this.type = "MANUAL_ENTRY";
            else
                this.type = "UNKNOWN";
        }
        this.typeNumber = ScheduleItem.readSortKey(tds[0]);

        // Date & time logic
        let txtDateNode = tds[1];
        if (txtDateNode) {

            // The node can also have additional child nodes (like span elements), so me make sure to only consider text ones
            let txtDate = '';
            let dateTimeText = '';
            txtDateNode.childNodes.forEach(childNode => {
                if (childNode.nodeType === Node.TEXT_NODE) {
                    txtDate += childNode.textContent.replaceAll("\n", "").replaceAll(" ", "");
                    dateTimeText += childNode.textContent;
                }
            });

            let [date, time] = txtDate.split(",");
            this.time = time;
            this.date = date;
            this.dateTimeText = dateTimeText.replace(/\s+/g, ' ').trim();
            this.absoluteHour = ScheduleItem.readSortKey(txtDateNode);
        }

        // Duration logic
        let txtDurationNode = tds[2] ? tds[2].textContent : '';
        let durationInt = parseInt(txtDurationNode.replace(/[^0-9]/g, ''));
        this.duration = isNaN(durationInt) ? 0 : durationInt;

        // Name logic
        let nameNode = tds[3] ? new CssSelectorHelper('a', tds[3]).getSingle() : null;
        this.name = nameNode ? nameNode.textContent.trim() : '';
        this.nameHref = nameNode ? nameNode.getAttribute('href') || '' : '';

        // City Name logic / ID logic
        let cityNode = tds[4] ? new CssSelectorHelper('a', tds[4]).getSingle() : null;
        if (cityNode) {
            this.cityName = cityNode.textContent.trim();
            let cityHref = cityNode.getAttribute('href') || '';
            let cityInt = parseInt(cityHref.replace(/[^0-9]/g, ''));
            this.cityId = isNaN(cityInt) ? 0 : cityInt;
        }

        // We keep a reference to the last TD element of the row, in case we need to append additional content
        this.appendNode = tds[5] ? tds[5] : null;

        let deleteNode = this.appendNode ? new CssSelectorHelper('input[type="image"][name$="$btnDelete"]', this.appendNode).getSingle() : null;
        this.deleteButtonName = deleteNode ? deleteNode.getAttribute('name') : null;
    }

    /**
     * Reads the number of the sortkey span of a cell: the game uses it to sort the table.
     *
     * @static
     * @param {Element} [tdNode] The table cell
     * @return {number|null} The number, or null when the cell has no sortkey
     * @memberof ScheduleItem
     */
    static readSortKey(tdNode) {
        let sortKeyNode = tdNode ? new CssSelectorHelper('span.sortkey', tdNode).getSingle() : null;
        let sortKey = sortKeyNode ? parseInt(sortKeyNode.textContent.trim(), 10) : NaN;
        return isNaN(sortKey) ? null : sortKey;
    }

    /**
     * Returns a humand readable representation of a ScheduledItem
     *
     * @return {String}
     * @memberof ScheduleItem
     */
    toString() {
        return `index: ${this.index} type: ${this.type} (${this.typeNumber}) time: ${this.time} date: ${this.date} absoluteHour: ${this.absoluteHour}  duration: ${this.duration}  name: ${this.name}  cityName: ${this.cityName}  cityId: ${this.cityId}`
    }
}

/**
 * The items of a band's schedule.
 *
 * @class ScheduleList
 */
class ScheduleList {

    // The rows added to the schedule table by an extension feature (the batch scheduler preview): never read
    static ADDED_ROW_CLASS = 'pm-batch-preview-row';

    /**
     * Creates an instance of ScheduleList. This class is intented to be as an array of ScheduleItem(s) on steroids. :)
     * @memberof ScheduleList
     */
    constructor() {
        this.scheduleItems = [];
    }

    /**
     * Reads the items of the schedule table of a Schedule page, the live one or a fetched one. The index of an item is
     * the position of its row among all the rows of the table, the header row included.
     *
     * @static
     * @param {Document|Element} [contextNode=document]
     * @return {ScheduleList}
     * @memberof ScheduleList
     */
    static fromDocument(contextNode = document) {
        const SCHEDULE_ROWS_CSS = "table#tableschedule tbody tr, table#tableschedule tr"; // Support missing tbody

        let scheduleItems = new ScheduleList();
        let scheduleRowsNodes = new CssSelectorHelper(SCHEDULE_ROWS_CSS, contextNode).getAll();

        for (let i = 0; i < scheduleRowsNodes.length; i++) {
            let trNode = scheduleRowsNodes[i];
            // Make sure it's not a header row, nor a row added by the extension
            if (new CssSelectorHelper('td', trNode).getAll().length > 0 && !trNode.classList.contains(ScheduleList.ADDED_ROW_CLASS)) {
                scheduleItems.push(new ScheduleItem(trNode, i));
            }
        }

        return scheduleItems;
    }

    /**
     * Adds a ScheduleItem to the internal list. Just a wrapper for the array push method.
     *
     * @param {ScheduleItem} scheduleItem
     * @memberof ScheduleList
     */
    push(scheduleItem) {
        this.scheduleItems.push(scheduleItem);
    }

    /**
     * Filters the elements of the internal list. Just a wrapper for the array filter method.
     *
     * @param {function} filterCB A pointer to the call back function to execute all the array elements
     * @return {ScheduleItem[]} 
     * @memberof ScheduleList
     */
    filter(filterCB) {
        return this.scheduleItems.filter(filterCB)
    }

    /**
     * Get a list of shows filtering based on the index.
     *
     * @param {number} [minIndex=0] Minimun index
     * @param {number} [maxIndex=0] Maximum intex
     * @return {ScheduleItem[]} 
     * @memberof ScheduleList
     */
    getShows(minIndex = 0, maxIndex = 0) {
        return this.filter(item => {
            let condition = item.type === "SHOW" && item.index >= minIndex;

            if (maxIndex !== 0) condition = condition && item.index <= maxIndex;

            return condition;
        });
    }

    /**
     * Get all the previous shows based on index
     *
     * @param {number} showIndex The index to be used as filter
     * @return {ScheduleItem[]} 
     * @memberof ScheduleList
     */
    getPastShows(showIndex) {
        return this.filter(item => item.type === "SHOW" && item.index < showIndex);
    }

    /**
     * Get events between two shows
     *
     * @param {number} previousShowIndex The index of the previous show
     * @param {number} currentShowIndex The index of the current show
     * @return {ScheduleItem[]} 
     * @memberof ScheduleList
     */
    getEventsBetweenShows(previousShowIndex, currentShowIndex) {
        let result = [];
        let events = this.filter(item => item.index >= previousShowIndex && item.index <= currentShowIndex);

        if (events.at(0).type === "SHOW" && events.at(-1).type === "SHOW") {
            events.forEach(item => {
                if (item.type !== 'SHOW')
                    result.push(item);
            })
        }

        return result;
    }

    /**
     * Get a list of transport items filtering by index, city from and city to
     *
     * @param {number} [minIndex=0] The minimun index to use as filter
     * @param {number} [maxIndex=0] The maximum index to use as filter
     * @param {number} [cityFrom=0] The id of the city the transport is leaving
     * @param {number} [cityTo=0] The id of the city the transport is going to
     * @return {ScheduleItem[]} 
     * @memberof ScheduleList
     */
    getTransports(minIndex = 0, maxIndex = 0, cityFrom = 0, cityTo = 0) {
        return this.filter(item => {
            let condition = ((item.index >= minIndex && item.index <= maxIndex) && (item.type === "TRANSPORT_LEAVES" || item.type === "TRANSPORT_ARRIVES"));

            if (cityFrom !== 0 && item.type === "TRANSPORT_LEAVES") condition = condition && item.cityId === cityFrom;

            if (cityTo !== 0 && item.type === "TRANSPORT_ARRIVES") condition = condition && item.cityId === cityTo;

            return condition;
        });
    }
}

/**
 * Reads the band's vehicle from its Transport page. The labels of the page are translated, so the box of the vehicle
 * is found by its city link, and the speed by the "<number> km/h" look of its value. Used by the batch scheduler, the
 * developer-only crawler (features/tour-bus-routes-db-builder.js) and the TV appearance checker.
 *
 * @class BandVehicle
 */
class BandVehicle {

    static PATH = '/World/Popmundo.aspx/Artist/Vehicle';
    // The game menu has a lnkCity link too
    static CITY_LINK_CSS = '#ppm-content div.box a[id$="lnkCity"]';
    // "750 km/h": a number and a unit with a slash, the same in every game language checked (en, pt-BR)
    static SPEED_RE = /^(\d+)\s*[^\d\s/]+\/[^\d\s/]+$/;

    /**
     * Reads the vehicle from a Transport page.
     *
     * @static
     * @param {Document} doc
     * @return {{speed: number, type: string, cityId: number|null}|null} null when the page has no vehicle speed
     * @memberof BandVehicle
     */
    static fromDocument(doc) {
        const cityLink = new CssSelectorHelper(BandVehicle.CITY_LINK_CSS, doc).getSingle();
        const box = new CssSelectorHelper('div.box').getClosest(cityLink);
        if (!box) return null;

        let speed = null;
        for (const row of new CssSelectorHelper('tr', box).getAll()) {
            const cells = row.cells;
            const match = cells.length >= 2 ? BandVehicle.SPEED_RE.exec(cells[cells.length - 1].textContent.trim()) : null;
            if (match) {
                speed = Number(match[1]);
                break;
            }
        }
        if (!speed) return null;

        const cityMatch = /\/City\/(\d+)/.exec(cityLink.getAttribute('href') || '');
        return { speed, type: new CssSelectorHelper('h2', box).getText() || '', cityId: cityMatch ? Number(cityMatch[1]) : null };
    }

    /**
     * Reads the vehicle of a band from its Transport page.
     *
     * @static
     * @param {number} artistId
     * @return {Promise<{speed: number, type: string, cityId: number|null}|null>}
     * @memberof BandVehicle
     */
    static async read(artistId) {
        return BandVehicle.fromDocument(await BandSchedule.fetchDocument(`${BandVehicle.PATH}/${artistId}`));
    }
}

/**
 * Helpers shared by the features that read a band's schedule (features/bus-schedule-helper.js,
 * features/tv-appearance-checker.js): fetching pages, pairing the transports, the UTC offset of each city and the
 * current time on the absolute scale of the schedule sort keys.
 *
 * Every hour here is on that absolute scale, the same for every city. Local times are "local hour indexes" (see
 * GameTimeFormat in common/utils.js): (local hour index) = (absolute hour) + offsetOf(cityId, absolute hour).
 *
 * @class BandSchedule
 */
class BandSchedule {

    static SCHEDULE_PATH = '/World/Popmundo.aspx/Artist/Schedule';
    static CITY_PATH = '/World/Popmundo.aspx/City';
    // The rows of a bus trip, and of a flight: what leaves and what arrives
    static BUS_TYPES = { leaves: 'TRANSPORT_LEAVES', arrives: 'TRANSPORT_ARRIVES' };
    static FLIGHT_TYPES = { leaves: 'FLIGHT_DEPARTURE', arrives: 'FLIGHT_ARRIVAL' };

    /**
     * Fetches a game page with TimedFetch, fresh, and parses it.
     *
     * @static
     * @param {string} path The path of the page, e.g. /World/Popmundo.aspx/City/26
     * @param {Object} [options] For a POST
     * @return {Promise<Document>}
     * @memberof BandSchedule
     */
    static async fetchDocument(path, options = {}) {
        const html = await new TimedFetch().fetch(Utils.getServerLink(path), options, false);
        return new DOMParser().parseFromString(html, 'text/html');
    }

    /**
     * Pairs the rows of the trips of a schedule: by default the "transport leaves town" and "transport arrives" rows. A
     * trip that left before the first row of the schedule has no leaves row.
     *
     * @static
     * @param {ScheduleItem[]} items
     * @param {{leaves: string, arrives: string}} [types=BandSchedule.BUS_TYPES] The item types of the two rows
     * @return {Array<{leaves: ScheduleItem|null, arrives: ScheduleItem|null}>} In time order
     * @memberof BandSchedule
     */
    static transportsOf(items, types = BandSchedule.BUS_TYPES) {
        // At the same hour, a transport arrives before the next one leaves
        const rank = item => item.type === types.arrives ? 0 : 1;
        const rows = items
            .filter(item => (item.type === types.leaves || item.type === types.arrives) && item.absoluteHour !== null)
            .sort((a, b) => a.absoluteHour - b.absoluteHour || rank(a) - rank(b));

        const transports = [];
        let leaves = null;
        rows.forEach(item => {
            if (item.type === types.leaves) {
                if (leaves) transports.push({ leaves, arrives: null });
                leaves = item;
            } else {
                transports.push({ leaves, arrives: item });
                leaves = null;
            }
        });
        if (leaves) transports.push({ leaves, arrives: null });
        return transports;
    }

    /**
     * Tells if a transport already left and has not arrived yet.
     *
     * @static
     * @param {{leaves: ScheduleItem|null, arrives: ScheduleItem|null}} transport
     * @param {number} now
     * @return {boolean}
     * @memberof BandSchedule
     */
    static isTravelling(transport, now) {
        return !!transport.arrives && transport.arrives.absoluteHour > now
            && (!transport.leaves || transport.leaves.absoluteHour <= now);
    }

    /**
     * Gets the UTC offset of the cities of a schedule: (local hour index of a row's date and time) - (its sort key),
     * from the row of the city closest in time, since an offset can change with daylight saving time. A city with no
     * row can get its offset with set(), e.g. from its City page (see readCityLocalHour()).
     *
     * @static
     * @param {ScheduleItem[]} items
     * @param {GameTimeFormat} format
     * @return {{rows: Array<{item: ScheduleItem, hour: number, offset: number}>,
     *   reference: {item: ScheduleItem, hour: number, offset: number}|null,
     *   offsetOf: function(number, number): (number|null), has: function(number): boolean,
     *   set: function(number, number): void, unread: ScheduleItem[]}}
     *   reference: the first row in time; unread: the rows whose date and time cannot be read
     * @memberof BandSchedule
     */
    static offsetsOf(items, format) {
        const rows = [];
        const unread = [];
        items.forEach(item => {
            if (item.absoluteHour === null || !item.cityId) return;
            const local = format.parse(item.dateTimeText);
            if (local === null) unread.push(item);
            else rows.push({ item, hour: item.absoluteHour, offset: Math.round(local - item.absoluteHour) });
        });
        const rowsByCity = new Map();
        rows.forEach(row => {
            if (!rowsByCity.has(row.item.cityId)) rowsByCity.set(row.item.cityId, []);
            rowsByCity.get(row.item.cityId).push(row);
        });
        const pageOffsets = new Map();

        return {
            rows,
            unread,
            reference: rows.reduce((first, row) => !first || row.hour < first.hour ? row : first, null),
            offsetOf: (cityId, hour) => {
                const cityRows = rowsByCity.get(cityId);
                if (cityRows) return cityRows.reduce((best, row) => Math.abs(row.hour - hour) < Math.abs(best.hour - hour) ? row : best).offset;
                return pageOffsets.has(cityId) ? pageOffsets.get(cityId) : null;
            },
            has: cityId => rowsByCity.has(cityId),
            set: (cityId, offset) => pageOffsets.set(cityId, offset),
        };
    }

    /**
     * Reads the local time of a city from its City page.
     *
     * @static
     * @param {number} cityId
     * @param {GameTimeFormat} format
     * @return {Promise<number|null>} The local hour index, null when the page does not show it
     * @memberof BandSchedule
     */
    static async readCityLocalHour(cityId, format) {
        const doc = await BandSchedule.fetchDocument(`${BandSchedule.CITY_PATH}/${cityId}`);
        // It is in the city description, a paragraph of the page content: the shows of the city come later
        for (const paragraph of new CssSelectorHelper('#ppm-content > p', doc).getAll()) {
            const hour = format.find(paragraph.textContent);
            if (hour !== null) return hour;
        }
        return null;
    }

    /**
     * Gets "now" on the absolute scale: the local time written on the City page of the city of the first schedule row,
     * converted with that row's offset.
     *
     * @static
     * @param {{reference: {item: ScheduleItem, offset: number}|null}} offsets From offsetsOf()
     * @param {GameTimeFormat} format
     * @return {Promise<number|null>} null when the City page does not show its local time
     * @throws {Error} When the schedule has no row to start from (reference null)
     * @memberof BandSchedule
     */
    static async readNow(offsets, format) {
        if (!offsets.reference) throw new Error('The schedule has no dated row');
        const referenceLocal = await BandSchedule.readCityLocalHour(offsets.reference.item.cityId, format);
        return referenceLocal === null ? null : referenceLocal - offsets.reference.offset;
    }

    /**
     * Gives an offset to a city with no schedule row, from its City page local time and now.
     *
     * @static
     * @param {Object} offsets From offsetsOf()
     * @param {number} cityId
     * @param {number} now On the absolute scale
     * @param {GameTimeFormat} format
     * @return {Promise<boolean>} True when the city has an offset
     * @memberof BandSchedule
     */
    static async addCityOffset(offsets, cityId, now, format) {
        if (offsets.has(cityId)) return true;
        const local = await BandSchedule.readCityLocalHour(cityId, format);
        if (local !== null) offsets.set(cityId, Math.round(local - now));
        return local !== null;
    }
}
