import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

// فهرست همه collectionها (id, title) و منابع (id, title, image_url) از سرور؛ نیاز به اینترنت دارد.
// status: loading | ok | error. اگر یک‌بار با موفقیت آمده باشد و بعداً خطا بدهد، همان فهرست قبلی می‌ماند.
export default function useRemoteSources() {
    const [state, setState] = useState({ status: 'loading', collections: [], sources: [] });
    const alive = useRef(true);

    // خروجی: true = موفق
    const reload = useCallback(async () => {
        try {
            const [c, s] = await Promise.all([
                supabase.from('collections').select('id,title').eq('deleted', false).order('id'),
                supabase
                    .from('sources')
                    .select('id,title,image_url,collection_id,position')
                    .eq('deleted', false)
                    .order('position')
                    .order('id'),
            ]);
            if (c.error) throw c.error;
            if (s.error) throw s.error;
            if (alive.current) {
                setState({
                    status: 'ok',
                    collections: c.data,
                    sources: s.data.map((x) => ({
                        id: x.id,
                        title: x.title,
                        image_url: x.image_url,
                        collectionId: x.collection_id,
                        position: x.position,
                    })),
                });
            }
            return true;
        } catch (e) {
            console.warn('remote sources load failed:', e);
            if (alive.current) setState((prev) => (prev.status === 'ok' ? prev : { ...prev, status: 'error' }));
            return false;
        }
    }, []);

    useEffect(() => {
        alive.current = true;
        reload();
        return () => {
            alive.current = false;
        };
    }, [reload]);

    return { ...state, reload };
}