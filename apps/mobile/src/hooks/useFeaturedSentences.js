import {useCallback, useEffect, useMemo, useState} from 'react';
import {useCatalog} from '@/context/CatalogContext';
import {downloadMedia, loadLocal} from '@/lib/mediaStore';
import {splitWords} from '@/lib/sentenceQuiz';

// جمله‌های داخل phrase.content.sentences که دستور/توضیح نیستند.
// هر جمله بازه پخش عبارت خودش (mediaUrl, startMs, endMs) و جایگاهش در عبارت را دارد.
// if there is no featured sentence, all sentences will be returned
const toSentences = (record) => {
    if (!record) return [];
    const {media, url} = record;
    const out = [];
    const phrases = record.phrases.filter(p => !p.isInstruction);
    const hasFeatured = phrases.some((phrase) =>
        (phrase.sentences ?? []).some((sentence) => sentence.text && sentence.isFeatured === true)
    );

    for (const phrase of phrases) {
        const all = (phrase.sentences ?? []).filter(s => s.text);
        const durationMs = phrase.endMs - phrase.startMs;
        const length = all.length;
        const phraseWordCount = splitWords(all.map((s) => s.text).join(' ')).length;
        all.forEach((sentence, i) => {
            if (sentence.isFeatured !== true && hasFeatured) return;
            out.push({
                id: `${media.id}:${phrase.id}:${sentence.id ?? i}`,
                en: sentence.text,
                fa: sentence.translations?.fa ?? '',
                phraseId: phrase.id,
                phraseWordCount,
                sourceId: media.source_id,
                mediaUrl: url,
                startMs: phrase.startMs,
                endMs: phrase.endMs,
                durationMs,
                sentenceNumber: i + 1, // جایگاه جمله در عبارت (از ۱)
                sentenceCount: length, // تعداد جمله‌های عبارت
            });
        });
    }
    return out;
};

/**
 * جمله‌های ویژه مدیا (یا همه جمله‌هایش اگر جمله ویژه‌ای نداشته باشد)، از نسخه محلی.
 * status: loading | ok | error
 */
export default function useFeaturedSentences({mediaId, sourceId}) {
    const {getMediaOfSource} = useCatalog();
    const [state, setState] = useState({status: 'loading', sentences: []});

    // کلید پایدار (رشته) تا با تغییر هویت تابع catalog دوباره بارگذاری نشود
    const idsKey = useMemo(() => {
        if (mediaId != null) return String(mediaId);
        if (sourceId != null) return getMediaOfSource(Number(sourceId)).map((m) => m.id).join(',');
        return '';
    }, [mediaId, sourceId, getMediaOfSource]);

    const load = useCallback(
        async (isAlive = () => true) => {
            setState((s) => ({...s, status: 'loading'}));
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
                if (isAlive()) {
                    // در مجموعه چندمدیایی، fallback برای هر مدیا جداگانه اعمال می‌شود.
                    setState({status: 'ok', sentences: records.flatMap(r => toSentences(r))});
                }
            } catch (e) {
                console.warn('featured sentences load failed:', e);
                if (isAlive()) setState({status: 'error', sentences: []});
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
    return {...state, reload};
}