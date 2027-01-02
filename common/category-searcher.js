/**
 * @typedef {Object} CategorySearcherConfig
 * @property {string} optionName chrome.storage.sync option that turns the searcher on (off by default)
 * @property {string} boxId Id of the searcher box
 * @property {string} logLabel Name of the searcher, used in the logs
 * @property {string} categorySelectSelector Selector of the game's category select
 * @property {Object} database The master data: { <game language id>: { categories: { <categoryId>: { n: <name>, i: { <entryId>: <name> } } } } }
 * @property {function(string): string} [getEntryPath] Path of the page where the game itself selects an entry, given its
 *   id. Without it the entry is selected in the game's selects, and the three properties below are needed
 * @property {string} [entrySelectSelector] Selector of the game's select with the entries of the selected category
 * @property {string} [pendingKey] sessionStorage key of the selection in progress
 * @property {string} [resultsSelector] Selector of what the game shows for the selected entry: the page scrolls to it
 * @property {{title: string, info: string, languageFallback: string, searchLabel: string, noMatches: string,
 *   matches: string, selectHint: string, entryColumn: string}} messages Keys of the texts that name what is searched. The
 *   placeholders of `info` are the number of entries and of categories, those of `matches` the shown and the total results
 */

/**
 * Search box for the game pages where something is picked in two steps: a category select and, filled by the game once a
 * category is selected, a select with the entries of that category. It finds the category of an entry by name. It is
 * shared by features/item-category-searcher.js (Shopping Assistant) and features/skill-category-searcher.js (University
 * Finder).
 *
 * A result either links to a page where the game selects the entry (getEntryPath), or selects it in the game's selects.
 * The latter takes two ASP.NET postbacks, each one reloading the page: what is left to do is kept in sessionStorage.
 *
 * Credits: the box comes from the item category searcher, a port of the "Popmundo Item Category Searcher" user script
 * (v1.0.2, MIT) by Appriapos (https://greasyfork.org/users/733822).
 *
 * The data is keyed by game language id. The language is read with Utils.getGameLanguage(); when there is no data for
 * it, the language is guessed from the live category names.
 *
 * @class CategorySearcher
 */
class CategorySearcher {

    static #MIN_CHARS = 2;
    static #DEFAULT_MAX_RESULTS = 25;
    static #MAX_RESULTS_LIMIT = 100;
    static #SEARCH_DEBOUNCE_MS = 200;
    // Game language id (US English) used when no language can be determined
    static #DEFAULT_LANGUAGE_ID = '2';

    /** @type {CategorySearcherConfig} */
    #config;

    /**
     * @param {CategorySearcherConfig} config
     */
    constructor(config) {
        this.#config = config;
    }

