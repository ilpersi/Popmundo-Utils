const clubPopUpOptionsValues = { 'show_club_popup': true };

var showClubPopUp = false;

/**
 * The main logic for the club info pop-up. This relies on the Floating UI library.
 *
 */
function manageClubTooltips() {

    let popupTheme = Utils.getPopupTheme();
    let fetcher = new TimedFetch();

    // Initialization of the popup element
    new PmPopup('a[href^="/World/Popmundo.aspx/Locale/"]', {
        'content': showClubPopUp ? `<span style="color: ${popupTheme.COLOR};">${chrome.i18n.getMessage('popupLoading')}</span>` : '',
        'followCursor': false,
        'interactive': true,
        'maxWidth': 500,
        // Popup stays open so the user can click links inside it
        'theme': popupTheme.LOADING_THEME,

        'onCreate': function (instance) {
            // Setup our own custom state properties
            instance._isFetching = false;
            instance._src = null;
            instance._error = null;
        },

        'onShow': function (instance) {
            if (!showClubPopUp) {
                instance.setContent('');
                return false
            };

            // Make sure fetch is not called multiple times
            if (instance._isFetching || instance._src || instance._error) {
                return;
            }
            instance._isFetching = true;

            // Tippy popup is triggered on mouse Over on club links. To understand the details,
            // we need to know the full of the page containing the club information
            let href = instance.reference.getAttribute('href');

            let theme = popupTheme.DATA_THEME;
            fetcher.fetch(href)
                .then(async (html) => {
                    html = html
                        .replace(Utils.starsJSRE, Utils.createStarCount)
                        .replace(Utils.progressBarJSRE, Utils.createProgressBar)
                        .replace(Utils.plusMinusBarJSRE, Utils.createPlusMinusBar);

                    // Initialize the DOM parser
                    let parser = new DOMParser();

                    // Parse the text
                    let doc = parser.parseFromString(html, "text/html");

                    let scoring = new Scoring();
                    // await scoring.applyBarPercentage(doc);
                    await scoring.applyScoringNumbers(doc);

                    xpathHelper = new XPathHelper('//div[@class="box" and position() >1]', doc);

                    let infoHTML = '';
                    let divNodes = xpathHelper.getOrderedSnapshot(doc);

                    if (divNodes.snapshotLength > 0) {
                        for (let i = 0; i < divNodes.snapshotLength; i++) {
                            let divNode = divNodes.snapshotItem(i);

                            // We hard-code the styles to make sure that the tool tip is correctly rendered 
                            divNode.setAttribute('style', `font-size: ${popupTheme.FONT_SIZE}; color:${popupTheme.COLOR};`);

                            // we make sure to correctly render the stars
                            infoHTML += divNode.outerHTML;
                        }
                    } else {
                        // No club info is present
                        infoHTML = `<span style="color: ${popupTheme.COLOR};">${chrome.i18n.getMessage('popupNoInformation')}</span>`;
                        theme = popupTheme.NO_DATA_THEME;
                    }

                    instance._src = infoHTML;
                    instance.setProps({ 'theme': theme });
                    instance.setContent(infoHTML);

                }).catch((error) => {
                    instance._error = error;
                    instance.setContent(`<span style="color: ${popupTheme.COLOR};">${chrome.i18n.getMessage('popupRequestFailed', [String(error)])}</span>`);
                })
                .finally(() => {
                    instance._isFetching = false;
                });
        },

        'onHidden': function (instance) {
            instance.setProps({ 'theme': popupTheme.LOADING_THEME });
            instance.setContent(showClubPopUp ? `<span style="color: ${popupTheme.COLOR};">${chrome.i18n.getMessage('popupLoading')}</span>` : '',);
            // Unset these properties so new network requests can be initiated
            instance._src = null;
            instance._error = null;
        },
    });
}

// When settings are changed, we update the global showClubPopUp varialbe
chrome.storage.onChanged.addListener(function (changes, namespace) {
    if (namespace == 'sync') {
        for (let [key, { oldValue, newValue }] of Object.entries(changes)) {
            if (key == 'show_club_popup') showClubPopUp = newValue;
        }
    }

});

// When page is loaded we get value from settings and start the popup logic.
// We only apply the logic for popmundo, not for TGH
if (!Utils.isGreatHeist()) {
    chrome.storage.sync.get(clubPopUpOptionsValues, items => {
        showClubPopUp = items.show_club_popup;

        manageClubTooltips();
    });
}