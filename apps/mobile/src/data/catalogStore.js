import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

/**
 * فرمت ذخیره‌سازی روی گوشی: آرایه‌ای از collectionها، هر کدام با منابع خودش.
 *
 * [{ id, title, sources: [{
 *      id, title, position, imageUrl,
 *      words: [{ id, en, fa, sense, example, exampleFa, level, position }],
 *      media: [{ id, type, title, description, thumbnail_url, position }]
 * }] }]
 *
 * - منبعی که words و media هر دو خالی دارد «دریافت‌نشده» است (فقط عنوان/تصویر آن را می‌دانیم).
 * - هر collection در یک کلید جدا ذخیره می‌شود (collection_v1:<id>). هر دریافت فقط collection خودش
 *   را یک‌جا و اتمیک می‌نویسد، و حجم هر مقدار AsyncStorage (حدود ۲ مگابایت در اندروید) کوچک می‌ماند.
 * - منبعی که collection ندارد زیر collection فرضی {id: 0, title: 'سایر'} می‌رود.
 */
export const COLLECTION_PREFIX = 'collection_v1:';
const LEGACY_KEYS = ['catalog_v1', 'catalog_v2'];
const OTHER_COLLECTION = { id: 0, title: 'سایر' };
const keyOf = (id) => `${COLLECTION_PREFIX}${id}`;

export const hasContent = (source) => source.words.length > 0 || source.media.length > 0;

const isValid = (c) =>
    c &&
    typeof c.id === 'number' &&
    Array.isArray(c.sources) &&
    c.sources.every((s) => Array.isArray(s.words) && Array.isArray(s.media));

// همه collectionهای ذخیره‌شده (کاملاً آفلاین). خروجی همیشه آرایه است.
export async function loadCollections() {
    try {
        AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => {});
        const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(COLLECTION_PREFIX));
        if (keys.length === 0) return [];
        const pairs = await AsyncStorage.multiGet(keys);
        const out = [];
        const broken = [];
        for (const [k, v] of pairs) {
            try {
                const c = JSON.parse(v);
                if (isValid(c)) {
                    out.push(c);
                    continue;
                }
            } catch {}
            broken.push(k);
        }
        if (broken.length) AsyncStorage.multiRemove(broken).catch(() => {});
        return out.sort((a, b) => a.id - b.id);
    } catch {
        return [];
    }
}

// دریافت اطلاعات یک منبع از سرور (نیاز به اینترنت)؛ چیزی ذخیره نمی‌کند
export async function fetchSourceBundle(sourceId) {
    const { data, error } = await supabase.rpc('get_source_bundle', { p_source_id: sourceId });
    if (error) throw error;
    if (!data) throw new Error('source not found');
    return data;
}

/**
 * ادغام یک منبع دریافت‌شده در آرایه collectionها (تابع خالص، بدون ذخیره).
 * - collection موجود: منبع در لیست sources همان collection جایگزین/اضافه می‌شود،
 *   و فهرست سبک منابع دیگرِ آن (عنوان، تصویر، ترتیب) تازه می‌شود.
 * - collection جدید: به آرایه اضافه می‌شود.
 * - اگر منبع قبلاً زیر collection دیگری بوده، از آنجا برداشته می‌شود.
 * خروجی: { next, changed, removed }
 */
export function mergeSource(collections, data) {
    const sourceId = data.source.id;
    const col = data.collection ?? OTHER_COLLECTION;
    const changed = [];
    const removed = [];
    const next = [];

    for (const c of collections) {
        if (c.id === col.id) continue;
        if (!c.sources.some((s) => s.id === sourceId)) {
            next.push(c);
            continue;
        }
        const sources = c.sources.filter((s) => s.id !== sourceId);
        if (sources.some(hasContent)) {
            const updated = { ...c, sources };
            next.push(updated);
            changed.push(updated);
        } else {
            removed.push(c.id); // دیگر هیچ منبع دریافت‌شده‌ای ندارد
        }
    }

    const previous = new Map((collections.find((c) => c.id === col.id)?.sources ?? []).map((s) => [s.id, s]));
    const siblingIds = new Set(data.siblings.map((s) => s.id));

    // Keep the server thumbnail path in the catalog record. The source screen reads
    // this list offline, so it must not depend on a fresh media query.
    const sourceMedia = (data.media ?? []).map((media) => {
        const previousMedia = previous.get(sourceId)?.media?.find((item) => item.id === media.id);
        return {
            ...media,
            thumbnail_url: media.thumbnail_url ?? null,
            thumb: media.thumb ?? previousMedia?.thumb ?? null,
        };
    });

    const light = data.siblings.map((s) => {
        const prev = previous.get(s.id);
        return {
            id: s.id,
            title: s.title,
            position: s.position ?? 0,
            imageUrl: s.image_url ?? null,
            words: s.id === sourceId ? data.words : prev?.words ?? [],
            media: s.id === sourceId ? sourceMedia : prev?.media ?? [],
        };
    });
    // منبع دریافت‌شده‌ای که دیگر در فهرست سرور نیست، نسخه محلی‌اش را نگه می‌دارد
    const kept = [...previous.values()].filter((s) => hasContent(s) && !siblingIds.has(s.id));

    const merged = {
        id: col.id,
        title: col.title,
        sources: [...light, ...kept].sort((a, b) => a.position - b.position || a.id - b.id),
    };
    next.push(merged);
    changed.push(merged);
    next.sort((a, b) => a.id - b.id);
    return { next, changed, removed };
}

// ادغام + ذخیره (اول نوشتن، بعد پاک‌کردن)؛ خروجی: آرایه جدید collectionها
export async function saveSourceBundle(collections, data) {
    const { next, changed, removed } = mergeSource(collections, data);
    await AsyncStorage.multiSet(changed.map((c) => [keyOf(c.id), JSON.stringify(c)]));
    if (removed.length) await AsyncStorage.multiRemove(removed.map(keyOf)).catch(() => {});
    return next;
}
