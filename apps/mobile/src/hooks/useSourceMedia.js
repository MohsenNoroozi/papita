import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { resolveMediaThumbnail } from '@/lib/media';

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
                .select('id,type,title,description,thumbnail_url,position')
                .eq('source_id', sourceId)
                .is('deleted_at', null)
                .order('position')
                .order('id');

            if (error) {
                console.warn('source media load failed:', error);
                setState((s) => ({ ...s, status: 'error' }));
                return;
            }

            const items = await Promise.all(data.map(async (item) => ({
                ...item,
                thumbnailUrl: await resolveMediaThumbnail(item.thumbnail_url),
            })));
            setState({ status: 'ok', items });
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
