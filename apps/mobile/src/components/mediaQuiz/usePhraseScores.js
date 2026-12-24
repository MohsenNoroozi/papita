import { useCallback, useState } from 'react';
import { useProgress } from '@/context/ProgressContext';

/**
 * امتیاز عبارت‌ها برای یک آزمون (field = 'q1' | 'q2')
 * ذخیره از صف debounce‌دار ProgressProvider انجام می‌شود؛ فقط خود ماژول دوباره رندر می‌شود.
 * scores: { [phraseId]: بهترین امتیاز }
 */
export default function usePhraseScores(sentences, field) {
    const { getPhraseScore, saveScore } = useProgress();
    const [scores, setScores] = useState(() =>
        Object.fromEntries(sentences.map(({ phraseId }) => [phraseId, getPhraseScore(phraseId, field)]))
    );

    const recordScore = useCallback(
        ({ phraseId, sourceId }, score) => {
            saveScore('phrase_stat', sourceId, phraseId, field, score);
            // هم‌خوان با قانون ذخیره: فقط امتیاز بالاتر جایگزین می‌شود
            setScores((prev) => (score > (prev[phraseId] ?? -1) ? { ...prev, [phraseId]: score } : prev));
        },
        [field, saveScore]
    );

    return { scores, recordScore };
}