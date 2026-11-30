import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

// مدیاهای یک منبع. enabled=true شد (مثلاً با باز شدن تب مدیا) یک بار بارگذاری می‌شود.
// status: idle | loading | ok | error
export default function useSourceMedia(sourceId, enabled) {
    const [state, setState] = useState({ status: 'idle', items: [] });
    const started = useRef(false);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, status: 'loading' }));
        try {
            const { data, error } = await supabase
                .from('media')
                .select('id,type,title,description,position')
                .eq('source_id', sourceId)
                .is('deleted_at', null)
                .order('position')
                .order('id');

            if (error) {
                console.warn('source media load failed:', error);
                setState((s) => ({ ...s, status: 'error' }));
                return;
            }

            setState({ status: 'ok', items: data });
        } catch (e) {
            console.warn('source media load failed:', e);
            setState((s) => ({ ...s, status: 'error' }));
        }
    }, [sourceId]);

    useEffect(() => {
        if (enabled && !started.current) {
            started.current = true;
            load();
        }
    }, [enabled, load]);

    return { ...state, reload: load };
}