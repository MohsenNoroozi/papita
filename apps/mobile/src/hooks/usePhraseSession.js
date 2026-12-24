import { useCallback, useEffect, useRef, useState } from 'react';
import useMediaController from './useMediaController';

// حالت عبارت‌به‌عبارت: true  = بعد از پایان phrase و مکث repeatDelay، همان phrase دوباره پخش می‌شود (تا وقتی play روشن است)
//                      false = بعد از پایان phrase فقط متوقف می‌شود
const PHRASE_LOOP = true;
const END_TOLERANCE_MS = 20; // کمی زودتر از endMs متوقف شو (تأخیر tick و pause)
const ARM_WINDOW_MS = 300; // بعد از seek، تا زمان واقعی پلیر نرسیده زمان قدیمی را نادیده بگیر

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// آخرین phrase که startMs آن ≤ ms است
function findIndexAt(phrases, ms) {
    let lo = 0;
    let hi = phrases.length - 1;
    let ans = 0;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (phrases[mid].startMs <= ms) {
            ans = mid;
            lo = mid + 1;
        } else hi = mid - 1;
    }
    return ans;
}

/**
 * منطق پخش phrase-level
 * mode: 'phrase' | 'continuous'
 * repeatDelay: مکث بین تکرارهای حالت phrase (ms)
 */
