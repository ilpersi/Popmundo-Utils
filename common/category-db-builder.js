/**
 * @typedef {Object} CategoryDbBuilderConfig
 * @property {string} optionName chrome.storage.sync option that turns the builder on (off by default)
 * @property {string} boxId Id of the developer box
 * @property {string} logLabel Name of the builder, used in the logs
 * @property {string} pagePath Path of the game page with the two selects
 * @property {string} categorySelectSelector Selector of the category select
 * @property {string} entrySelectSelector Selector of the select with the entries of the selected category
 * @property {string} databaseName Name of the constant of the data file
 * @property {function(): (Object|undefined)} getDatabase Returns the database shipped with the extension, if any
 * @property {string} downloadFileName
 * @property {string[]} dataFileHeader Comment lines at the top of the data file
 * @property {boolean} tickInactiveLanguages Whether the languages marked as inactive by the game are ticked by default
 * @property {{title: string, info: string, done: string}} messages Keys of the texts that name what is read. The
 *   placeholders of `done` are: number of entries, number of categories, language name and language id
 */

/**
 * Developer-only crawler of the game pages where something is picked in two steps: a category select and, filled by the
 * game once a category is selected, a select with the entries of that category. It is shared by
 * features/item-category-db-builder.js (shop categories and item types) and features/skill-category-db-builder.js
 * (skill categories and skills).
 *
 * It adds a box before the one with the two selects, which reads every category and its entries and builds the database
 * of the matching searcher, { <game language id>: { categories: { <categoryId>: { n: <name>, i: { <entryId>: <name> } } } } }:
 *   - for the current game language: the entry is printed in the debug log, ready to be pasted in the data file;
 *   - for several languages: the account language is switched for each selected language (and restored at the end), the
 *     entries are printed in the debug log and the whole database can be downloaded as a stand-alone JavaScript file.
 *
 * Selecting a category in the game is an ASP.NET postback: we replay it with the page form for every category and read
 * the entry select of each response.
 *
 * @class CategoryDbBuilder
 */
class CategoryDbBuilder {

    /** @type {CategoryDbBuilderConfig} */
    #config;

    /**
     * @param {CategoryDbBuilderConfig} config
     */
    constructor(config) {
        this.#config = config;
    }

