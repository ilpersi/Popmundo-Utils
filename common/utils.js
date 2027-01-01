/**
 * A generic class containing misc utilities methods to be used in different content scripts
 *
 * @class Utils
 */
class Utils {

    /**
     * Regular expression to find the javascript code used to draw stars in the game
     *
     * @readonly
     * @static
     * @memberof Utils
     */
    static get starsJSRE() {
        const returnRE = /<script type="text\/javascript">drawStarCount\((?<goldStars>[0-5]),\s*(?<whiteStars>[0-5]),\s*(?<greyStars>[0-5]),\s*"(?<starTXT>[^"]+?)",\s*"(?<starClass>[^"]*?)",\s*"(?<imgPath>[^"]*?)",\s*(?<txtOnly>false|true)\s*\);*<\/script>/gm;
        return returnRE;
    }

    /**
     * Regular expression to find the javascript code used to draw progress bars in the game
     *
     * @readonly
     * @static
     * @memberof Utils
     */
    static get progressBarJSRE() {
        // <script type="text/javascript">drawProgressBar(0, false, "0%", "progressBar", false, "0%");</script>
        const returnRE = /<script type="text\/javascript">drawProgressBar\((?<progressInt>[0-9]{1,3}),\s*(?<bool1>false|true),\s*"(?<progressStr>[^"]+?)",\s*"(?<style>[^"]+?)",\s*(?<bool2>false|true),\s*"(?<progressStr2>[^"]+?)"\s*\);<\/script>/gm;
        return returnRE;
    }

    /**
     * Regular expression to find the javascript code used to draw plus-minus bars in the game
     *
     * @readonly
     * @static
     * @memberof Utils
     */
    static get plusMinusBarJSRE() {
        // <script type="text/javascript">drawPlusMinusBar(0, "0%", "plusMinusBar", false, "0%");</script>
        const returnRE = /<script type="text\/javascript">drawPlusMinusBar\((?<progressInt>-{0,1}[0-9]{1,3}),\s*"(?<progressStr>[^"]+?)",\s*"(?<style>[^"]+?)",\s*(?<bool1>false|true),\s*"(?<progressStr2>[^"]+?)"\s*\);<\/script>/gm;
        return returnRE;
    }

    /**
     * Get the name of the character you are playing, from the character selector in the top bar.
     * The selector is on every in-game page, including pages that do not show your character
     * (for example band pages).
     *
     * @static
     * @return {string} The name of your character if found, otherwise ''
     * @memberof Utils
     */
    static getCurrentCharName() {
        const SELECTED_OPTION = 'select[id$="ucCharacterBar_ddlCurrentCharacter"] > option:checked';
        const option = new CssSelectorHelper(SELECTED_OPTION).getSingle();

        // The "0" option is the link to the character selection page, not a character.
        if (!option || option.value === '0') return '';
        return option.textContent.trim();
    }

    /**
     * Get the id of the character shown in the character box of the page, whoever it belongs to.
     * Only character pages have this box; the id holder of other pages (bands, venues...)
     * is ignored.
     *
     * @static
     * @return {int} The id of the character shown in the page if found, otherwise 0
     * @memberof Utils
     */
    static getShownCharID() {
        const ID_HOLDER = '#ppm-content > div.box.ofauto.charPresBox > div.avatar.idTrigger > div.idHolder';
        const idHolderElem = new CssSelectorHelper(ID_HOLDER).getSingle();
        const id = idHolderElem ? parseInt(idHolderElem.textContent, 10) : 0;

        return Number.isNaN(id) ? 0 : id;
    }

    /**
     * Get the name of the character shown in the character box of the page, whoever it belongs to.
     *
     * @static
     * @return {string} The name of the character shown in the page if found, otherwise ''
     * @memberof Utils
     */
    static getShownCharName() {
        const nameNode = new CssSelectorHelper('#ppm-content > div.box.ofauto.charPresBox > h2').getSingle();
        return nameNode ? nameNode.textContent.trim() : '';
    }

    /**
     * Tells if the character box of the page shows your own character, by comparing its name
     * with the character selected in the top bar.
     *
     * @static
     * @return {boolean}
     * @memberof Utils
     */
    static isShownCharMine() {
        const currentName = Utils.getCurrentCharName();
        return currentName !== '' && Utils.getShownCharName() === currentName;
    }

    /**
     * Get the id of your own character from the page.
     * Only found on pages that show your own character box (your profile, relations, items...);
     * on other pages, including other characters' profiles and band pages, it returns 0.
     *
     * @static
     * @return {int} The id of your character if found, otherwise 0
     * @memberof Utils
     */
    static getMyID() {
        return Utils.isShownCharMine() ? Utils.getShownCharID() : 0;
    }

    /**
     * Get the name of your own character from the page character box.
     * Found on the same pages as Utils.getMyID(); returns an empty string elsewhere.
     *
     * @static
     * @return {string} The name of your character if found, otherwise ''
     * @memberof Utils
     */
    static getMyName() {
        return Utils.isShownCharMine() ? Utils.getShownCharName() : '';
    }

    /**
     * Extracts the character picture URL from the avatar div's inline
     * `background: url(...)` style in the character presentation box.
     *
     * @static
     * @param {Document|Element} [contextNode=document]
     * @return {string} The picture URL, or '' when it cannot be found/parsed.
     * @memberof Utils
     */
    static getCharacterPictureURL(contextNode = document) {
        const AVATAR_SELECTOR = '#ppm-content > div.box.ofauto.charPresBox > div.avatar.pointer.idTrigger';
        const avatarNode = new CssSelectorHelper(AVATAR_SELECTOR).getSingle(contextNode);
        if (!avatarNode) return '';

        const style = avatarNode.getAttribute('style') || '';
        const match = /url\(\s*['"]?([^'")]+)['"]?\s*\)/.exec(style);
        return match ? match[1] : '';
    }

    /**
     * Resolve the current character's {id, name} on any game page:
     *   1. the page, when it shows your own character box (Utils.getMyID() + Utils.getMyName())
     *   2. all_characters_details["name-id"] in local storage, looked up by the character
     *      selected in the top bar (Utils.getCurrentCharName())
     *
     * Local storage is used rather than session storage because it survives the MV3 service
     * worker being reaped (issue #15) and browser restarts. It is filled by
     * global-content-script on every page that shows your own character box, and by
     * manage-player-db on the character selection page.
     *
     * @static
     * @param {Object} [charactersDB] The all_characters_details object, when the caller has
     *   already loaded it; read from local storage otherwise.
     * @return {Promise<{id: number, name: string}>} {id: 0, name: ''} when neither source knows it.
     * @memberof Utils
     */
    static async getMyCharDetails(charactersDB = null) {
        const id = Utils.getMyID();
        if (id) return { id, name: Utils.getMyName() };

        const currentName = Utils.getCurrentCharName();
        if (currentName === '') return { id: 0, name: '' };

        try {
            if (!charactersDB) {
                const items = await chrome.storage.local.get({ all_characters_details: { 'name-id': {} } });
                charactersDB = items.all_characters_details;
            }
            const nameIdMap = (charactersDB && charactersDB['name-id']) || {};
            const dbID = parseInt(nameIdMap[currentName], 10);
            if (dbID > 0) return { id: dbID, name: currentName };
        } catch (_) {
            // Extension context invalidated — nothing else to try.
        }

        return { id: 0, name: '' };
    }

    /**
     * @private
     * Memoized in-flight promise so concurrent callers of getGameLanguage() share one fetch.
     */
    static _gameLanguagePromise = null;

    /**
     * Extracts the game language from the language settings page.
     * Pure parser: works on the live document as well as on a DOMParser-built one.
     *
     * @static
     * @param {Document|Element} [contextNode=document]
     * @return {{id: number, name: string}|null} The selected language, or null when not found.
     * @memberof Utils
     */
    static parseGameLanguage(contextNode = document) {
        const LANGUAGE_SELECT = 'select[id$="ddlLanguage"]';
        const select = new CssSelectorHelper(LANGUAGE_SELECT).getSingle(contextNode);
        if (!select) return null;

        // A document built by DOMParser has no live selection state, so we fall back to the selected attribute.
        const option = new CssSelectorHelper('option:checked').getSingle(select)
            || new CssSelectorHelper('option[selected]').getSingle(select);
        if (!option) return null;

        const id = parseInt(option.value);
        const name = option.textContent.trim();
        return (Number.isFinite(id) && name) ? { id, name } : null;
    }

    /**
     * Stores the game language in session storage (via the background service worker).
     *
     * @static
     * @param {{id: number, name: string}} language
     * @memberof Utils
     */
    static async setGameLanguage(language) {
        await chrome.runtime.sendMessage({
            'type': 'storage.session',
            'payload': 'set',
            'param': { 'game_language': language },
        });
        await Utils.#rememberGameLanguage(language);
    }

    /**
     * Keeps the last known game language in local storage. The options page cannot use it from the session cache
     * (cleared when the browser closes) and cannot fetch the game, so it relies on this copy.
     *
     * @static
     * @param {{id: number, name: string}} language
     * @memberof Utils
     */
    static async #rememberGameLanguage(language) {
        try {
            await chrome.storage.local.set({ 'game_language_last': language });
        } catch (e) {
            Logger.warn('Unable to remember the game language', e);
        }
    }

    /**
     * Get the language set by the user in the game. The value is retrieved lazily: it is read from the
     * session cache and, only when missing, fetched from the language settings page and cached.
     * The cache is also refreshed when the user visits that page (see features/language-settings.js).
     *
     * @static
     * @return {Promise<{id: number, name: string}|null>} The language id and its (localized) name, or null on failure.
     * @memberof Utils
     */
    static getGameLanguage() {
        if (!Utils._gameLanguagePromise) {
            Utils._gameLanguagePromise = Utils.#loadGameLanguage().finally(() => {
                Utils._gameLanguagePromise = null;
            });
        }
        return Utils._gameLanguagePromise;
    }

    static async #loadGameLanguage() {
        try {
            const items = await chrome.runtime.sendMessage({
                'type': 'storage.session',
                'payload': 'get',
                'param': ['game_language'],
            });
            const cached = items && items['game_language'];
            if (cached && cached.id && cached.name) {
                // A session cache hit never goes through setGameLanguage, so the local copy is refreshed here too
                await Utils.#rememberGameLanguage(cached);
                return cached;
            }
        } catch (_) {
            // Service worker unavailable: fall through to fetching the page.
        }

        try {
            const url = Utils.getServerLink('/User/Popmundo.aspx/User/LanguageSettings');
            // The session storage is our cache, so we skip the in-memory one of TimedFetch.
            const html = await new TimedFetch().fetch(url, {}, false);
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const language = Utils.parseGameLanguage(doc);
            if (!language) throw new Error('Language combo not found in the settings page');

            await Utils.setGameLanguage(language);
            return language;
        } catch (e) {
            Logger.warn('Unable to retrieve the game language', e);
            return null;
        }
    }

    /**
     * Returns the input as a plain (non-array, non-null) object, otherwise {}.
     * Defensive normalizer for the per-character exclude-list maps stored in sync.
     *
     * @static
     * @memberof Utils
     */
    static normalizeExcludeMap(raw) {
        return (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) ? raw : {};
    }

    /**
     * Extracts the numeric character ID from an exclude-list entry, accepting both
     * the legacy `{id, name}` object shape and the v2 plain-id shape.
     * Returns null if the entry can't be parsed.
     *
     * @static
     * @memberof Utils
     */
    static excludeEntryId(entry) {
        const raw = (typeof entry === 'object' && entry !== null) ? entry.id : entry;
        const id = Number(raw);
        return (Number.isFinite(id) && id > 0) ? id : null;
    }

    /**
     * Number of buckets used to shard the synced character-name cache. Sized so the
     * theoretical worst case (10 of your chars × 100 entries × 2 features = 2000
     * unique excluded characters × ~25 bytes each ≈ 50 KB) stays well under the 8 KB
     * per-item sync quota in every bucket. 8 keeps each bucket ≤ ~6.25 KB at worst.
     *
     * @readonly
     * @static
     * @memberof Utils
     */
    static EXCLUDE_NAME_BUCKETS = 8;

    /**
     * @private
     * Memoized promise so concurrent callers within a single content-script context
     * share one migration run instead of racing.
     */
    static _excludeMigrationPromise = null;

    /**
     * Returns the array of numeric IDs excluded by the given player character for
     * the named feature, reading from the per-character sharded sync key
     * `<featureKey>_<myCharID>`. Falls back to the legacy single-key map if the
     * shard hasn't been written yet (i.e. before migration completes).
     *
     * @static
     * @memberof Utils
     */
    static async getExcludedIds(featureKey, myCharID) {
        await Utils.ensureExcludeListsMigrated();
        const shardKey = `${featureKey}_${myCharID}`;
        const data = await chrome.storage.sync.get({ [shardKey]: null, [featureKey]: null });

        if (Array.isArray(data[shardKey])) {
            return data[shardKey].map(e => Utils.excludeEntryId(e)).filter(id => id !== null);
        }
        // Legacy fallback (pre-migration data)
        if (data[featureKey] && typeof data[featureKey] === 'object' && !Array.isArray(data[featureKey])) {
            const list = data[featureKey][String(myCharID)];
            if (Array.isArray(list)) {
                return list.map(e => Utils.excludeEntryId(e)).filter(id => id !== null);
            }
        }
        return [];
    }

    /**
     * Idempotently records a {id → name} mapping in the bucketed name cache
     * (`synced_char_names_<bucket>` keys). No-op if the name is already up to date.
     *
     * @static
     * @memberof Utils
     */
    static async cacheCharName(charID, charName) {
        if (!charID || !charName) return;
        const id = Number(charID);
        if (!Number.isFinite(id) || id <= 0) return;
        const bucketKey = `synced_char_names_${id % Utils.EXCLUDE_NAME_BUCKETS}`;
        const key = String(id);
        const stored = await chrome.storage.sync.get({ [bucketKey]: {} });
        const bucket = (typeof stored[bucketKey] === 'object' && stored[bucketKey] !== null && !Array.isArray(stored[bucketKey])) ? stored[bucketKey] : {};
        if (bucket[key] === charName) return;
        bucket[key] = String(charName);
        await chrome.storage.sync.set({ [bucketKey]: bucket });
    }

    /**
     * Loads and returns the merged synced_char_names map across all buckets.
     * Single round-trip (one storage.get with all bucket keys).
     *
     * @return {Promise<Object<string, string>>}
     * @static
     * @memberof Utils
     */
    static async loadSyncedCharNames() {
        const defaults = {};
        for (let i = 0; i < Utils.EXCLUDE_NAME_BUCKETS; i++) defaults[`synced_char_names_${i}`] = {};
        const stored = await chrome.storage.sync.get(defaults);
        const merged = {};
        for (let i = 0; i < Utils.EXCLUDE_NAME_BUCKETS; i++) {
            const bucket = stored[`synced_char_names_${i}`];
            if (typeof bucket === 'object' && bucket !== null && !Array.isArray(bucket)) {
                Object.assign(merged, bucket);
            }
        }
        return merged;
    }

    /**
     * Toggles the given character's presence in the named feature's per-char
     * exclusion shard. Updates the bucketed name cache when adding. Falls back to
     * the legacy single-key map for the read if the shard doesn't exist yet, so
     * pre-migration data isn't dropped on a toggle. Returns true if now excluded.
     *
     * @param {string} featureKey 'mass_interact_exclude_id' or 'call_exclude_id'
     * @param {string} myCharKey  Active player character ID as a string
     * @param {number} charID     Numeric ID of the character to toggle
     * @param {string} charName   Display name (used only when adding)
     * @return {Promise<boolean>}
     * @static
     * @memberof Utils
     */
    static async toggleExclusion(featureKey, myCharKey, charID, charName) {
        await Utils.ensureExcludeListsMigrated();
        const shardKey = `${featureKey}_${myCharKey}`;
        const data = await chrome.storage.sync.get({ [shardKey]: null, [featureKey]: null });

        let ids;
        if (Array.isArray(data[shardKey])) {
            ids = data[shardKey].map(e => Utils.excludeEntryId(e)).filter(id => id !== null);
        } else if (data[featureKey] && typeof data[featureKey] === 'object' && !Array.isArray(data[featureKey])) {
            const list = data[featureKey][myCharKey];
            ids = Array.isArray(list) ? list.map(e => Utils.excludeEntryId(e)).filter(id => id !== null) : [];
        } else {
            ids = [];
        }

        const idx = ids.indexOf(charID);
        const nowExcluded = idx === -1;
        if (nowExcluded) ids.push(charID);
        else ids.splice(idx, 1);

        await chrome.storage.sync.set({ [shardKey]: ids });
        if (nowExcluded) await Utils.cacheCharName(charID, charName);
        return nowExcluded;
    }

    /**
     * Resolves a character ID to a display name with a graceful fallback chain:
     *   1. synced_char_names (merged buckets, populated by Utils.cacheCharName)
     *   2. all_characters_details["id-name"] (local, populated by global-content-script)
     *   3. legacyName carried inside the entry, if any
     *   4. "#<id>" placeholder
     *
     * Pure helper — pass in pre-loaded lookup tables so callers can resolve many IDs
     * without hammering storage.
     *
     * @static
     * @memberof Utils
     */
    static resolveCharName(charID, syncedNames, idNameMap, legacyName) {
        const key = String(charID);
        if (syncedNames && syncedNames[key]) return syncedNames[key];
        if (idNameMap && idNameMap[key]) return idNameMap[key];
        if (legacyName) return legacyName;
        return `#${key}`;
    }

    /**
     * Idempotent guard so any read/write entry point can `await Utils.ensureExcludeListsMigrated()`
     * before touching exclusion data. Memoized within a content-script context so concurrent
     * callers share one in-flight migration.
     *
     * @static
     * @memberof Utils
     */
    static ensureExcludeListsMigrated() {
        if (!Utils._excludeMigrationPromise) {
            Utils._excludeMigrationPromise = Utils.migrateExcludeListsSharded();
        }
        return Utils._excludeMigrationPromise;
    }

    /**
     * Builds a single JSON-serializable snapshot useful for bug reports:
     *   - extension version + collection timestamp + current URL + userAgent
     *   - sync storage usage (total + per-key sizes) and the 102 KB cap
     *   - local storage usage and the 5 MB cap
     *   - current character {id, name} (via the resilient resolver)
     *   - exclusion-shard counts (number of mass-interact / call-all-friends shards, name buckets)
     *   - the persisted diagnostic ring buffer (last ~200 warn/error entries)
     *
     * Designed to be one paste in a GitHub issue — replaces the "open the
     * service-worker console, run these four commands, screenshot the result"
     * dance from the troubleshooting template (issue #15).
     *
     * @static
     * @return {Promise<Object>}
     * @memberof Utils
     */
    static async collectDiagnostics() {
        const out = {
            ts: new Date().toISOString(),
            version: 'unknown',
            url: (typeof window !== 'undefined' && window.location) ? window.location.href : '',
            userAgent: (typeof navigator !== 'undefined') ? navigator.userAgent : '',
            storage: {},
            charInfo: null,
            exclusionStats: {},
            log: [],
            collectionErrors: [],
        };

        try { out.version = chrome.runtime.getManifest().version; }
        catch (e) { out.collectionErrors.push(`manifest: ${e && e.message || e}`); }

        try {
            const syncBytes = await chrome.storage.sync.getBytesInUse(null);
            const syncAll = await chrome.storage.sync.get(null);
            const perKey = {};
            for (const [k, v] of Object.entries(syncAll)) {
                try { perKey[k] = JSON.stringify(v).length; } catch (_) { perKey[k] = -1; }
            }
            out.storage.sync = { bytesUsed: syncBytes, bytesCap: 102400, perItemCap: 8192, perKey };
        } catch (e) { out.collectionErrors.push(`sync: ${e && e.message || e}`); }

        try {
            const localBytes = await chrome.storage.local.getBytesInUse(null);
            out.storage.local = { bytesUsed: localBytes, bytesCap: 5242880 };
        } catch (e) { out.collectionErrors.push(`local: ${e && e.message || e}`); }

        try { out.charInfo = await Utils.getMyCharDetails(); }
        catch (e) { out.collectionErrors.push(`char: ${e && e.message || e}`); }

        try {
            const keys = (out.storage.sync && out.storage.sync.perKey) ? Object.keys(out.storage.sync.perKey) : [];
            out.exclusionStats = {
                mass_interact_shards: keys.filter(k => k.startsWith('mass_interact_exclude_id_')).length,
                call_exclude_shards: keys.filter(k => k.startsWith('call_exclude_id_')).length,
                name_buckets: keys.filter(k => k.startsWith('synced_char_names_')).length,
                migration_done: !!(out.storage.sync && out.storage.sync.perKey && out.storage.sync.perKey.exclude_format_sharded_migrated !== undefined),
            };
        } catch (e) { out.collectionErrors.push(`exclusion-stats: ${e && e.message || e}`); }

        try { out.log = await Logger.getDiagnosticBuffer(); }
        catch (e) { out.collectionErrors.push(`log: ${e && e.message || e}`); }

        return out;
    }

    /**
     * One-shot migration of legacy single-key exclusion lists
     *   `mass_interact_exclude_id = {charKey: [{id,name},…]}` (original shape)
     *   `call_exclude_id          = {charKey: [{id,name},…]}`
     *   `synced_char_names        = {id: name, …}` (only present in unpublished v2 dev builds)
     * into per-character sharded keys plus a bucketed name cache:
     *   `mass_interact_exclude_id_<charKey> = [id, …]`
     *   `call_exclude_id_<charKey>          = [id, …]`
     *   `synced_char_names_0…7              = {id: name, …}`
     *
     * Gated by `exclude_format_sharded_migrated` so it runs at most once per account.
     * Cleans up the legacy keys (and the unpublished v2 single-key cache + flag) after
     * a successful write.
     *
     * @static
     * @memberof Utils
     */
    static async migrateExcludeListsSharded() {
        const FLAG = 'exclude_format_sharded_migrated';
        const data = await chrome.storage.sync.get({
            [FLAG]: false,
            mass_interact_exclude_id: null,
            call_exclude_id: null,
            synced_char_names: null,
        });
        if (data[FLAG]) return;

        const writeBack = {};
        const removeKeys = [];

        // Bucketed accumulator for any names lifted out of legacy entries or the v2 cache.
        const namesPerBucket = new Array(Utils.EXCLUDE_NAME_BUCKETS).fill(null).map(() => ({}));

        const processFeature = (featureKey) => {
            const map = Utils.normalizeExcludeMap(data[featureKey]);
            for (const [charKey, list] of Object.entries(map)) {
                if (!Array.isArray(list)) continue;
                const ids = [];
                for (const entry of list) {
                    const id = Utils.excludeEntryId(entry);
                    if (id === null) continue;
                    ids.push(id);
                    if (typeof entry === 'object' && entry !== null && entry.name) {
                        const bucket = id % Utils.EXCLUDE_NAME_BUCKETS;
                        const k = String(id);
                        if (!namesPerBucket[bucket][k]) namesPerBucket[bucket][k] = String(entry.name);
                    }
                }
                if (ids.length > 0) writeBack[`${featureKey}_${charKey}`] = ids;
            }
            if (data[featureKey] !== null) removeKeys.push(featureKey);
        };

        processFeature('mass_interact_exclude_id');
        processFeature('call_exclude_id');

        // Fold the unpublished v2 single-key name cache (if present in dev profiles) into buckets.
        if (data.synced_char_names && typeof data.synced_char_names === 'object' && !Array.isArray(data.synced_char_names)) {
            for (const [k, name] of Object.entries(data.synced_char_names)) {
                const id = Number(k);
                if (!Number.isFinite(id) || id <= 0 || !name) continue;
                const bucket = id % Utils.EXCLUDE_NAME_BUCKETS;
                if (!namesPerBucket[bucket][String(id)]) namesPerBucket[bucket][String(id)] = String(name);
            }
            removeKeys.push('synced_char_names');
        }

        // Merge into existing bucket keys (don't clobber names already cached).
        const bucketDefaults = {};
        for (let i = 0; i < Utils.EXCLUDE_NAME_BUCKETS; i++) bucketDefaults[`synced_char_names_${i}`] = {};
        const existingBuckets = await chrome.storage.sync.get(bucketDefaults);
        for (let i = 0; i < Utils.EXCLUDE_NAME_BUCKETS; i++) {
            const bucketKey = `synced_char_names_${i}`;
            const existing = (typeof existingBuckets[bucketKey] === 'object' && existingBuckets[bucketKey] !== null && !Array.isArray(existingBuckets[bucketKey]))
                ? existingBuckets[bucketKey]
                : {};
            const merged = { ...existing, ...namesPerBucket[i] };
            if (Object.keys(merged).length > 0) writeBack[bucketKey] = merged;
        }

        // Sweep the unpublished v2 flag if it lingers from a dev profile.
        removeKeys.push('exclude_format_v2_migrated');

        writeBack[FLAG] = true;

        await chrome.storage.sync.set(writeBack);
        if (removeKeys.length > 0) await chrome.storage.sync.remove(removeKeys);
    }

    /**
     * Get theme properties to coorectly dispay pop-ups in pages.
     *
     * @static
     * @param {*} [contextNode=document] The context node for the XPATH query
     * @return {object} An object containing the required properties to render the pop-up correctly 
     * @memberof Utils
     */
    static getPopupTheme(contextNode = document) {
        const SKIN_XPATH = '//link[@rel="stylesheet" and contains(@href,"Theme") and contains(@href,"css") and @type="text/css" and not(contains(@href,"jquery"))]';

        let skinCSSResult = document.evaluate(SKIN_XPATH, contextNode, null, XPathResult.ANY_UNORDERED_NODE_TYPE, null);

        // We initialize default values for all the properties
        var result = {
            DATA_THEME: 'transparent',
            NO_DATA_THEME: 'transparent',
            LOADING_THEME: 'transparent',
            COLOR: 'black',
            FONT_SIZE: '11px',
        }

        if (skinCSSResult.singleNodeValue) {
            let skinCSSNode = skinCSSResult.singleNodeValue;

            let cssHref = skinCSSNode.getAttribute('href').toLowerCase();

            // Based on the used skin, we correctly set the properties
            if (cssHref.includes('dark')) { // Dark Theme
                result.DATA_THEME = 'dark';
                result.NO_DATA_THEME = 'dark';
                result.LOADING_THEME = 'dark';
                result.COLOR = '#fff';
                result.FONT_SIZE = '11px';
            } else if (cssHref.includes('default')) { // Default Theme
                result.DATA_THEME = 'default';
                result.NO_DATA_THEME = 'retro';
                result.LOADING_THEME = 'retro';
                result.COLOR = '#000';
                result.FONT_SIZE = '11px';
            } else if (cssHref.includes('retro')) { // Default Theme
                result.DATA_THEME = 'retro';
                result.NO_DATA_THEME = 'retro';
                result.LOADING_THEME = 'retro';
                result.COLOR = '#000';
                result.FONT_SIZE = '11px';
            }
        }

        return result;

    }

    /**
     * Will take care of rendering the correct stars from a regex match.
     * This is to be used a call back for a regex replace. The original logic is inspired
     * by the standard popmundo function createStarCount (hope they don't sue me :D)
     *
     * @param {string} match The full regex matched. Mostly unused
     * @param {number} goldStars How many gold stars should we draw?
     * @param {number} whiteStars How many white stars should we draw? This should always be equal to 1
     * @param {number} greyStars How many grey stars should we draw?
     * @param {string} starTXT The title that will be given to returned div string
     * @param {string} starClass The CSS class to apply to the generated dive string
     * @param {string} imgPath Where to find the images for the stars
     * @param {boolean} txtOnly If set to true, only text is contained in returned div element (no star images)
     * @return {string} The HTML for a div element to include in your DOM model
     */
    static createStarCount(match, goldStars, whiteStars, greyStars, starTXT, starClass, imgPath, txtOnly) {

        // We make sure to cast string in boolean
        txtOnly = (txtOnly === 'true');

        // Result div tag
        let result = "<div";

        if (starClass && "" != starClass)
            result += ' class="' + starClass + '"';

        result += ' title="' + starTXT + '">';

        if (txtOnly) {
            result += starTXT;
        }
        else {
            let s;
            for (s = 0; s < goldStars; s++)
                result += '<img src="' + imgPath + 'TinyStar_Gold.png" />';
            for (s = 0; s < whiteStars; s++)
                result += '<img src="' + imgPath + 'TinyStar_White.png" />';
            for (s = 0; s < greyStars; s++)
                result += '<img src="' + imgPath + 'TinyStar_Grey.png" />'
        }

        result += "</div>"

        return result;
    }

    /**
     * Will take care of rendering progress bars from a regex match.
     * This is to be used a call back for a regex replace. The original logic is inspired
     * by the standard popmundo function createStarCount (yes, this is one more reason to sue me)
     *
     * @static
     * @param {string} match The full regex matched, unused and only present as this is the explected signature
     * @param {number} progressInt The numeric value of the progress bar
     * @param {boolean} bool1 When true, the class of the bar is reverted
     * @param {string} progressStr The string value of the bar progression 
     * @param {string} style Additional styles for the outer dive element
     * @param {boolean} bool2 If true an additional inner div is present
     * @param {string} progressStr2 Only used whe bool2 is true
     * @return {string} The correct HTML to render the progress bar 
     * @memberof Utils
     */
    static createProgressBar(match, progressInt, bool1, progressStr, style, bool2, progressStr2) {

        // We make sure that boolean values are correctly casted
        bool1 = (bool1 === 'true');
        bool2 = (bool2 === 'true');

        let result = "<div";

        if (style && "" != style)
            result += ' class="' + style + '"';

        result += ' title="' + progressStr + '">';

        if (progressInt > 0) {
            result += '<div class="';

            if (bool1) {
                if (progressInt < 31) {
                    result += "full";
                } else if (progressInt < 71) {
                    result += "high";
                } else if (progressInt < 100) {
                    result += "med";
                } else {
                    result += "low";
                }
            } else {
                if (progressInt < 31) {
                    result += "low";
                } else if (progressInt < 71) {
                    result += "med";
                } else if (progressInt < 100) {
                    result += "high";
                } else {
                    result += "full";
                }
            }

            result += '" style="width: ' + progressInt + '%;">';

            if (bool2)
                result += "<div>" + progressStr2 + "</div>";

            result += "</div>";

        }

        result += "</div>";

        return result;
    }

    /**
     * Will take care of rendering plus-minus bar starting from a regex match
     *
     * @static
     * @param {string} match The full regex matched, unused and only present as this is the explected signature
     * @param {number} progressInt The integer value of the plus-minus bar percentage
     * @param {string} progressStr The string representation of the plus-minus bar percentage
     * @param {string} style Additional class details for the outer div element
     * @param {boolean} bool1 If true and additional inner DIV element is created
     * @param {string} progressStr2 Only used whe bool1 is true
     * @return {string} The exepcted HTML to render the plus-minus bar
     * @memberof Utils
     */
    static createPlusMinusBar(match, progressInt, progressStr, style, bool1, progressStr2) {

        // We make sure that boolean values are correctly casted
        bool1 = (bool1 === 'true');
        // We make sure that integers are correctly casted
        progressInt = parseInt(progressInt)

        let result = "<div";

        if (style && "" != style)
            result += ' class="' + style + '"';

        result += ' title="' + progressStr + '">';

        result += '<div class="negholder">';
        if (progressInt < 0) {
            result += '<div class="neg" style="width: ' + -progressInt + '%">';

            if (bool1)
                result += "<div>" + progressStr2 + "</div>";

            result += "</div>";
        }
        result += "</div>";

        result += '<div class="posholder">';
        if (progressInt > 0) {
            result += '<div class="pos" style="width: ' + progressInt + '%">';

            if (bool1)
                result += "<div>" + progressStr2 + "</div>";

            result += "</div>"

        } else if (0 == progressInt) {
            result += '<div class="zero">';

            if (bool1)
                result += "<div>" + progressStr2 + "</div>";

            result += "</div>"
        }

        result += "</div></div>";

        return result;
    }

    /**
     * Get a link path with the correct server number.
     *
     * @static
     * @param {String} urlPath The link path
     * @return {String} The string with the correct url according to the current server 
     * @memberof Utils
     */
    static getServerLink(urlPath) {
        // We make sure to have the leading slash
        if (!urlPath.startsWith('/')) urlPath = '/' + urlPath;

        // We make sure to have the trailing slash
        if (!urlPath.endsWith('/')) urlPath += '/';

        return `https://${window.location.hostname}${urlPath}`
    }

    /**
     * The old ever-green sleep method implemente using promises
     *
     * @static
     * @param {number} delay
     * @memberof Utils
     */
    static async sleep(delay) {
        await new Promise(r => setTimeout(r, delay));
    }

    /**
     * Make an iterator returning elements from the iterable
     * cycle('ABCD') --> A B C D A B C D A B C D ...
     *
     * @static
     * @param {Iterable} iterable Any iterable items that can be looped using the iteration protocol
     * @memberof Utils
     */
    static * cycle(iterable) {
        while (true) {
            for (let element of iterable)
                yield element
        }
    }

    /**
     * Randomly sort the elements of an input array. 
     * Original code frome https://stackoverflow.com/a/2450976/1280443
     *
     * @static
     * @param {Array} inputArray The input array to shuffle
     * @param {boolean} [deepCopy=true] If set to false, the array will be sorted in place, otherwise a deep copy will be crated
     * @return {Array} 
     * @memberof Utils
     */
    static shuffle(inputArray, deepCopy = true) {
        // We copy the original array either shallow or deep
        let result = deepCopy ? JSON.parse(JSON.stringify(inputArray)) : inputArray;

        let currentIndex = result.length, randomIndex;

        // While there remain elements to shuffle.
        while (currentIndex != 0) {

            // Pick a remaining element.
            randomIndex = Math.floor(Math.random() * currentIndex);
            currentIndex--;

            // And swap it with the current element.
            [result[currentIndex], result[randomIndex]] = [
                result[randomIndex], result[currentIndex]];
        }

        return result;
    }

    /**
     * Return true if the logged-in character is playing the Great Heist. This is read from the theme of
     * the current page, so it describes the game of your own account and not the one of a character
     * that you are viewing: for that, use parseCharacterGame().
     *
     * @static
     * @return {Boolean}
     * @memberof Utils
     */
    static isGreatHeist() {
        let ghImg = new CssSelectorHelper('img[src*="Crime"]').getSingle();
        return ghImg != null;
    }

    /**
     * Get a short code identifying the game flavor currently being played by the logged-in character
     * (see isGreatHeist()).
     *
     * @static
     * @return {string} "tgh" for The Great Heist, "ppm" for Popmundo
     * @memberof Utils
     */
    static getGameCode() {
        return Utils.isGreatHeist() ? 'tgh' : 'ppm';
    }

    /**
     * Get the options whose value really changed, from the changes given to a chrome.storage.onChanged listener. Firefox
     * lists every key that was saved, also the ones saved with the value they already had, and the options page always
     * saves all the options. An option that is not stored counts as its default.
     *
     * @static
     * @param {Object<string, {oldValue: *, newValue: *}>} changes
     * @param {Object} defaults The options to look for, with their default values
     * @return {string[]} The names of the changed options
     * @memberof Utils
     */
    static getChangedOptions(changes, defaults) {
        return Object.keys(defaults).filter(name => {
            if (!Object.hasOwn(changes, name)) return false;
            const { oldValue = defaults[name], newValue = defaults[name] } = changes[name];
            return !Utils.#isSameValue(oldValue, newValue);
        });
    }

    /**
     * Compares two stored (JSON) values by content. The order of the keys of an object does not count.
     *
     * @static
     * @param {*} a
     * @param {*} b
     * @return {boolean}
     */
    static #isSameValue(a, b) {
        if (a === b) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        const keys = Object.keys(a);
        return keys.length === Object.keys(b).length
            && keys.every(key => Object.hasOwn(b, key) && Utils.#isSameValue(a[key], b[key]));
    }

    /**
     * Get the game played by the character of a character page, whoever is logged in. Pure parser: works
     * on the live document as well as on a DOMParser-built one.
     *
     * The main signal is the menu of the page, which is language independent: Popmundo characters have
     * a Songs link, Great Heist ones have a Rap Sheet link. When that is not conclusive the "Game" row
     * of the main info is used: its label is translated, but its value ("Popmundo" / "The Great Heist")
     * is the same in every game language.
     *
     * @static
     * @param {Document|Element} [contextNode=document] The parsed character page
     * @return {string|null} "tgh" for The Great Heist, "ppm" for Popmundo, null when it cannot be told
     * @memberof Utils
     */
    static parseCharacterGame(contextNode = document) {
        const hasSongs = new CssSelectorHelper('a[href*="/Character/Songs/"]').getSingle(contextNode) !== null;
        const hasRapSheet = new CssSelectorHelper('a[href*="/Character/RapSheet/"]').getSingle(contextNode) !== null;
        if (hasSongs !== hasRapSheet) return hasRapSheet ? 'tgh' : 'ppm';

        // The first row of the main info is "<strong>Game:</strong> <value>"
        const gameCell = new CssSelectorHelper('.charMainInfo tr td').getSingle(contextNode);
        if (!gameCell) return null;
        const label = new CssSelectorHelper('strong').getSingle(gameCell);
        const value = gameCell.textContent.replace(label ? label.textContent : '', '').trim();
        if (!value) return null;
        return /popmundo/i.test(value) ? 'ppm' : 'tgh';
    }
}

