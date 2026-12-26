import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import {
    EPOCH,
    loadProgressSources,
    saveProgressSources,
    loadLegacyProgress,
    removeLegacyProgress,
    loadWordSourceIndex,
    loadSeen,
    saveSeen,
    clearSeen,
    loadSync,
    saveOutbox,
    writeOutbox,
    saveSince,
} from '@/storage';
import { createProgressStore, UNKNOWN_SOURCE } from '@/lib/progressStore';
import { createScoreQueue } from '@/lib/scoreQueue';
import { clampScore } from '@/lib/score';
import { startEntry } from '@/leitner';

const DAY_MS = 24 * 60 * 60 * 1000;
const SYNC_DELAY_MS = 3000; // چند ثانیه بعد از آخرین تغییر، به سرور فرستاده می‌شود
const VIEWS_FLUSH_MS = 5000; // مشاهده‌ها دسته‌ای و حداکثر هر ۵ ثانیه ذخیره می‌شوند
const WORD_SCORES = ['q1', 'q2', 'q3', 'q4'];
const PHRASE_SCORES = ['q1', 'q2'];
const Ctx = createContext(null);

const outboxKey = (type, id) => `${type === 'word' ? 'w' : 'p'}:${id}`;
const inBox = (stat) => stat?.box != null;
// Keep a reactive index of personal levels for list filters.
function updatePersonalLevels(previous, changes) {
    const next = { ...previous };
    for (const [id, level] of changes) {
        if (level == null) delete next[id];
        else next[id] = level;
    }
    return next;
}
const pickScores = (from, names) =>
    Object.fromEntries(names.filter((n) => from?.[n] != null).map((n) => [n, from[n]]));
// واژه بیرون از جعبه: box/due ندارد ولی امتیازهایش می‌ماند
const withoutBox = (stat) => {
    const { box, due, ...rest } = stat;
    return rest;
};

// نمای «فقط واژه‌های داخل جعبه» که بقیه اپ استفاده می‌کند
function boxedView(store) {
    const view = {};
    for (const id of store.ids('word')) {
        const stat = store.get('word', id);
        if (inBox(stat)) view[id] = stat;
    }
    return view;
}

// انتقال progress_v1 و outbox_v1 به ساختار جدید (اگر وسط کار قطع شود، دوباره اجرا می‌شود)
async function migrateLegacy(store, outbox, index) {
    const legacy = await loadLegacyProgress();
    if (!legacy) return;

    const add = (id, stat) => {
        const current = store.get('word', id);
        if (!current || current.u < stat.u) store.set('word', id, stat, index.get(Number(id)));
        // همه موارد یک بار ارسال می‌شوند تا سرور هم source_id را بگیرد (u تغییر نمی‌کند)
        outbox[outboxKey('word', id)] = store.get('word', id).u;
    };

    for (const [id, e] of Object.entries(legacy.progress)) {
        add(id, { box: e.box, due: e.due, u: e.u ?? 1 });
    }
    for (const [id, ch] of Object.entries(legacy.outbox)) {
        if (ch.deleted) add(id, { u: ch.u ?? 1 }); // حذف ارسال‌نشده
    }

    await saveProgressSources(store.flush());
    await writeOutbox(outbox);
    await removeLegacyProgress();
}