    /**
     * Adds the builder to the page, in a development install and when its option is on.
     *
     * @static
     * @param {CategoryDbBuilderConfig} config
     * @memberof CategoryDbBuilder
     */
    static start(config) {
        const builder = new CategoryDbBuilder(config);

        chrome.storage.local.get({ install_type: '' }, items => {
            if (items.install_type !== 'development') return;

            chrome.storage.sync.get({ [config.optionName]: false }, options => {
                if (!options[config.optionName]) return;

                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', () => builder.#inject());
                } else {
                    builder.#inject();
                }
            });
        });
    }

    // ── Reading the game data ──────────────────────────────────────────────

    /**
     * Reads the real options (placeholder excluded) of a game select.
     *
     * @static
     * @param {HTMLSelectElement} select
     * @return {Array<{id: string, name: string}>}
     */
    static #readOptions(select) {
        return Array.from(new CssSelectorHelper('option').getAll(select))
            .filter(option => option.value !== '0')
            .map(option => ({ id: option.value, name: option.text.trim() }));
    }

    /**
     * Fetches the page with the given category selected, replaying the game postback with the fields of the original
     * form, and reads its entries.
     *
     * @param {HTMLFormElement} form
     * @param {HTMLSelectElement} categorySelect
     * @param {string} categoryId
     * @return {Promise<Object<string, string>>} entry id -> entry name
     * @throws {Error} When the response is not the page with that category selected (e.g. after a logout)
     */
    async #readCategoryEntries(form, categorySelect, categoryId) {
        const { pagePath, categorySelectSelector, entrySelectSelector } = this.#config;
        const body = new URLSearchParams(new FormData(form));
        body.set('__EVENTTARGET', categorySelect.name);
        body.set('__EVENTARGUMENT', '');
        body.set(categorySelect.name, categoryId);

        const doc = await DbBuilderHelper.fetchDocument(pagePath, { method: 'POST', body });

        const answeredSelect = new CssSelectorHelper(categorySelectSelector).getSingle(doc);
        const entrySelect = new CssSelectorHelper(entrySelectSelector).getSingle(doc);
        if (!answeredSelect || answeredSelect.value !== categoryId || !entrySelect) {
            throw new Error(`The game did not select category ${categoryId}`);
        }
        return Object.fromEntries(CategoryDbBuilder.#readOptions(entrySelect).map(entry => [entry.id, entry.name]));
    }

    /**
     * Reads all the categories and their entries in the current game language.
     *
     * @param {function(string): void} onProgress Called with the progress message of each category
     * @return {Promise<{categories: Array<{id: string, name: string, entries: Object<string, string>}>, failed: string[]}>}
     */
    async #crawlLanguage(onProgress) {
        const { pagePath, categorySelectSelector, logLabel } = this.#config;
        const doc = await DbBuilderHelper.fetchDocument(pagePath);
        const categorySelect = new CssSelectorHelper(categorySelectSelector).getSingle(doc);
        const form = categorySelect && new CssSelectorHelper(DbBuilderHelper.FORM_SELECTOR).getSingle(doc);
        if (!form) throw new Error(`Form not found in ${pagePath}`);

        const categories = CategoryDbBuilder.#readOptions(categorySelect);
        const result = [];
        const failed = [];

        for (let i = 0; i < categories.length; i++) {
            const category = categories[i];
            onProgress(chrome.i18n.getMessage('categoryDbBuilderProgress',
                [category.name, String(i + 1), String(categories.length)]));
            try {
                const entries = await this.#readCategoryEntries(form, categorySelect, category.id);
                result.push({ ...category, entries });
            } catch (error) {
                Logger.warn(`${logLabel}: unable to read category ${category.name} (${category.id})`, error);
                failed.push(category.name);
            }
        }
        return { categories: result, failed };
    }

    // ── Formatting ─────────────────────────────────────────────────────────

    /**
     * Formats the data of a language as the entry to paste in the data file, with the same layout used there (ids in
     * ascending numeric order).
     *
     * @static
     * @param {{id: number, name: string}} language
     * @param {Array<{id: string, name: string, entries: Object<string, string>}>} categories
     * @return {string}
     */
    static #formatLanguage(language, categories) {
        const lines = [`    // ${language.name}`, `    ${language.id}: {`, '        categories: {'];
        categories
            .slice()
            .sort((a, b) => Number(a.id) - Number(b.id))
            .forEach(category => {
                // Integer-like keys are always serialized in ascending numeric order
                lines.push(`            ${category.id}: { n: ${JSON.stringify(category.name)}, i: ${JSON.stringify(category.entries)} },`);
            });
        lines.push('        }', '    },');
        return lines.join('\n');
    }

    /**
     * Ids of the languages already present in the database shipped with the extension.
     *
     * @return {number[]}
     */
    #getKnownLanguageIds() {
        return Object.keys(this.#config.getDatabase() || {}).map(Number);
    }

    /**
     * Builds the content of the downloadable file. When merging, the existing database is included and the newly read
     * languages override the existing ones with the same id.
     *
     * @param {Array<{id: number, text: string}>} newLanguages The newly read languages, already formatted
     * @param {boolean} merge Whether to include the existing database
     * @param {Map<number, string>} languageNames Language names by id, used for the comments of existing languages
     * @return {string}
     */
    #buildFileContent(newLanguages, merge, languageNames) {
        const { dataFileHeader, databaseName, getDatabase } = this.#config;
        const textsById = new Map();

        if (merge) {
            Object.entries(getDatabase() || {}).forEach(([key, data]) => {
                const id = Number(key);
                const categories = Object.entries(data.categories).map(([categoryId, category]) => ({
                    id: categoryId, name: category.n, entries: category.i,
                }));
                textsById.set(id, CategoryDbBuilder.#formatLanguage({ id, name: languageNames.get(id) || `Language ${id}` }, categories));
            });
        }
        newLanguages.forEach(language => textsById.set(language.id, language.text));

        const texts = Array.from(textsById).sort(([a], [b]) => a - b).map(([, text]) => text);
        return [...dataFileHeader, `const ${databaseName} = {`, ...texts, '};', ''].join('\n');
    }

    // ── UI ─────────────────────────────────────────────────────────────────

    /**
     * Builds the entry for the current game language and prints it in the debug log.
     *
     * @param {HTMLElement} status
     */
    async #buildCurrentLanguage(status) {
        const { logLabel, messages } = this.#config;
        const language = await Utils.getGameLanguage();
        if (!language) {
            status.textContent = chrome.i18n.getMessage('categoryDbBuilderNoLanguage');
            return;
        }

        const { categories, failed } = await this.#crawlLanguage(message => { status.textContent = message; });

        const entryCount = categories.reduce((sum, category) => sum + Object.keys(category.entries).length, 0);
        Logger.debug(`${logLabel}: ${language.name} (id ${language.id})\n${CategoryDbBuilder.#formatLanguage(language, categories)}`);

        status.textContent = chrome.i18n.getMessage(messages.done,
            [String(entryCount), String(categories.length), language.name, String(language.id)]);
        if (failed.length) {
            status.textContent += ' ' + chrome.i18n.getMessage('categoryDbBuilderFailed',
                [String(failed.length), failed.join(', ')]);
        }
    }

    /**
     * Builds the entries of the selected languages, switching the account language for each one and restoring it at the
     * end, and prepares the stand-alone file for download.
     *
     * @param {Array<{id: number, name: string}>} selected
     * @param {boolean} skipKnown Whether to skip the languages already present in the database
     * @param {HTMLElement} status
     * @param {HTMLInputElement} downloadButton
     * @param {function(Array<{id: number, text: string}>): void} setNewLanguages Receives the newly read languages
     */
    async #buildLanguages(selected, skipKnown, status, downloadButton, setNewLanguages) {
        const { logLabel } = this.#config;
        if (!selected.length) {
            status.textContent = chrome.i18n.getMessage('categoryDbBuilderNoneSelected');
            return;
        }

        let skippedLanguages = [];
        if (skipKnown) {
            const knownIds = this.#getKnownLanguageIds();
            skippedLanguages = selected.filter(language => knownIds.includes(language.id));
            selected = selected.filter(language => !knownIds.includes(language.id));
            if (!selected.length) {
                status.textContent = chrome.i18n.getMessage('categoryDbBuilderAllKnown');
                return;
            }
        }

        const original = await Utils.getGameLanguage();
        if (!original) {
            status.textContent = chrome.i18n.getMessage('categoryDbBuilderNoLanguage');
            return;
        }

        downloadButton.style.display = 'none';
        const newLanguages = [];
        const failedLanguages = [];

        // Remembered so the language can be restored even if this run is interrupted
        await chrome.storage.local.set({ [DbBuilderHelper.ORIGINAL_LANGUAGE_KEY]: original.id });
        try {
            for (let i = 0; i < selected.length; i++) {
                const language = selected[i];
                const prefix = message => chrome.i18n.getMessage('categoryDbBuilderLanguageProgress',
                    [language.name, String(i + 1), String(selected.length), message]);
                try {
                    status.textContent = prefix('...');
                    await DbBuilderHelper.switchLanguage(language.id);
                    const { categories, failed } = await this.#crawlLanguage(message => { status.textContent = prefix(message); });
                    if (failed.length) {
                        // An incomplete language would silently lose entries, so it is left out
                        throw new Error(`Categories not read: ${failed.join(', ')}`);
                    }
                    const text = CategoryDbBuilder.#formatLanguage(language, categories);
                    Logger.debug(`${logLabel}: ${language.name} (id ${language.id})\n${text}`);
                    newLanguages.push({ id: language.id, text });
                } catch (error) {
                    Logger.warn(`${logLabel}: language ${language.name} (${language.id}) skipped`, error);
                    failedLanguages.push(language.name);
                }
            }
        } finally {
            try {
                await DbBuilderHelper.restoreLanguage(original.id);
            } catch (error) {
                Logger.error(`${logLabel}: unable to restore the game language`, error);
                status.textContent = chrome.i18n.getMessage('categoryDbBuilderRestoreFailed');
                // The marker is kept: the Restore button is shown at the next visit
                setNewLanguages(newLanguages);
                downloadButton.style.display = newLanguages.length ? '' : 'none';
                return;
            }
        }

        setNewLanguages(newLanguages);
        downloadButton.style.display = newLanguages.length ? '' : 'none';
        status.textContent = chrome.i18n.getMessage('categoryDbBuilderAllDone',
            [String(newLanguages.length), newLanguages.map(language => language.id).join(', ')]);
        if (skippedLanguages.length) {
            status.textContent += ' ' + chrome.i18n.getMessage('categoryDbBuilderLanguagesSkipped',
                [skippedLanguages.map(language => language.name).join(', ')]);
        }
        if (failedLanguages.length) {
            status.textContent += ' ' + chrome.i18n.getMessage('categoryDbBuilderLanguagesFailed',
                [failedLanguages.join(', ')]);
        }
    }

    /**
     * Fills the language checklist from the language settings page.
     *
     * @param {HTMLElement} list
     * @param {HTMLElement} status
     * @param {Map<number, string>} languageNames Filled with the language names by id
     * @return {Promise<void>}
     */
    async #fillLanguageList(list, status, languageNames) {
        const { boxId, tickInactiveLanguages } = this.#config;
        status.textContent = chrome.i18n.getMessage('categoryDbBuilderLoadingLanguages');
        const { languages } = DbBuilderHelper.readLanguages(
            await DbBuilderHelper.fetchDocument(DbBuilderHelper.LANGUAGE_SETTINGS_PATH));

        languages.forEach(language => {
            languageNames.set(language.id, language.name);

            const checkbox = DbBuilderHelper.el('input');
            checkbox.type = 'checkbox';
            checkbox.id = `${boxId}-lang-${language.id}`;
            checkbox.checked = language.active || tickInactiveLanguages;
            checkbox.dataset.languageId = String(language.id);
            checkbox.dataset.languageName = language.name;

            const label = DbBuilderHelper.el('label', ` ${language.name}${language.active ? '' : ' *'}`);
            label.htmlFor = checkbox.id;

            const item = DbBuilderHelper.el('span');
            item.style.display = 'inline-block';
            item.style.marginRight = '1em';
            item.append(checkbox, label);
            list.appendChild(item);
        });
        status.textContent = '';
    }

    /**
     * Builds the developer box.
     *
     * @param {boolean} needsRestore True when a previous multi-language run did not restore the language
     * @return {HTMLElement}
     */
    #buildBox(needsRestore) {
        const { boxId, logLabel, downloadFileName, messages } = this.#config;
        const { el, createButton } = DbBuilderHelper;

        const box = el('div');
        box.className = 'box';
        box.id = boxId;
        box.appendChild(el('h2', chrome.i18n.getMessage(messages.title)));

        // Current language
        box.appendChild(el('p', chrome.i18n.getMessage(messages.info)));
        const currentButton = createButton(chrome.i18n.getMessage('categoryDbBuilderButton'));
        const currentParagraph = el('p');
        currentParagraph.appendChild(currentButton);
        box.appendChild(currentParagraph);

        // Several languages
        box.appendChild(el('h3', chrome.i18n.getMessage('categoryDbBuilderAllTitle')));
        box.appendChild(el('p', chrome.i18n.getMessage('categoryDbBuilderAllInfo')));
        const languageList = el('p');
        box.appendChild(languageList);

        let optionCount = 0;
        /**
         * Creates a labelled checkbox in its own paragraph.
         *
         * @param {string} label
         * @param {boolean} checked
         * @return {HTMLInputElement}
         */
        const addOption = (label, checked) => {
            const checkbox = el('input');
            checkbox.type = 'checkbox';
            checkbox.id = `${boxId}-option-${optionCount++}`;
            checkbox.checked = checked;
            const optionLabel = el('label', ' ' + label);
            optionLabel.htmlFor = checkbox.id;
            const paragraph = el('p');
            paragraph.append(checkbox, optionLabel);
            box.appendChild(paragraph);
            return checkbox;
        };
        const skipKnownCheckbox = addOption(chrome.i18n.getMessage('categoryDbBuilderSkipKnown'), false);
        const mergeCheckbox = addOption(chrome.i18n.getMessage('categoryDbBuilderMerge'), true);

        const allButton = createButton(chrome.i18n.getMessage('categoryDbBuilderBuildAll'));
        const downloadButton = createButton(chrome.i18n.getMessage('categoryDbBuilderDownload'));
        downloadButton.style.display = 'none';
        const restoreButton = createButton(chrome.i18n.getMessage('categoryDbBuilderRestore'));
        const allParagraph = el('p');
        allParagraph.append(allButton, ' ', downloadButton);
        box.appendChild(allParagraph);

        const status = el('p');
        box.appendChild(status);

        if (needsRestore) {
            const restoreParagraph = el('p', chrome.i18n.getMessage('categoryDbBuilderRestoreInfo') + ' ');
            restoreParagraph.appendChild(restoreButton);
            box.insertBefore(restoreParagraph, box.children[1]);
        }

        const buttons = [currentButton, allButton, restoreButton, skipKnownCheckbox, mergeCheckbox];
        const runExclusive = action => DbBuilderHelper.runExclusive(buttons, status, action, logLabel);
        const languageNames = new Map();
        let newLanguages = [];

        currentButton.addEventListener('click', () => runExclusive(() => this.#buildCurrentLanguage(status)));

        allButton.addEventListener('click', () => runExclusive(() => {
            const selected = Array.from(new CssSelectorHelper('input[type="checkbox"]').getAll(languageList))
                .filter(checkbox => checkbox.checked)
                .map(checkbox => ({ id: parseInt(checkbox.dataset.languageId), name: checkbox.dataset.languageName }));
            return this.#buildLanguages(selected, skipKnownCheckbox.checked, status, downloadButton,
                languages => { newLanguages = languages; });
        }));

        // The merge option is read here, so it can be changed after a run
        downloadButton.addEventListener('click', () => {
            if (newLanguages.length) {
                DbBuilderHelper.downloadTextFile(downloadFileName,
                    this.#buildFileContent(newLanguages, mergeCheckbox.checked, languageNames));
            }
        });

        restoreButton.addEventListener('click', () => runExclusive(async () => {
            const key = DbBuilderHelper.ORIGINAL_LANGUAGE_KEY;
            const stored = await chrome.storage.local.get({ [key]: null });
            if (stored[key] === null) return;
            await DbBuilderHelper.restoreLanguage(stored[key]);
            restoreButton.parentNode.remove();
        }));

        runExclusive(() => this.#fillLanguageList(languageList, status, languageNames));

        return box;
    }

    /**
     * Injects the builder box right before the game's box with the two selects.
     */
    async #inject() {
        const { boxId, categorySelectSelector } = this.#config;
        if (new CssSelectorHelper(`#${boxId}`).getSingle()) return;

        const categorySelect = new CssSelectorHelper(categorySelectSelector).getSingle();
        if (!categorySelect) return;

        const searchBox = DbBuilderHelper.getContainingBox(categorySelect);
        if (!searchBox) return;

        const key = DbBuilderHelper.ORIGINAL_LANGUAGE_KEY;
        const stored = await chrome.storage.local.get({ [key]: null });
        // The box may have been injected by a concurrent call while we were waiting
        if (new CssSelectorHelper(`#${boxId}`).getSingle()) return;

        searchBox.parentNode.insertBefore(this.#buildBox(stored[key] !== null), searchBox);
    }
}