/**
 * This class is a wrapper around the standard fetch method. Popmundo servers are throttling the requests and if you
 * perform too many requests, you get disconnected. Unders some circumstances (e.g. when showing pop-ups), this can
 * lead to unexpected log-outs. To avoid this, this class is able to delay the fetch calls and it also has a built-in
 * cache logic to minimize the impact on the popmundo servers.
 *
 * @class TimedFetch
 */
class TimedFetch {
    #delay = 750;
    #lastCall = Date.now() - this.#delay;
    #cache = {};
    #pending = false;

    /**
     * Singleton constructor. On first call the instance is stored on `window._timedFetchInstance`
     * and returned normally. On every subsequent call the existing instance is returned directly,
     * so all content scripts on the same page share one queue and one cache.
     *
     * The instance is kept on `window` rather than a static field because `utils.js` can be
     * executed more than once per page (e.g. the OfferItem entry in manifest.json re-lists it),
     * which would reset a static field and break the singleton guarantee.
     */
    constructor() {
        if (!window._timedFetchInstance) {
            window._timedFetchInstance = this;
        }
        return window._timedFetchInstance;
    }

    /**
     * @param {number} delay The desired value for the fetch call delay
     */
    set delay(delay) {
        this.#delay = delay;
    }

    /**
     * The getter method for the fetch delay
     *
     * @memberof TimedFetch
     */
    get delay() {
        return this.#delay;
    }

