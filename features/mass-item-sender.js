(function () {
    'use strict';

    // =============================================================================
    // Module setup
    // =============================================================================

    const fetcher = new TimedFetch();
    const notifications = new Notifications();

    /** Game / extension element ids for Character → Offer Item (ASP.NET WebForms). */
    const DOM_IDS = {
        ITEM_SELECT: 'ctl00_cphLeftColumn_ctl00_ddlItem',
        BTN_GIVE: 'ctl00_cphLeftColumn_ctl00_btnGive',
        ASPNET_FORM: 'aspnetForm',
        TXT_PRICE_TAG: 'ctl00_cphLeftColumn_ctl00_txtPriceTag',
        CHK_DELIVERY: 'ctl00_cphLeftColumn_ctl00_chkDelivery',
        PANEL: 'popmundo-utils-mis-multi-panel',
        DD_HEADER: 'popmundo-utils-mis-dd-header',
        DD_LIST: 'popmundo-utils-mis-dd-list',
        DD_PROGRESS: 'popmundo-utils-mis-send-progress',
        BTN_SUBMIT_MULTI: 'popmundo-utils-mis-submit-multi'
    };

    /** Form `name` attributes (dollar notation) for Offer Item postback. */
    const FORM_NAMES = {
        DDL_ITEM: 'ctl00$cphLeftColumn$ctl00$ddlItem',
        BTN_GIVE: 'ctl00$cphLeftColumn$ctl00$btnGive'
    };

    /** `__EVENTTARGET` when simulating click on the native give button. */
    const EVENT_TARGET_BTN_GIVE = 'ctl00$cphLeftColumn$ctl00$btnGive';

    /** Delay before retrying init when the item select is not in the DOM yet. */
    const PROBE_RETRY_MS = 500;

    /** GET page listing active offers (same HTML as in-game “items offered”). */
    const ITEMS_OFFERED_PATH = '/World/Popmundo.aspx/Character/ItemsOffered';

    /** Inline CSS constants — centralizes visual tokens used in DOM builders. */
    const STYLES = {
        DD_WRAP: { position: 'relative', maxWidth: '100%' },
        DD_HEAD_ROW: { display: 'flex', alignItems: 'center', gap: '8px', width: '100%', flexWrap: 'nowrap' },
        DD_HEADER: { flex: '1 1 auto', minWidth: 0, textAlign: 'left' },
        DD_LIST: {
            display: 'none',
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: '100%',
            zIndex: 5000,
            maxHeight: '240px',
            overflowY: 'auto',
            marginBottom: '2px',
            border: '1px solid #999',
            // Set both: the Dark skin's inherited text color is white
            background: '#fff',
            color: '#000',
            boxShadow: '0 -2px 8px rgba(0,0,0,0.15)'
        },
        DD_PROGRESS: { visibility: 'hidden', whiteSpace: 'nowrap', fontSize: '0.95em', opacity: 0.92, marginLeft: '8px' },
        CB_ROW_NORMAL: { display: 'flex', alignItems: 'center', padding: '4px 6px', cursor: 'pointer' },
        CB_ROW_OFFERED: { display: 'flex', alignItems: 'center', padding: '4px 6px', cursor: 'not-allowed', opacity: 0.55 },
        CB_OFFERED_HINT: {
            display: 'block',
            fontSize: '0.75em',
            lineHeight: 1.35,
            marginTop: '3px',
            paddingLeft: '24px',
            paddingBottom: '2px',
            color: '#555'
        },
        CB_OFFERED_HINT_LINK: { color: 'inherit', textDecoration: 'underline' }
    };

    // =============================================================================
    // Options: read from native `<select>` (one row per option value)
    // =============================================================================

    /**
     * Resolves the table for **items you are offering** on `ItemsOffered`.
     * The page has two `table.data`: incoming offers (often `#DataTables_Table_0`) and your offers.
     * Prefer the table in the `.box` immediately before `#ctl00_cphLeftColumn_ctl00_pnlOffers` (cartas).
     * @param {Document} doc
     * @returns {HTMLTableElement|null}
     */
    function findYourOffersTable(doc) {
        const pnlOffers = new CssSelectorHelper('#ctl00_cphLeftColumn_ctl00_pnlOffers', doc).getSingle();
        if (pnlOffers && pnlOffers.previousElementSibling) {
            const t = new CssSelectorHelper('table.data', pnlOffers.previousElementSibling).getSingle();
            if (t) {
                return t;
            }
        }
        const yourItemLink = new CssSelectorHelper('a[id*="repYourOffers"][id*="lnkItem"]', doc).getSingle();
        if (yourItemLink) {
            const t = new CssSelectorHelper('table').getClosest(yourItemLink);
            if (t) {
                return t;
            }
        }
        return null;
    }

    /**
     * Parses HTML from `ItemsOffered` and returns instance ids already in an active offer (outgoing).
     * @param {string} html
     * @returns {Set<string>}
     */
    function parseOfferedItemInstanceIdsFromHtml(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const table = findYourOffersTable(doc);
        if (!table) {
            return new Set();
        }
        /** @type {Set<string>} */
        const ids = new Set();
        const links = new CssSelectorHelper('a[href*="ItemDetails"]', table).getAll();
        for (let i = 0; i < links.length; i++) {
            const href = links[i].getAttribute('href') || '';
            const m = /\/Character\/ItemDetails\/(\d+)/.exec(href);
            if (m) {
                ids.add(m[1]);
            }
        }
        return ids;
    }

    /**
     * @param {TimedFetch} fetcherInst
     * @returns {Promise<Set<string>>}
     */
    async function fetchOfferedItemInstanceIds(fetcherInst) {
        const url = Utils.getServerLink(ITEMS_OFFERED_PATH);
        const html = await fetcherInst.fetch(url, { method: 'GET', credentials: 'same-origin' }, false);
        return parseOfferedItemInstanceIdsFromHtml(html);
    }

    /**
     * @param {HTMLSelectElement} select
     * @returns {{ value: string, label: string }[]}
     */
    function readOptionsFromSelect(select) {
        return new CssSelectorHelper('option', select).getAllArray()
            .filter(option => option.value !== '')
            .map(option => ({ value: option.value, label: option.textContent.trim() }));
    }

    /**
     * @param {HTMLElement} list Container of item checkboxes.
     * @returns {HTMLInputElement[]} Checked checkboxes in DOM list order.
     */
    function getCheckedBoxes(list) {
        return new CssSelectorHelper('.popmundo-utils-mis-cb:checked', list).getAllArray();
    }

    /**
     * @param {HTMLElement} list Container of item checkboxes.
     * @returns {number}
     */
    function getCheckedItemCount(list) {
        return getCheckedBoxes(list).length;
    }

    /**
     * Checked instance ids in DOM list order.
     * @param {HTMLElement} list
     * @returns {string[]}
     */
    function getCheckedInstanceIdsOrdered(list) {
        return getCheckedBoxes(list).map(cb => cb.getAttribute('data-value')).filter(Boolean);
    }

    /**
     * @param {HTMLElement} list
     * @param {boolean} disabled
     */
    function setCheckboxesDisabled(list, disabled) {
        new CssSelectorHelper('.popmundo-utils-mis-cb', list).getAll().forEach(cb => { cb.disabled = disabled; });
    }

    /**
     * @param {HTMLElement} header
     * @param {HTMLElement} list
     */
    function updateMultiSelectSummary(header, list) {
        const n = getCheckedItemCount(list);
        if (n === 0) {
            header.textContent = chrome.i18n.getMessage('misPickItemsPlaceholder');
        } else if (n === 1) {
            header.textContent = chrome.i18n.getMessage('misOneItemSelected');
        } else {
            header.textContent = chrome.i18n.getMessage('misNItemsSelected', [String(n)]);
        }
    }

    // =============================================================================
    // Multi-offer payload (explicit checkbox selection)
    // =============================================================================

    /**
     * @param {HTMLElement} list Dropdown list root.
     * @returns {{ itemInstanceIds: string[] }}
     */
    function buildMultiOfferPayloadFromList(list) {
        return { itemInstanceIds: getCheckedInstanceIdsOrdered(list) };
    }

    // =============================================================================
    // HTTP: sequential Offer Item POSTs (viewstate from each response)
    // =============================================================================

    /**
     * Builds `application/x-www-form-urlencoded` body from `#aspnetForm` in `htmlDoc`.
     * @param {Document} htmlDoc Live `document` or parsed POST response.
     * @param {string} itemInstanceId `ddlItem` value for this offer.
     * @returns {{ ok: true, body: string } | { ok: false, messageKey: string }}
     */
    function buildOfferItemPostBodyFromDoc(htmlDoc, itemInstanceId) {
        const form = new CssSelectorHelper(`#${DOM_IDS.ASPNET_FORM}`, htmlDoc).getSingle();
        if (!form) {
            return { ok: false, messageKey: 'misOfferFormMissing' };
        }
        const btnGive = new CssSelectorHelper(`#${DOM_IDS.BTN_GIVE}`, htmlDoc).getSingle();
        if (!btnGive) {
            return { ok: false, messageKey: 'misOfferGiveButtonMissing' };
        }
        const formData = new FormData(form);
        formData.set(FORM_NAMES.DDL_ITEM, String(itemInstanceId));
        formData.set('__EVENTTARGET', EVENT_TARGET_BTN_GIVE);
        formData.set('__EVENTARGUMENT', '');
        formData.set(FORM_NAMES.BTN_GIVE, btnGive.value);
        const urlParams = new URLSearchParams();
        for (const [key, value] of formData.entries()) {
            urlParams.append(key, value);
        }
        return { ok: true, body: urlParams.toString() };
    }

    /**
     * One offer POST + notification poll; returns parsed HTML for the next iteration.
     * @param {TimedFetch} fetcherInst
     * @param {Notifications} notificationsInst
     * @param {string} postUrl `pathname` + `search` on the current origin.
     * @param {Document} htmlDoc
     * @param {string} itemInstanceId
     * @returns {Promise<{ ok: boolean, notification: { Status: string, Text: string }, nextDoc: Document|null }>}
     */
    async function postSingleOfferItem(fetcherInst, notificationsInst, postUrl, htmlDoc, itemInstanceId) {
        const built = buildOfferItemPostBodyFromDoc(htmlDoc, itemInstanceId);
        if (!built.ok) {
            return {
                ok: false,
                notification: { Status: 'error', Text: chrome.i18n.getMessage(built.messageKey) },
                nextDoc: null
            };
        }
        try {
            const responseText = await fetcherInst.fetch(postUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: built.body
            }, false);
            const nextDoc = new DOMParser().parseFromString(responseText, 'text/html');
            const notification = await notificationsInst.getPageNotifications(fetcherInst);
            const ok = notification.Status !== 'error';
            return { ok, notification, nextDoc };
        } catch (err) {
            const text = err && err.message ? err.message : String(err);
            return {
                ok: false,
                notification: { Status: 'error', Text: text },
                nextDoc: null
            };
        }
    }

    /**
     * Runs one POST per `itemInstanceIds`, refreshing hidden fields from each HTML response.
     * @param {TimedFetch} fetcherInst
     * @param {Notifications} notificationsInst
     * @param {{ itemInstanceIds: string[] }} payload
     * @param {((current1Based: number, total: number) => void)|undefined} [onProgress] Fired before each POST (e.g. "Sending 1 of 3").
     * @returns {Promise<{ success: boolean, completed: number }>}
     */
    async function runQueuedOfferItems(fetcherInst, notificationsInst, payload, onProgress) {
        const postUrl = window.location.pathname + window.location.search;
        let htmlDoc = document;
        let completed = 0;
        const total = payload.itemInstanceIds.length;
        for (let i = 0; i < total; i++) {
            if (typeof onProgress === 'function') {
                onProgress(i + 1, total);
            }
            const itemInstanceId = payload.itemInstanceIds[i];
            const result = await postSingleOfferItem(fetcherInst, notificationsInst, postUrl, htmlDoc, itemInstanceId);
            if (!result.ok || result.notification.Status === 'error') {
                const detail = result.notification.Text || 'Unknown error';
                notificationsInst.notifyError('mis-error', chrome.i18n.getMessage('misOfferFailed', [detail]));
                return { success: false, completed };
            }
            htmlDoc = result.nextDoc;
            completed += 1;
        }
        notificationsInst.notifySuccess('mis-done', chrome.i18n.getMessage('misOfferQueueDone', [String(completed)]));
        return { success: true, completed };
    }

    /**
     * @typedef {{
     *   list: HTMLElement,
     *   header: HTMLButtonElement,
     *   btnMulti: HTMLInputElement,
     *   progress: HTMLElement,
     *   fetcherInst: TimedFetch,
     *   notificationsInst: Notifications,
     *   isQueueInProgress: { value: boolean },
     *   onAfterQueue?: (() => Promise<void>)
     * }} SubmitCtx
     */

    /**
     * @param {MouseEvent} e
     * @param {SubmitCtx} ctx
     */
    async function handleAlternateSubmitClick(e, ctx) {
        const { list, header, btnMulti, progress, fetcherInst, notificationsInst, isQueueInProgress, onAfterQueue } = ctx;
        e.preventDefault();
        e.stopPropagation();
        if (isQueueInProgress.value) {
            return;
        }
        const payload = buildMultiOfferPayloadFromList(list);
        if (payload.itemInstanceIds.length === 0) {
            notificationsInst.notifyError('mis-validation', chrome.i18n.getMessage('misOfferNoneSelected'));
            return;
        }
        isQueueInProgress.value = true;
        btnMulti.disabled = true;
        header.disabled = true;
        setCheckboxesDisabled(list, true);
        try {
            await runQueuedOfferItems(fetcherInst, notificationsInst, payload, function (current, total) {
                progress.textContent = chrome.i18n.getMessage('misOfferSendingProgress', [String(current), String(total)]);
                progress.style.visibility = 'visible';
            });
            if (typeof onAfterQueue === 'function') {
                await onAfterQueue();
            }
        } catch (err) {
            console.error('[mass-item-sender]', err);
            notificationsInst.notifyError('mis-error', chrome.i18n.getMessage('misOfferFailed', [err.message || String(err)]));
        } finally {
            isQueueInProgress.value = false;
            btnMulti.disabled = false;
            header.disabled = false;
            if (typeof onAfterQueue !== 'function') {
                setCheckboxesDisabled(list, false);
            }
            progress.textContent = '';
            progress.style.visibility = 'hidden';
            updateMultiSelectSummary(header, list);
        }
    }

    // =============================================================================
    // DOM: multi-select dropdown (checkbox per option)
    // =============================================================================

    /**
     * Creates an element with the given properties, attributes and inline styles.
     * @param {string} tagName
     * @param {{ props?: Object, attrs?: Object<string, string>, style?: Object }} [options]
     * @returns {HTMLElement}
     */
    function createElement(tagName, { props = {}, attrs = {}, style = {} } = {}) {
        const el = document.createElement(tagName);
        Object.assign(el, props);
        for (const [name, value] of Object.entries(attrs)) {
            el.setAttribute(name, value);
        }
        Object.assign(el.style, style);
        return el;
    }

    /**
     * Rebuilds checkbox rows from the current `<select>` options; restores checked state for values in `preservedValues`.
     * Rows whose instance id is in `offeredInstanceIds` are disabled (already offered elsewhere).
     * @param {HTMLSelectElement} select
     * @param {HTMLElement} list
     * @param {Set<string>} [preservedValues]
     * @param {Set<string>} [offeredInstanceIds]
     */
    function refreshMultiSelectFromSelect(select, list, preservedValues, offeredInstanceIds) {
        const preserve = preservedValues instanceof Set ? preservedValues : new Set();
        const offered = offeredInstanceIds instanceof Set ? offeredInstanceIds : new Set();
        list.replaceChildren();
        const options = readOptionsFromSelect(select);
        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            const isOffered = offered.has(opt.value);
            const cb = createElement('input', {
                props: {
                    type: 'checkbox',
                    className: 'popmundo-utils-mis-cb lmargin5',
                    id: 'popmundo-utils-mis-cb-' + i,
                    checked: preserve.has(opt.value) && !isOffered,
                    disabled: isOffered
                },
                attrs: { 'data-value': opt.value }
            });
            const span = createElement('span', { props: { textContent: opt.label } });
            const label = createElement('label', {
                props: { className: 'popmundo-utils-mis-dd-row' + (isOffered ? ' popmundo-utils-mis-dd-row--offered' : '') },
                style: isOffered ? STYLES.CB_ROW_OFFERED : STYLES.CB_ROW_NORMAL
            });
            label.append(cb, span);
            if (!isOffered) {
                list.append(label);
                continue;
            }
            label.title = chrome.i18n.getMessage('misItemAlreadyOffered');
            label.setAttribute('aria-disabled', 'true');
            const itemsOfferedUrl = Utils.getServerLink(ITEMS_OFFERED_PATH);
            const hint = createElement('small', {
                props: {
                    className: 'popmundo-utils-mis-offered-hint',
                    innerHTML: chrome.i18n.getMessage('misItemOfferedHintHtml',
                        [`<a href="${itemsOfferedUrl}" target="_blank" rel="noopener noreferrer">Items offered</a>`]
                    )
                },
                style: STYLES.CB_OFFERED_HINT
            });
            new CssSelectorHelper('a', hint).getAll().forEach(a => Object.assign(a.style, STYLES.CB_OFFERED_HINT_LINK));
            const rowWrap = createElement('div', { props: { className: 'popmundo-utils-mis-offered-row-wrap' } });
            rowWrap.append(label, hint);
            list.append(rowWrap);
        }
    }

    /**
     * @returns {{ panel: HTMLElement, header: HTMLButtonElement, list: HTMLElement, progress: HTMLElement }}
     */
    function buildMultiSelectDropdown() {
        const panel = createElement('p', { props: { id: DOM_IDS.PANEL, className: 'popmundo-utils-mis-multi-panel' } });
        const wrap = createElement('div', { props: { className: 'popmundo-utils-mis-dd-wrap' }, style: STYLES.DD_WRAP });
        const headRow = createElement('div', { props: { className: 'popmundo-utils-mis-dd-headrow' }, style: STYLES.DD_HEAD_ROW });
        const header = createElement('button', {
            props: {
                type: 'button',
                id: DOM_IDS.DD_HEADER,
                className: 'cns',
                textContent: chrome.i18n.getMessage('misPickItemsPlaceholder')
            },
            attrs: {
                'aria-expanded': 'false',
                'aria-haspopup': 'listbox',
                'aria-controls': DOM_IDS.DD_LIST,
                'aria-label': chrome.i18n.getMessage('misDdHeaderAria')
            },
            style: STYLES.DD_HEADER
        });
        headRow.append(header);
        const list = createElement('div', {
            props: { id: DOM_IDS.DD_LIST, className: 'popmundo-utils-mis-dd-list' },
            attrs: { role: 'listbox', 'aria-multiselectable': 'true' },
            style: STYLES.DD_LIST
        });
        const progress = createElement('span', {
            props: { id: DOM_IDS.DD_PROGRESS, className: 'popmundo-utils-mis-send-progress' },
            attrs: { 'aria-live': 'polite', role: 'status' },
            style: STYLES.DD_PROGRESS
        });
        wrap.append(headRow, list);
        panel.append(wrap);
        return { panel, header, list, progress };
    }

    /** Removes the document listeners of the open dropdown; null while it is closed. */
    let dropdownListeners = null;

    /**
     * @param {HTMLButtonElement} header
     * @param {HTMLElement} list
     * @param {boolean} open
     */
    function setDropdownOpen(header, list, open) {
        list.style.display = open ? 'block' : 'none';
        header.setAttribute('aria-expanded', open ? 'true' : 'false');
        dropdownListeners?.abort();
        dropdownListeners = null;
        if (!open) {
            return;
        }
        dropdownListeners = new AbortController();
        const { signal } = dropdownListeners;
        document.addEventListener('click', ev => {
            if (!header.contains(ev.target) && !list.contains(ev.target)) {
                setDropdownOpen(header, list, false);
            }
        }, { signal });
        document.addEventListener('keydown', ev => {
            if (ev.key === 'Escape') {
                setDropdownOpen(header, list, false);
            }
        }, { signal });
    }

    /**
     * Shows the alternate submit in place of the native one while at least one item is checked.
     * @param {HTMLElement} list
     * @param {HTMLInputElement|null} btnGive
     * @param {HTMLInputElement} btnMulti
     */
    function syncNativeVsAlternateSubmitMulti(list, btnGive, btnMulti) {
        const useMultiBtn = getCheckedItemCount(list) > 0;
        btnMulti.style.display = useMultiBtn ? '' : 'none';
        if (btnGive) {
            btnGive.style.display = useMultiBtn ? 'none' : '';
        }
    }

    /**
     * Alternate submit: same `cnf` class as the game button; sits next to `#btnGive` in the DOM.
     * @returns {HTMLInputElement}
     */
    function createAlternateSubmitButton() {
        return createElement('input', {
            props: {
                type: 'submit',
                id: DOM_IDS.BTN_SUBMIT_MULTI,
                className: 'cnf',
                value: chrome.i18n.getMessage('misOfferMultiSubmit')
            },
            style: { display: 'none' }
        });
    }

    /**
     * Inserts the extension panel before the last `<p>` inside the nearest `.box`, or after the select.
     * @param {HTMLSelectElement} select
     * @param {HTMLElement} panel
     */
    function mountPanelInOfferBox(select, panel) {
        const box = new CssSelectorHelper('.box').getClosest(select);
        const lastP = box ? new CssSelectorHelper('p', box).getAllArray().pop() : null;
        if (lastP) {
            lastP.before(panel);
        } else {
            select.after(panel);
        }
    }

    /**
     * Places the alternate submit immediately before the native "Offer item" button (same slot when toggling visibility).
     * @param {HTMLInputElement|null} btnGive Native submit.
     * @param {HTMLInputElement} btnMulti Extension submit.
     * @param {HTMLSelectElement} select Fallback anchor if `#btnGive` is missing.
     */
    function mountAlternateSubmitBesideGive(btnGive, btnMulti, select) {
        if (btnGive) {
            btnGive.before(btnMulti);
        } else {
            select.after(btnMulti);
        }
    }

    // =============================================================================
    // Wiring: one-time attach + event bindings
    // =============================================================================

    /**
     * @returns {boolean} True if the feature was already mounted in this document.
     */
    function isMultiSendAlreadyMounted() {
        return new CssSelectorHelper(`#${DOM_IDS.PANEL}`).exists();
    }

    /**
     * Mounts UI and registers listeners. Idempotent per page via `#PANEL` existence check.
     * @param {HTMLSelectElement} select
     */
    function attachMultiSendFeature(select) {
        if (isMultiSendAlreadyMounted()) {
            return;
        }

        const { panel, header, list, progress } = buildMultiSelectDropdown();
        const btnMulti = createAlternateSubmitButton();
        header.textContent = chrome.i18n.getMessage('misLoadingPendingOffers');

        /** @type {Set<string>} Instance ids with an active offer (from ItemsOffered page). */
        let offeredInstanceIdsRef = new Set();

        /** Prevents double-submit while the POST queue runs. Boxed so handleAlternateSubmitClick can mutate it. */
        const isQueueInProgress = { value: false };

        mountPanelInOfferBox(select, panel);
        const disableHint = createElement('p');
        disableHint.append(createElement('small', { props: { textContent: chrome.i18n.getMessage('misDisableHint') } }));
        panel.append(disableHint);

        const btnGive = new CssSelectorHelper(`#${DOM_IDS.BTN_GIVE}`).getSingle();
        mountAlternateSubmitBesideGive(btnGive, btnMulti, select);
        btnMulti.after(progress);

        const syncGiveButtons = () => syncNativeVsAlternateSubmitMulti(list, btnGive, btnMulti);

        header.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            const isOpen = list.style.display !== 'none';
            setDropdownOpen(header, list, !isOpen);
        });

        // The checkboxes are the only form controls in the list
        list.addEventListener('change', () => {
            updateMultiSelectSummary(header, list);
            syncGiveButtons();
        });

        const rebuildList = preservedValues => {
            refreshMultiSelectFromSelect(select, list, preservedValues, offeredInstanceIdsRef);
            updateMultiSelectSummary(header, list);
            syncGiveButtons();
        };

        select.addEventListener('change', () => rebuildList(new Set(getCheckedInstanceIdsOrdered(list))));

        const reloadOfferedItemsDatasource = async () => {
            try {
                offeredInstanceIdsRef = await fetchOfferedItemInstanceIds(fetcher);
            } catch (err) {
                // Silent degradation: background refresh failure leaves all items selectable.
                // A user-facing notification would be confusing for an implicit background fetch.
                console.warn('[mass-item-sender] ItemsOffered refresh failed', err);
            }
            rebuildList(new Set());
        };

        btnMulti.addEventListener('click', e => {
            void handleAlternateSubmitClick(e, {
                list, header, btnMulti, progress,
                fetcherInst: fetcher,
                notificationsInst: notifications,
                isQueueInProgress,
                onAfterQueue: reloadOfferedItemsDatasource
            });
        });

        void reloadOfferedItemsDatasource();

        syncGiveButtons();
    }

    // =============================================================================
    // Bootstrap: find select (optional delayed retry)
    // =============================================================================

    /**
     * @returns {boolean} True if the item select exists and the feature was attached.
     */
    function tryInitOfferItemMultiSend() {
        const select = new CssSelectorHelper(`select#${DOM_IDS.ITEM_SELECT}`).getSingle();
        if (!select) {
            return false;
        }
        attachMultiSendFeature(select);
        return true;
    }

    function scheduleOfferItemProbe() {
        if (tryInitOfferItemMultiSend()) {
            return;
        }
        setTimeout(tryInitOfferItemMultiSend, PROBE_RETRY_MS);
    }

    async function init() {
        const { mass_item_sender: isEnabled = true } = await new Promise(resolve =>
            chrome.storage.sync.get({ mass_item_sender: true }, resolve)
        );
        if (!isEnabled) return;
        scheduleOfferItemProbe();
    }

    // Content scripts run at document_idle: the DOM is already complete here.
    init().catch(e => Logger.error('Mass Item Sender:', e.message));
}());
