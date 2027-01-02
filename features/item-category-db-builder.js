/**
 * Item Category Database Builder (developer mode only)
 *
 * On the Shopping Assistant page, adds a box that reads every shop category and the item types it contains, in one or
 * several game languages, and builds ITEM_CATEGORY_SEARCHER_DB (features/item-category-searcher-data.js).
 *
 * The crawler itself is shared with the skill category builder: see common/category-db-builder.js.
 */
CategoryDbBuilder.start({
    optionName: 'item_category_db_builder',
    boxId: 'pm-item-category-db-builder',
    logLabel: 'Item Category Database Builder',
    pagePath: '/World/Popmundo.aspx/Character/ShoppingAssistant',
    categorySelectSelector: 'select[id$="_ddlShopItemCategories"]',
    entrySelectSelector: 'select[id$="_ddlShopItemTypes"]',
    databaseName: 'ITEM_CATEGORY_SEARCHER_DB',
    getDatabase: () => (typeof ITEM_CATEGORY_SEARCHER_DB === 'undefined' ? undefined : ITEM_CATEGORY_SEARCHER_DB),
    downloadFileName: 'item-category-searcher-data.generated.js',
    dataFileHeader: [
        '/**',
        ' * Item Category Searcher - master data',
        ' *',
        ' * Item types grouped by shop category, used by features/item-category-searcher.js.',
        ' *',
        ' * Credits: data originally compiled by Appriapos for the "Popmundo Item Category',
        ' * Searcher" user script (v1.0.2, MIT, https://greasyfork.org/users/733822).',
        ' * Ported to Popmundo Utils with the author\'s work acknowledged here.',
        ' *',
        ' * Shape: { <game language id>: { categories: { <categoryId>: { n: <category name>, i: { <itemTypeId>: <item name> } } } } }',
        ' * Language ids are the values of the game\'s language combo (see Utils.getGameLanguage()).',
        ' * Names are game data and are intentionally kept in the game language they belong to.',
        ' * Languages without an entry fall back to a guess based on the live category names.',
        ' */',
        '',
        '// eslint-disable-next-line no-unused-vars',
    ],
    tickInactiveLanguages: false,
    messages: {
        title: 'itemCategoryDbBuilderTitle',
        info: 'itemCategoryDbBuilderInfo',
        done: 'itemCategoryDbBuilderDone',
    },
});
