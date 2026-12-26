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
    const { ready, getWordStat, getPhraseStat, subscribeStats, getStatsVersion } = useProgress();
    const { level } = useSettings();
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

    // آمار در یک store قابل‌تغییر است، پس امتیاز باید snapshot خود useSyncExternalStore باشد؛
    // useMemo با وابستگی «فقط نسخه» را React Compiler حذف می‌کند و امتیاز کهنه می‌ماند.
    const getScore = useMemo(() => {
        let version;
        let score = null;
        return () => {
            if (!ready || !loaded || loaded.media !== media) return null;
            // فقط وقتی آمار تغییر کرده باشد دوباره حساب می‌شود
            if (version !== getStatsVersion()) {
                version = getStatsVersion();
                score = sourceScore({
                    words,
                    mediaPhrases: loaded.mediaPhrases,
                    userLevel: level,
                    getWordStat,
                    getPhraseStat,
                });
            }
            return score;
        };
    }, [ready, loaded, media, words, level, getWordStat, getPhraseStat, getStatsVersion]);

    return useSyncExternalStore(subscribeStats, getScore);
}