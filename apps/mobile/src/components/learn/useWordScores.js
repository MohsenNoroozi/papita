import { useState } from 'react';
import { useProgress } from '@/context/ProgressContext';

export default function useWordScores(words, field) {
    const { getWordStat, saveWordScore } = useProgress();
    const readScores = () => Object.fromEntries(words.map(({ id }) => [id, getWordStat(id)?.[field]]));
    const [scores, setScores] = useState(readScores);

    const recordScore = async (word, score) => {
        const stored = await saveWordScore(word.sourceId, word.id, field, score);
        if (stored != null) setScores((prev) => ({ ...prev, [word.id]: stored }));
    };

    return { scores, recordScore };
}
