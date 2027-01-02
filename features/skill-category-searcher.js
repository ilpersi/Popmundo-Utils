/**
 * Skill Category Searcher
 *
 * Adds a "Skill Category Searcher" box on the University Finder page
 * (https://<server>.popmundo.com/World/Popmundo.aspx/Help/UniversityFinder) to find a skill by name. Clicking a result
 * selects its category and then the skill in the game's own selects (two ASP.NET postbacks: a skill has no address of
 * its own), and scrolls to the universities that teach it.
 *
 * The search box is shared with the item category searcher: see common/category-searcher.js.
 *
 * The feature is disabled by default and enabled from Misc Options (`skill_category_searcher_enable` in
 * chrome.storage.sync). Data comes from features/skill-category-searcher-data.js (SKILL_CATEGORY_SEARCHER_DB).
 */
CategorySearcher.start({
    optionName: 'skill_category_searcher_enable',
    boxId: 'pm-skill-category-searcher',
    logLabel: 'Skill Category Searcher',
    categorySelectSelector: 'select[id$="_ddlSkillCategory"]',
    database: SKILL_CATEGORY_SEARCHER_DB,
    entrySelectSelector: 'select[id$="_ddlSkill"]',
    pendingKey: 'pu-scs-pending',
    // With Searchable Tables on, the table is wrapped together with its search field
    resultsSelector: '#tblresult_wrapper, #tblresult',
    messages: {
        title: 'skillCategorySearcherTitle',
        info: 'skillCategorySearcherInfo',
        languageFallback: 'skillCategorySearcherLanguageFallback',
        searchLabel: 'skillCategorySearcherSearchLabel',
        noMatches: 'skillCategorySearcherNoMatches',
        matches: 'skillCategorySearcherMatches',
        selectHint: 'skillCategorySearcherSelectHint',
        entryColumn: 'skillCategorySearcherColSkill',
    },
});
