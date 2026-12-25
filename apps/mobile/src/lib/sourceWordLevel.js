export function sourceWordLevel(word, personalLevels) {
    return personalLevels[word.id] ?? word.level;
}

export function matchesSelectedLevel(level, selectedLevels) {
    return selectedLevels.size === 0 || level == null || selectedLevels.has(level);
}
