import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
// import Button from '@/components/Button';
import RoundIconButton from '@/components/RoundIconButton';
import SwipeCards from '@/components/learn/SwipeCards';
import useSegmentPlayer from '@/hooks/useSegmentPlayer';
import useSpeechCheck from '@/hooks/useSpeechCheck';
import { shuffle } from '@/leitner';
import useAttempts from '@/hooks/useAttempts';
import ScoreBadge from '@/components/ScoreBadge';
import { PHRASE_TEST, phraseSpeakingScore } from '@/lib/score';
import usePhraseScores from './usePhraseScores';
import {
    SPEECH_PASS_SCORE,
    autoAdvanceDelay,
    evaluateSpeech,
    listenTimeoutFor,
    splitWords,
} from '@/lib/sentenceQuiz';
import { colors } from '@/theme';
import MicButton from './MicButton';

const HINT_HIDE_DELAY_MS = 300; // مکث بعد از پایان پخش راهنما، قبل از مخفی‌شدن دوباره جمله

// کادر پاسخ: وضعیت‌های «راهنما»، «در حال شنیدن»، «درست» و «غلط (با نمایش کلمه‌های جاافتاده)»
const AnswerBox = memo(function AnswerBox({ status, sentence, hintVisible, heard, listening, ready, supported }) {
    let body;
    if (status === 'correct') {
        body = <Text style={[styles.sentence, styles.sentenceOk]}>{sentence}</Text>;
    } else if (status === 'wrong' && heard) {
        body = (
            <>
                <Text style={styles.heardWrong}>{heard}</Text>
                <Text style={styles.retryText}>دوباره امتحان کن</Text>
            </>
        );
    } else if (hintVisible) {
        body = <Text style={[styles.sentence, styles.sentenceHint]}>{sentence}</Text>;
    } else if (heard) {
        body = <Text style={styles.heard}>{heard}</Text>;
    } else {
        body = (
            <Text style={styles.placeholder}>
                {!supported
                    ? 'تلفظ در Expo Go کار نمی‌کند (فقط در نسخه build)'
                    : listening
                        ? ready
                            ? 'بگو...'
                            : 'کمی صبر کن...'
                        : 'روی میکروفون بزن و جمله را بگو'}
            </Text>
        );
    }

    return (
        <View
            style={[
                styles.answerBox,
                ready && styles.answerListening,
                status === 'correct' && styles.answerCorrect,
                status === 'wrong' && styles.answerWrong,
            ]}
        >
            {body}
        </View>
    );
});

/**
 * قدم «تلفظ جمله»: جمله فارسی را می‌بیند و جمله انگلیسی را با صدا می‌گوید
 *
 * sentences: [{ id, en, fa, durationMs, mediaUrl, startMs, endMs, sentenceNumber, sentenceCount }]
 * - ترتیب جمله‌ها تصادفی است و به تعداد جمله‌ها کارت داریم (بدون صفحه پایانی)
 * - کشیدن به چپ = بعدی، کشیدن به راست = قبلی
 * - راهنما و پخش بعد از جواب درست، بازه مدیای عبارت جمله را پخش می‌کنند
 * - وضعیت هر کارت با رفتن به کارت دیگر پاک می‌شود؛ برگشتن به کارتی که قبلاً درست گفته‌ای، دوباره آماده پاسخ است
 * - امتیاز (q2): تلاش ناموفق، راهنما و تأخیر تا حل‌شدن کارت می‌مانند و با رفت‌وبرگشت صفر نمی‌شوند
 */
