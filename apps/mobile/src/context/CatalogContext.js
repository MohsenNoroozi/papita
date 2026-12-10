import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadCatalog, fetchSourceBundle, saveSourceBundle } from '@/data/catalogStore';
import { downloadMedia, loadLocal } from '@/lib/mediaStore';

const Ctx = createContext(null);
const NO_MEDIA_PATH = 'media has no storage_path'; // مدیایی که روی سرور فایل ندارد؛ از آن می‌گذریم
const NOT_FOUND = 'source not found';

/**
 * هیچ منبعی خودکار لود نمی‌شود. فقط منابعی که کاربر دریافت کرده در حافظه هستند.
 *
 * ready                        بعد از خواندن نسخه محلی true می‌شود (بدون نیاز به اینترنت)
 * words / sources / collections فقط از منابع دریافت‌شده؛ sources شامل فهرست سبک منابع هم‌collection هم هست
 * isDownloaded(id)             آیا این منبع کامل دریافت شده؟
 * downloadSource(id, onProgress) دریافت کامل یک منبع (واژه‌ها + مدیاها + فایل‌ها و عبارت‌های هر مدیا)
 * refresh()                    به‌روزرسانی اطلاعات منابع دریافت‌شده؛ true = موفق
 * registerRemote(list)         ثبت موقت (فقط در حافظه) منابعِ فهرست آنلاین، تا صفحه منبعِ دریافت‌نشده عنوان و تصویرش را بداند
 */
export function CatalogProvider({ children }) {
    const [cat, setCat] = useState(null);
    const catRef = useRef(null);
    const inFlight = useRef(new Map());
    const queue = useRef(Promise.resolve());
    const remoteRef = useRef(new Map());

    useEffect(() => {
        let alive = true;
        loadCatalog().then((local) => {
            if (!alive) return;
            catRef.current = local;
            setCat(local);
        });
        return () => {
            alive = false;
        };
    }, []);

    // نوشتن‌ها پشت‌سرهم انجام می‌شوند تا دو دریافت هم‌زمان همدیگر را بازنویسی نکنند
    const save = useCallback((data) => {
        const run = queue.current.then(async () => {
            if (!catRef.current) throw new Error('catalog not ready');
            const next = await saveSourceBundle(catRef.current, data);
            catRef.current = next;
            setCat(next);
        });
        queue.current = run.catch(() => {});
        return run;
    }, []);

    /**
     * دریافت یک منبع. ترتیب مهم است:
     * ۱) اطلاعات منبع از سرور  ۲) فایل و عبارت‌های همه مدیاها  ۳) فقط در آخر ذخیره روی گوشی.
     * پس اگر وسط کار قطع شود منبع «دریافت‌شده» نمی‌شود و دوباره می‌توان تلاش کرد؛
     * و هر منبعِ دریافت‌شده کاملاً آفلاین قابل استفاده است. فایل‌هایی که قبلاً کامل آمده‌اند دوباره دانلود نمی‌شوند.
     * خروجی: { ok: true } یا { ok: false, reason: 'empty' } (منبع نه واژه دارد نه مدیا). در خطا throw می‌کند.
     */
    const downloadSource = useCallback(
        (sourceId, onProgress) => {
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
                        if (!(await loadLocal(id))) {
                            await downloadMedia(id, { onProgress: (p) => report((i + p) / total) });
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

    // به‌روزرسانی واژه‌ها و فهرست مدیای منابعِ دریافت‌شده (فقط با کشیدن صفحه به پایین؛ خودکار نیست).
    // فایل مدیای تازه‌اضافه‌شده در اولین پخش (با اینترنت) دانلود می‌شود.
    const refresh = useCallback(async () => {
        const ids = Object.keys(catRef.current?.index.downloaded ?? {}).map(Number);
        let ok = true;
        for (const id of ids) {
            try {
                await save(await fetchSourceBundle(id));
            } catch (e) {
                if (e?.message !== NOT_FOUND) ok = false; // منبعی که از سرور حذف شده نسخه محلی‌اش می‌ماند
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
        if (!cat) return base;

        const { index, bundles } = cat;
        const sources = Object.values(index.sources).sort(
            (a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id
        );
        const sm = new Map(sources.map((s) => [s.id, s]));
        const collections = Object.values(index.collections).sort((a, b) => a.id - b.id);

        // واژه‌ها و مدیاهای هر منبعِ دریافت‌شده (واژه با مثالِ همان منبع)
        const wordsBySource = new Map();
        const mediaBySource = new Map();
        for (const [key, b] of Object.entries(bundles)) {
            const sourceId = Number(key);
            const list = b.words.map((w) => ({
                id: w.id,
                en: w.en,
                fa: w.fa,
                sense: w.sense,
                level: w.level,
                example: w.example,
                exampleFa: w.exampleFa,
                sourceId,
                _pos: w.position ?? w.id,
            }));
            list.sort((a, c) => a._pos - c._pos || a.id - c.id);
            wordsBySource.set(sourceId, list);
            mediaBySource.set(sourceId, b.media);
        }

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
            collections,
            getSource: (id) => sm.get(id) ?? remoteRef.current.get(id),
            getWordsOfSource: (id) => wordsBySource.get(id) ?? [],
            getMediaOfSource: (id) => mediaBySource.get(id) ?? [],
            isDownloaded: (id) => !!index.downloaded[id],
        };
    }, [cat, downloadSource, refresh, registerRemote]);

    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);