import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import RoundIconButton from '@/components/RoundIconButton';
import SwipeCards from '@/components/learn/SwipeCards';
import useSegmentPlayer from '@/hooks/useSegmentPlayer';
import { shuffle } from '@/leitner';
import useAttempts from '@/hooks/useAttempts';
import ScoreBadge from '@/components/ScoreBadge';
import { PHRASE_TEST, phraseListeningScore } from '@/lib/score';
import usePhraseScores from './usePhraseScores';
import {autoAdvanceDelay, normalizeWord, ordinalFa, splitWords} from '@/lib/sentenceQuiz';
import { colors } from '@/theme';
import LockableScrollView from './LockableScrollView';
import SegmentPlayButton from './SegmentPlayButton';
import WordSorter from './WordSorter';

const WRONG_FLASH_MS = 900; // مدت نمایش رنگ قرمز بعد از چیدمان غلط
const AUTO_PLAY_DELAY_MS = 40;
const SCRAMBLE_TRIES = 5;

// id هر کلمه = اندیس آن در جمله اصلی؛ بانک با ترتیبی متفاوت از جمله اصلی ساخته می‌شود
// همه فیلدهای جمله (mediaUrl, startMs, endMs, sentenceNumber, ...) در آیتم حفظ می‌شوند
function makeItem(sentence) {
    const words = splitWords(sentence.en);
    const tokens = words.map((text, i) => ({ id: String(i), text }));
    let scrambled = shuffle(tokens);
    for (let t = 0; t < SCRAMBLE_TRIES && words.length > 1 && scrambled.every((tok, i) => tok.id === String(i)); t++) {
        scrambled = shuffle(tokens);
    }
    return { ...sentence, words, tokens: scrambled };
}

/**
 * قدم «تمرین شنیداری»: بازه مدیای مربوط به جمله پخش می‌شود و کاربر کلمه‌های نامرتب را با کشیدن و رها کردن مرتب می‌کند
 *
 * sentences: [{ id, en, durationMs, mediaUrl, startMs, endMs, sentenceNumber, sentenceCount }]
 * - ترتیب جمله‌ها تصادفی است و به تعداد جمله‌ها کارت داریم (بدون صفحه پایانی)
 * - کشیدن به چپ = بعدی، کشیدن به راست = قبلی
 * - با رفتن به کارت دیگر وضعیت کارت پاک می‌شود (برگشتن به کارت حل‌شده، دوباره آماده پاسخ است)
 * - امتیاز (q1): خطا، راهنما و زمان تا حل‌شدن کارت جمع می‌شوند و با رفت‌وبرگشت صفر نمی‌شوند
 * - پخش خودکار با ورود به هر کارت، دکمه پخش/توقف (نگه‌داشتن = آهسته) و دکمه راهنما (نمایش جمله)
 */
