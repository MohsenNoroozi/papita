import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ExpoSpeechRecognitionModule,
    speechRecognitionSupported,
    useSpeechRecognitionEvent,
} from '@/speechRecognition';
import { stopSpeaking } from '@/speech';

// اگر کاربر در این مدت چیزی نگفت، گوش دادن قطع می‌شود
const DEFAULT_TIMEOUT_MS = 10000;
// بعد از پایان صدا، اگر تا این مدت نتیجه‌ای نیامد، به کاربر پیشنهاد می‌شود دوباره بگوید
const NO_RESULT_HINT_MS = 1500;

/**
 * چرخه کامل «گوش بده و با جمله هدف مقایسه کن» (همان منطق SpeakingModule، قابل‌استفاده برای هر متنی)
 *
 * target     متن هدف (برای سوگیری موتور تشخیص گفتار)
 * enabled    فقط وقتی true است نتیجه‌ها بررسی می‌شوند
 * timeoutMs  مدت انتظار برای شنیدن صدا
 * match(alts) => boolean   آیا یکی از حدس‌ها قابل‌قبول است؟
 * onCorrect(alts) / onWrong(alts)
 * onSpeechStart()  اختیاری؛ شروع صحبت کاربر (ممکن است بیش از یک‌بار صدا زده شود)
 *
 * خروجی: { listening, ready, heard, note, supported, toggle, stop, reset }
 */
