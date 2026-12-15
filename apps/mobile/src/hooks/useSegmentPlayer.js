import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';

export const NORMAL_RATE = 1;
export const SLOW_RATE = 0.7;

const TICK_MS = 40; // فاصله گزارش زمان؛ دقت توقف انتهای بازه
const END_TOLERANCE_MS = 30; // کمی زودتر از endMs متوقف شو (تأخیر tick و pause)
const ARM_WINDOW_MS = 300; // بعد از seek، تا زمان واقعی پلیر نرسیده، زمان قدیمی را نادیده بگیر
const LOAD_TIMEOUT_MS = 10000; // حداکثر انتظار برای بارگذاری فایل
const SAFETY_MARGIN_MS = 2500; // تایمر پشتیبان برای وقتی که رویداد پایان نمی‌رسد

const safe = (fn) => {
    try {
        return fn();
    } catch {} // پلیر ممکن است هنگام خروج از صفحه آزاد شده باشد
};

const clearTimers = (run) => {
    clearTimeout(run.loadTimer);
    clearTimeout(run.safetyTimer);
};

/**
 * پخش یک بازه از فایل مدیا (صوتی یا تصویری؛ فقط صدا پخش می‌شود).
 *
 * play({ mediaUrl, startMs, endMs }, { rate, onEnd })
 *   - پخش قبلی بی‌صدا لغو می‌شود (onEnd آن صدا زده نمی‌شود)
 *   - onEnd: فقط وقتی بازه تمام شود یا خطا بدهد
 * stop(): توقف و لغو (onEnd صدا زده نمی‌شود)
 * playing: در حال بارگذاری/پخش
 */
export default function useSegmentPlayer() {
    const [sourceUrl, setSourceUrl] = useState(null);
    const [playing, setPlaying] = useState(false);
    // با تغییر sourceUrl، پلیر جدید ساخته می‌شود (پلیر قبلی خودکار آزاد می‌شود)
    const player = useAudioPlayer(sourceUrl, { updateInterval: TICK_MS });

    const playerRef = useRef(player);
    playerRef.current = player;
    const urlRef = useRef(null); // نسخه هم‌زمان sourceUrl
    const runRef = useRef(null); // پخش فعلی: { startMs, endMs, rate, onEnd, begun, armed, ... }

    useEffect(() => {
        setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }, []);

    const finish = useCallback((run) => {
        if (runRef.current !== run) return; // پخش قدیمی
        runRef.current = null;
        clearTimers(run);
        safe(() => playerRef.current.pause());
        setPlaying(false);
        run.onEnd?.();
    }, []);

    // فایل آماده است: به ابتدای بازه برو و پخش کن
    const begin = useCallback(
        async (run) => {
            if (runRef.current !== run || run.begun) return;
            run.begun = true;
            clearTimeout(run.loadTimer);
            const p = playerRef.current;
            try {
                await p.seekTo(run.startMs / 1000);
                if (runRef.current !== run) return;
                p.setPlaybackRate(run.rate);
                p.play();
                run.safetyTimer = setTimeout(
                    () => finish(run),
                    (run.endMs - run.startMs) / run.rate + SAFETY_MARGIN_MS
                );
            } catch {
                finish(run);
            }
        },
        [finish]
    );

    // رویدادهای پلیر فعلی: شروع بعد از بارگذاری و توقف در انتهای بازه
    useEffect(() => {
        const sub = player.addListener('playbackStatusUpdate', (st) => {
            const run = runRef.current;
            if (!run) return;
            if (!run.begun) {
                if (st.isLoaded) begin(run);
                return;
            }
            if (st.didJustFinish) {
                finish(run);
                return;
            }
            const ms = st.currentTime * 1000;
            if (!run.armed) {
                if (ms >= run.startMs - ARM_WINDOW_MS && ms < run.endMs - END_TOLERANCE_MS) run.armed = true;
                return;
            }
            if (ms >= run.endMs - END_TOLERANCE_MS) finish(run);
        });
        // پلیر تازه‌ساخته‌شده ممکن است قبل از اتصال listener آماده شده باشد
        const run = runRef.current;
        if (run && !run.begun && player.isLoaded) begin(run);
        return () => sub.remove();
    }, [player, begin, finish]);

    const play = useCallback(
        (segment, { rate = NORMAL_RATE, onEnd } = {}) => {
            const { mediaUrl, startMs, endMs } = segment ?? {};
            if (!mediaUrl || !(endMs > startMs)) {
                onEnd?.();
                return;
            }

            const prev = runRef.current;
            if (prev) {
                clearTimers(prev);
                safe(() => playerRef.current.pause());
            }

            const run = { startMs, endMs, rate, onEnd, begun: false, armed: false, loadTimer: null, safetyTimer: null };
            runRef.current = run;
            setPlaying(true);

            if (urlRef.current === mediaUrl && playerRef.current.isLoaded) {
                begin(run);
                return;
            }
            // منتظر بارگذاری: شروع در listener بالا انجام می‌شود
            run.loadTimer = setTimeout(() => finish(run), LOAD_TIMEOUT_MS);
            if (urlRef.current !== mediaUrl) {
                urlRef.current = mediaUrl;
                setSourceUrl(mediaUrl);
            }
        },
        [begin, finish]
    );

    const stop = useCallback(() => {
        const run = runRef.current;
        if (!run) return;
        runRef.current = null;
        clearTimers(run);
        safe(() => playerRef.current.pause());
        setPlaying(false);
    }, []);

    useEffect(
        () => () => {
            const run = runRef.current;
            runRef.current = null;
            if (run) clearTimers(run);
            safe(() => playerRef.current.pause());
        },
        []
    );

    return useMemo(() => ({ playing, play, stop }), [playing, play, stop]);
}