import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadCollections, fetchSourceBundle, saveSourceBundle, hasContent } from '@/data/catalogStore';
import { cacheMediaThumbnail, downloadMedia, loadLocal } from '@/lib/mediaStore';

const Ctx = createContext(null);
const NO_MEDIA_PATH = 'media has no storage_path'; // مدیایی که روی سرور فایل ندارد؛ از آن می‌گذریم
const NOT_FOUND = 'source not found';

/**
 * هیچ منبعی خودکار لود نمی‌شود. حافظه فقط شامل collectionهایی است که کاربر حداقل یک منبعشان را دریافت کرده
 * (فرمت ذخیره‌سازی در catalogStore.js توضیح داده شده).
 *
 * ready                         بعد از خواندن نسخه محلی true می‌شود (بدون اینترنت)
 * collections                   [{id, title}] فقط collectionهای دارای منبع دریافت‌شده
 * sources                       همه منابع آن collectionها (دریافت‌شده یا فقط فهرست سبک): {id, title, imageUrl, position, collectionId}
 * words                         واژه‌های یکتای منابع دریافت‌شده
 * isDownloaded(id)              منبع دارای واژه یا مدیا؟
 * downloadSource(id, onProgress, {force}) دریافت کامل یک منبع (اطلاعات + فایل و عبارت‌های همه مدیاها)
 * refresh()                     به‌روزرسانی منابع دریافت‌شده؛ true = موفق
 * registerRemote(list)          ثبت موقتِ منابع فهرست آنلاین (فقط حافظه) برای نمایش عنوان/تصویر منبع دریافت‌نشده
 */
