import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * خطا، راهنما و زمان صرف‌شده هر مورد (فقط در حافظه؛ بدون رندر اضافه).
 * key: موردی که الان زمانش شمرده می‌شود (null = هیچ)
 * data را در saved ماژول نگه دار تا با رفتن به مرحله دیگر صفر نشود.
 * وقتی اپ در پس‌زمینه است زمان شمرده نمی‌شود.
 */
export default function useAttempts(key, saved) {
    const data = useRef(saved?.attempts ?? {});
    const active = useRef(null); // { key, since }

    const get = useCallback((k) => (data.current[k] ??= { errors: 0, hints: 0, ms: 0 }), []);

    // شروع تلاش تازه برای موردی که الان فعال نیست
    const reset = useCallback((k) => {
        delete data.current[k];
    }, []);

    const elapsed = useCallback(
        (k) => {
            const a = active.current;
            const running = a && a.key === k && a.since != null ? Date.now() - a.since : 0;
            return get(k).ms + running;
        },
        [get]
    );

    useEffect(() => {
        if (key == null) return undefined;
        const timer = { key, since: Date.now() };
        active.current = timer;

        const pause = () => {
            if (timer.since == null) return;
            get(key).ms += Date.now() - timer.since;
            timer.since = null;
        };
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active') pause();
            else timer.since ??= Date.now();
        });

        return () => {
            sub.remove();
            pause();
            active.current = null;
        };
    }, [key, get]);

    return useMemo(() => ({ data: data.current, get, reset, elapsed }), [get, reset, elapsed]);
}