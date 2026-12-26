import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { useCatalog } from '@/context/CatalogContext';
import { useProgress } from '@/context/ProgressContext';
import { useSettings } from '@/context/SettingsContext';
import { loadLocalPhrases } from '@/lib/mediaStore';
import { sourceScore } from '@/lib/score';

// امتیاز زنده یک منبع؛ null = هنوز آماده نیست
export default function useSourceScore(sourceId) {
    const { getWordsOfSource, getMediaOfSource } = useCatalog();
    const { ready, personalLevels, getWordStat, getPhraseStat, subscribeStats, getStatsVersion } = useProgress();
    const { level } = useSettings();
    // با هر تغییر word_stat / phrase_stat عوض می‌شود
    const statsVersion = useSyncExternalStore(subscribeStats, getStatsVersion);

    const words = getWordsOfSource(sourceId);
    const media = getMediaOfSource(sourceId);
    const [loaded, setLoaded] = useState(null); // { media, mediaPhrases }

    // عبارت‌ها با هر برگشت به صفحه و هر دریافت دوباره منبع از نو خوانده می‌شوند
    useFocusEffect(
        useCallback(() => {
            let alive = true;
            Promise.all(media.map((item) => loadLocalPhrases(item.id))).then((mediaPhrases) => {
                if (alive) setLoaded({ media, mediaPhrases });
            });
            return () => {
                alive = false;
            };
        }, [media])
    );

    return useMemo(() => {
        if (!ready || !loaded || loaded.media !== media) return null;

        console.log('--------------------sourceScore: ', words.length, '-------------------------')
        const s = sourceScore({
            words,
            mediaPhrases: loaded.mediaPhrases,
            userLevel: level,
            getWordStat,
            getPhraseStat,
        });
        console.log('s:', s)

        return s;
    }, [ready, loaded, media, words, level, personalLevels, getWordStat, getPhraseStat, statsVersion]);
}