export default function useSpeechCheck({
                                           target,
                                           enabled,
                                           timeoutMs = DEFAULT_TIMEOUT_MS,
                                           match,
                                           onCorrect,
                                           onWrong,
                                           onSpeechStart,
                                       }) {
    const [listening, setListening] = useState(false); // درخواست شروع داده شد
    const [ready, setReady] = useState(false); // میکروفون واقعاً شروع به ضبط کرده
    const [heard, setHeard] = useState('');
    const [note, setNote] = useState('');

    const handled = useRef(false); // نتیجه این دور قبلاً بررسی شده؟
    const gotFinal = useRef(false);
    const lastAlts = useRef([]);
    const permOk = useRef(false);
    const listenTimer = useRef(null);
    const hintTimer = useRef(null);

    // آخرین مقدارها برای هندلرهای رویداد (بدون ساخت دوباره‌ی listener)
    const latest = useRef({});
    latest.current = { target, enabled, timeoutMs, match, onCorrect, onWrong, onSpeechStart };

    const clearTimers = useCallback(() => {
        clearTimeout(listenTimer.current);
        clearTimeout(hintTimer.current);
        listenTimer.current = null;
        hintTimer.current = null;
    }, []);

    const abort = useCallback(() => {
        try {
            ExpoSpeechRecognitionModule.abort();
        } catch {}
    }, []);

    const stop = useCallback(() => {
        try {
            ExpoSpeechRecognitionModule.stop();
        } catch {}
    }, []);

    // نتیجه نهایی این دور: گوش دادن قطع و callback مناسب صدا زده می‌شود
    const settle = useCallback(
        (alts, correct) => {
            handled.current = true;
            gotFinal.current = true;
            clearTimers();
            abort();
            setReady(false);
            setNote('');
            const { onCorrect: ok, onWrong: bad } = latest.current;
            (correct ? ok : bad)?.(alts);
        },
        [abort, clearTimers]
    );

    const notifySpeechStart = () => {
        if (latest.current.enabled && !handled.current) latest.current.onSpeechStart?.();
    };

    // ---------- رویدادهای تشخیص گفتار ----------
    useSpeechRecognitionEvent('start', () => setListening(true));

    useSpeechRecognitionEvent('audiostart', () => {
        setReady(true);
        clearTimeout(listenTimer.current);
        listenTimer.current = setTimeout(() => {
            listenTimer.current = null;
            stop();
        }, latest.current.timeoutMs);
    });

    useSpeechRecognitionEvent('speechstart', () => {
        notifySpeechStart();
        clearTimeout(hintTimer.current);
        setNote('');
    });

    // صدا تمام شد ولی نتیجه‌ای نیامد: جلسه باز می‌ماند و از کاربر می‌خواهیم دوباره بگوید
    useSpeechRecognitionEvent('speechend', () => {
        clearTimeout(hintTimer.current);
        hintTimer.current = setTimeout(() => {
            hintTimer.current = null;
            if (latest.current.enabled && !handled.current && lastAlts.current.length === 0) {
                setNote('واضح نشنیدم. همین‌جا دوباره بگو');
            }
        }, NO_RESULT_HINT_MS);
    });

    useSpeechRecognitionEvent('end', () => {
        clearTimers();
        setListening(false);
        setReady(false);
        if (!latest.current.enabled || handled.current) return;

        // پایان بدون نتیجه final: از آخرین حدس‌ها استفاده می‌کنیم
        const alts = lastAlts.current;
        if (alts.length > 0) settle(alts, !!latest.current.match?.(alts));
        else if (!gotFinal.current) setNote('چیزی نشنیدم. دوباره امتحان کن');
    });

    useSpeechRecognitionEvent('error', (e) => {
        clearTimers();
        setListening(false);
        setReady(false);
        if (e.error === 'not-allowed') setNote('دسترسی به میکروفون یا تشخیص گفتار مجاز نیست');
        else if (e.error === 'no-speech') setNote('چیزی نشنیدم. دوباره امتحان کن');
        else if (e.error === 'language-not-supported') setNote('تشخیص آفلاین انگلیسی روی این گوشی نصب نیست');
        else if (e.error !== 'aborted') setNote('تشخیص گفتار انجام نشد. دوباره امتحان کن');
        gotFinal.current = true;
        handled.current = true; // بعد از خطا، حدس‌های قبلی بررسی نشوند
    });

    useSpeechRecognitionEvent('result', (e) => {
        const alts = (e.results ?? []).map((r) => r.transcript).filter(Boolean);
        if (alts.length === 0) return;
        notifySpeechStart(); // برای گوشی‌هایی که speechstart نمی‌فرستند
        lastAlts.current = alts;
        clearTimeout(hintTimer.current);
        setHeard(alts[0]);

        if (!latest.current.enabled || handled.current) return;
        setNote('');
        if (latest.current.match?.(alts)) settle(alts, true); // نیازی به صبر برای final نیست
        else if (e.isFinal) settle(alts, false);
    });

    // مجوز میکروفون را یک بار از قبل بررسی می‌کنیم تا شروع گوش دادن تأخیر نداشته باشد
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
            clearTimers();
            abort();
        },
        [abort, clearTimers]
    );

    // پاک‌کردن وضعیت (مثلاً هنگام رفتن به کارت دیگر)
    const reset = useCallback(() => {
        // رویداد end بعد از abort می‌رسد؛ handled جلوی بررسی حدس‌های قبلی را می‌گیرد
        handled.current = true;
        lastAlts.current = [];
        clearTimers();
        abort();
        setListening(false);
        setReady(false);
        setHeard('');
        setNote('');
    }, [abort, clearTimers]);

    const start = useCallback(async () => {
        if (!latest.current.enabled) return;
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
        gotFinal.current = false;
        lastAlts.current = [];
        setHeard('');
        setNote('');
        setReady(false);

        ExpoSpeechRecognitionModule.start({
            lang: 'en-US',
            interimResults: true,
            maxAlternatives: 10,
            continuous: true, // جلسه بعد از اولین صدای ناموفق بسته نمی‌شود
            contextualStrings: [latest.current.target], // سوگیری موتور به سمت جمله هدف
            androidIntentOptions: { EXTRA_LANGUAGE_MODEL: 'web_search' },
            iosTaskHint: 'dictation', // جمله‌های بلند (برخلاف کلمه تکی)
        });
    }, []);

    const toggle = useCallback(() => (listening ? stop() : start()), [listening, start, stop]);

    return { listening, ready, heard, note, supported: speechRecognitionSupported, toggle, stop, reset };
}