export default function usePhraseSession({ type, url, phrases, mode, repeatDelay, onRepeat }) {
    const handlers = useRef({});
    const ctrl = useMediaController(type, url, handlers);

    const [activeIndex, setActiveIndex] = useState(0);
    const [playing, setPlaying] = useState(false); // وضعیت دکمه play (نیت کاربر)
    const [repeatPause, setRepeatPause] = useState(false);

    // مقدارهای لازم برای callbackهای پایدار
    const ctrlRef = useRef(ctrl);
    const phrasesRef = useRef(phrases);
    const settingsRef = useRef({ mode, repeatDelay, onRepeat });
    ctrlRef.current = ctrl;
    phrasesRef.current = phrases;
    settingsRef.current = { mode, repeatDelay, onRepeat };

    const activeRef = useRef(0);
    const intentRef = useRef(false); // دکمه play روشن است؟
    const runningRef = useRef(false); // پلیر واقعاً در حال پخش است؟ (بعد از delay)
    const armedRef = useRef(false);
    const endedRef = useRef(false);
    const tokenRef = useRef(0); // هر دستور جدید، دستورهای در انتظار قبلی را باطل می‌کند
    const currentMsRef = useRef(0);

    const setIntent = useCallback((v) => {
        intentRef.current = v;
        setPlaying(v);
    }, []);
    const setActive = useCallback((i) => {
        activeRef.current = i;
        setActiveIndex(i);
    }, []);

    // رفتن به ابتدای phrase و در صورت نیاز شروع پخش.
    const begin = useCallback(
        async ({ index = null, delay = 0, play = true, repeat = false }) => {
            const token = ++tokenRef.current;
            const c = ctrlRef.current;
            runningRef.current = false;
            setRepeatPause(false);
            endedRef.current = false;
            c.pause();

            if (index != null) {
                setActive(index);
                const start = phrasesRef.current[index].startMs;
                currentMsRef.current = start;
                await c.seekTo(start);
                if (token !== tokenRef.current) return;
            }
            if (!play) return;
            if (delay > 0) {
                setRepeatPause(true);
                await sleep(delay);
                if (token !== tokenRef.current) return;
            }
            setRepeatPause(false);
            armedRef.current = false;
            runningRef.current = true;
            c.play();
            if (repeat) settingsRef.current.onRepeat?.(phrasesRef.current[index]);
        },
        [setActive]
    );

    const finishPhrase = useCallback(() => {
        if (!runningRef.current) return;
        runningRef.current = false;
        ctrlRef.current.pause();
        const i = activeRef.current;
        if (PHRASE_LOOP && intentRef.current) {
            const phrase = phrasesRef.current[i];
            const delay = settingsRef.current.repeatDelay ?? Math.max(0, phrase.endMs - phrase.startMs + 500);
            begin({ index: i, delay, repeat: true });
        } else {
            tokenRef.current++;
            setIntent(false);
            const p = phrasesRef.current[i];
            if (p) ctrlRef.current.seekTo(p.startMs);
        }
    }, [begin, setIntent]);

    const onTime = useCallback(
        (ms) => {
            currentMsRef.current = ms;
            if (!runningRef.current) return;
            const list = phrasesRef.current;

            if (settingsRef.current.mode === 'phrase') {
                const p = list[activeRef.current];
                if (!p) return;
                if (!armedRef.current) {
                    if (ms >= p.startMs - ARM_WINDOW_MS && ms < p.endMs - END_TOLERANCE_MS) armedRef.current = true;
                    return;
                }
                if (ms >= p.endMs - END_TOLERANCE_MS) finishPhrase();
            } else {
                const i = findIndexAt(list, ms);
                if (i !== activeRef.current) setActive(i);
            }
        },
        [finishPhrase, setActive]
    );

    const onEnded = useCallback(() => {
        if (!runningRef.current) return;
        if (settingsRef.current.mode === 'phrase') {
            finishPhrase();
            return;
        }
        runningRef.current = false;
        endedRef.current = true;
        setIntent(false);
    }, [finishPhrase, setIntent]);

    handlers.current = { onTime, onEnded };

    // ---------- دستورها ----------
    const togglePlay = useCallback(() => {
        const list = phrasesRef.current;
        if (list.length === 0) return;

        if (intentRef.current) {
            tokenRef.current++;
            runningRef.current = false;
            setRepeatPause(false);
            ctrlRef.current.pause();
            setIntent(false);
            return;
        }

        setIntent(true);
        const { mode: m } = settingsRef.current;
        const p = list[activeRef.current];
        const t = currentMsRef.current;

        // ادامه از همان نقطه، یا شروع از ابتدای phrase فعلی
        let index = null;
        if (m === 'continuous') {
            if (endedRef.current) index = 0;
        } else if (!(p && t >= p.startMs - 50 && t < p.endMs - 150)) {
            index = activeRef.current;
        }
        begin({ index });
    }, [begin, setIntent]);

    // کلیک روی phrase / قبلی / بعدی: به ابتدای phrase می‌رود؛ فقط اگر play روشن باشد پخش می‌شود
    const playAt = useCallback(
        (i) => {
            if (i < 0 || i >= phrasesRef.current.length) return;
            if (i === activeRef.current) return;
            begin({ index: i, play: intentRef.current });
        },
        [begin]
    );
    const togglePlayAt = useCallback((i) => {
        if (i < 0 || i >= phrasesRef.current.length) return;
        // روی phrase فعال فقط پخش/توقف را عوض کن؛ موقعیت فعلی حفظ شود.
        if (i === activeRef.current) {
            togglePlay();
            return;
        }

        const shouldPlay = !intentRef.current;
        setIntent(shouldPlay);
        if (!shouldPlay) {
            tokenRef.current++;
            runningRef.current = false;
            setRepeatPause(false);
            ctrlRef.current.pause();
        }
        begin({ index: i, play: shouldPlay });
    }, [begin, setIntent, togglePlay]);
    const next = useCallback(() => playAt(activeRef.current + 1), [playAt]);
    const prev = useCallback(() => playAt(activeRef.current - 1), [playAt]);

    // عوض‌شدن حالت وسط پخش
    const prevMode = useRef(mode);
    useEffect(() => {
        if (prevMode.current === mode) return;
        prevMode.current = mode;
        if (!intentRef.current) return;
        if (runningRef.current) armedRef.current = true;
        else begin({ index: null, delay: 0 }); // در انتظار delay بود
    }, [mode, begin]);

    useEffect(
        () => () => {
            tokenRef.current++;
            runningRef.current = false;
            ctrlRef.current.pause();
        },
        []
    );

    // توقف کامل (مثلاً قبل از دانلود مجدد مدیا)
    const stop = useCallback(() => {
        tokenRef.current++;
        runningRef.current = false;
        ctrlRef.current.pause();
        setIntent(false);
    }, [setIntent]);

    // فایل یا متن عوض شد (دانلود مجدد): از اول، متوقف
    useEffect(() => {
        tokenRef.current++;
        runningRef.current = false;
        endedRef.current = false;
        currentMsRef.current = 0;
        ctrlRef.current.pause();
        setIntent(false);
        setActive(0);
    }, [url, phrases, setIntent, setActive]);

    return {
        stop,
        isVideo: ctrl.isVideo,
        ready: ctrl.ready,
        positionMs: ctrl.positionMs,
        durationMs: ctrl.durationMs,
        seekTo: ctrl.seekTo,
        videoPlayer: ctrl.videoPlayer,
        repeatPause,
        activeIndex,
        playing,
        togglePlay,
        playAt,
        togglePlayAt,
        next,
        prev,
    };
}