    /**
     * Adds the searcher to the page when its option is on.
     *
     * @static
     * @param {CategorySearcherConfig} config
     * @memberof CategorySearcher
     */
    static start(config) {
        const searcher = new CategorySearcher(config);

        chrome.storage.sync.get({ [config.optionName]: false }, items => {
            if (!items[config.optionName]) return;

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => searcher.#inject());
            } else {
                searcher.#inject();
            }
        });
    }

    // ── Data ───────────────────────────────────────────────────────────────

    /**
     * Picks the DB language whose category names best match the live category select.
     * Only used as a fallback when the game language has no data (or cannot be retrieved).
     *
     * @param {HTMLSelectElement} categorySelect
     * @return {{lang: string, matched: boolean}}
     */
    #detectLanguage(categorySelect) {
        const liveNames = new Set(Array.from(categorySelect.options).map(o => o.text.trim().toLowerCase()));
        let best = { lang: CategorySearcher.#DEFAULT_LANGUAGE_ID, score: 0 };
        Object.entries(this.#config.database).forEach(([lang, data]) => {
            const score = Object.values(data.categories)
                .filter(category => liveNames.has(category.n.toLowerCase())).length;
            if (score > best.score) best = { lang, score };
        });
        return { lang: best.lang, matched: best.score > 0 };
    }

    /**
     * Resolves the DB language to use: the user's game language when we have data for it, otherwise a guess based on
     * the live category names.
     *
     * @param {HTMLSelectElement} categorySelect
     * @return {Promise<{lang: string, matched: boolean}>}
     */
    async #resolveDbLanguage(categorySelect) {
        const gameLanguage = await Utils.getGameLanguage();
        if (gameLanguage && this.#config.database[gameLanguage.id]) {
            return { lang: String(gameLanguage.id), matched: true };
        }
        return this.#detectLanguage(categorySelect);
    }

    /**
     * Flattens the DB categories into a searchable list, using the live category names (game language) when available.
     *
     * @static
     * @param {object} categories
     * @param {HTMLSelectElement} categorySelect
     * @return {Array<{id: string, name: string, categoryId: string, categoryName: string}>}
     */
    static #buildEntryList(categories, categorySelect) {
        const liveNames = {};
        Array.from(categorySelect.options).forEach(o => { liveNames[o.value] = o.text.trim(); });

        const entries = [];
        Object.entries(categories).forEach(([categoryId, category]) => {
            const categoryName = liveNames[categoryId] || category.n;
            Object.entries(category.i).forEach(([id, name]) => {
                entries.push({ id, name, categoryId, categoryName });
            });
        });
        return entries;
    }

    // ── Selection in the game's selects ────────────────────────────────────

    /**
     * Sets a select value and fires its change event. This runs the game's inline postback handler and keeps the
     * Searchable Selects filter input in sync.
     *
     * @static
     * @param {HTMLSelectElement} select
     * @param {string} value
     */
    static #changeSelect(select, value) {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /**
     * Reads the selection in progress. sessionStorage is tab scoped and survives the postbacks of the game selects.
     *
     * @return {{step: string, categoryId: string, entryId: string}|null}
     */
    #readPending() {
        try {
            return JSON.parse(sessionStorage.getItem(this.#config.pendingKey));
        } catch (_) {
            return null;
        }
    }

    /**
     * @param {{step: string, categoryId: string, entryId: string}|null} pending
     */
    #writePending(pending) {
        try {
            if (pending) sessionStorage.setItem(this.#config.pendingKey, JSON.stringify(pending));
            else sessionStorage.removeItem(this.#config.pendingKey);
        } catch (_) { /* storage unavailable: the entry will need a manual selection */ }
    }

    /**
     * Starts the selection of an entry in the game selects.
     *
     * @param {HTMLSelectElement} categorySelect
     * @param {{id: string, categoryId: string}} entry
     */
    #selectEntry(categorySelect, entry) {
        const pending = { categoryId: entry.categoryId, entryId: entry.id };
        const entrySelect = new CssSelectorHelper(this.#config.entrySelectSelector).getSingle();
        if (categorySelect.value === entry.categoryId && entrySelect) {
            this.#writePending({ step: 'scroll', ...pending });
            CategorySearcher.#changeSelect(entrySelect, entry.id);
            return;
        }

        this.#writePending({ step: 'select-entry', ...pending });
        CategorySearcher.#changeSelect(categorySelect, entry.categoryId);
    }

    /**
     * Resumes a selection started before a postback. A selection that does not match what the page shows was
     * interrupted (e.g. by opening another page): it is dropped.
     *
     * @param {HTMLSelectElement} categorySelect
     */
    #resumePending(categorySelect) {
        const pending = this.#readPending();
        if (!pending) return;
        this.#writePending(null);

        const { entrySelectSelector, resultsSelector, logLabel } = this.#config;
        const { step, categoryId, entryId } = pending;
        const entrySelect = new CssSelectorHelper(entrySelectSelector).getSingle();
        const hasEntry = entrySelect && Array.from(entrySelect.options).some(o => o.value === entryId);
        if (categorySelect.value !== categoryId || !hasEntry) {
            Logger.debug(`${logLabel}: unable to select entry ${entryId} in category ${categoryId}`);
            return;
        }

        if (step === 'select-entry') {
            this.#writePending({ step: 'scroll', categoryId, entryId });
            CategorySearcher.#changeSelect(entrySelect, entryId);
        } else if (step === 'scroll' && entrySelect.value === entryId) {
            // Without results there is only the box of the selects to show. We scroll to the box and not to a select:
            // with Searchable Selects on the native selects are hidden
            const target = new CssSelectorHelper(resultsSelector).getSingle()
                || DbBuilderHelper.getContainingBox(categorySelect);
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    // ── UI ─────────────────────────────────────────────────────────────────

    /**
     * Appends the entry name to an element, highlighting the matched part.
     *
     * @static
     * @param {HTMLElement} parent
     * @param {string} name
     * @param {number} start
     * @param {number} length
     */
    static #appendHighlighted(parent, name, start, length) {
        if (start > 0) parent.appendChild(document.createTextNode(name.slice(0, start)));
        parent.appendChild(DbBuilderHelper.el('strong', name.slice(start, start + length)));
        if (start + length < name.length) parent.appendChild(document.createTextNode(name.slice(start + length)));
    }

    /**
     * Creates the link of a result.
     *
     * @param {HTMLSelectElement} categorySelect
     * @param {{id: string, name: string, categoryId: string}} entry
     * @return {HTMLAnchorElement}
     */
    #createLink(categorySelect, entry) {
        const { getEntryPath } = this.#config;
        const link = DbBuilderHelper.el('a');
        if (getEntryPath) {
            link.href = Utils.getServerLink(getEntryPath(entry.id));
        } else {
            link.href = '#';
            link.addEventListener('click', event => {
                event.preventDefault();
                this.#selectEntry(categorySelect, entry);
            });
        }
        return link;
    }

    /**
     * Builds the searcher box and wires its behaviour.
     *
     * @param {HTMLSelectElement} categorySelect
     * @param {{lang: string, matched: boolean}} language The resolved DB language
     * @return {HTMLElement}
     */
    #buildBox(categorySelect, { lang, matched }) {
        const { boxId, database, messages } = this.#config;
        const { el } = DbBuilderHelper;
        const categories = database[lang].categories;
        const entries = CategorySearcher.#buildEntryList(categories, categorySelect);

        const box = el('div');
        box.className = 'box';
        box.id = boxId;
        box.appendChild(el('h2', chrome.i18n.getMessage(messages.title)));

        box.appendChild(el('p', chrome.i18n.getMessage(messages.info,
            [entries.length.toLocaleString(), String(Object.keys(categories).length)])));
        if (!matched) box.appendChild(el('p', chrome.i18n.getMessage(messages.languageFallback)));

        // Search controls
        const controls = el('p');

        const searchInput = el('input');
        searchInput.type = 'text';
        searchInput.id = `${boxId}-search`;
        searchInput.className = 'round';
        searchInput.setAttribute('autocomplete', 'off');
        const searchLabel = el('label', chrome.i18n.getMessage(messages.searchLabel) + ' ');
        searchLabel.htmlFor = searchInput.id;

        const regexCheckbox = el('input');
        regexCheckbox.type = 'checkbox';
        regexCheckbox.id = `${boxId}-regex`;
        const regexLabel = el('label', chrome.i18n.getMessage('categorySearcherRegexLabel'));
        regexLabel.htmlFor = regexCheckbox.id;

        const maxInput = el('input');
        maxInput.type = 'number';
        maxInput.id = `${boxId}-max`;
        maxInput.className = 'round';
        maxInput.min = '1';
        maxInput.max = String(CategorySearcher.#MAX_RESULTS_LIMIT);
        maxInput.value = String(CategorySearcher.#DEFAULT_MAX_RESULTS);
        maxInput.style.width = '4em';
        const maxLabel = el('label', chrome.i18n.getMessage('categorySearcherMaxLabel') + ' ');
        maxLabel.htmlFor = maxInput.id;

        controls.append(searchLabel, searchInput, ' ', regexCheckbox, ' ', regexLabel, el('br'), maxLabel, maxInput);
        box.appendChild(controls);

        const status = el('p');
        box.appendChild(status);

        // The results table is created lazily on the first search: Searchable Tables
        // initialises DataTables on table.data only at page load, so it never wraps it.
        let table = null;
        let tbody = null;

        function getTbody() {
            if (tbody) return tbody;
            box.appendChild(el('p', chrome.i18n.getMessage(messages.selectHint)));
            table = el('table');
            table.className = 'data';
            const thead = el('thead');
            const headRow = el('tr');
            headRow.appendChild(el('th', '#'));
            headRow.appendChild(el('th', chrome.i18n.getMessage(messages.entryColumn)));
            headRow.appendChild(el('th', chrome.i18n.getMessage('categorySearcherColCategory')));
            thead.appendChild(headRow);
            tbody = el('tbody');
            table.append(thead, tbody);
            box.appendChild(table);
            return tbody;
        }

        function setTableVisible(visible) {
            if (table) table.style.display = visible ? '' : 'none';
        }

        const search = () => {
            const term = searchInput.value.trim();
            if (term.length < CategorySearcher.#MIN_CHARS) {
                status.textContent = term.length
                    ? chrome.i18n.getMessage('categorySearcherMinChars', [String(CategorySearcher.#MIN_CHARS)]) : '';
                setTableVisible(false);
                return;
            }

            let regex;
            try {
                const source = regexCheckbox.checked ? term : term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                regex = new RegExp(source, 'i');
            } catch (_) {
                status.textContent = chrome.i18n.getMessage('categorySearcherInvalidRegex');
                setTableVisible(false);
                return;
            }

            let maxResults = parseInt(maxInput.value, 10);
            if (isNaN(maxResults) || maxResults < 1) maxResults = CategorySearcher.#DEFAULT_MAX_RESULTS;
            maxResults = Math.min(maxResults, CategorySearcher.#MAX_RESULTS_LIMIT);

            const matches = [];
            entries.forEach(entry => {
                const match = regex.exec(entry.name);
                if (match && match[0].length) matches.push({ entry, index: match.index, length: match[0].length });
            });

            if (!matches.length) {
                status.textContent = chrome.i18n.getMessage(messages.noMatches);
                setTableVisible(false);
                return;
            }

            matches.sort((a, b) => a.index - b.index || a.entry.name.localeCompare(b.entry.name));
            const shown = matches.slice(0, maxResults);
            status.textContent = chrome.i18n.getMessage(messages.matches, [String(shown.length), String(matches.length)]);

            const body = getTbody();
            body.replaceChildren();
            shown.forEach(({ entry, index, length }, rowIndex) => {
                const row = el('tr');
                row.className = rowIndex % 2 === 0 ? 'odd' : 'even';

                const link = this.#createLink(categorySelect, entry);
                CategorySearcher.#appendHighlighted(link, entry.name, index, length);

                const nameCell = el('td');
                nameCell.appendChild(link);

                row.appendChild(el('td', String(rowIndex + 1)));
                row.appendChild(nameCell);
                row.appendChild(el('td', entry.categoryName));
                body.appendChild(row);
            });
            setTableVisible(true);
        };

        let debounceTimer = null;
        const scheduleSearch = () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(search, CategorySearcher.#SEARCH_DEBOUNCE_MS);
        };
        searchInput.addEventListener('input', scheduleSearch);
        maxInput.addEventListener('input', scheduleSearch);
        regexCheckbox.addEventListener('change', search);
        // Enter would submit the game's ASP.NET form
        searchInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') event.preventDefault();
        });
        maxInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') event.preventDefault();
        });

        return box;
    }

    /**
     * Injects the searcher box right before the game's box with the selects.
     */
    async #inject() {
        const { boxId, categorySelectSelector, getEntryPath } = this.#config;
        if (new CssSelectorHelper(`#${boxId}`).getSingle()) return;

        const categorySelect = new CssSelectorHelper(categorySelectSelector).getSingle();
        if (!categorySelect) return;

        const searchBox = DbBuilderHelper.getContainingBox(categorySelect);
        if (!searchBox) return;

        const language = await this.#resolveDbLanguage(categorySelect);
        // The box may have been injected by a concurrent call while we were waiting
        if (new CssSelectorHelper(`#${boxId}`).getSingle()) return;

        searchBox.parentNode.insertBefore(this.#buildBox(categorySelect, language), searchBox);
        if (!getEntryPath) this.#resumePending(categorySelect);
    }
}