    /**
     * The main logic around the standard fetch method. This method is also centralizing the logic to manage
     * the status checks and it will either resolve with the html content or reject with an error message.
     *
     * Callers are serialised: if a request is already in-flight, subsequent callers wait until it completes
     * before starting their own delay countdown, preventing overlapping network requests.
     *
     * For more details on the parameters, check the offical fetch documentation: https://developer.mozilla.org/en-US/docs/Web/API/fetch
     *
     * @param {string} resource The resource to fetch
     * @param {Object} [options={}] An object containing any custom settings that you want to apply to the request.
     * @param {boolean} [useCache=true] Whether to read from and write to the in-memory cache.
     *   The cache is keyed by HTTP method + URL, so GET and POST to the same resource are
     *   stored independently. Pass false for operations that must always hit the network
     *   (mass actions, form submissions, notification polling, etc.).
     * @return {string} The HTML content of the desired page
     * @memberof TimedFetch
     */
    async fetch(resource, options = {}, useCache = true) {
        const method = (options.method || 'GET').toUpperCase();
        const cacheKey = `${method}:${resource}`;

        // We can use a cached response, let's go for it!
        if (useCache && this.#cache.hasOwnProperty(cacheKey)) {
            return this.#cache[cacheKey];
        }

        // Wait until no other request is in-flight AND the cooldown has elapsed.
        // Sleep for the exact remaining time rather than a fixed 250 ms to minimise busy-polling.
        while (this.#pending || (Date.now() - this.#lastCall) < this.#delay) {
            const remaining = this.#delay - (Date.now() - this.#lastCall);
            await Utils.sleep(this.#pending ? this.#delay : Math.max(remaining, 50));
        }

        this.#pending = true;

        try {
            const response = await fetch(resource, options);
            if (!response.ok || response.status < 200 || response.status >= 300) {
                throw new Error('Bad response status: ' + response.status);
            }
            const html = await response.text();
            if (useCache) {
                this.#cache[cacheKey] = html;
            }
            return html;
        } finally {
            this.#pending = false;
            this.#lastCall = Date.now();
        }

    }
}

/**
 * Use this class to manage score highlighing and percentages on bars
 *
 * @class Scoring
 */
class Scoring {

