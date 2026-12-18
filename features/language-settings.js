// On the language settings page we keep the cached game language (see Utils.getGameLanguage) and the cached date and
// time format (see GameTimeFormat) up to date.
(async () => {
    const language = Utils.parseGameLanguage(document);
    if (language) {
        await Utils.setGameLanguage(language);
    }

    // Learnt from the page fetched again: after a change of Formatting Country that is not saved yet, this document
    // shows the preview of the new country while the account still uses the saved one
    try {
        await GameTimeFormat.load({ refresh: true });
    } catch (error) {
        Logger.warn('Unable to learn the date and time format', error);
    }
})();
