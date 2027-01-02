const optionDetails = [
    // enhanced links options
    { 'name': 'enhanced_links_font_size', 'default': 16, 'save_cb': saveInteger, 'load_cb': loadInteger },
    // band
    { 'name': 'band_popularity_shortcut', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'band_popularity_shortcut_icon', 'default': '⭐', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'band_upcoming_shows', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'band_upcoming_shows_icon', 'default': '📅', 'save_cb': saveSelect, 'load_cb': loadSelect },
    // character
    { 'name': 'character_send_message', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'character_send_message_icon', 'default': '✉️', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'character_offer_an_item', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'character_offer_an_item_icon', 'default': '📦', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'character_call', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'character_call_icon', 'default': '📱', 'save_cb': saveSelect, 'load_cb': loadSelect },
    // city
    { 'name': 'city_book_regular_flight', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'city_book_regular_flight_icon', 'default': '✈️', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'city_charter_vip_jet', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'city_charter_vip_jet_icon', 'default': '🛩️', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'city_other_vehicles', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'city_other_vehicles_icon', 'default': '🚗', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'city_find_locales', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'city_find_locales_icon', 'default': '🔍', 'save_cb': saveSelect, 'load_cb': loadSelect },
    // locale
    { 'name': 'locale_characters_present', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'locale_characters_present_icon', 'default': '🧑‍🤝‍🧑', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'move_to_shortcut', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'move_to_shortcut_icon', 'default': '🚶', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'locale_show_reconnaissance', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'locale_show_reconnaissance_icon', 'default': '👀', 'save_cb': saveSelect, 'load_cb': loadSelect },
    // crew
    { 'name': 'crew_top_heist_shortcut', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'crew_top_heist_shortcut_icon', 'default': '⭐', 'save_cb': saveSelect, 'load_cb': loadSelect },

    // misc options
    { 'name': 'searchable_selects', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'searchable_tables', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'progress_bar_percent', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'score_highlight', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'redirect_to_login', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'fast_character_switch', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'show_msg_helper', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'strip_percent_txt', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'score_scale', 'default': '0_26', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'collect_autograph', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'collect_autograph_scroll', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'autograph_log_max_rows', 'default': 0, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'autograph_keep_alive', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'autograph_keep_alive_interval', 'default': 5, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'mass_item_sender', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'skill_export_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'attribute_export_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'achievement_tracker_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'item_category_searcher_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'skill_category_searcher_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },

    // pop up options
    { 'name': 'character_popup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'song_popup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'recent_progress_popup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'show_club_popup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'show_details_popup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    
    // tour bus helper options
    { 'name': 'tb_enable', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_book_after', 'default': 'previous_event', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'tb_hour_range', 'default': 2, 'save_cb': saveInteger, 'load_cb': loadInteger },

    // tour bus batch scheduler options (the content script keeps the numbers in their ranges)
    { 'name': 'tb_batch_enable', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_mode', 'default': 'preview', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'tb_batch_days', 'default': 14, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tb_batch_strategy', 'default': 'earliest', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'tb_batch_min_after', 'default': 2, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tb_batch_min_before', 'default': 1, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tb_batch_avoid_enable', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_avoid_from', 'default': 0, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tb_batch_avoid_to', 'default': 6, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tb_batch_commit_tv', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_jam', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_recording', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_video', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_release_party', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_flight', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_commit_manual', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_view_route', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_view_itinerary', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_view_table', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },

    // TV appearance checker options (the content script keeps tv_tight_hours in its range)
    { 'name': 'tv_enable', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_layout', 'default': 'timeline', 'save_cb': saveSelect, 'load_cb': loadSelect },
    { 'name': 'tv_tight_hours', 'default': 1, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'tv_clash_show', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_tv', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_jam', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_recording', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_video', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_release_party', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_flight', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_clash_manual', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_annotate_scheduled', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_select_clashes', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tv_summary', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_hide_notifications', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tb_batch_auto_reload', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },

    // call all options
    { 'name': 'call_all_friends_enable', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_hide_notifications', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_wazzup', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_prank', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_sms_pic', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_sms_txt', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_all_gossip', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'call_exclude_id', 'default': {}, 'save_cb': saveExcludeList, 'load_cb': loadExcludeList },

    // mass interact options
    { 'name': 'mass_interact_enable', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_hide_notifications', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_greet', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_smile', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_wink', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_insult', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_share_opinions', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_gossip', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_have_profound_discussion', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_comfort', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_talk_to', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_tease', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_fraternize', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_offer_advice', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_compliment', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_hey_sexy_how_you_doin', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_praise', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_tell_naughty_joke', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_share_secrets', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_hang_out', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_play_with', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_pat_on_back', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_braid_hair', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_shake_hands', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_rub_elbows', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_hug', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_tickle', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_buy_a_drink', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_stroll_hand_in_hand', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_flex_biceps', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_caress', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_ask_for_a_dance', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_high_five', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_arm_wrestle', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_kiss_cheeks', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_embrace', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_kiss', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_kiss_passionately', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_make_love', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_5_minute_quickie', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_tantric_sex', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_enjoy_kobe_sutra', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_give_massage', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_bless', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_do_funny_magic', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_tell_joke', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_seek_apprenticeship', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_sing_to', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_serenade', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_exclude_id', 'default': {}, 'save_cb': saveExcludeList, 'load_cb': loadExcludeList },
    { 'name': 'mass_interact_max_chars', 'default': 99, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'mass_interact_ignore_acquaintance', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_guide', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_google', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_change_diapers', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_pick_up', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'mass_interact_kiss_on_forehead', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },

    // reminders options
    { 'name': 'reminders_show_timers', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'user_reminders', 'default': [], 'save_cb': saveReminders, 'load_cb': loadReminders },
    { 'name': 'dismissed_reminders', 'default': [], 'save_cb': saveReminderPassthrough, 'load_cb': loadReminderPassthrough },

    // community translations: sends the game's names of the interactions (see background.js), on by default
    { 'name': 'contribute_translations', 'default': true, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },

    // developer options (only shown in development builds)
    { 'name': 'log_level', 'default': 3, 'save_cb': saveInteger, 'load_cb': loadInteger },
    { 'name': 'item_category_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'skill_category_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'achievement_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'tour_bus_routes_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'date_formats_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
    { 'name': 'autograph_book_db_builder', 'default': false, 'save_cb': saveCheckBox, 'load_cb': loadCheckBox },
]

// The exclusion lists as last read from storage: { optionName: { charKey: [{id, name}, ...] } }. The hidden inputs hold
// the lists as shown, so what is here but not there is what the player removed on this page and has not saved yet.
const storedExcludeLists = {};

// Loads and refreshes of the exclusion lists run one after the other: each one reads storage, then redraws the page
let excludeListQueue = Promise.resolve();

/**
 * @param {function(): Promise<void>} task A load or a refresh of an exclusion list
 * @return {Promise<void>}
 */
function queueExcludeListTask(task) {
    excludeListQueue = excludeListQueue.then(task).catch(error => Logger.error('Failed to read the exclusion lists:', error));
    return excludeListQueue;
}

/**
 * Gets the characters that the player removed on this page and has not saved yet. This page can only remove: characters
 * are added from the game pages.
 *
 * @param {string} optionName
 * @return {Object<string, Set<number>>} The removed ids, by player character
 */
function getUnsavedExcludeRemovals(optionName) {
    const hidden = new CssSelectorHelper(`#${optionName}`).getSingle();
    const shown = Utils.normalizeExcludeMap(JSON.parse(hidden?.value || '{}'));
    const removals = {};
    for (const [charKey, list] of Object.entries(storedExcludeLists[optionName] || {})) {
        const shownIds = new Set((shown[charKey] || []).map(entry => entry.id));
        const removedIds = list.map(entry => entry.id).filter(id => !shownIds.has(id));
        if (removedIds.length > 0) removals[charKey] = new Set(removedIds);
    }
    return removals;
}

/**
 * Takes the characters removed on this page out of the per-character exclusion shards of the named feature. The shards
 * are read again first, because the game pages can have changed them since this page was opened. Returns undefined so
 * save_options skips writing optionName as a single key (the legacy shape) — storage is sharded per-char now.
 */
async function saveExcludeList(optionName) {
    const removals = Object.entries(getUnsavedExcludeRemovals(optionName));
    if (removals.length === 0) return undefined;

    const stored = await chrome.storage.sync.get(removals.map(([charKey]) => `${optionName}_${charKey}`));
    const writeBack = {};
    const removeKeys = [];
    for (const [charKey, removedIds] of removals) {
        const shardKey = `${optionName}_${charKey}`;
        if (!Array.isArray(stored[shardKey])) continue;

        const ids = stored[shardKey]
            .map(entry => Utils.excludeEntryId(entry))
            .filter(id => id !== null && !removedIds.has(id));
        if (ids.length === 0) removeKeys.push(shardKey);
        else if (ids.length < stored[shardKey].length) writeBack[shardKey] = ids;
    }

    if (Object.keys(writeBack).length > 0) await chrome.storage.sync.set(writeBack);
    if (removeKeys.length > 0) await chrome.storage.sync.remove(removeKeys);

    return undefined; // tells save_options to skip writing optionName itself
}

/**
 * Reads the per-character exclusion shards for the named feature and resolves the names via the bucketed sync cache +
 * local DB.
 *
 * @param {string} optionName
 * @return {Promise<{lists: Object<string, Array<{id: number, name: string}>>, idNameMap: Object<string, string>}>}
 *   The lists by player character, and the names of the player characters
 */
async function readExcludeLists(optionName) {
    // Find every per-char shard for this feature in a single sync.get(null).
    // The options page is not a hot path, so the full read is acceptable.
    const all = await chrome.storage.sync.get(null);
    const prefix = `${optionName}_`;

    // Resolve names once for all entries.
    const syncedNames = await Utils.loadSyncedCharNames();
    const local = await chrome.storage.local.get({ all_characters_details: { 'id-name': {} } });
    const idNameMap = (local.all_characters_details && local.all_characters_details['id-name']) || {};

    const lists = {};
    for (const [key, value] of Object.entries(all)) {
        if (!key.startsWith(prefix) || !Array.isArray(value)) continue;
        lists[key.slice(prefix.length)] = value
            .map(entry => Utils.excludeEntryId(entry))
            .filter(id => id !== null)
            .map(id => ({ id, name: Utils.resolveCharName(id, syncedNames, idNameMap, null) }));
    }
    return { lists, idNameMap };
}

/**
 * Populates the renderer's expected `{charKey: [{id, name}, ...]}` shape into the hidden input when the page opens.
 */
function loadExcludeList(optionName) {
    return queueExcludeListTask(async () => {
        await Utils.ensureExcludeListsMigrated();

        const { lists } = await readExcludeLists(optionName);
        storedExcludeLists[optionName] = lists;
        const hidden = new CssSelectorHelper(`#${optionName}`).getSingle();
        if (hidden) hidden.value = JSON.stringify(lists);
        await initCharSelect(optionName + '_char_select', optionName, lists);
    });
}

/**
 * Shows the exclusion list as it is stored now, still without the characters removed on this page and not saved yet.
 */
function refreshExcludeList(optionName) {
    return queueExcludeListTask(async () => {
        if (!storedExcludeLists[optionName]) return; // not loaded yet: the load reads the same lists

        const { lists, idNameMap } = await readExcludeLists(optionName);

        // No await from here on: a click on Remove in between would be lost
        const removals = getUnsavedExcludeRemovals(optionName);
        const shown = {};
        for (const [charKey, list] of Object.entries(lists)) {
            shown[charKey] = list.filter(entry => !removals[charKey]?.has(entry.id));
        }
        storedExcludeLists[optionName] = lists;
        const hidden = new CssSelectorHelper(`#${optionName}`).getSingle();
        if (hidden) hidden.value = JSON.stringify(shown);
        updateExcludeList(optionName, shown, idNameMap);
    });
}

// The game pages change the exclusion lists while this page is open. They store the name of a character after its id,
// so a change of the names counts too.
chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const keys = Object.keys(changes);
    const namesChanged = keys.some(key => key.startsWith('synced_char_names_'));
    optionDetails.filter(option => option.save_cb === saveExcludeList).forEach(({ name }) => {
        if (namesChanged || keys.some(key => key.startsWith(`${name}_`))) refreshExcludeList(name);
    });
});

function saveCSVString(optionName, defaultVaule) {
    let result = defaultVaule;

    let txtElem = document.getElementById(optionName);
    if (txtElem != null) {
        let value = txtElem.value;

        // Characters sanitization. We only accept numbers and commas
        value = value.replace(/[^0-9,]/g, '');

        // Initial split
        let splitStr = value.split(',');
        if (splitStr.length > 0) {
            result = [];

            splitStr.forEach(element => {
                // We make sure to save integers in preferences
                if (element.length > 0)
                    result.push(parseInt(element));
            });
        }

        if (Array.isArray(result))
            txtElem.value = result.join(',');
    }

    return result;
}

function loadCSVstring(optionName, optionValue) {
    let txtElem = document.getElementById(optionName);

    if (txtElem != null) {
        txtElem.value = optionValue.join(',');
    }
}

// Polymorphic across two element shapes:
//   - <input type="checkbox">  → reads/writes .checked
//   - <button class="pm-chip">  → reads/writes the .is-on CSS class
// This lets the chip-style toggles introduced in Phase 2 use the same
// optionDetails entries the legacy checkbox toggles always used.
function saveCheckBox(optionName, defaultVaule) {
    let result = defaultVaule;

    let elem = document.getElementById(optionName);
    if (elem != null) {
        if (elem instanceof HTMLInputElement && elem.type === 'checkbox') {
            result = elem.checked;
        } else if (elem.classList.contains('pm-chip')) {
            result = elem.classList.contains('is-on');
        }
    }

    return result;
}

function loadCheckBox(optionName, optionValue) {
    let elem = document.getElementById(optionName);

    if (elem != null) {
        if (elem instanceof HTMLInputElement && elem.type === 'checkbox') {
            elem.checked = optionValue;
        } else if (elem.classList.contains('pm-chip')) {
            elem.classList.toggle('is-on', !!optionValue);
        }
    }
}

/**
 * Turns a value into a valid number for an option: an integer inside the min/max attributes of its form element,
 * or the default when the value is not a number (an empty field, for example). The attributes are the only place
 * where the ranges are written: browsers enforce them only when a <form> is submitted, and this page has none.
 *
 * @param {string} optionName
 * @param {*} value
 * @param {number} defaultValue
 * @return {number}
 */
function normalizeInteger(optionName, value, defaultValue) {
    // Not parseInt(): it reads "1e2", which a number field accepts, as 1
    let result = Math.trunc(parseFloat(value));
    if (!Number.isFinite(result)) return defaultValue;

    // parseFloat() gives NaN for a missing attribute: no limit on that side
    const formElem = new CssSelectorHelper(`#${optionName}`).getSingle();
    const min = parseFloat(formElem?.getAttribute('min'));
    const max = parseFloat(formElem?.getAttribute('max'));
    if (result < min) result = min;
    if (result > max) result = max;

    return result;
}

function loadInteger(optionName, optionValue) {
    const formElem = new CssSelectorHelper(`#${optionName}`).getSingle();
    const { default: defaultValue } = optionDetails.find(option => option.name === optionName);

    if (formElem) formElem.value = normalizeInteger(optionName, optionValue, defaultValue);
}

function saveInteger(optionName, defaultValue) {
    const formElem = new CssSelectorHelper(`#${optionName}`).getSingle();
    if (!formElem) return defaultValue;

    const result = normalizeInteger(optionName, formElem.value, defaultValue);
    formElem.value = result;

    return result;
}

/**
 * Corrects the number fields as soon as the player leaves them, so that the number that will be saved is visible.
 */
function correctNumberFields() {
    optionDetails.filter(option => option.save_cb === saveInteger).forEach(option => {
        const numberElem = new CssSelectorHelper(`input[type="number"]#${option.name}`).getSingle();
        numberElem?.addEventListener('change', () => saveInteger(option.name, option.default));
    });
}

/**
 * Stores the right number for the options saved with a wrong one by older versions, which did not check them.
 *
 * @param {Object} items The stored options
 */
function repairStoredIntegers(items) {
    const repaired = {};
    optionDetails.filter(option => option.save_cb === saveInteger).forEach(option => {
        const value = normalizeInteger(option.name, items[option.name], option.default);
        if (value !== items[option.name]) repaired[option.name] = value;
    });

    if (Object.keys(repaired).length > 0) chrome.storage.sync.set(repaired);
}

function saveSelect(optionName, optionValue) {
    let result = String(optionValue);

    let formElem = document.getElementById(optionName);
    if (formElem != null) {
        result = String(formElem.value)
    }

    return result;

}

function loadSelect(optionName, optionValue) {
    let formElem = document.getElementById(optionName);

    if (formElem != null) {
        formElem.value = String(optionValue);
    }

}

function saveReminders(optionName, defaultValue) {
    const hidden = document.getElementById(optionName);
    if (!hidden) return defaultValue;
    try {
        const parsed = JSON.parse(hidden.value || '[]');
        return Array.isArray(parsed) ? parsed : defaultValue;
    } catch (_) {
        return defaultValue;
    }
}

function loadReminders(optionName, optionValue) {
    const reminders = Array.isArray(optionValue) ? optionValue : [];
    const hidden = document.getElementById(optionName);
    if (hidden) hidden.value = JSON.stringify(reminders);
    renderRemindersList(optionName, reminders);
}

// dismissed_reminders is managed by the content script; the options page just
// round-trips the stored value so Save does not wipe it.
function saveReminderPassthrough(optionName, defaultValue) {
    const hidden = document.getElementById(optionName);
    if (!hidden) return defaultValue;
    try {
        const parsed = JSON.parse(hidden.value || '[]');
        return Array.isArray(parsed) ? parsed : defaultValue;
    } catch (_) {
        return defaultValue;
    }
}

function loadReminderPassthrough(optionName, optionValue) {
    const hidden = document.getElementById(optionName);
    if (hidden) hidden.value = JSON.stringify(Array.isArray(optionValue) ? optionValue : []);
}

// Saves options to chrome.storage
async function save_options() {
    let optionsToSave = {};

    for (const option of optionDetails) {
        if (option.hasOwnProperty('save_cb')) {
            // save_cb may be async (e.g. saveExcludeList writes its own sharded keys
            // and returns undefined to opt out of the orchestrator's set call).
            const optionValue = await option.save_cb(option.name, option.default);
            if (optionValue !== undefined) {
                optionsToSave[option.name] = optionValue;
            }
        }
    }

    chrome.storage.sync.set(optionsToSave, function () {
        // Legacy #status span (still required so feature scripts that look it
        // up don't break) — invisible in the new save bar; the toast handles
        // the visible confirmation.
        var status = document.getElementById('status');
        if (status) {
            status.textContent = chrome.i18n.getMessage('optSaved') || 'Options saved.';
            setTimeout(function () { status.textContent = ''; }, 1000);
        }
        document.dispatchEvent(new CustomEvent('pm:options-saved'));
    });
}

// Restores select box and checkbox state using the preferences
// stored in chrome.storage.
function restore_options() {
    let defaultOptions = {};
    let optionsLoadCB = {};
    optionDetails.forEach(option => {
        defaultOptions[option.name] = option.default;

        if (option.load_cb != null)
            optionsLoadCB[option.name] = option.load_cb;
    });

    chrome.storage.sync.get(defaultOptions, items => {
        for (let option in items) {
            // by default options match the ids of form elements
            if (optionsLoadCB.hasOwnProperty(option))
                optionsLoadCB[option](option, items[option]);
        }
        repairStoredIntegers(items);
        document.dispatchEvent(new CustomEvent('pm:options-restored'));
    });
}
document.addEventListener('DOMContentLoaded', restore_options);
document.addEventListener('DOMContentLoaded', correctNumberFields);
document.getElementById('save').addEventListener('click', save_options);