    // Used by scoring system
    #scoreScale = '0_26'
    #rainbowBgColors = [];
    #textColors = [];
    #scoringOptionsValues = { 'score_highlight': true, 'score_scale': '0_26' };

    // Used by the progress bar logic
    #progressBarOptions = { 'progress_bar_percent': true, 'strip_percent_txt': false };

    /**
     * Get the rainbow color based on the score id. This is lousely based on chromemungo code by Tommi Rautava
     *
     * @param {number} scoreId The value of the score for which we want a color
     * @return {pm_TextColor} A pm_TextColor object that can be used to generate style definitions
     */
    getRainbowColor(scoreId) {
        var bgColor;
        var textColor;

        // Return previously calculated color.
        if (this.#rainbowBgColors[scoreId]) {
            bgColor = this.#rainbowBgColors[scoreId];
            textColor = this.#textColors[bgColor];

            return new pm_TextColor(textColor, bgColor);
        }

        // Calculate background color.
        var maxScore = this.#scoreScale == '0_26' ? 26 : 27;
        var hue = 360 - 330 * (scoreId / maxScore);

        var rgbObj = pm_Color.convertHsvToRgb(hue, 1, 1);
        bgColor = rgbObj.toHex();

        // Calculate foreground color.
        textColor = pm_Color.idealTextColor(rgbObj.R, rgbObj.G, rgbObj.B);

        // Store colors.
        this.#rainbowBgColors[scoreId] = bgColor;
        this.#textColors[bgColor] = textColor;

        return new pm_TextColor(textColor, bgColor);

    }

