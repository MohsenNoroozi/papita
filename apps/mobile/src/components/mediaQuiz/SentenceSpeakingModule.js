import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import Button from '@/components/Button';
import RoundIconButton from '@/components/RoundIconButton';
import SwipeCards from '@/components/learn/SwipeCards';
import useSegmentPlayer from '@/hooks/useSegmentPlayer';
import useSpeechCheck from '@/hooks/useSpeechCheck';
import { shuffle } from '@/leitner';
import {
    SPEECH_PASS_SCORE,
    autoAdvanceDelay,
    evaluateSpeech,
    listenTimeoutFor,
    speakingQuestion,
    speakingQuestionParts,
    splitWords,
} from '@/lib/sentenceQuiz';
import { colors } from '@/theme';
import MicButton from './MicButton';

const HINT_HIDE_DELAY_MS = 300; // مکث بعد از پایان پخش راهنما، قبل از مخفی‌شدن دوباره جمله

// کادر پاسخ: وضعیت‌های «راهنما»، «در حال شنیدن»، «درست» و «غلط (با نمایش کلمه‌های جاافتاده)»
const AnswerBox = memo(function AnswerBox({ status, sentence, words, hits, hintVisible, heard, listening, ready, supported }) {
    let body;
    if (status === 'correct') {
        body = <Text style={[styles.sentence, styles.sentenceOk]}>{sentence}</Text>;
    } else if (status === 'wrong') {
        body = (
            <>
                {!!heard && <Text style={styles.heardWrong}>{heard}</Text>}
                <Text style={styles.sentence}>
                    {words.map((w, i) => (
                        <Text key={i} style={hits?.[i] ? styles.wordHit : styles.wordMiss}>
                            {i < words.length - 1 ? `${w} ` : w}
                        </Text>
                    ))}
                </Text>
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
 */
export default function SentenceSpeakingModule({ sentences }) {
    const [items] = useState(() => shuffle(sentences));
    const [index, setIndex] = useState(0);
    const [status, setStatus] = useState('idle'); // idle | correct | wrong
    const [hintVisible, setHintVisible] = useState(false);
    const [hits, setHits] = useState(null); // کلمه‌های درست‌گفته‌شده (بعد از جواب غلط)

    const cards = useRef(null);
    const advanceTimer = useRef(null);
    const hintTimer = useRef(null);
    const alive = useRef(true);

    const { play, stop } = useSegmentPlayer();

    const total = items.length;
    const current = items[index];
    const words = useMemo(() => splitWords(current?.en), [current]);
    const idle = status === 'idle';

    const match = useCallback((alts) => evaluateSpeech(words, alts).score >= SPEECH_PASS_SCORE, [words]);

    const handleCorrect = () => {
        setStatus('correct');
        setHits(null);
        play(current);
        if (index < total - 1) {
            advanceTimer.current = setTimeout(() => cards.current?.goTo(index + 1), autoAdvanceDelay(current.durationMs));
        }
    };

    const handleWrong = (alts) => {
        setHits(evaluateSpeech(words, alts).hits);
        setStatus('wrong');
    };

    const speech = useSpeechCheck({
        target: current?.en ?? '',
        enabled: idle && !hintVisible,
        timeoutMs: listenTimeoutFor(current?.durationMs),
        match,
        onCorrect: handleCorrect,
        onWrong: handleWrong,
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
        setHits(null);
        setIndex(i);
    };

    // راهنما: جمله نمایش داده و بازه مدیا پخش می‌شود، ۳۰۰ms بعد از پایان صدا دوباره مخفی می‌شود
    const showHint = () => {
        if (!idle || speech.listening || hintVisible) return;
        clearTimeout(hintTimer.current);
        setHintVisible(true);
        play(current, {
            onEnd: () => {
                if (!alive.current) return;
                hintTimer.current = setTimeout(() => setHintVisible(false), HINT_HIDE_DELAY_MS);
            },
        });
    };

    const retry = () => {
        speech.reset();
        setHits(null);
        setStatus('idle');
    };

    if (total === 0) return null;

    const micDisabled = !idle || hintVisible || !speech.supported;

    return (
        <View style={styles.flex}>
            <ScrollView style={styles.flex} contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
                <SwipeCards ref={cards} count={total} dotCount={total} index={index} onChange={go} nextDir={1}>
                    <Text style={styles.question}>
                        {current.sentenceCount > 1 ? (
                            <>
                                <Text style={styles.questionBold}>{speakingQuestionParts(current).reference}</Text>
                                {speakingQuestionParts(current).suffix}
                            </>
                        ) : speakingQuestion(current)}
                    </Text>

                    <View style={styles.faBox}>
                        <Text style={styles.fa}>{current.fa}</Text>
                    </View>

                    <AnswerBox
                        status={status}
                        sentence={current.en}
                        words={words}
                        hits={hits}
                        hintVisible={hintVisible}
                        heard={speech.heard}
                        listening={speech.listening}
                        ready={speech.ready}
                        supported={speech.supported}
                    />

                    {status === 'wrong' ? (
                        <Button title="دوباره امتحان کن" variant="soft" onPress={retry} />
                    ) : (
                        <>
                            {!!speech.note && idle ? <Text style={styles.note}>{speech.note}</Text> : null}

                            <View style={styles.controls}>
                                <RoundIconButton
                                    icon="bulb-outline"
                                    size={52}
                                    filled={hintVisible}
                                    disabled={!idle || speech.listening || hintVisible}
                                    onPress={showHint}
                                    accessibilityLabel="راهنما"
                                />
                                <MicButton
                                    listening={speech.listening}
                                    ready={speech.ready}
                                    disabled={micDisabled}
                                    onPress={speech.toggle}
                                />
                                <View style={styles.controlSpacer} />
                            </View>

                            {status === 'correct' && (
                                <Text style={styles.success}>
                                    {index === total - 1 ? 'آفرین! آخرین جمله هم تمام شد 🎉' : 'آفرین! ✓'}
                                </Text>
                            )}
                        </>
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
    heardWrong: { fontSize: 15, color: colors.sub, textAlign: 'center', writingDirection: 'ltr', textDecorationLine: 'line-through' },
    placeholder: { fontSize: 15, color: colors.sub, textAlign: 'center' },
    note: { fontSize: 14, color: colors.danger, textAlign: 'center' },
    success: { fontSize: 15, fontWeight: '700', color: colors.success, textAlign: 'center' },

    controls: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
    controlSpacer: { width: 52 },
});