export default function SentenceListeningModule({ sentences }) {
    const [items] = useState(() => shuffle(sentences).map(makeItem));
    const [index, setIndex] = useState(0);
    const [placed, setPlaced] = useState([]);
    const [status, setStatus] = useState('idle'); // idle | correct | wrong
    const [hintVisible, setHintVisible] = useState(false);

    const cards = useRef(null);
    const scrollRef = useRef(null);
    const timer = useRef(null);
    const solved = useRef(new Set()); // id جمله‌های حل‌شده
    const { scores, recordScore } = usePhraseScores(sentences, PHRASE_TEST.listening);

    const { playing, play, stop } = useSegmentPlayer();

    const total = items.length;
    const current = items[index];
    const attempts = useAttempts(current && status !== 'correct' ? current.id : null);

    // پخش خودکار بازه مدیا ۳۶۰ میلی‌ثانیه پس از ورود به هر کارت
    useEffect(() => {
        if (!current) return undefined;
        const autoPlayTimer = setTimeout(() => play(current), AUTO_PLAY_DELAY_MS);
        return () => clearTimeout(autoPlayTimer);
    }, [current, play]);

    useEffect(() => () => clearTimeout(timer.current), []);

    const go = useCallback((i) => {
        clearTimeout(timer.current);
        timer.current = null;
        setPlaced([]);
        setStatus('idle');
        setHintVisible(false);
        const { id } = items[i];
        if (solved.current.delete(id)) attempts.reset(id); // برگشت به کارت حل‌شده = تلاش تازه
        setIndex(i);
    }, [items, attempts]);

    const handlePlacedChange = useCallback(
        (next) => {
            if (status === 'correct') return;
            setPlaced(next);
            if (next.length !== current.words.length) return;

            const ok = next.every((id, i) => normalizeWord(current.words[Number(id)]) === normalizeWord(current.words[i]));
            const attempt = attempts.get(current.id);

            if (ok) {
                recordScore(current, phraseListeningScore({
                    errors: attempt.errors,
                    hints: attempt.hints,
                    ms: attempts.elapsed(current.id),
                    wordCount: current.words.length,
                    durationMs: current.durationMs,
                }));
                solved.current.add(current.id);
                setStatus('correct');
                setHintVisible(false);
                play(current);
                if (index < total - 1) {
                    timer.current = setTimeout(() => cards.current?.goTo(index + 1), autoAdvanceDelay(current.durationMs));
                }
            } else {
                attempt.errors += 1;
                setStatus('wrong');
                timer.current = setTimeout(() => {
                    timer.current = null;
                    setStatus('idle'); // چیدمان می‌ماند تا کاربر اصلاحش کند
                }, WRONG_FLASH_MS);
            }
        },
        [status, current, index, total, play, attempts, recordScore]
    );

    const handlePlay = useCallback((rate) => play(current, { rate }), [play, current]);

    // هنگام درگ، اسکرول عمودی صفحه قفل می‌شود
    const handleGrab = useCallback((grabbed) => scrollRef.current?.setLocked(grabbed), []);
    const toggleHint = useCallback(() => {
        if (!hintVisible) attempts.get(current.id).hints += 1; // فقط نمایش، نه مخفی‌کردن
        setHintVisible(!hintVisible);
    }, [current, hintVisible, attempts]);

    if (total === 0) return null;

    return (
        <View style={styles.flex}>
            <LockableScrollView
                ref={scrollRef}
                style={styles.flex}
                contentContainerStyle={styles.root}
                showsVerticalScrollIndicator={false}
            >
                <SwipeCards ref={cards} count={total} dotCount={total} index={index} onChange={go} nextDir={1}>
                    <ScoreBadge score={scores[current.phraseId]} />
                    <Text style={styles.question}>
                        {current.sentenceCount > 1 ? (
                            <>
                                <Text style={styles.questionBold}>جمله {ordinalFa(current.sentenceNumber)}ی</Text>
                                <> را که می‌شنوی، اینجا بساز</>
                            </>
                        ) : (<>جمله‌ای را که می‌شنوی، اینجا بساز</>)}
                    </Text>

                    <WordSorter
                        key={current.id}
                        tokens={current.tokens}
                        placed={placed}
                        onPlacedChange={handlePlacedChange}
                        onGrab={handleGrab}
                        disabled={status !== 'idle'}
                        status={status}
                    />

                    {hintVisible && (
                        <View style={styles.hintBox}>
                            <Text style={styles.hintText}>{current.en}</Text>
                        </View>
                    )}

                    <View style={styles.controls}>
                        <RoundIconButton
                            icon={hintVisible ? 'eye-off-outline' : 'bulb-outline'}
                            size={52}
                            filled={hintVisible}
                            disabled={status === 'correct'}
                            onPress={toggleHint}
                            accessibilityLabel="راهنما"
                        />
                        <SegmentPlayButton playing={playing} onPlay={handlePlay} onStop={stop} size={84} />
                        <View style={styles.controlSpacer} />
                    </View>

                    <View style={styles.feedback}>
                        {status === 'correct' && (
                            <Text style={styles.ok}>{index === total - 1 ? 'آفرین! آخرین جمله هم تمام شد 🎉' : 'آفرین! ✓'}</Text>
                        )}
                        {status === 'wrong' && <Text style={styles.bad}>ترتیب درست نیست، دوباره امتحان کن</Text>}
                    </View>
                </SwipeCards>
            </LockableScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    root: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24 },
    question: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 4 },
    questionBold: { fontWeight: 'bold', color: colors.text },
    audioCaption: { fontSize: 12, color: colors.sub, textAlign: 'center' },
    hintBox: { backgroundColor: colors.primarySoft, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 8 },
    hintText: { fontSize: 14, lineHeight: 28, fontWeight: '700', color: colors.primary, textAlign: 'center', writingDirection: 'ltr' },
    feedback: { minHeight: 22, alignItems: 'center', justifyContent: 'center' },
    ok: { fontSize: 15, fontWeight: '700', color: colors.success, textAlign: 'center' },
    bad: { fontSize: 14, color: colors.danger, textAlign: 'center' },

    controls: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 16 },
    controlSpacer: { width: 52 },
});