export function ProgressProvider({ children }) {
    const [progress, setProgress] = useState({});
    const [seen, setSeen] = useState({});
    const [ready, setReady] = useState(false);
    const [wordScoreVersion, setWordScoreVersion] = useState(0);
    const [wordLevelVersion, setWordLevelVersion] = useState(0);
    const [personalLevels, setPersonalLevels] = useState({});

    const storeRef = useRef(createProgressStore());
    const viewRef = useRef({});
    const seenRef = useRef({});
    const indexRef = useRef(new Map()); // wordId → sourceId
    const outboxRef = useRef({});
    const sinceRef = useRef(EPOCH);
    const syncing = useRef(null);
    const timer = useRef(null);
    const syncNowRef = useRef(null);
    const readyRef = useRef(false);
    const persistenceRef = useRef(Promise.resolve(true));
    const flushRef = useRef(null);
    const queueRef = useRef(null);
    // اشتراک تغییرات آمار: فقط مشترک‌ها (مثل badge امتیاز) رندر می‌شوند، نه همه مصرف‌کننده‌های context
    const statsVersion = useRef(0);
    const statsListeners = useRef(new Set());
    const notifyStats = useCallback(() => {
        statsVersion.current += 1;
        statsListeners.current.forEach((listener) => listener());
    }, []);
    const subscribeStats = useCallback((listener) => {
        statsListeners.current.add(listener);
        return () => statsListeners.current.delete(listener);
    }, []);
    const getStatsVersion = useCallback(() => statsVersion.current, []);
    queueRef.current ??= createScoreQueue((items) => flushRef.current(items));
    // صف جدا برای مشاهده‌ها: حین پخش مدیا، نه ذخیره‌ی پشت‌سرهم داریم و نه درخواست شبکه
    const viewQueueRef = useRef(null);
    viewQueueRef.current ??= createScoreQueue(
        (items) => flushRef.current(items, { sync: false }),
        VIEWS_FLUSH_MS,
        false
    );

    const persist = useCallback(() => {
        const entries = JSON.parse(JSON.stringify(storeRef.current.flush()));
        persistenceRef.current = persistenceRef.current.then(() => saveProgressSources(entries)).then(
            () => true,
            (e) => {
                console.warn('save failed', e);
                return false;
            }
        );
        return persistenceRef.current;
    }, []);

    useEffect(() => {
        (async () => {
            const [sources, s, sy, index] = await Promise.all([
                loadProgressSources(),
                loadSeen(),
                loadSync(),
                loadWordSourceIndex(),
            ]);
            const store = createProgressStore(sources);
            storeRef.current = store;
            setPersonalLevels(updatePersonalLevels({}, store.ids('word').map((id) => [
                id, store.get('word', id)?.personal_level,
            ])));
            outboxRef.current = sy.outbox;
            sinceRef.current = sy.since;
            indexRef.current = index;
            try {
                await migrateLegacy(store, outboxRef.current, index);
            } catch (e) {
                console.warn('progress migration failed:', e); // داده قدیمی می‌ماند؛ اجرای بعدی دوباره
            }

            viewRef.current = boxedView(store);
            seenRef.current = s;
            setProgress(viewRef.current);
            setSeen(s);
            readyRef.current = true;
            setReady(true);
        })();
        // هنگام خروج از حساب صف دور ریخته می‌شود تا بعد از wipeLocal چیزی نوشته نشود
        const queue = queueRef.current;
        const viewQueue = viewQueueRef.current;
        return () => {
            clearTimeout(timer.current);
            queue.clear();
            viewQueue.clear();
        };
    }, []);

    const getProgress = useCallback(() => viewRef.current, []);
    const getSeen = useCallback(() => seenRef.current, []);
    // store قابل‌تغییر است؛ هویت این getterها با تغییر داده عوض می‌شود تا هر memo (دستی یا React Compiler)
    // که به آن‌ها وابسته است دوباره حساب شود. version باید داخل خود memo استفاده شود، وگرنه Compiler حذفش می‌کند.
    const getWordStat = useMemo(
        () => Object.assign((id) => storeRef.current.get('word', id), { version: wordLevelVersion }),
        [wordLevelVersion] // تغییر personal_level
    );
    const getPhraseStat = useCallback((id) => storeRef.current.get('phrase', id), []);

    // امتیاز فعلی عبارت، با احتساب مقداری که هنوز در صف ذخیره است
    const getPhraseScore = useCallback((id, field) => {
        const stored = storeRef.current.get('phrase', id)?.[field];
        const queued = queueRef.current.peek('phrase', id, field);
        if (queued == null) return stored;
        return stored == null ? queued : Math.max(stored, queued);
    }, []);

    /**
     * تنها مسیر تغییر پیشرفت: ذخیره محلی + ثبت در صف ارسال + زمان‌بندی sync
     * changes: [{ type: 'word'|'phrase', id, sourceId?, update(old, now) => stat }]
     * u همیشه همین‌جا به زمان فعلی تغییر می‌کند
     * sync=false: فقط ذخیره محلی؛ ارسال با sync بعدی (تغییر دیگر، رفتن به پس‌زمینه یا اجرای بعدی)
     */
    const commit = useCallback(
        (changes, { sync = true } = {}) => {
            if (changes.length === 0) return;
            const now = Date.now();
            const store = storeRef.current;
            let view = viewRef.current;
            let boxChanged = false;
            let scoresChanged = false;
            let levelsChanged = false;
            const levelChanges = [];

            for (const { type, id, sourceId, moveToSource, update } of changes) {
                const old = store.get(type, id);
                const stat = { ...update(old ?? {}, now), u: now };
                let sid = sourceId;
                if (type === 'word') {
                    const current = store.sourceOf('word', id);
                    // واژه فقط یک وضعیت دارد: اگر از قبل منبعی دارد همان‌جا می‌ماند
                    sid = (moveToSource && sourceId) || current || sourceId || indexRef.current.get(Number(id)) || UNKNOWN_SOURCE;
                }
                store.set(type, id, stat, sid);
                if (type === 'word' && old?.personal_level !== stat.personal_level) {
                    levelsChanged = true;
                    levelChanges.push([id, stat.personal_level]);
                }
                if (type === 'word' && WORD_SCORES.some((field) => old?.[field] !== stat[field])) {
                    scoresChanged = true;
                }
                outboxRef.current[outboxKey(type, id)] = now;

                if (type !== 'word' || (!inBox(old) && !inBox(stat))) continue;
                if (view === viewRef.current) view = { ...view };
                if (inBox(stat)) view[id] = stat;
                else delete view[id];
                if (old?.box !== stat.box || old?.due !== stat.due) boxChanged = true;
            }

            viewRef.current = view;
            // ثبت امتیاز/مشاهده چیزی را روی صفحه عوض نمی‌کند، پس رندر اضافه نداریم
            if (boxChanged) setProgress(view);
            if (scoresChanged) setWordScoreVersion((v) => v + 1);
            if (levelsChanged) {
                setPersonalLevels((previous) => updatePersonalLevels(previous, levelChanges));
                setWordLevelVersion((v) => v + 1);
            }
            notifyStats();
            const saved = persist();
            saveOutbox(outboxRef.current);
            if (sync) {
                clearTimeout(timer.current);
                timer.current = setTimeout(() => syncNowRef.current?.(), SYNC_DELAY_MS);
            }
            return saved;
        },
        [persist, notifyStats]
    );

    const commitWords = useCallback(
        (ids, update) => commit(ids.map((id) => ({ type: 'word', id, update }))),
        [commit]
    );

    const setEntry = useCallback(
        (id, entry) => commitWords([id], (old) => ({ ...old, ...entry })),
        [commitWords]
    );

    const setPersonalLevel = useCallback((id, level, sourceId) => {
        if (!readyRef.current || !Number.isInteger(level) || level < 0 || level > 6) return;
        if (storeRef.current.get('word', id)?.personal_level === level) return;
        return commit([{
            type: 'word', id, sourceId, moveToSource: true,
            update: (old) => ({ ...old, personal_level: level }),
        }]);
    }, [commit]);

    // واژه‌هایی که کاربر می‌داند مستقیماً یادگرفته‌شده ثبت می‌شوند.
    const markMastered = useCallback(
        (ids) =>
            commitWords(
                ids.filter((id) => viewRef.current[id]?.box !== 6),
                (old) => ({ ...old, box: 6, due: null })
            ),
        [commitWords]
    );

    // انتقال کلمه‌ها به جعبه ۱ (کلمه‌هایی که از قبل در جعبه‌اند دست نمی‌خورند)
    const addToBox1 = useCallback(
        (ids) =>
            commitWords(
                ids.filter((id) => !viewRef.current[id]),
                (old, now) => ({ ...old, ...startEntry(now) })
            ),
        [commitWords]
    );

    // بازگرداندن هر واژه به جعبه ۱، حتی اگر قبلاً در جعبه‌ای دیگر یا جعبه ۵ باشد.
    const resetToBox1 = useCallback(
        (ids) => {
            const entry = startEntry(Date.now());
            const changed = ids.filter((id) => {
                const cur = viewRef.current[id];
                return !(cur?.box === entry.box && cur?.due === entry.due);
            });
            commitWords(changed, (old) => ({ ...old, ...entry }));
        },
        [commitWords]
    );

    // حذف کلمه‌ها از همه جعبه‌ها (امتیاز آزمون‌ها می‌ماند)
    const removeFromBoxes = useCallback(
        (ids) => commitWords(ids.filter((id) => viewRef.current[id]), withoutBox),
        [commitWords]
    );

    // نوشتن صف: فقط مقدارهای بیشتر از مقدار ذخیره‌شده، همه در یک بار ذخیره
    flushRef.current = (items, options) => {
        if (!readyRef.current) return false;
        const changes = new Map();
        for (const { type, sourceId, id, field, value } of items) {
            const old = storeRef.current.get(type, id);
            if (old?.[field] != null && value <= old[field]) continue;
            const key = `${type}:${id}`;
            if (!changes.has(key)) changes.set(key, { type, id, sourceId, fields: {} });
            changes.get(key).fields[field] = value;
        }
        commit(
            [...changes.values()].map(({ type, id, sourceId, fields }) => ({
                type,
                id,
                sourceId,
                update: (old) => ({ ...(type === 'phrase' ? { views: 0 } : null), ...old, ...fields }),
            })),
            options
        );
        return true;
    };

    /**
     * ثبت امتیاز (غیرهم‌زمان، با debounce). فقط اگر از مقدار قبلی بیشتر باشد ذخیره می‌شود.
     * statType: 'word_stat' | 'phrase_stat'
     * field: 'q1'..'q4' (۰ تا ۱۰۰)
     */
    const saveScore = useCallback((statType, sourceId, id, field, score) => {
        if (id == null || !Number.isFinite(score)) return;
        queueRef.current.push({
            type: statType === 'phrase_stat' ? 'phrase' : 'word',
            sourceId,
            id,
            field,
            value: clampScore(score),
        });
    }, []);

    // امتیاز واژه پس از ذخیره محلی از همان وضعیت ذخیره‌شده خوانده می‌شود.
    const saveWordScore = useCallback(async (sourceId, id, field, score) => {
        if (!readyRef.current || id == null || !WORD_SCORES.includes(field) || !Number.isFinite(score)) return;
        const old = storeRef.current.get('word', id)?.[field];
        const value = clampScore(score);
        if (old == null || value > old) {
            const saved = await commit([{
                type: 'word', id, sourceId,
                update: (stat) => ({ ...stat, [field]: value }),
            }]);
            if (!saved) return;
        } else if (!(await persistenceRef.current)) {
            return;
        }
        return storeRef.current.get('word', id)?.[field];
    }, [commit]);

    // views = تعداد کل؛ مقدار null/ثبت‌نشده صفر حساب می‌شود. فقط در حافظه، بدون I/O و رندر
    const recordPhraseView = useCallback((phraseId, sourceId) => {
        if (phraseId == null) return;
        const current =
            viewQueueRef.current.peek('phrase', phraseId, 'views') ??
            storeRef.current.get('phrase', phraseId)?.views ??
            0;
        viewQueueRef.current.push({ type: 'phrase', sourceId, id: phraseId, field: 'views', value: current + 1 });
    }, []);

    // بعد از آماده‌شدن کاتالوگ: واژه‌هایی که منبعشان معلوم نبود به منبع خودشان منتقل می‌شوند
    const registerWordSources = useCallback(
        (index) => {
            indexRef.current = index;
            const store = storeRef.current;
            let moved = false;
            for (const id of store.ids('word')) {
                if (store.sourceOf('word', id) !== UNKNOWN_SOURCE || !index.get(id)) continue;
                const stat = store.get('word', id);
                store.set('word', id, stat, index.get(id));
                outboxRef.current[outboxKey('word', id)] = stat.u;
                moved = true;
            }
            if (!moved) return;
            persist();
            saveOutbox(outboxRef.current);
        },
        [persist]
    );

    // ثبت اینکه این کلمه‌ها در یک دسته یادگیری به کاربر نشان داده شدند (فقط محلی؛ sync نمی‌شود)
    const markSeen = useCallback((ids) => {
        if (!ids || ids.length === 0) return;
        const now = Date.now();
        const next = { ...seenRef.current };
        for (const id of ids) {
            next[id] = { n: (next[id]?.n ?? 0) + 1, at: now };
        }
        seenRef.current = next;
        setSeen(next);
        saveSeen(next);
    }, []);

    // فقط برای تست: همه سررسیدها را n روز جلو می‌آورد
    const shiftDays = useCallback(
        (days) =>
            commitWords(Object.keys(viewRef.current), (old) => ({
                ...old,
                due: old.due == null ? null : old.due - days * DAY_MS,
            })),
        [commitWords]
    );

    // فقط برای تست: پاک کردن همه پیشرفت‌ها و امتیازها (روی سرور هم پاک می‌شود)
    const reset = useCallback(() => {
        const store = storeRef.current;
        queueRef.current.clear();
        viewQueueRef.current.clear();
        seenRef.current = {};
        setSeen({});
        clearSeen();
        commit([
            ...store.ids('word').map((id) => ({ type: 'word', id, update: (old) => (
                    'personal_level' in old ? { personal_level: old.personal_level } : {}
                ) })),
            ...store.ids('phrase').map((id) => ({
                type: 'phrase',
                id,
                sourceId: store.sourceOf('phrase', id),
                update: () => ({ views: 0 }),
            })),
        ]);
    }, [commit]);

    // ---------- sync با سرور ----------
    const buildPayload = (sent) => {
        const store = storeRef.current;
        const words = [];
        const phrases = [];
        for (const key of Object.keys(sent)) {
            const [kind, id] = key.split(':');
            const type = kind === 'w' ? 'word' : 'phrase';
            const stat = store.get(type, id);
            if (!stat) continue;
            const base = {
                sourceId: store.sourceOf(type, id) || null,
                u: stat.u,
                clientUpdatedMs: stat.u,
            };
            const scores = (names) => Object.fromEntries(names.map((n) => [n, stat[n] ?? null]));
            if (type === 'word') {
                words.push({
                    ...base,
                    wordId: Number(id),
                    box: stat.box ?? null,
                    due: stat.due ?? null,
                    deleted: !inBox(stat),
                    ...('personal_level' in stat ? { personal_level: stat.personal_level } : {}),
                    ...scores(WORD_SCORES),
                });
            } else {
                phrases.push({ ...base, phraseId: Number(id), views: stat.views ?? 0, ...scores(PHRASE_SCORES) });
            }
        }
        return { words, phrases };
    };

    // اعمال تغییرات سرور؛ نسخه جدیدتر (u بزرگ‌تر) برنده است
    const applyRemote = (wordChanges, phraseChanges) => {
        const store = storeRef.current;
        let view = viewRef.current;
        let scoresChanged = false;
        let levelsChanged = false;
        const levelChanges = [];

        for (const c of wordChanges) {
            const local = store.get('word', c.wordId);
            if (c.u <= (local?.u ?? 0)) continue;
            const stat = {
                ...(c.deleted ? {} : { box: c.box, due: c.due }),
                ...pickScores(c, WORD_SCORES),
                ...('personal_level' in c ? { personal_level: c.personal_level } : {}),
                u: c.u,
            };
            const sid = c.sourceId || store.sourceOf('word', c.wordId) || indexRef.current.get(c.wordId);
            store.set('word', c.wordId, stat, sid || UNKNOWN_SOURCE);
            if (local?.personal_level !== stat.personal_level) {
                levelsChanged = true;
                levelChanges.push([c.wordId, stat.personal_level]);
            }
            if (WORD_SCORES.some((field) => local?.[field] !== stat[field])) scoresChanged = true;

            if (!inBox(local) && !inBox(stat)) continue;
            if (view === viewRef.current) view = { ...view };
            if (inBox(stat)) view[c.wordId] = stat;
            else delete view[c.wordId];
        }

        for (const c of phraseChanges) {
            if (c.u <= (store.get('phrase', c.phraseId)?.u ?? 0)) continue;
            store.set(
                'phrase',
                c.phraseId,
                { u: c.u, views: c.views ?? 0, ...pickScores(c, PHRASE_SCORES) },
                c.sourceId ?? undefined
            );
        }

        if (view !== viewRef.current) {
            viewRef.current = view;
            setProgress(view);
        }
        if (scoresChanged) setWordScoreVersion((v) => v + 1);
        if (levelsChanged) {
            setPersonalLevels((previous) => updatePersonalLevels(previous, levelChanges));
            setWordLevelVersion((v) => v + 1);
        }
        if (wordChanges.length || phraseChanges.length) notifyStats();
        persist();
    };

    const doSync = async () => {
        try {
            const sent = { ...outboxRef.current };
            const { words, phrases } = buildPayload(sent);
            const { data, error } = await supabase.rpc('sync_progress', {
                changes: words,
                phrase_changes: phrases,
                since: sinceRef.current,
            });
            if (error) throw error;

            applyRemote(data.changes ?? [], data.phraseChanges ?? []);

            // فقط مواردی که همان نسخه ارسال‌شده‌اند از صف پاک شوند
            for (const [key, u] of Object.entries(sent)) {
                if (outboxRef.current[key] === u) delete outboxRef.current[key];
            }
            saveOutbox(outboxRef.current);
            sinceRef.current = data.nextSince;
            saveSince(data.nextSince);
            return true;
        } catch (e) {
            console.warn('progress sync failed:', e?.message ?? e);
            return false; // آفلاین یا خطا: صف می‌ماند و بعداً ارسال می‌شود
        }
    };

    // اگر sync در جریان باشد همان را برمی‌گرداند. خروجی: true = موفق
    const syncNow = useCallback(() => {
        queueRef.current.flush(); // امتیازهای در صف هم همراه همین sync بروند
        viewQueueRef.current.flush();
        if (!syncing.current) {
            syncing.current = doSync().finally(() => {
                syncing.current = null;
            });
        }
        return syncing.current;
    }, []);
    syncNowRef.current = syncNow;

    const pendingCount = useCallback(() => Object.keys(outboxRef.current).length, []);

    useEffect(() => {
        if (!ready) return;
        syncNow(); // بعد از بارگذاری
        const sub = AppState.addEventListener('change', (s) => {
            if (s === 'active' || s === 'background') syncNow();
        });
        return () => sub.remove();
    }, [ready, syncNow]);

    return (
        <Ctx.Provider
            value={{
                progress,
                seen,
                ready,
                wordScoreVersion,
                wordLevelVersion,
                personalLevels,
                setPersonalLevel,
                getProgress,
                getSeen,
                getWordStat,
                getPhraseStat,
                subscribeStats,
                getStatsVersion,
                getPhraseScore,
                setEntry,
                addToBox1,
                resetToBox1,
                markMastered,
                removeFromBoxes,
                saveScore,
                saveWordScore,
                recordPhraseView,
                registerWordSources,
                markSeen,
                shiftDays,
                reset,
                syncNow,
                pendingCount,
            }}
        >
            {children}
        </Ctx.Provider>
    );
}

export const useProgress = () => useContext(Ctx);