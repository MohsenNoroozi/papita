import { useState } from 'react';

// Count each opened word once, including cards skipped without an answer.
export default function useQuestionedWords(items, index, saved) {
    const [questioned, setQuestioned] = useState(() => {
        const ids = new Set(saved?.questioned ?? [...(saved?.solved ?? []), ...(saved?.missed ?? [])]);
        if (items[index]) ids.add(items[index].word.id);
        return ids;
    });

    const visit = (i) => {
        const id = items[i]?.word.id;
        if (id == null) return;
        setQuestioned((prev) => prev.has(id) ? prev : new Set(prev).add(id));
    };

    return { questioned, visit };
}
