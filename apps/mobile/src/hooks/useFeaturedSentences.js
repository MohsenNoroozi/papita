import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCatalog } from '@/context/CatalogContext';
import { downloadMedia, loadLocal } from '@/lib/mediaStore';

// فقط جمله‌های ویژه داخل phrase.content.sentences که دستور/توضیح نیستند.
// هر جمله بازه پخش عبارت خودش (mediaUrl, startMs, endMs) و جایگاهش در عبارت را دارد.
const toSentences = (record) => {
    if (!record) return [];
    const { media, url } = record;
    const out = [];
    for (const phrase of record.phrases) {
        if (phrase.isInstruction) continue;
        const all = (phrase.sentences ?? []).filter((sentence) => sentence.text);
        const durationMs = phrase.endMs - phrase.startMs;
        all.forEach((sentence, i) => {
            if (sentence.isFeatured !== true) return;
            out.push({
                id: `${media.id}:${phrase.id}:${sentence.id ?? i}`,
                en: sentence.text,
                fa: sentence.translations?.fa ?? '',
                mediaUrl: url,
                startMs: phrase.startMs,
                endMs: phrase.endMs,
                durationMs,
                sentenceNumber: i + 1, // جایگاه جمله در عبارت (از ۱)
                sentenceCount: all.length, // تعداد جمله‌های عبارت
            });
        });
    }
    return out;
};

/**
 * جمله‌های ویژه یک مدیا (mediaId) یا همه مدیاهای یک منبع (sourceId) از نسخه محلی (آفلاین).
 * status: loading | ok | error
 */
export default function useFeaturedSentences({ mediaId, sourceId }) {
    const { getMediaOfSource } = useCatalog();
    const [state, setState] = useState({ status: 'loading', sentences: [] });

    // کلید پایدار (رشته) تا با تغییر هویت تابع catalog دوباره بارگذاری نشود
    const idsKey = useMemo(() => {
        if (mediaId != null) return String(mediaId);
        if (sourceId != null) return getMediaOfSource(Number(sourceId)).map((m) => m.id).join(',');
        return '';
    }, [mediaId, sourceId, getMediaOfSource]);

    const load = useCallback(
        async (isAlive = () => true) => {
            setState((s) => ({ ...s, status: 'loading' }));
            try {
                const ids = idsKey ? idsKey.split(',').map(Number) : [];
                const records = await Promise.all(ids.map(async (id) => {
                    let record = await loadLocal(id);
                    // Older cache records flattened phrase text and discarded sentence flags.
                    // Refresh those records once so isFeatured sentence metadata is available.
                    if (record && record.phrases.some((phrase) => !Array.isArray(phrase.sentences))) {
                        await downloadMedia(id);
                        record = await loadLocal(id);
                    }
                    return record;
                }));
                if (isAlive()) setState({ status: 'ok', sentences: records.flatMap(toSentences) });
            } catch (e) {
                console.warn('featured sentences load failed:', e);
                if (isAlive()) setState({ status: 'error', sentences: [] });
            }
        },
        [idsKey]
    );

    useEffect(() => {
        let alive = true;
        load(() => alive);
        return () => {
            alive = false;
        };
    }, [load]);

    const reload = useCallback(() => load(), [load]);
    return { ...state, reload };
}