export function CatalogProvider({ children }) {
    const [store, setStore] = useState(null); // آرایه collectionها در فرمت ذخیره‌سازی
    const storeRef = useRef(null);
    const inFlight = useRef(new Map());
    const queue = useRef(Promise.resolve());
    const remoteRef = useRef(new Map());

    useEffect(() => {
        let alive = true;
        loadCollections().then((local) => {
            if (!alive) return;
            storeRef.current = local;
            setStore(local);
        });
        return () => {
            alive = false;
        };
    }, []);

    // نوشتن‌ها پشت‌سرهم انجام می‌شوند تا دو دریافت هم‌زمان همدیگر را بازنویسی نکنند
    const save = useCallback((data) => {
        const run = queue.current.then(async () => {
            if (!storeRef.current) throw new Error('catalog not ready');
            const next = await saveSourceBundle(storeRef.current, data);
            storeRef.current = next;
            setStore(next);
        });
        queue.current = run.catch(() => {});
        return run;
    }, []);

    /**
     * ترتیب مهم است: ۱) اطلاعات منبع از سرور ۲) فایل و عبارت‌های همه مدیاها ۳) فقط در آخر ذخیره.
     * پس اگر وسط کار قطع شود منبع «دریافت‌شده» نمی‌شود و هر منبعِ دریافت‌شده کاملاً آفلاین کار می‌کند.
     * فایل‌های قبلاً دریافت‌شده دوباره دانلود نمی‌شوند، مگر force=true (به‌روزرسانی کامل: همه فایل‌ها و عبارت‌ها
     * دوباره دریافت و جایگزین می‌شوند؛ هر فایل فقط بعد از دانلود کامل جایگزین نسخه قبلی می‌شود).
     * خروجی: { ok: true } یا { ok: false, reason: 'empty' }؛ در خطا throw می‌کند.
     */
    const downloadSource = useCallback(
        (sourceId, onProgress, { force = false } = {}) => {
            const running = inFlight.current.get(sourceId);
            if (running) return running;

            const task = (async () => {
                const data = await fetchSourceBundle(sourceId);
                if (data.words.length === 0 && data.media.length === 0) return { ok: false, reason: 'empty' };

                const total = data.media.length;
                let lastPct = -1;
                const report = (p) => {
                    const pct = Math.floor(p * 100);
                    if (pct === lastPct) return;
                    lastPct = pct;
                    onProgress?.(p);
                };

                report(0);
                for (let i = 0; i < total; i++) {
                    const id = data.media[i].id;
                    try {
                        const localMedia = await loadLocal(id);
                        if (data.media[i].thumbnail_url && !localMedia?.thumb) {
                            const thumb = await cacheMediaThumbnail(id, data.media[i].thumbnail_url).catch(() => null);
                            if (thumb) data.media[i].thumb = thumb;
                        } else if (localMedia?.thumb) {
                            data.media[i].thumb = localMedia.thumb;
                        }
                        if (force || !localMedia) {
                            await downloadMedia(id, { onProgress: (p) => report((i + p) / total) });
                            const refreshed = await loadLocal(id);
                            if (refreshed?.thumb) data.media[i].thumb = refreshed.thumb;
                        }
                    } catch (e) {
                        if (e?.message !== NO_MEDIA_PATH) throw e;
                    }
                    report((i + 1) / total);
                }

                await save(data);
                return { ok: true };
            })().finally(() => {
                inFlight.current.delete(sourceId);
            });

            inFlight.current.set(sourceId, task);
            return task;
        },
        [save]
    );

    // به‌روزرسانی منابع دریافت‌شده (فقط با کشیدن صفحه؛ خودکار نیست)
    const refresh = useCallback(async () => {
        const ids = (storeRef.current ?? []).flatMap((c) => c.sources.filter(hasContent).map((s) => s.id));
        let ok = true;
        for (const id of ids) {
            try {
                const data = await fetchSourceBundle(id);
                for (const media of data.media ?? []) {
                    const local = await loadLocal(media.id);
                    if (local?.thumb) media.thumb = local.thumb;
                    else if (media.thumbnail_url) media.thumb = await cacheMediaThumbnail(media.id, media.thumbnail_url).catch(() => null);
                }
                await save(data);
            } catch (e) {
                if (e?.message !== NOT_FOUND) ok = false; // منبع حذف‌شده از سرور: نسخه محلی می‌ماند
            }
        }
        return ok;
    }, [save]);

    const registerRemote = useCallback((list) => {
        for (const s of list) remoteRef.current.set(s.id, s);
    }, []);

    const value = useMemo(() => {
        const base = {
            ready: false,
            words: [],
            sources: [],
            collections: [],
            getSource: () => undefined,
            getWordsOfSource: () => [],
            getMediaOfSource: () => [],
            isDownloaded: () => false,
            downloadSource,
            refresh,
            registerRemote,
        };
        if (!store) return base;

        const sources = [];
        const wordsBySource = new Map();
        const mediaBySource = new Map();
        const downloaded = new Set();

        for (const c of store) {
            for (const s of c.sources) {
                sources.push({
                    id: s.id,
                    title: s.title,
                    imageUrl: s.imageUrl,
                    position: s.position,
                    collectionId: c.id,
                });
                if (!hasContent(s)) continue;
                downloaded.add(s.id);
                // واژه با مثالِ همان منبع
                wordsBySource.set(
                    s.id,
                    s.words
                        .map((w) => ({ ...w, sourceId: s.id, _pos: w.position ?? w.id }))
                        .sort((a, b) => a._pos - b._pos || a.id - b.id)
                );
                mediaBySource.set(s.id, s.media);
            }
        }
        sources.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
        const sm = new Map(sources.map((s) => [s.id, s]));

        // فهرست یکتای همه واژه‌ها؛ واژه‌ای که در چند منبع هست یک‌بار می‌آید
        const seen = new Set();
        const words = [];
        for (const s of sources) {
            for (const w of wordsBySource.get(s.id) ?? []) {
                if (seen.has(w.id)) continue;
                seen.add(w.id);
                words.push(w);
            }
        }

        return {
            ...base,
            ready: true,
            words,
            sources,
            collections: store.map((c) => ({ id: c.id, title: c.title })),
            getSource: (id) => sm.get(id) ?? remoteRef.current.get(id),
            getWordsOfSource: (id) => wordsBySource.get(id) ?? [],
            getMediaOfSource: (id) => mediaBySource.get(id) ?? [],
            isDownloaded: (id) => downloaded.has(id),
        };
    }, [store, downloadSource, refresh, registerRemote]);

    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);
