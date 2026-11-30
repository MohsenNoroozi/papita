import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVideoPlayer } from 'expo-video';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';

const TICK_MS = 40; // فاصله گزارش زمان؛ دقت توقف انتهای phrase

/**
 * یک رابط واحد روی expo-video و expo-audio.
 * handlers (ref): { onTime(ms), onEnded() }؛ بدون re-render با هر tick صدا زده می‌شوند.
 * هر دو hook همیشه صدا زده می‌شوند (قانون hooks)؛ پلیر بلااستفاده source = null دارد.
 */
export default function useMediaController(type, url, handlers) {
    const isVideo = type === 'video';
    const [ready, setReady] = useState(false);
    const [positionMs, setPositionMs] = useState(0);
    const [durationMs, setDurationMs] = useState(0);
    const lastUiUpdate = useRef(0);

    const videoPlayer = useVideoPlayer(isVideo ? url ?? null : null, (p) => {
        p.timeUpdateEventInterval = TICK_MS / 1000;
        p.loop = false;
    });
    const audioPlayer = useAudioPlayer(!isVideo ? url ?? null : null, { updateInterval: TICK_MS });

    useEffect(() => {
        setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }, []);

    useEffect(() => {
        setReady(false);
        if (!url) return;

        if (isVideo) {
            setReady(videoPlayer.status === 'readyToPlay');
            const subs = [
                videoPlayer.addListener('statusChange', ({ status }) => setReady(status === 'readyToPlay')),
                videoPlayer.addListener('timeUpdate', (e) => {
                    const now = Date.now();
                    if (now - lastUiUpdate.current >= 200) {
                        lastUiUpdate.current = now;
                        setPositionMs(e.currentTime * 1000);
                    }
                    setDurationMs(videoPlayer.duration * 1000 || 0);
                    handlers.current.onTime?.(e.currentTime * 1000);
                }),
                videoPlayer.addListener('playToEnd', () => handlers.current.onEnded?.()),
            ];
            return () => subs.forEach((s) => s.remove());
        }

        setReady(!!audioPlayer.isLoaded);
        const sub = audioPlayer.addListener('playbackStatusUpdate', (st) => {
            setReady(!!st.isLoaded);
            handlers.current.onTime?.(st.currentTime * 1000);
            const now = Date.now();
            if (now - lastUiUpdate.current >= 200 || st.didJustFinish) {
                lastUiUpdate.current = now;
                setPositionMs(st.currentTime * 1000);
            }
            setDurationMs(st.duration * 1000 || 0);
            if (st.didJustFinish) handlers.current.onEnded?.();
        });
        return () => sub.remove();
    }, [isVideo, url, videoPlayer, audioPlayer, handlers]);

    const seekTo = useCallback(async (ms) => {
        try {
            if (isVideo) videoPlayer.currentTime = ms / 1000;
            else await audioPlayer.seekTo(ms / 1000);
        } catch {}
    }, [isVideo, videoPlayer, audioPlayer]);

    return useMemo(() => {
        const p = isVideo ? videoPlayer : audioPlayer;
        const safe = (fn) => {
            try {
                return fn();
            } catch {} // پلیر ممکن است هنگام خروج از صفحه آزاد شده باشد
        };
        return {
            isVideo,
            ready,
            positionMs,
            durationMs,
            videoPlayer,
            play: () => safe(() => p.play()),
            pause: () => safe(() => p.pause()),
            // برای صدا منتظر تمام‌شدن seek می‌ماند
            seekTo,
        };
    }, [isVideo, ready, positionMs, durationMs, videoPlayer, audioPlayer, seekTo]);
}