export default function SentenceSpeakingModule({ sentences }) {
    const [items] = useState(() => shuffle(sentences));
    const [index, setIndex] = useState(0);
    const [status, setStatus] = useState('idle'); // idle | correct | wrong
    const [hintVisible, setHintVisible] = useState(false);
    // const [hits, setHits] = useState(null); // کلمه‌های درست‌گفته‌شده (بعد از جواب غلط)

    const cards = useRef(null);
    const advanceTimer = useRef(null);
    const hintTimer = useRef(null);
    const alive = useRef(true);
    const solved = useRef(new Set()); // id جمله‌های حل‌شده
    const { scores, recordScore } = usePhraseScores(sentences, PHRASE_TEST.speaking);

    const { play, stop } = useSegmentPlayer();

    const total = items.length;
    const current = items[index];
    const words = useMemo(() => splitWords(current?.en), [current]);
    const answered = status === 'correct';
    const attempts = useAttempts(current && !answered ? current.id : null);

    const match = useCallback((alts) => evaluateSpeech(words, alts).score >= SPEECH_PASS_SCORE, [words]);

    const handleCorrect = () => {
        recordScore(current, phraseSpeakingScore(attempts.get(current.id)));
        solved.current.add(current.id);
        setStatus('correct');
        play(current);
        if (index < total - 1) {
            advanceTimer.current = setTimeout(() => cards.current?.goTo(index + 1), autoAdvanceDelay(current.durationMs));
        }
    };

    const handleWrong = () => {
        attempts.get(current.id).errors += 1;
        setStatus('wrong');
    };

    // تأخیر شروع صحبت: فقط اولین بارِ هر کارت
    const handleSpeechStart = () => {
        attempts.get(current.id).delayMs ??= attempts.elapsed(current.id);
    };

    const speech = useSpeechCheck({
        target: current?.en ?? '',
        enabled: !answered && !hintVisible, // بعد از اشتباه هم می‌شود دوباره گفت
        timeoutMs: listenTimeoutFor(current?.durationMs),
        match,
        onCorrect: handleCorrect,
        onWrong: handleWrong,
        onSpeechStart: handleSpeechStart,
    });

    useEffect(
        () => () => {
            alive.current = false;
            clearTimeout(advanceTimer.current);
            clearTimeout(hintTimer.current);
        },
        []
    );

    // رفتن به کارت دیگر: وضعیت کارت قبلی کاملاً پاک می‌شود
    const go = (i) => {
        clearTimeout(advanceTimer.current);
        clearTimeout(hintTimer.current);
        speech.reset();
        stop();
        setStatus('idle');
        setHintVisible(false);
        const { id } = items[i];
        if (solved.current.delete(id)) attempts.reset(id); // برگشت به کارت حل‌شده = تلاش تازه
        setIndex(i);
    };

    // راهنما: جمله نمایش داده و بازه مدیا پخش می‌شود، ۳۰۰ms بعد از پایان صدا دوباره مخفی می‌شود
    const showHint = () => {
        if (answered || speech.listening || hintVisible) return;
        clearTimeout(hintTimer.current);
        speech.reset();      // متن شنیده‌شده قبلی پاک شود تا راهنما دیده شود
        setStatus('idle');
        setHintVisible(true);
        attempts.get(current.id).hints += 1;
        play(current, {
            onEnd: () => {
                if (!alive.current) return;
                hintTimer.current = setTimeout(() => setHintVisible(false), HINT_HIDE_DELAY_MS);
            },
        });
    };

// با زدن میکروفون بعد از اشتباه، کادر به حالت آماده برمی‌گردد
    const onMic = () => {
        if (status === 'wrong') setStatus('idle');
        speech.toggle();
    };

    if (total === 0) return null;

    const micDisabled = answered || hintVisible || !speech.supported;

    return (
        <View style={styles.flex}>
            <ScrollView style={styles.flex} contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
                <SwipeCards ref={cards} count={total} dotCount={total} index={index} onChange={go} nextDir={1}>
                    <ScoreBadge score={scores[current.phraseId]} />
                    <Text style={styles.question}>به انگلیسی بگو (مطابق متن)</Text>

                    <View style={styles.faBox}>
                        <Text style={styles.fa}>{current.fa}</Text>
                    </View>

                    <AnswerBox
                        status={status}
                        sentence={current.en}
                        hintVisible={hintVisible}
                        heard={speech.heard}
                        listening={speech.listening}
                        ready={speech.ready}
                        supported={speech.supported}
                    />

                    {!!speech.note && !answered ? <Text style={styles.note}>{speech.note}</Text> : null}

                    <View style={styles.controls}>
                        <RoundIconButton
                            icon="bulb-outline"
                            size={52}
                            filled={hintVisible}
                            disabled={answered || speech.listening || hintVisible}
                            onPress={showHint}
                            accessibilityLabel="راهنما"
                        />
                        <MicButton
                            listening={speech.listening}
                            ready={speech.ready}
                            disabled={micDisabled}
                            onPress={onMic}
                        />
                        <View style={styles.controlSpacer} />
                    </View>

                    {status === 'correct' && (
                        <Text style={styles.success}>
                            {index === total - 1 ? 'آفرین! آخرین جمله هم تمام شد 🎉' : 'آفرین! ✓'}
                        </Text>
                    )}
                </SwipeCards>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    root: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24 },
    question: { fontSize: 14, color: colors.sub, textAlign: 'center', marginVertical: 4 },
    questionBold: { fontWeight: 'bold', color: colors.text },
    faBox: { backgroundColor: colors.bg, borderRadius: 18, paddingVertical: 24, paddingHorizontal: 16 },
    fa: { fontSize: 24, lineHeight: 38, fontWeight: '700', color: colors.text, textAlign: 'center', writingDirection: 'rtl' },

    answerBox: {
        minHeight: 96,
        gap: 8,
        backgroundColor: colors.bg,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: colors.border,
        paddingVertical: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    answerListening: { borderColor: colors.primary },
    answerCorrect: { backgroundColor: colors.successSoft, borderColor: colors.success },
    answerWrong: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
    sentence: { fontSize: 20, lineHeight: 30, fontWeight: '700', color: colors.text, textAlign: 'center', writingDirection: 'ltr' },
    sentenceOk: { color: colors.success },
    sentenceHint: { color: colors.primary },
    wordHit: { color: colors.success },
    wordMiss: { color: colors.danger },
    heard: { fontSize: 19, lineHeight: 28, color: colors.text, textAlign: 'center', writingDirection: 'ltr' },
    heardWrong: { fontSize: 19, lineHeight: 28, color: colors.danger, textAlign: 'center', writingDirection: 'ltr' },
    retryText: { fontSize: 13, color: colors.sub, textAlign: 'center' },
    placeholder: { fontSize: 15, color: colors.sub, textAlign: 'center' },
    note: { fontSize: 14, color: colors.danger, textAlign: 'center' },
    success: { fontSize: 15, fontWeight: '700', color: colors.success, textAlign: 'center' },

    controls: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
    controlSpacer: { width: 52 },
});