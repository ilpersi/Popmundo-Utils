/**
 * Item Category Searcher
 *
 * Adds an "Item Category Searcher" box on the Shopping Assistant page
 * (https://<server>.popmundo.com/World/Popmundo.aspx/Character/ShoppingAssistant)
 * to find the shop category of an item by name. Each result links to
 * /Character/ShoppingAssistant/<itemTypeId>, where the game itself selects the
 * category and the item type in its shop search box.
 *
 * Credits: this feature is a port of the "Popmundo Item Category Searcher" user
 * script (v1.0.2, MIT) by Appriapos (https://greasyfork.org/users/733822). The
 * original custom-styled box has been rebuilt with standard Popmundo markup
 * (div.box, table.data, game inputs) so it follows the active game skin.
 *
 * The search box is shared with the skill category searcher: see common/category-searcher.js.
 *
 * The feature is disabled by default and enabled from Misc Options
 * (`item_category_searcher_enable` in chrome.storage.sync). Data comes from
 * features/item-category-searcher-data.js (ITEM_CATEGORY_SEARCHER_DB).
 */
CategorySearcher.start({
    optionName: 'item_category_searcher_enable',
    boxId: 'pm-item-category-searcher',
    logLabel: 'Item Category Searcher',
    categorySelectSelector: 'select[id$="_ddlShopItemCategories"]',
    database: ITEM_CATEGORY_SEARCHER_DB,
    getEntryPath: itemTypeId => `/World/Popmundo.aspx/Character/ShoppingAssistant/${itemTypeId}`,
    messages: {
        title: 'itemCategorySearcherTitle',
        info: 'itemCategorySearcherInfo',
        languageFallback: 'itemCategorySearcherLanguageFallback',
        searchLabel: 'itemCategorySearcherSearchLabel',
        noMatches: 'itemCategorySearcherNoMatches',
        matches: 'itemCategorySearcherMatches',
        selectHint: 'itemCategorySearcherSelectHint',
        entryColumn: 'itemCategorySearcherColItem',
    },
});