    /**
     * The main logic to manage the scoring highlight. It will search for scoring nodes and
     * apply the proper formatting on place.
     *
     * @param {*} [domTree=document] The dom tree used to apply the score highliting logic
     * @memberof Scoring
     */
    async applyScoringNumbers(domTree = document) {
        let items = await chrome.storage.sync.get(this.#scoringOptionsValues);
        this.#scoreScale = items.score_scale;

        if (items.score_highlight) {

            // Regex used to get the score value from the a element title
            const TITLE_RE = /(\d{1,2})\/26/gm;

            // CSS Selector to get scores from
            const SCORE_LINK_SELECTOR = 'a[href*="Scoring"]';

            // Let's get the scoring nodes
            let scoreNodes = new CssSelectorHelper(SCORE_LINK_SELECTOR, domTree).getAll();

            for (let i = 0; i < scoreNodes.length; i++) {
                let scoreNode = scoreNodes[i];

                // Using the regex, we get the score value
                var titleMatch = TITLE_RE.exec(scoreNode.getAttribute('title'));
                if (titleMatch) {
                    let scoreInt = parseInt(titleMatch[1]);
                    
                    if (this.#scoreScale == '1_27')
                        scoreInt += 1;

                    let textColor = this.getRainbowColor(scoreInt);

                    // Empty span element to make sure we have some space between the name of the score and the numeric value
                    let spaceElem = domTree.createElement('span');
                    spaceElem.textContent = ' ';

                    // The span with the numbering value
                    let scoreElem = domTree.createElement('span');
                    scoreElem.innerHTML = '&nbsp;' + scoreInt + '&nbsp;';
                    scoreElem.setAttribute('style', textColor.toString());
                    scoreElem.setAttribute('style', scoreElem.getAttribute('style') + ' font-weight: bold;');

                    // We append the created span elements
                    scoreNode.parentNode.insertBefore(scoreElem, scoreNode.nextSibling);
                    scoreNode.parentNode.insertBefore(spaceElem, scoreNode.nextSibling);
                }

                // We make sure the regex is working in the next iteration
                TITLE_RE.lastIndex = 0;
            }
        }

    }

    /**
     * The main logic to write the percentage value on progress bars.
     *
     * @param {*} [domTree=document] The dom tree used to apply the score highliting logic
     * @memberof Scoring
     */
    async applyBarPercentage(domTree = document) {

        let items = await chrome.storage.sync.get(this.#progressBarOptions);

        if (items.progress_bar_percent) {

            // The Selector for the bars mostly used on char and artis pages
            const PROGRESS_BAR_SELECTOR = 'div[class*="rogressBar"]';

            let barNodes = new CssSelectorHelper(PROGRESS_BAR_SELECTOR, domTree).getAll();

            for (let i = 0; i < barNodes.length; i++) {
                let node = barNodes[i];

                let barClass = node.getAttribute('class');
                let percentage = node.getAttribute('title');

                // We only apply the percentage logic to bar with percentage. Some bars (e.g. pregnacy ones, have a different logic based on levels)
                if (!barClass.includes('levelBar')) {

                    // When the bar is at 0% there are no child nodes
                    if (node.childNodes.length > 0) {

                        if (percentage.includes('%') && items.strip_percent_txt) {
                            let percentageArr = percentage.split('%');
                            percentage = percentageArr[0].replaceAll(/[^0-9\-%]/g, "");
                            percentage = String(parseInt(percentage)) + '%';
                        }

                        node.setAttribute('style', 'position: relative;');

                        let spanElement = domTree.createElement('span');
                        spanElement.setAttribute('style', 'position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; color: black; font-size: 10px;');
                        spanElement.textContent = percentage;

                        node.appendChild(spanElement);
                    }
                } else {
                    // When a level bar is there, to simplify the logic we write the status on the last colored bar of the level bar
                    let highFullDivs = Array.from(node.children).filter(child => child.classList.contains('high') || child.classList.contains('full'));
                    let lastHighFullDiv = highFullDivs.pop();

                    if (lastHighFullDiv) {
                        let innerDiv = new CssSelectorHelper('div', lastHighFullDiv).getSingle();
                        if (innerDiv) {
                            let spanElement = domTree.createElement('span');
                            spanElement.setAttribute('style', 'color: black; font-size: 10px;');
                            spanElement.textContent = percentage;

                            innerDiv.appendChild(spanElement);
                        }
                    }
                }

            }

            const PLUS_NEG_HOLDER_SELECTOR = 'div.plusMinusBar';
            barNodes = new CssSelectorHelper(PLUS_NEG_HOLDER_SELECTOR, domTree).getAll();

            for (let i = 0; i < barNodes.length; i++) {
                let node = barNodes[i];
                let percentage = node.getAttribute('title');

                // When percentage is zero, we do not write the value
                if (percentage.startsWith('0')) continue;

                if (percentage.includes('%') && items.strip_percent_txt) {
                    let percentageArr = percentage.split('%');
                    percentage = percentageArr[0].replaceAll(/[^0-9\-%]/g, "");
                    percentage = String(parseInt(percentage)) + '%';
                }

                // The parent TD element
                let tdElem = node.parentNode;
                tdElem.setAttribute('style', 'position: relative;');

                // The new SPAN element with the bar value
                let spanElement = domTree.createElement('span');
                spanElement.setAttribute('style', 'position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; color: black; z-index: 1; font-size: 10px;');
                spanElement.textContent = percentage;
                // We append the new SPAN to the TD element
                tdElem.appendChild(spanElement);
            }
        }

    }
}

/**
 * Raised when the date and time format of the account cannot be learnt.
 *
 * @class GameTimeFormatError
 */
class GameTimeFormatError extends Error {

    /**
     * @param {string} code Why: noSettings (the Language Settings page cannot be read), unsupported (DATE_FORMATS_DB
     *   says that the dates of this Formatting Country cannot be read), unknownDate, ambiguousDate (the day and the
     *   month of the preview cannot be told apart today), unknownTime
     * @param {string} [detail] The text that cannot be read, or the name of the Formatting Country
     */
    constructor(code, detail = '') {
        super(detail ? `${code}: ${detail}` : code);
        this.name = 'GameTimeFormatError';
        this.code = code;
        this.detail = detail;
    }
}

/**
 * The date and time format of the game account. The game writes dates and times with the "Formatting Country" of the
 * Language and Regional Settings page, e.g. "18/12/2026, 16:00" for Italy and "12/18/2026, 4:00 PM" for the United
 * States. The format is learnt once and cached like the game language (session storage through the background script,
 * plus a local copy), and learnt again whenever the Language Settings page is visited (features/language-settings.js).
 * Its sources, in order:
 *   1. DATE_FORMATS_DB (common/date-formats-data.js): the format of every Formatting Country, read by the
 *      developer-only crawler (features/date-formats-db-builder.js), checked against the Language Settings preview;
 *   2. the transport booking form of the document at hand (Schedule page of a VIP band): its option values are always
 *      yyyy-mm-dd dates and 0-23 hours, and its texts use the format of the account;
 *   3. the preview of the Language Settings page: its date is the character's current local date, within one day of
 *      the UTC date, which tells the order of the numbers; a word next to its time means a 12-hour clock.
 * With a 12-hour clock learnt from the preview, which word means morning and which afternoon is told by the booking
 * form, else by the schedule rows (the rows of one city all give the same offset only under the right reading), else
 * by the player (saveMeridiem()). What is learnt is stored with the words it applies to.
 *
 * Formats are templates with the tokens {d} {dd} {M} {MM} {yy} {yyyy} {H} {HH} {h} {hh} {mm} {tt} (doubled: always
 * two digits; {tt}: the 12-hour clock word).
 *
 * A displayed date and time becomes a "local hour index": the hours from 1970-01-01 00:00 to that date and time, taken
 * as a time without time zone. Two local hour indexes of the same city differ by the hours between them.
 *
 * @class GameTimeFormat
 */
class GameTimeFormat {

    static SETTINGS_PATH = '/User/Popmundo.aspx/User/LanguageSettings';
    static COUNTRY_SELECT_CSS = 'select[id$="ddlFormattingCountry"]';
    // The preview of the Language Settings page: label and value cells, the date first and the time second
    static PREVIEW_ROWS_CSS = 'div[id$="updLocale"] table tr';
    // The transport booking form of the Schedule page
    static DATE_SELECT_CSS = "select[name$='ddlDepartureDate']";
    static TIME_SELECT_CSS = "select[name$='ddlDepartureTime']";
    static CACHE_KEY = 'game_time_format';
    static LOCAL_KEY = 'game_time_format_last';
    // The meaning of the 12-hour clock words, as answered by the player: {am, pm}
    static ANSWER_KEY = 'game_time_meridiem_answer';
    static TOKEN_RE = /\{(dd?|MM?|yy(?:yy)?|HH?|hh?|mm|tt)\}/g;
    static #ORDERS = ['dmy', 'dym', 'mdy', 'myd', 'ydm', 'ymd'].map(order => order.split(''));

    // Shared by concurrent load() calls of the same page
    static _dataPromise = null;

    #data;
    #dateOrder;
    #shortYear;
    #dateSuffix;
    #clock;
    // The 12-hour clock words, normalized (see #normalize()), null when unknown
    #am;
    #pm;
    #words;

    /**
     * @param {Object} data What was learnt, as returned by the data getter
     * @param {string} data.date The date template
     * @param {string} data.time The time template
     * @param {string|null} [data.am] The word of the morning on a 12-hour clock, as displayed
     * @param {string|null} [data.pm] The word of the afternoon
     * @param {string[]} [data.words] The 12-hour clock words seen, as displayed
     * @throws {GameTimeFormatError} When a template is not valid
     * @memberof GameTimeFormat
     */
    constructor(data) {
        this.#init(data);
    }

    /**
     * What was learnt, ready to be stored: source (db, form or preview), countryId, countryName, date, time, am, pm,
     * words, meridiemSource (db, form, rows or player) and the preview texts.
     *
     * @readonly
     * @memberof GameTimeFormat
     */
    get data() {
        return { ...this.#data, words: [...this.#data.words] };
    }

    /**
     * @readonly
     * @return {number} 12 or 24
     * @memberof GameTimeFormat
     */
    get clock() {
        return this.#clock;
    }

    /**
     * False only for a 12-hour clock whose words are not known: its times cannot be read until the player tells
     * (saveMeridiem()).
     *
     * @readonly
     * @memberof GameTimeFormat
     */
    get meridiemKnown() {
        return this.#clock === 24 || this.#am !== null || this.#pm !== null;
    }

    /**
     * The 12-hour clock words seen, as displayed.
     *
     * @readonly
     * @return {string[]}
     * @memberof GameTimeFormat
     */
    get words() {
        const words = [...this.#data.words];
        [this.#data.am, this.#data.pm].forEach(word => {
            if (word && !words.some(seen => GameTimeFormat.#normalize(seen) === GameTimeFormat.#normalize(word))) words.push(word);
        });
        return words;
    }

    // ── Reading ───────────────────────────────────────────────────────────

    /**
     * Gets the local hour index of a displayed date and time, like the ones of the schedule rows.
     *
     * @param {string} text e.g. "18/12/2026, 16:00"
     * @return {number|null} null when the text does not match the format
     * @memberof GameTimeFormat
     */
    parse(text) {
        const match = this.#splitDate(text);
        if (!match) return null;

        const time = this.#parseTime(match.rest);
        if (!time) return null;

        return GameTimeFormat.#toLocalHour(match.date.y, match.date.m, match.date.d, time.hour, time.minute);
    }

    /**
     * Reads a displayed date, alone or followed by a time.
     *
     * @param {string} text e.g. "18/12/2026"
     * @return {{y: number, m: number, d: number}|null}
     * @memberof GameTimeFormat
     */
    parseDate(text) {
        const match = this.#splitDate(text);
        if (!match || GameTimeFormat.#toLocalHour(match.date.y, match.date.m, match.date.d, 0, 0) === null) return null;
        return match.date;
    }

    /**
     * Finds the first date and time written in a text, like the local time sentence of a City page
     * ("... The local time and date is 18/12/2026, 03:11.").
     *
     * @param {string} text
     * @return {number|null} The local hour index (with the minutes as a fraction), null when the text has none
     * @memberof GameTimeFormat
     */
    find(text) {
        const numbers = GameTimeFormat.#numbersOf(text);

        // A date and a time are five numbers in a row; a 12-hour clock word can follow them, in up to three words
        // ("PM", "p. m.", "e pasdites")
        for (let i = 0; i + 5 <= numbers.length; i++) {
            const end = numbers[i + 4].index + numbers[i + 4].raw.length;
            const candidate = text.slice(numbers[i].index, end);
            const candidates = [candidate];
            let withWords = candidate;
            Array.from(text.slice(end).matchAll(/\s*[^\s\d]+/gy)).slice(0, 3).forEach(word => {
                withWords += word[0];
                candidates.push(withWords, withWords.replace(/[.,;:!?)]+$/, ''));
            });
            for (const option of candidates) {
                const hour = this.parse(option);
                if (hour !== null) return hour;
            }
        }
        return null;
    }

    // ── Writing ───────────────────────────────────────────────────────────

    /**
     * Writes the date of a local hour index as the game does.
     *
     * @param {number} localHour
     * @return {string}
     * @memberof GameTimeFormat
     */
    formatDate(localHour) {
        return GameTimeFormat.#fill(this.#data.date, GameTimeFormat.#partsOf(localHour), this.#data);
    }

    /**
     * Writes the time of a local hour index as the game does. On a 12-hour clock whose word is unknown, "?" stands
     * for it.
     *
     * @param {number} localHour
     * @return {string}
     * @memberof GameTimeFormat
     */
    formatTime(localHour) {
        return GameTimeFormat.#fill(this.#data.time, GameTimeFormat.#partsOf(localHour), this.#data);
    }

    /**
     * Writes the date and the time of a local hour index as the schedule rows do.
     *
     * @param {number} localHour
     * @return {string}
     * @memberof GameTimeFormat
     */
    formatDateTime(localHour) {
        return `${this.formatDate(localHour)}, ${this.formatTime(localHour)}`;
    }

    // ── Booking form values ───────────────────────────────────────────────

    /**
     * Gets the local hour index of a date (yyyy-mm-dd) and an hour, as posted by the booking form.
     *
     * @static
     * @param {string} isoDate
     * @param {number} hour 0-23
     * @return {number|null} null when the date is not valid
     * @memberof GameTimeFormat
     */
    static localHourOf(isoDate, hour) {
        const parts = GameTimeFormat.#isoParts(isoDate);
        return parts ? GameTimeFormat.#toLocalHour(parts.y, parts.m, parts.d, Number(hour), 0) : null;
    }

    /**
     * Gets the date (yyyy-mm-dd) and the hour of a whole local hour index, as the booking form posts them.
     *
     * @static
     * @param {number} localHour
     * @return {{date: string, hour: number}}
     * @memberof GameTimeFormat
     */
    static isoDateHourOf(localHour) {
        const date = new Date(Math.floor(localHour) * 3600000);
        const pad = number => String(number).padStart(2, '0');
        return { date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`, hour: date.getUTCHours() };
    }

    /**
     * Reads the exact format of the account from the transport booking form of a Schedule page: the values of its
     * selects are yyyy-mm-dd dates and 0-23 hours, their texts use the format of the account.
     *
     * @static
     * @param {Document|Element} contextNode
     * @return {{date: string, time: string, am: string|null, pm: string|null}|null} null when there is no booking form
     * @throws {GameTimeFormatError} When the texts of the form cannot be read
     * @memberof GameTimeFormat
     */
    static templatesFromBookingForm(contextNode) {
        const optionsOf = selector => {
            const select = new CssSelectorHelper(selector, contextNode).getSingle();
            return select ? Array.from(select.options) : [];
        };
        const dateOptions = optionsOf(GameTimeFormat.DATE_SELECT_CSS);
        const timeOptions = optionsOf(GameTimeFormat.TIME_SELECT_CSS);
        if (!dateOptions.length || !timeOptions.length) return null;

        const dates = dateOptions.map(option => ({ ...GameTimeFormat.#isoParts(option.value), text: option.text.trim() }));
        if (dates.some(date => !date.y)) throw new GameTimeFormatError('unknownDate', dateOptions[0].value);
        const hours = timeOptions.map(option => ({ hour: parseInt(option.value, 10), text: option.text.trim() }));
        if (hours.some(({ hour }) => isNaN(hour) || hour < 0 || hour > 23)) throw new GameTimeFormatError('unknownTime', timeOptions[0].value);

        return { date: GameTimeFormat.#dateTemplateOf(dates), ...GameTimeFormat.#timeTemplateOf(hours) };
    }

    /**
     * Tells if the format reads the transport booking form of a Schedule page: every date option and every hour
     * option give their value.
     *
     * @param {Document|Element} contextNode
     * @return {boolean|null} null when there is no booking form
     * @memberof GameTimeFormat
     */
    readsBookingForm(contextNode) {
        const optionsOf = selector => {
            const select = new CssSelectorHelper(selector, contextNode).getSingle();
            return select ? Array.from(select.options) : [];
        };
        const dates = optionsOf(GameTimeFormat.DATE_SELECT_CSS);
        const hours = optionsOf(GameTimeFormat.TIME_SELECT_CSS);
        if (!dates.length || !hours.length) return null;

        const datesRead = dates.every(option => {
            const read = this.parseDate(option.text.trim());
            const value = GameTimeFormat.#isoParts(option.value);
            return !!read && !!value && read.y === value.y && read.m === value.m && read.d === value.d;
        });
        const first = dates[0];
        return datesRead && hours.every(option => this.parse(`${first.text.trim()}, ${option.text.trim()}`)
            === GameTimeFormat.localHourOf(first.value, Number(option.value)));
    }

    // ── Learning and caching ──────────────────────────────────────────────

    /**
     * Gets the format of the account, from the cache or learnt (see the class description).
     *
     * @static
     * @param {Object} [context]
     * @param {Document|Element} [context.doc] The document at hand: its booking form, if any, is an exact source
     * @param {Array<{text: string, hour: number, group: *}>} [context.rows] Displayed dates and times with their
     *   absolute hour and their group (the city): they can tell the 12-hour clock words apart
     * @param {boolean} [context.refresh=false] Learn again from the Language Settings page, skipping the cache
     * @return {Promise<GameTimeFormat>}
     * @throws {GameTimeFormatError} When the format cannot be learnt
     * @memberof GameTimeFormat
     */
    static async load({ doc = null, rows = null, refresh = false } = {}) {
        if (!GameTimeFormat._dataPromise || refresh) {
            GameTimeFormat._dataPromise = GameTimeFormat.#loadData(refresh, doc).finally(() => {
                GameTimeFormat._dataPromise = null;
            });
        }
        const { data, fresh } = await GameTimeFormat._dataPromise;

        const format = new GameTimeFormat(data);
        const completed = await format.#complete(doc, rows);
        if (fresh || completed) await GameTimeFormat.#store(format.data);
        return format;
    }

    /**
     * Stores the meaning of the 12-hour clock words given by the player, and applies it to the cached format.
     *
     * @static
     * @param {{am: string|null, pm: string|null}} answer The words, as displayed; one can be null
     * @memberof GameTimeFormat
     */
    static async saveMeridiem({ am = null, pm = null }) {
        const answer = { am, pm };
        try {
            await chrome.storage.local.set({ [GameTimeFormat.ANSWER_KEY]: answer });
        } catch (error) {
            Logger.warn('Unable to store the 12-hour clock words', error);
        }
        const data = await GameTimeFormat.#readCache();
        if (data && data.time && !data.am && !data.pm) await GameTimeFormat.#store({ ...data, am, pm, meridiemSource: 'player' });
    }

    /**
     * Reads the saved Formatting Country and the preview of a Language Settings page.
     *
     * @static
     * @param {Document|Element} contextNode
     * @return {{countryId: number, countryName: string, date: string, time: string}|null} null when not found
     * @memberof GameTimeFormat
     */
    static parseSettings(contextNode) {
        const select = new CssSelectorHelper(GameTimeFormat.COUNTRY_SELECT_CSS, contextNode).getSingle();
        // A document built by DOMParser has no live selection state: the selected attribute tells
        const option = select ? (new CssSelectorHelper('option[selected]', select).getSingle() || select.options[select.selectedIndex]) : null;
        const rows = Array.from(new CssSelectorHelper(GameTimeFormat.PREVIEW_ROWS_CSS, contextNode).getAll());
        const valueOf = row => row && row.cells.length > 1 ? row.cells[row.cells.length - 1].textContent.trim() : '';
        const countryId = option ? parseInt(option.value, 10) : NaN;
        const date = valueOf(rows[0]);
        const time = valueOf(rows[1]);
        return isNaN(countryId) || !date || !time ? null : { countryId, countryName: option.text.trim(), date, time };
    }

    /**
     * @static
     * @param {boolean} refresh
     * @param {Document|Element|null} doc
     * @return {Promise<{data: Object, fresh: boolean}>}
     */
    static async #loadData(refresh, doc) {
        const cached = refresh ? null : await GameTimeFormat.#readCache();
        if (cached) return { data: cached, fresh: false };

        let settings = null;
        try {
            const html = await new TimedFetch().fetch(Utils.getServerLink(GameTimeFormat.SETTINGS_PATH), {}, false);
            settings = GameTimeFormat.parseSettings(new DOMParser().parseFromString(html, 'text/html'));
        } catch (error) {
            Logger.warn('Unable to read the Language Settings page', error);
        }
        if (!settings) {
            // The last format known, e.g. when the page could not be fetched
            const stored = await chrome.storage.local.get({ [GameTimeFormat.LOCAL_KEY]: null }).catch(() => ({}));
            const last = stored[GameTimeFormat.LOCAL_KEY];
            if (last && last.date && last.time) return { data: last, fresh: true };
            throw new GameTimeFormatError('noSettings');
        }
        return { data: GameTimeFormat.#learn(settings, doc), fresh: true };
    }

    /**
     * Learns the format from the settings of the account.
     *
     * @static
     * @param {{countryId: number, countryName: string, date: string, time: string}} settings
     * @param {Document|Element|null} doc
     * @return {Object} The data of the format
     * @throws {GameTimeFormatError}
     */
    static #learn(settings, doc) {
        const base = { countryId: settings.countryId, countryName: settings.countryName, preview: { date: settings.date, time: settings.time } };
        const entry = typeof DATE_FORMATS_DB !== 'undefined' ? DATE_FORMATS_DB[settings.countryId] : undefined;
        if (entry && entry.error) throw new GameTimeFormatError('unsupported', settings.countryName);
        if (entry) {
            const data = { ...base, source: 'db', date: entry.date, time: entry.time, am: entry.am || null, pm: entry.pm || null,
                meridiemSource: entry.am ? 'db' : null, words: [] };
            if (GameTimeFormat.#matchesPreview(data, settings)) return data;
            Logger.warn(`Date format of ${settings.countryName} (${settings.countryId}) does not match its preview: ${settings.date} ${settings.time}`);
        }

        const form = GameTimeFormat.#templatesOrNull(doc);
        if (form) {
            const data = { ...base, source: 'form', ...form, meridiemSource: form.am ? 'form' : null, words: [] };
            if (GameTimeFormat.#matchesPreview(data, settings)) return data;
        }

        const date = GameTimeFormat.#dateTemplateFromPreview(settings.date);
        const time = GameTimeFormat.#timeTemplateFromPreview(settings.time);
        return { ...base, source: 'preview', date, time: time.template, am: null, pm: null, meridiemSource: null, words: time.word ? [time.word] : [] };
    }

    /**
     * Completes a format learnt from the preview. The booking form of the document at hand is exact: when it reads the
     * preview like the format does, its templates and words replace the learnt ones. Else, on a 12-hour clock, the rows
     * and then the answer of the player tell the words apart.
     *
     * @param {Document|Element|null} doc
     * @param {Array<{text: string, hour: number, group: *}>|null} rows
     * @return {Promise<boolean>} True when something was learnt
     */
    async #complete(doc, rows) {
        const form = this.#data.source === 'preview' ? GameTimeFormat.#templatesOrNull(doc) : null;
        if (form && this.#wordsFit([form.am, form.pm].filter(Boolean)) && this.#readsLike(form)) {
            this.#init({ ...this.#data, source: 'form', ...form, meridiemSource: form.am ? 'form' : null });
            return true;
        }

        if (this.#clock !== 12 || (this.#am !== null && this.#pm !== null)) return false;

        if (rows && rows.length) {
            const learnt = this.#meridiemFromRows(rows);
            if (learnt) {
                this.#init({ ...this.#data, ...learnt, meridiemSource: 'rows' });
                return true;
            }
        }

        if (this.#am !== null || this.#pm !== null) return false;
        const stored = await chrome.storage.local.get({ [GameTimeFormat.ANSWER_KEY]: null }).catch(() => ({}));
        const answer = stored[GameTimeFormat.ANSWER_KEY];
        if (answer && (answer.am || answer.pm) && this.#wordsFit([answer.am, answer.pm].filter(Boolean))) {
            this.#init({ ...this.#data, am: answer.am || null, pm: answer.pm || null, meridiemSource: 'player' });
            return true;
        }
        return false;
    }

    /**
     * Tells if other templates read the preview of the account as this format does.
     *
     * @param {{date: string, time: string, am: string|null, pm: string|null}} templates
     * @return {boolean}
     */
    #readsLike(templates) {
        const preview = this.#data.preview;
        if (!preview) return false;
        let other;
        try {
            other = new GameTimeFormat({ ...templates, words: [] });
        } catch (_) {
            return false;
        }
        if (other.clock !== this.#clock) return false;
        const date = this.parseDate(preview.date);
        const otherDate = other.parseDate(preview.date);
        if (!date || !otherDate || date.y !== otherDate.y || date.m !== otherDate.m || date.d !== otherDate.d) return false;
        // On a 12-hour clock whose words are not known yet, the hour cannot be read: the words decide
        const time = this.#parseTime(preview.time);
        const otherTime = other.#parseTime(preview.time);
        return !!otherTime && (!time || (time.hour === otherTime.hour && time.minute === otherTime.minute));
    }

    /**
     * Tells if the words seen so far are among the given ones.
     *
     * @param {string[]} words
     * @return {boolean}
     */
    #wordsFit(words) {
        const known = new Set(words.map(GameTimeFormat.#normalize));
        return this.#data.words.every(word => known.has(GameTimeFormat.#normalize(word)));
    }

    /**
     * Tells the 12-hour clock words apart with the schedule rows: under the right reading, the rows of a group all give
     * the same offset (local hour index - absolute hour, with one hour for daylight saving time); under the wrong one,
     * the rows with different words disagree by 12 hours or more.
     *
     * @param {Array<{text: string, hour: number, group: *}>} rows
     * @return {{am: string, pm: string, words: string[]}|null} null when the rows cannot tell
     */
    #meridiemFromRows(rows) {
        const words = new Map(this.#data.words.map(word => [GameTimeFormat.#normalize(word), word]));
        const read = rows.filter(row => row && row.text && Number.isFinite(row.hour)).map(row => {
            const match = this.#splitDate(row.text);
            const word = match ? GameTimeFormat.#wordIn(match.rest) : '';
            if (word && !words.has(GameTimeFormat.#normalize(word))) words.set(GameTimeFormat.#normalize(word), word);
            return { ...row, word: GameTimeFormat.#normalize(word) };
        });
        this.#data.words = [...words.values()];
        if (words.size !== 2) return null;

        const [first, second] = [...words.values()];
        const groups = new Map();
        read.forEach(row => {
            if (!groups.has(row.group)) groups.set(row.group, []);
            groups.get(row.group).push(row);
        });
        const mixed = [...groups.values()].filter(group => new Set(group.map(row => row.word)).size === 2);
        if (!mixed.length) return null;

        const fits = (am, pm) => {
            const format = new GameTimeFormat({ ...this.#data, am, pm });
            return mixed.every(group => {
                const offsets = group.map(row => format.parse(row.text)).map((local, index) => local === null ? null : local - group[index].hour);
                if (offsets.includes(null)) return false;
                return Math.max(...offsets) - Math.min(...offsets) <= 1;
            });
        };
        const straight = fits(first, second);
        const swapped = fits(second, first);
        if (straight === swapped) return null;
        return straight ? { am: first, pm: second, words: this.#data.words } : { am: second, pm: first, words: this.#data.words };
    }

    /**
     * @static
     * @return {Promise<Object|null>} The cached data, null when there is none
     */
    static async #readCache() {
        try {
            const items = await chrome.runtime.sendMessage({ 'type': 'storage.session', 'payload': 'get', 'param': [GameTimeFormat.CACHE_KEY] });
            const data = items && items[GameTimeFormat.CACHE_KEY];
            if (data && typeof data.date === 'string' && typeof data.time === 'string') return data;
        } catch (_) {
            // Service worker unavailable: the format is learnt again
        }
        return null;
    }

    /**
     * @static
     * @param {Object} data
     */
    static async #store(data) {
        try {
            await chrome.runtime.sendMessage({ 'type': 'storage.session', 'payload': 'set', 'param': { [GameTimeFormat.CACHE_KEY]: data } });
        } catch (error) {
            Logger.warn('Unable to cache the date format', error);
        }
        try {
            await chrome.storage.local.set({ [GameTimeFormat.LOCAL_KEY]: data });
        } catch (error) {
            Logger.warn('Unable to remember the date format', error);
        }
    }

    /**
     * @static
     * @param {Object} data
     * @param {{date: string, time: string}} settings
     * @return {boolean} True when the preview reads with the format: a date within one day of the UTC date, and a time
     */
    static #matchesPreview(data, settings) {
        let format;
        try {
            format = new GameTimeFormat(data);
        } catch (_) {
            return false;
        }
        const date = format.parseDate(settings.date);
        if (!date) return false;
        const days = Date.UTC(date.y, date.m - 1, date.d) / 86400000 - Math.floor(Date.now() / 86400000);
        if (Math.abs(days) > 1) return false;
        if (format.clock === 12 && !format.meridiemKnown) return GameTimeFormat.#wordIn(settings.time) !== '';
        return format.#parseTime(settings.time) !== null;
    }

    /**
     * @static
     * @param {Document|Element|null} doc
     * @return {{date: string, time: string, am: string|null, pm: string|null}|null}
     */
    static #templatesOrNull(doc) {
        if (!doc) return null;
        try {
            return GameTimeFormat.templatesFromBookingForm(doc);
        } catch (error) {
            Logger.warn('Unable to read the date format of the booking form', error);
            return null;
        }
    }

    // ── Templates ─────────────────────────────────────────────────────────

    /**
     * Builds the date template from dates whose values are known, and checks it on every one.
     *
     * @static
     * @param {Array<{y: number, m: number, d: number, text: string}>} dates
     * @return {string}
     * @throws {GameTimeFormatError}
     */
    static #dateTemplateOf(dates) {
        let fields = null;
        dates.forEach(date => {
            const numbers = GameTimeFormat.#numbersOf(date.text);
            if (numbers.length !== 3) throw new GameTimeFormatError('unknownDate', date.text);
            const matching = numbers.map(number => ['d', 'm', 'y'].filter(field => GameTimeFormat.#fieldMatches(field, number.value, date)));
            fields = fields ? fields.map((options, index) => options.filter(field => matching[index].includes(field))) : matching;
        });
        if (!fields.every(options => options.length === 1) || new Set(fields.map(options => options[0])).size !== 3) {
            throw new GameTimeFormatError('unknownDate', dates[0].text);
        }

        const order = fields.map(options => options[0]);
        const numbersOf = dates.map(date => GameTimeFormat.#numbersOf(date.text));
        // Two digits when a value under 10 is written with a leading zero; a month that is never under 10 is written
        // like the day
        const padded = field => {
            const index = order.indexOf(field);
            const small = numbersOf.map(numbers => numbers[index]).find(number => number.value < 10);
            return small ? small.raw.length === 2 : null;
        };
        const dayPadded = padded('d') ?? numbersOf[0][order.indexOf('d')].raw.length === 2;
        const monthPadded = padded('m') ?? dayPadded;
        const shortYear = numbersOf.some(numbers => numbers[order.indexOf('y')].raw.length <= 2);
        const tokens = order.map(field => ({ d: dayPadded ? 'dd' : 'd', m: monthPadded ? 'MM' : 'M', y: shortYear ? 'yy' : 'yyyy' })[field]);

        const template = GameTimeFormat.#templateOf(dates[0].text, numbersOf[0], tokens);
        dates.forEach(date => {
            if (GameTimeFormat.#fill(template, date, {}) !== date.text) throw new GameTimeFormatError('unknownDate', date.text);
        });
        return template;
    }

    /**
     * Builds the time template and the 12-hour clock words from the 24 hours of the day, and checks them on every one.
     *
     * @static
     * @param {Array<{hour: number, text: string}>} hours
     * @return {{time: string, am: string|null, pm: string|null}}
     * @throws {GameTimeFormatError}
     */
    static #timeTemplateOf(hours) {
        const numbersOf = hours.map(({ text }) => GameTimeFormat.#numbersOf(text));
        if (numbersOf.some(numbers => numbers.length !== 2 || numbers[1].value !== 0)) throw new GameTimeFormatError('unknownTime', hours[0].text);

        const is24 = hours.every(({ hour }, index) => numbersOf[index][0].value === hour);
        const is12 = hours.every(({ hour }, index) => numbersOf[index][0].value === (hour % 12 || 12));
        if (!is24 && !is12) throw new GameTimeFormatError('unknownTime', hours[0].text);

        const smallIndex = hours.findIndex(({ hour }) => (is24 ? hour : hour % 12) > 0 && (is24 ? hour : hour % 12) < 10);
        const hourPadded = smallIndex >= 0 ? numbersOf[smallIndex][0].raw.length === 2 : true;
        const hourToken = is24 ? (hourPadded ? 'HH' : 'H') : (hourPadded ? 'hh' : 'h');
        const templateAt = index => GameTimeFormat.#templateOf(hours[index].text, numbersOf[index], [hourToken, 'mm']);

        let result;
        if (is24) {
            result = { time: templateAt(0), am: null, pm: null };
        } else {
            const am = hours.findIndex(({ hour }) => hour === 1);
            const pm = hours.findIndex(({ hour }) => hour === 13);
            if (am < 0 || pm < 0) throw new GameTimeFormatError('unknownTime', hours[0].text);
            const split = GameTimeFormat.#splitWords(templateAt(am), templateAt(pm));
            if (!split) throw new GameTimeFormatError('unknownTime', hours[am].text);
            const words = GameTimeFormat.#widenWords(split);
            result = { time: words.template, am: words.first, pm: words.second };
        }

        hours.forEach(({ hour, text }) => {
            if (GameTimeFormat.#fill(result.time, { y: 1970, m: 1, d: 1, hour, minute: 0 }, result) !== text) throw new GameTimeFormatError('unknownTime', text);
            // The word is read as #wordIn() finds it in a time
            if (!is24 && GameTimeFormat.#normalize(GameTimeFormat.#wordIn(text)) !== GameTimeFormat.#normalize(hour < 12 ? result.am : result.pm)) {
                throw new GameTimeFormatError('unknownTime', text);
            }
        });
        return result;
    }

    /**
     * Finds the words that tell apart two time templates, e.g. "{h}:{mm} AM" and "{h}:{mm} PM", or "오전 {h}:{mm}" and
     * "오후 {h}:{mm}": the text where they differ, widened to whole words.
     *
     * @static
     * @param {string} first
     * @param {string} second
     * @return {{template: string, first: string, second: string}|null} null when they do not differ
     */
    static #splitWords(first, second) {
        if (first === second) return null;
        let prefix = 0;
        while (prefix < first.length && prefix < second.length && first[prefix] === second[prefix]) prefix++;
        let suffix = 0;
        while (suffix < first.length - prefix && suffix < second.length - prefix
            && first[first.length - 1 - suffix] === second[second.length - 1 - suffix]) suffix++;
        // A word ends at a space or at a token
        while (prefix > 0 && !/[\s}]/.test(first[prefix - 1])) prefix--;
        while (suffix > 0 && !/[\s{]/.test(first[first.length - suffix])) suffix--;

        const wordOf = text => text.slice(prefix, text.length - suffix);
        const firstWord = wordOf(first);
        const secondWord = wordOf(second);
        if (!firstWord.trim() || !secondWord.trim() || /[{}]/.test(firstWord + secondWord)) return null;
        return { template: `${first.slice(0, prefix)}{tt}${first.slice(first.length - suffix)}`, first: firstWord, second: secondWord };
    }

    /**
     * Widens the 12-hour clock words to the whole phrase they belong to, as #wordIn() reads it in a time: the text
     * from the token before them to the token after them, from its first letter to its last one. "e pasdites", not
     * "pasdites" ("{h}:{mm} e {tt}"); "p. m.", not "p." ("{h}:{mm} {tt} m.").
     *
     * @static
     * @param {{template: string, first: string, second: string}} split From #splitWords()
     * @return {{template: string, first: string, second: string}}
     */
    static #widenWords(split) {
        const at = split.template.indexOf('{tt}');
        const before = split.template.slice(0, at);
        const after = split.template.slice(at + '{tt}'.length);
        const tokenAfter = after.indexOf('{');
        const left = before.slice(before.lastIndexOf('}') + 1);
        const right = tokenAfter < 0 ? after : after.slice(0, tokenAfter);
        const leftPart = (/[\p{L}\p{M}][\s\S]*$/u.exec(left) || [''])[0];
        const rightPart = (/^[\s\S]*[\p{L}\p{M}]\.*/u.exec(right) || [''])[0];
        return {
            template: `${before.slice(0, before.length - leftPart.length)}{tt}${after.slice(rightPart.length)}`,
            first: `${leftPart}${split.first}${rightPart}`,
            second: `${leftPart}${split.second}${rightPart}`,
        };
    }

    /**
     * Learns the date template from the preview date: it is the character's current local date, within one day of the
     * UTC date. The numbers of a day under 10 tell if it has two digits; a larger one is taken as written.
     *
     * @static
     * @param {string} text e.g. "18/12/2026"
     * @return {string}
     * @throws {GameTimeFormatError} unknownDate, or ambiguousDate when the day and the month cannot be told apart
     */
    static #dateTemplateFromPreview(text) {
        const numbers = GameTimeFormat.#numbersOf(text);
        if (numbers.length !== 3) throw new GameTimeFormatError('unknownDate', text);

        const today = Math.floor(Date.now() / 86400000);
        const orders = new Set();
        [today - 1, today, today + 1].forEach(day => {
            const date = new Date(day * 86400000);
            const parts = { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
            GameTimeFormat.#ORDERS.forEach(order => {
                if (order.every((field, index) => GameTimeFormat.#fieldMatches(field, numbers[index].value, parts))) orders.add(order.join(''));
            });
        });
        if (!orders.size) throw new GameTimeFormatError('unknownDate', text);
        if (orders.size > 1) throw new GameTimeFormatError('ambiguousDate', text);

        const order = [...orders][0].split('');
        const token = (field, number) => {
            if (field === 'y') return number.raw.length <= 2 ? 'yy' : 'yyyy';
            const padded = number.raw.length === 2 && (number.raw[0] === '0' || number.value >= 10);
            return field === 'd' ? (padded ? 'dd' : 'd') : (padded ? 'MM' : 'M');
        };
        return GameTimeFormat.#templateOf(text, numbers, order.map((field, index) => token(field, numbers[index])));
    }

    /**
     * Learns the time template from the preview time: a word next to it means a 12-hour clock.
     *
     * @static
     * @param {string} text e.g. "13:18" or "1:18 PM"
     * @return {{template: string, word: string}} word is '' for a 24-hour clock
     * @throws {GameTimeFormatError}
     */
    static #timeTemplateFromPreview(text) {
        const numbers = GameTimeFormat.#numbersOf(text);
        if (numbers.length !== 2 || numbers[1].value > 59) throw new GameTimeFormatError('unknownTime', text);

        const hour = numbers[0];
        const word = GameTimeFormat.#wordIn(text);
        const twelve = word !== '' && hour.value >= 1 && hour.value <= 12;
        if (!twelve && hour.value > 23) throw new GameTimeFormatError('unknownTime', text);
        const padded = hour.raw.length === 2;
        const template = GameTimeFormat.#templateOf(text, numbers, [twelve ? (padded ? 'hh' : 'h') : (padded ? 'HH' : 'H'), 'mm']);
        if (!twelve) return { template, word: '' };

        // The word as written, its spaces included (a no-break space too)
        const escaped = word.split(' ').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
        const matches = Array.from(template.matchAll(new RegExp(escaped, 'gu')));
        if (!matches.length) throw new GameTimeFormatError('unknownTime', text);
        const last = matches[matches.length - 1];
        return { template: `${template.slice(0, last.index)}{tt}${template.slice(last.index + last[0].length)}`, word: last[0] };
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    /**
     * Reads the templates of the data.
     *
     * @param {Object} data
     * @throws {GameTimeFormatError} When a template is not valid
     */
    #init(data) {
        this.#data = { am: null, pm: null, ...data, words: [...(data.words || [])] };

        const dateTokens = GameTimeFormat.#tokensOf(this.#data.date);
        this.#dateOrder = dateTokens.map(token => token[0].toLowerCase());
        if (this.#dateOrder.length !== 3 || new Set(this.#dateOrder).size !== 3) throw new GameTimeFormatError('unknownDate', this.#data.date);
        this.#shortYear = dateTokens.includes('yy');
        this.#dateSuffix = this.#data.date.slice(this.#data.date.lastIndexOf('}') + 1).trim();

        const timeTokens = GameTimeFormat.#tokensOf(this.#data.time);
        if (!timeTokens.some(token => /^[Hh]/.test(token)) || !timeTokens.includes('mm')) throw new GameTimeFormatError('unknownTime', this.#data.time);
        this.#clock = timeTokens.some(token => token[0] === 'h') ? 12 : 24;
        this.#setMeridiem(this.#data.am, this.#data.pm);
    }

    /**
     * Sets the 12-hour clock words.
     *
     * @param {string|null} am
     * @param {string|null} pm
     */
    #setMeridiem(am, pm) {
        this.#am = am ? GameTimeFormat.#normalize(am) : null;
        this.#pm = pm ? GameTimeFormat.#normalize(pm) : null;
        if (this.#am !== null && this.#am === this.#pm) this.#am = this.#pm = null;
    }

    /**
     * Splits a displayed text in its date (the first three numbers) and what follows it.
     *
     * @param {string} text
     * @return {{date: {y: number, m: number, d: number}, rest: string}|null}
     */
    #splitDate(text) {
        const numbers = GameTimeFormat.#numbersOf(String(text)).slice(0, 3);
        if (numbers.length < 3) return null;

        const date = {};
        this.#dateOrder.forEach((field, index) => { date[field] = numbers[index].value; });
        if (this.#shortYear) date.y += 2000;

        let rest = String(text).slice(numbers[2].index + numbers[2].raw.length);
        const trimmed = rest.replace(/^\s+/, '');
        if (this.#dateSuffix && trimmed.startsWith(this.#dateSuffix)) rest = trimmed.slice(this.#dateSuffix.length);
        return { date, rest };
    }

    /**
     * Reads a displayed time.
     *
     * @param {string} text e.g. "16:00" or "4:00 PM"
     * @return {{hour: number, minute: number}|null}
     */
    #parseTime(text) {
        const numbers = GameTimeFormat.#numbersOf(text);
        if (!numbers.length) return null;

        let hour = numbers[0].value;
        const minute = numbers.length > 1 ? numbers[1].value : 0;

        if (this.#clock === 12) {
            if (hour < 1 || hour > 12) return null;
            const word = GameTimeFormat.#normalize(GameTimeFormat.#wordIn(text));
            const seen = this.#data.words.some(known => GameTimeFormat.#normalize(known) === word);
            let afternoon;
            if (word && word === this.#pm) afternoon = true;
            else if (word && word === this.#am) afternoon = false;
            // A 12-hour clock has two words: once the meaning of one is known, the other word seen is the other one
            else if (word && seen && this.#pm !== null && this.#am === null) afternoon = false;
            else if (word && seen && this.#am !== null && this.#pm === null) afternoon = true;
            else return null;
            hour = afternoon ? (hour === 12 ? 12 : hour + 12) : (hour === 12 ? 0 : hour);
        }

        if (hour > 23 || minute > 59) return null;
        return { hour, minute };
    }

    /**
     * @static
     * @param {string} template
     * @return {string[]} The tokens, without braces
     */
    static #tokensOf(template) {
        return Array.from(String(template).matchAll(GameTimeFormat.TOKEN_RE), match => match[1]);
    }

    /**
     * @static
     * @param {string} text
     * @return {Array<{value: number, raw: string, index: number}>}
     */
    static #numbersOf(text) {
        return Array.from(String(text).matchAll(/\d+/g), match => ({ value: Number(match[0]), raw: match[0], index: match.index }));
    }

    /**
     * Replaces numbers of a text with tokens.
     *
     * @static
     * @param {string} text
     * @param {Array<{raw: string, index: number}>} numbers
     * @param {string[]} tokens One for each of the first numbers
     * @return {string}
     */
    static #templateOf(text, numbers, tokens) {
        let template = text;
        for (let index = tokens.length - 1; index >= 0; index--) {
            const number = numbers[index];
            template = `${template.slice(0, number.index)}{${tokens[index]}}${template.slice(number.index + number.raw.length)}`;
        }
        return template;
    }

    /**
     * Fills a template.
     *
     * @static
     * @param {string} template
     * @param {{y?: number, m?: number, d?: number, hour?: number, minute?: number}} values
     * @param {{am?: string|null, pm?: string|null}} words The 12-hour clock words, as displayed
     * @return {string}
     */
    static #fill(template, values, words) {
        const pad = number => String(number).padStart(2, '0');
        const hour = values.hour || 0;
        const hour12 = hour % 12 || 12;
        return String(template).replace(GameTimeFormat.TOKEN_RE, (match, token) => {
            switch (token) {
                case 'd': return String(values.d);
                case 'dd': return pad(values.d);
                case 'M': return String(values.m);
                case 'MM': return pad(values.m);
                case 'yy': return pad(values.y % 100);
                case 'yyyy': return String(values.y);
                case 'H': return String(hour);
                case 'HH': return pad(hour);
                case 'h': return String(hour12);
                case 'hh': return pad(hour12);
                case 'mm': return pad(values.minute || 0);
                default: return (hour < 12 ? words.am : words.pm) || '?';
            }
        });
    }

    /**
     * @static
     * @param {number} localHour
     * @return {{y: number, m: number, d: number, hour: number, minute: number}}
     */
    static #partsOf(localHour) {
        const date = new Date(Math.round(localHour * 60) * 60000);
        return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate(), hour: date.getUTCHours(), minute: date.getUTCMinutes() };
    }

    /**
     * @static
     * @param {string} field d, m or y
     * @param {number} value
     * @param {{y: number, m: number, d: number}} date
     * @return {boolean}
     */
    static #fieldMatches(field, value, date) {
        return field === 'y' ? value === date.y || value === date.y % 100 : value === date[field];
    }

    /**
     * Gets the word written next to a time (the 12-hour clock word), as displayed.
     *
     * @static
     * @param {string} text e.g. "4:00 PM", ", 오후 4:00" or "4:00 p.m."
     * @return {string} '' when there is none
     */
    static #wordIn(text) {
        // Punctuation around the word is not part of it ("，下午", "(PM)"), dots inside and at its end are ("p. m.")
        return String(text).replace(/\d+/g, ' ').split(/\s+/)
            .map(part => part.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}.]+$/gu, ''))
            .filter(part => /\p{L}/u.test(part))
            .join(' ');
    }

    /**
     * Normalizes a 12-hour clock word: "PM", "p.m." and "pm" are the same word.
     *
     * @static
     * @param {string} text
     * @return {string}
     */
    static #normalize(text) {
        return String(text || '').toLowerCase().replace(/[\d\s:.,]/g, '');
    }

    /**
     * @static
     * @param {string} isoDate yyyy-mm-dd
     * @return {{y: number, m: number, d: number}|null}
     */
    static #isoParts(isoDate) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate));
        return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
    }

    /**
     * @static
     * @return {number|null}
     */
    static #toLocalHour(y, m, d, hour, minute) {
        const date = new Date(Date.UTC(y, m - 1, d, hour, minute));
        // Date.UTC() rolls invalid values over (e.g. 31/02), which would hide a misread date
        if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
        return date.getTime() / 3600000;
    }
}
