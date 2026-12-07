import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadMedia, loadLocal } from '@/lib/mediaStore';

/**
 * status: loading (خواندن نسخه محلی) | downloading (بار اول) | ok | error
 * باز کردن صفحه هرگز به شبکه نیاز ندارد، مگر وقتی که این مدیا هنوز دانلود نشده باشد.
 * refresh(): دانلود مجدد و جایگزینی؛ خروجی true = موفق
 */
export default function useMediaData(mediaId) {
    const [state, setState] = useState({ status: 'loading' });
    const [progress, setProgress] = useState(0); // ۰ تا ۱
    const [refreshing, setRefreshing] = useState(false);

    const alive = useRef(true);
    const busy = useRef(false);
    const okRef = useRef(false);
    const handle = useRef(null);
    const lastPct = useRef(-1);

    // با هر ۱٪ تغییر state عوض می‌شود (نه با هر بسته دانلود)
    const onProgress = useCallback((p) => {
        const pct = Math.floor(p * 100);
        if (pct === lastPct.current) return;
        lastPct.current = pct;
        setProgress(p);
    }, []);

    const load = useCallback(async () => {
        if (busy.current) return;
        busy.current = true;
        okRef.current = false;
        setState({ status: 'loading' });
        try {
            let data = await loadLocal(mediaId);
            if (!data) {
                if (!alive.current) return;
                lastPct.current = -1;
                setProgress(0);
                setState({ status: 'downloading' });
                data = await downloadMedia(mediaId, { onProgress, handle });
            }
            if (!alive.current) return;
            okRef.current = true;
            setState({ status: 'ok', ...data });
        } catch (e) {
            console.warn('media load failed:', e);
            if (alive.current) {
                setState({ status: e?.message === 'media has no storage_path' ? 'missing' : 'error' });
            }
        } finally {
            busy.current = false;
        }
    }, [mediaId, onProgress]);

    const refresh = useCallback(async () => {
        if (busy.current || !okRef.current) return false;
        busy.current = true;
        lastPct.current = -1;
        setProgress(0);
        setRefreshing(true);
        try {
            const data = await downloadMedia(mediaId, { onProgress, handle });
            if (alive.current) setState({ status: 'ok', ...data });
            return true;
        } catch (e) {
            console.warn('media refresh failed:', e);
            return false; // نسخه قبلی سر جایش می‌ماند
        } finally {
            busy.current = false;
            if (alive.current) setRefreshing(false);
        }
    }, [mediaId, onProgress]);

    useEffect(() => {
        alive.current = true;
        load();
        return () => {
            alive.current = false;
            handle.current?.cancelAsync?.().catch(() => {}); // خروج وسط دانلود
        };
    }, [load]);

    return { ...state, progress, refreshing, refresh, reload: load };
}
