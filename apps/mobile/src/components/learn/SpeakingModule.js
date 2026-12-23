import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import RoundIconButton from '@/components/RoundIconButton';
import MicButton from '@/components/mediaQuiz/MicButton';
import {
    ExpoSpeechRecognitionModule,
    speechRecognitionSupported,
    useSpeechRecognitionEvent,
} from '@/speechRecognition';

import { useSettings } from '@/context/SettingsContext';
import { shuffle } from '@/leitner';
import { useProgress } from '@/context/ProgressContext';
import { WORD_TEST, speakScore } from '@/lib/score';
import useAttempts from '@/hooks/useAttempts';
import ScoreBadge from '@/components/ScoreBadge';
import { speak, stopSpeaking } from '@/speech';
import { colors } from '@/theme';
import Button from '@/components/Button';
import StepResult, { resultStats } from './StepResult';
import useQuestionedWords from './useQuestionedWords';
import SwipeCards from './SwipeCards';
import { ModuleEmpty } from './shared';

// پنل دیباگ روی صفحه (لاگ رویدادها + دکمه‌های تغییر تنظیمات). بعد از پیدا کردن بهترین حالت false کن.
const DEBUG = false;

// اگر کاربر در این مدت چیزی نگفت، گوش دادن قطع می‌شود
const LISTEN_TIMEOUT_MS = 10000;
// بعد از پایان صدا، اگر تا این مدت هیچ نتیجه‌ای نیامد، به کاربر پیشنهاد می‌شود دوباره بگوید
const NO_RESULT_HINT_MS = 1500;

// تنظیمات پیش‌فرض تشخیص گفتار (در پنل دیباگ قابل تغییر هستند)
const DEFAULT_OPTS = {
    cont: true, // continuous: جلسه بعد از اولین صدای ناموفق بسته نمی‌شود
    bias: true, // contextualStrings: سوگیری موتور به سمت کلمه‌ی هدف
    web: true, // EXTRA_LANGUAGE_MODEL = web_search: مدل مناسب عبارت‌های کوتاه (اندروید)
    device: false, // requiresOnDeviceRecognition: تشخیص آفلاین روی خود گوشی
};

const OPT_LABELS = { cont: 'continuous', bias: 'bias', web: 'web_search', device: 'on-device' };

const makeItem = (word) => ({ id: Math.random().toString(36).slice(2), word });

// حروف کوچک، بدون علامت نگارشی، فاصله‌های اضافه حذف می‌شود
const norm = (s) =>
    String(s ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9'\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

// یکی از حدس‌های تشخیص گفتار باید با کلمه (یا یکی از هم‌آواهای اختیاری آن) یکی باشد.
// برای کلمه تک‌بخشی، اگر کلمه داخل جمله شنیده‌شده باشد هم قبول است (مثلاً "the fox")
// extra: لیست اختیاری هم‌آواها برای کلمه‌های خیلی کوتاه (مثلاً word.alts = ['fick'])
function isMatch(target, alternatives, extra = []) {
    const targets = [target, ...(extra ?? [])].map(norm).filter(Boolean);
    return alternatives.some((alt) => {
        const a = norm(alt);
        if (!a) return false;
        return targets.some((t) => {
            if (a === t) return true;
            return !t.includes(' ') && a.split(' ').includes(t);
        });
    });
}

/**
 * قدم «تسلط» (تلفظ): معنی فارسی را می‌بیند و کلمه انگلیسی را با صدا می‌گوید
 * هر کلمه یک کارت است + یک صفحه پایانی؛ کشیدن به راست = بعدی، کشیدن به چپ = قبلی.
 * saved / onSave: ذخیره پیشرفت تا با رفتن به مرحله دیگر از بین نرود
 */
export default function SpeakingModule({ words, saved, onSave, onComplete, onNext, onRestart }) {
    const { autoSpeak } = useSettings();
    const { saveScore } = useProgress();
    const onSaveRef = useRef(onSave);
    onSaveRef.current = onSave;

    const [items] = useState(() => saved?.items ?? shuffle(words).map(makeItem));
    const [solved, setSolved] = useState(() => new Set(saved?.solved ?? []));
    const [missed, setMissed] = useState(() => saved?.missed ?? []);
    const last = useRef(saved?.last ?? -1); // اندیس آخرین کارت حل‌شده
    // بازگشت: یک کارت بعد از آخرین جواب درست (یا صفحه پایانی)
    const [index, setIndex] = useState(() => Math.min(last.current + 1, items.length));
    const { questioned, visit } = useQuestionedWords(items, index, saved);
    const [scores, setScores] = useState(() => saved?.scores ?? {}); // امتیاز همین اجرا
    const activeId = items[index]?.word.id;
    const attempts = useAttempts(activeId != null && !solved.has(activeId) ? activeId : null, saved);
    const [status, setStatus] = useState('idle'); // idle | correct | wrong
    const [hintVisible, setHintVisible] = useState(false);
    const hintDisplayTimer = useRef(null);
    const hintVersion = useRef(0);
    const [listening, setListening] = useState(false); // درخواست شروع داده شد
    const [ready, setReady] = useState(false); // میکروفون واقعاً شروع به ضبط کرده (audiostart)
    const [heard, setHeard] = useState(''); // آخرین چیزی که شنیده شد
    const [note, setNote] = useState(''); // پیام خطا / «چیزی نشنیدم»
    const [opt, setOpt] = useState(DEFAULT_OPTS);
    const [dbg, setDbg] = useState([]);
    const gotFinal = useRef(false);
    const handled = useRef(false); // نتیجه این دور گوش دادن قبلاً بررسی شده؟
    const lastAlts = useRef([]); // آخرین حدس‌های شنیده‌شده (برای وقتی که final نمی‌رسد)
    const permOk = useRef(false); // مجوز میکروفون قبلاً داده شده؟
    const timer = useRef(null);
    const listenTimer = useRef(null);
    const hintTimer = useRef(null);
    const t0 = useRef(0);
    const cards = useRef(null);

    const total = items.length;
    const complete = total > 0 && solved.size === total;
    const isResult = total > 0 && index >= total;

    const current = isResult ? null : items[index];
    const wid = current?.word.id;
    const isSolved = !!current && solved.has(wid);
    const idle = !!current && status === 'idle' && !isSolved && !hintVisible;

    // آخرین مقدارها برای هندلرهای رویداد
    const latest = useRef({});
    latest.current = { current, wid, idle, index, total, solved, autoSpeak };


    const clearListenTimer = () => {
        clearTimeout(listenTimer.current);
        listenTimer.current = null;
    };

    const clearHint = () => {
        clearTimeout(hintTimer.current);
        hintTimer.current = null;
    };

    const abortRecognition = () => {
        try {
            ExpoSpeechRecognitionModule.abort();
        } catch {}
    };

    // لاگ روی صفحه (برای تست روی APK)
    const log = (name, e) => {
        if (!DEBUG) return;
        let extra = '';
        if (name === 'result') {
            extra = `${e?.isFinal ? 'FINAL' : 'interim'}: ${(e?.results ?? []).map((r) => r.transcript).join(' | ')}`;
        } else if (name === 'error') {
            if (e?.error === 'aborted') return; // نویز: بعد از abort خودمان می‌آید
            extra = `${e?.error} ${e?.message ?? ''}`;
        }
        setDbg((l) => [...l.slice(-12), `+${Date.now() - t0.current}ms ${name} ${extra}`]);
    };

    // جواب درست: همین‌جا (حتی روی نتیجه‌ی interim) پذیرفته می‌شود و گوش دادن قطع می‌شود
    const finishCorrect = (cur, i, n, sv) => {
        handled.current = true;
        gotFinal.current = true;
        clearListenTimer();
        clearHint();
        abortRecognition();
        const score = speakScore(attempts.get(cur.word.id));
        saveScore('word_stat', cur.word.sourceId, cur.word.id, WORD_TEST.speak, score);
        setScores((s) => ({ ...s, [cur.word.id]: score }));
        const nextSolved = new Set(sv).add(cur.word.id);
        last.current = i;
        setSolved(nextSolved);
        setStatus('correct');
        setNote('');
        setReady(false);
        if (latest.current.autoSpeak) speak(cur.word.en);
        timer.current = setTimeout(() => {
            timer.current = null;
            cards.current?.goTo(nextSolved.size === n ? n : i + 1);
        }, 1100);
    };

    const finishWrong = (cur) => {
        handled.current = true;
        gotFinal.current = true;
        clearListenTimer();
        clearHint();
        abortRecognition();
        setReady(false);
        setNote('');
        setStatus('wrong');
        attempts.get(cur.word.id).errors += 1;
        setMissed((m) => (m.includes(cur.word.id) ? m : [...m, cur.word.id]));
    };

    // تأخیر شروع صحبت: فقط بار اولِ هر کلمه
    const markSpeechStart = () => {
        const { wid: id, idle: canAnswer } = latest.current;
        if (id == null || !canAnswer || handled.current) return;
        attempts.get(id).delayMs ??= attempts.elapsed(id);
    };

    // ---------- رویدادهای تشخیص گفتار ----------
    useSpeechRecognitionEvent('start', (e) => {
        log('start', e);
        setListening(true);
    });

    // میکروفون واقعاً شروع به ضبط کرد؛ از این لحظه کاربر باید صحبت کند
    useSpeechRecognitionEvent('audiostart', (e) => {
        log('audiostart', e);
        setReady(true);
        clearListenTimer();
        listenTimer.current = setTimeout(() => {
            listenTimer.current = null;
            try {
                ExpoSpeechRecognitionModule.stop();
            } catch {}
        }, LISTEN_TIMEOUT_MS);
    });

    useSpeechRecognitionEvent('speechstart', (e) => {
        log('speechstart', e);
        markSpeechStart();
        clearHint();
        setNote('');
    });

    // صدا تمام شد ولی نتیجه‌ای نیامد: جلسه باز می‌ماند و به کاربر می‌گوییم همان‌جا دوباره بگوید
    useSpeechRecognitionEvent('speechend', (e) => {
        log('speechend', e);
        clearHint();
        hintTimer.current = setTimeout(() => {
            hintTimer.current = null;
            if (latest.current.idle && !handled.current && lastAlts.current.length === 0) {
                setNote('واضح نشنیدم. همین‌جا دوباره بگو');
            }
        }, NO_RESULT_HINT_MS);
    });

    useSpeechRecognitionEvent('audioend', (e) => log('audioend', e));

    useSpeechRecognitionEvent('end', (e) => {
        log('end', e);
        clearListenTimer();
        clearHint();
        setListening(false);
        setReady(false);

        const { current: cur, idle: canAnswer, index: i, total: n, solved: sv } = latest.current;
        if (!cur || !canAnswer || handled.current) return;

        // پایان بدون نتیجه‌ی final: از آخرین حدس‌ها استفاده می‌کنیم
        if (lastAlts.current.length > 0) {
            if (isMatch(cur.word.en, lastAlts.current, cur.word.alts)) finishCorrect(cur, i, n, sv);
            else finishWrong(cur);
        } else if (!gotFinal.current) {
            setNote('چیزی نشنیدم. دوباره امتحان کن');
        }
    });

    useSpeechRecognitionEvent('error', (e) => {
        log('error', e);
        clearListenTimer();
        clearHint();
        setListening(false);
        setReady(false);
        if (e.error === 'not-allowed') setNote('دسترسی به میکروفون یا تشخیص گفتار مجاز نیست');
        else if (e.error === 'no-speech') setNote('چیزی نشنیدم. دوباره امتحان کن');
        else if (e.error === 'language-not-supported')
            setNote('تشخیص آفلاین انگلیسی روی این گوشی نصب نیست');
        else if (e.error !== 'aborted') setNote('تشخیص گفتار انجام نشد. دوباره امتحان کن');
        gotFinal.current = true; // پیام «چیزی نشنیدم» روی پیام خطا نیاید
        handled.current = true; // بعد از خطا، حدس‌های قبلی بررسی نشوند
    });

    useSpeechRecognitionEvent('result', (e) => {
        log('result', e);
        const alts = (e.results ?? []).map((r) => r.transcript).filter(Boolean);
        if (alts.length === 0) return;
        markSpeechStart(); // برای گوشی‌هایی که speechstart نمی‌فرستند
        lastAlts.current = alts;
        clearHint();
        setHeard(alts[0]);

        const { current: cur, idle: canAnswer, index: i, total: n, solved: sv } = latest.current;
        if (!cur || !canAnswer || handled.current) return;

        setNote('');
        if (isMatch(cur.word.en, alts, cur.word.alts)) {
            finishCorrect(cur, i, n, sv); // نیازی به صبر برای final نیست
        } else if (e.isFinal) {
            finishWrong(cur);
        }
    });

    // مجوز میکروفون را یک بار از قبل بررسی می‌کنیم تا در هر بار شروع تأخیر نداشته باشیم
    useEffect(() => {
        if (!speechRecognitionSupported) return;
        ExpoSpeechRecognitionModule.getPermissionsAsync()
            .then((p) => {
                permOk.current = !!p.granted;
            })
            .catch(() => {});
    }, []);

    useEffect(
        () => () => {
            clearTimeout(timer.current);
            clearTimeout(listenTimer.current);
            clearTimeout(hintTimer.current);
            clearTimeout(hintDisplayTimer.current);
            hintVersion.current += 1;
            stopSpeaking();
            try {
                ExpoSpeechRecognitionModule.abort();
            } catch {}
        },
        []
    );

    useEffect(() => {
        onSaveRef.current?.({ items, solved: [...solved], missed, questioned: [...questioned], last: last.current, scores, attempts: attempts.data });
    }, [items, solved, missed, questioned, scores, attempts]);

    useEffect(() => {
        if (complete) onComplete?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [complete]);

    if (words.length === 0) return <ModuleEmpty />;

    // رفتن به کارت دیگر: وضعیت کارت قبلی پاک می‌شود
    const go = (i) => {
        hintVersion.current += 1;
        clearTimeout(hintDisplayTimer.current);
        if (hintVisible) stopSpeaking();
        setHintVisible(false);
        clearTimeout(timer.current);
        timer.current = null;
        clearListenTimer();
        clearHint();
        // جلوی بررسی حدس‌های کارت قبلی روی کارت جدید را می‌گیرد (رویداد end بعد از abort می‌رسد)
        handled.current = true;
        lastAlts.current = [];
        abortRecognition();
        setListening(false);
        setReady(false);
        setHeard('');
        setNote('');
        setStatus('idle');
        visit(i);
        setIndex(i);
    };

    const startListening = async () => {
        if (!idle) return;
        if (!speechRecognitionSupported) {
            setNote('تشخیص گفتار در Expo Go کار نمی‌کند');
            return;
        }
        if (!permOk.current) {
            const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
            if (!perm.granted) {
                setNote('برای تلفظ باید دسترسی به میکروفون را مجاز کنی');
                return;
            }
            permOk.current = true;
        }
        stopSpeaking(); // صدای خود برنامه با میکروفون قاطی نشود
        handled.current = false;
        lastAlts.current = [];
        gotFinal.current = false;
        setHeard('');
        setNote('');
        setReady(false);

        t0.current = Date.now();
        if (DEBUG) {
            setDbg([`opts: ${Object.keys(OPT_LABELS).map((k) => `${OPT_LABELS[k]}=${opt[k] ? 1 : 0}`).join(' ')}`]);
        }

        ExpoSpeechRecognitionModule.start({
            lang: 'en-US',
            interimResults: true,
            maxAlternatives: 10,
            continuous: opt.cont,
            requiresOnDeviceRecognition: opt.device,
            contextualStrings: opt.bias ? [current.word.en] : undefined,
            androidIntentOptions: opt.web ? { EXTRA_LANGUAGE_MODEL: 'web_search' } : undefined,
            iosTaskHint: 'confirmation',
        });
    };

    const stopListening = () => {
        try {
            ExpoSpeechRecognitionModule.stop();
        } catch {}
    };

    const showHint = () => {
        if (!idle || listening || !current) return;
        const version = ++hintVersion.current;
        clearTimeout(hintDisplayTimer.current);
        setHeard('');
        setNote('');
        setHintVisible(true);
        attempts.get(current.word.id).hints += 1;
        setMissed((prev) => prev.includes(current.word.id) ? prev : [...prev, current.word.id]);
        speak(current.word.en, {
            onEnd: () => {
                if (version !== hintVersion.current) return;
                hintDisplayTimer.current = setTimeout(() => {
                    if (version === hintVersion.current) setHintVisible(false);
                }, 300);
            },
        });
    };

    const toggleMic = () => (listening ? stopListening() : startListening());

    // بعد از جواب غلط: دوباره امتحان
    const retry = () => {
        setStatus('idle');
        setHeard('');
        setNote('');
    };

    const continueAfterWrong = () => cards.current?.goTo(index + 1);

    const toggleOpt = (k) => setOpt((o) => ({ ...o, [k]: !o[k] }));

    const firstTry = items.filter((it) => solved.has(it.word.id) && !missed.includes(it.word.id)).length;

    let content;
    if (isResult) {
        content = (
            <StepResult complete={complete} onNext={onNext} onRestart={onRestart} stats={resultStats(total, firstTry, missed.length, questioned.size)} />
        );
    } else {
        // کارت حل‌شده با رفت‌وبرگشت، پاسخ درست را نشان می‌دهد
        const shownStatus = isSolved ? 'correct' : status;
        const showAnswer = isSolved || status === 'correct' || status === 'wrong' || hintVisible;

        content = (
            <>
                <ScoreBadge score={scores[wid]} />
                <Text style={styles.question}>این کلمه را به انگلیسی بگو.</Text>

                <View style={styles.faBox}>
                    <Text style={styles.fa}>{current.word.fa}</Text>
                </View>

                <View
                    style={[
                        styles.answerBox,
                        shownStatus === 'correct' && styles.answerCorrect,
                        shownStatus === 'wrong' && styles.answerWrong,
                    ]}
                >
                    {isSolved || status === 'correct' || hintVisible ? (
                        <Text style={[styles.answerText, hintVisible && styles.hintText]}>{current.word.en}</Text>
                    ) : heard ? (
                        <Text style={[styles.heardText, status === 'wrong' && styles.heardWrong]}>{heard}</Text>
                    ) : (
                        <Text style={styles.placeholder}>
                            {!speechRecognitionSupported
                                ? 'تلفظ در Expo Go کار نمی‌کند (فقط در نسخه build)'
                                : listening
                                    ? ready
                                        ? 'بگو...'
                                        : 'کمی صبر کن...'
                                    : 'روی میکروفون بزن و بگو'}
                        </Text>
                    )}
                </View>

                {status === 'wrong' && !isSolved ? (
                    <>
                        <Text style={styles.answer}>{`پاسخ درست: ${current.word.en}`}</Text>
                        <Button title="دوباره امتحان کن" variant="soft" onPress={retry} />
                        <Button title="ادامه" variant="ghost" onPress={continueAfterWrong} />
                    </>
                ) : (
                    <>
                        {!!note && !showAnswer ? <Text style={styles.note}>{note}</Text> : null}

                        <View style={styles.controls}>
                            <RoundIconButton
                                style={styles.hintButton}
                                icon="bulb-outline"
                                size={52}
                                filled={hintVisible}
                                disabled={!idle || listening}
                                onPress={showHint}
                                accessibilityLabel="راهنما"
                            />
                            <MicButton
                                listening={listening}
                                ready={ready}
                                disabled={!idle || !speechRecognitionSupported}
                                onPress={toggleMic}
                            />
                        </View>
                    </>
                )}
            </>
        );
    }

    return (
        <View style={styles.flex}>
            <ScrollView style={styles.flex} contentContainerStyle={styles.root}>
                <SwipeCards ref={cards} count={total + 1} dotCount={total} index={index} onChange={go}>
                    {content}
                </SwipeCards>
            </ScrollView>

            {DEBUG ? (
                <View style={styles.dbgPanel}>
                    <View style={styles.dbgRow}>
                        {Object.keys(OPT_LABELS).map((k) => (
                            <Pressable
                                key={k}
                                onPress={() => toggleOpt(k)}
                                style={[styles.dbgBtn, opt[k] && styles.dbgBtnOn]}
                            >
                                <Text style={styles.dbgBtnText}>{`${OPT_LABELS[k]}: ${opt[k] ? 'on' : 'off'}`}</Text>
                            </Pressable>
                        ))}
                    </View>
                    <Text style={styles.dbgText}>{dbg.join('\n')}</Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    root: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16 },
    question: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 4 },
    faBox: { backgroundColor: colors.bg, borderRadius: 18, paddingVertical: 24, paddingHorizontal: 16 },
    fa: { fontSize: 30, fontWeight: '700', color: colors.text, textAlign: 'center', writingDirection: 'rtl' },
    answerBox: {
        minHeight: 64,
        backgroundColor: colors.bg,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: colors.border,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    answerCorrect: { backgroundColor: colors.successSoft, borderColor: colors.success },
    answerWrong: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
    answerText: { fontSize: 24, fontWeight: '800', color: colors.text, writingDirection: 'ltr' },
    heardText: { fontSize: 22, color: colors.text, writingDirection: 'ltr' },
    heardWrong: { color: colors.danger },
    placeholder: { fontSize: 15, color: colors.sub, textAlign: 'center' },
    answer: { fontSize: 18, fontWeight: '800', color: colors.danger, textAlign: 'center', writingDirection: 'ltr' },
    note: { fontSize: 14, color: colors.danger, textAlign: 'center' },
    hintText: { color: colors.primary },
    controls: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
    hintButton: { position: 'absolute', left: 8, zIndex: 1 },

    // پنل دیباگ
    dbgPanel: { padding: 8, backgroundColor: '#000000cc' },
    dbgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
    dbgBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#444' },
    dbgBtnOn: { backgroundColor: '#16a34a' },
    dbgBtnText: { fontSize: 11, color: '#fff', writingDirection: 'ltr' },
    dbgText: { fontSize: 11, color: '#0f0', textAlign: 'left', writingDirection: 'ltr' },
});
