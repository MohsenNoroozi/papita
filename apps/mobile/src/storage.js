import AsyncStorage from '@react-native-async-storage/async-storage';

export const EPOCH = '1970-01-01T00:00:00Z';

// پیشرفت هر منبع در یک کلید جدا: progress:v1:source:<id> = { word_stat, phrase_stat }
export const PROGRESS_PREFIX = 'progress:v1:source:';

const SEEN_KEY = 'seen_v1';
const OUTBOX_KEY = 'outbox_v2'; // { 'w:<wordId>' | 'p:<phraseId>': u }
const SINCE_KEY = 'progress_since_v1';
const LEGACY_PROGRESS_KEY = 'progress_v1';
const LEGACY_OUTBOX_KEY = 'outbox_v1';

// همه داده‌های وابسته به کاربر و کاتالوگ (برای خروج از حساب یا عوض شدن کاربر)
const ALL_KEYS = [
    LEGACY_PROGRESS_KEY,
    LEGACY_OUTBOX_KEY,
    SEEN_KEY,
    OUTBOX_KEY,
    SINCE_KEY,
    'settings_v1',
    'catalog_v1',
    'catalog_v2',
    'profile_v1',
];

// collectionهای دارای منبع دریافت‌شده هر کدام در یک کلید جدا (collection_v1:<id>) ذخیره می‌شوند
const COLLECTION_PREFIX = 'collection_v1:';
const MEDIA_PREFIX = 'media_cache_v1:';

const parse = (raw, fallback) => {
    try {
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
};

export async function wipeLocal() {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const prefixed = keys.filter((k) =>
            [PROGRESS_PREFIX, COLLECTION_PREFIX, MEDIA_PREFIX].some((p) => k.startsWith(p))
        );
        await AsyncStorage.multiRemove([...ALL_KEYS, ...prefixed]);
    } catch {}
}

// خروجی: { [sourceId]: { word_stat, phrase_stat } }
export async function loadProgressSources() {
    try {
        const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PROGRESS_PREFIX));
        if (keys.length === 0) return {};
        const pairs = await AsyncStorage.multiGet(keys);
        const out = {};
        for (const [key, raw] of pairs) {
            const data = parse(raw, null);
            if (!data) continue;
            out[key.slice(PROGRESS_PREFIX.length)] = {
                word_stat: data.word_stat ?? {},
                phrase_stat: data.phrase_stat ?? {},
            };
        }
        return out;
    } catch {
        return {};
    }
}

// entries: [[sourceId, { word_stat, phrase_stat }]]؛ در خطا throw می‌کند
export async function saveProgressSources(entries) {
    if (entries.length === 0) return;
    await AsyncStorage.multiSet(
        entries.map(([id, data]) => [`${PROGRESS_PREFIX}${id}`, JSON.stringify(data)])
    );
}

// داده‌های ساختار قدیمی؛ null = چیزی برای مهاجرت نیست
export async function loadLegacyProgress() {
    const [[, progress], [, outbox]] = await AsyncStorage.multiGet([LEGACY_PROGRESS_KEY, LEGACY_OUTBOX_KEY]);
    if (!progress && !outbox) return null;
    return { progress: parse(progress, {}), outbox: parse(outbox, {}) };
}

export const removeLegacyProgress = () =>
    AsyncStorage.multiRemove([LEGACY_PROGRESS_KEY, LEGACY_OUTBOX_KEY]);

// wordId → sourceId از روی منابع دریافت‌شده (برای مهاجرت، قبل از بالا آمدن CatalogProvider)
export async function loadWordSourceIndex() {
    const index = new Map();
    try {
        const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(COLLECTION_PREFIX));
        const pairs = keys.length ? await AsyncStorage.multiGet(keys) : [];
        const sources = pairs
            .flatMap(([, raw]) => parse(raw, null)?.sources ?? [])
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
        for (const s of sources) {
            for (const w of s.words ?? []) {
                if (!index.has(w.id)) index.set(w.id, s.id);
            }
        }
    } catch {}
    return index;
}

export async function loadSeen() {
    try {
        return parse(await AsyncStorage.getItem(SEEN_KEY), {});
    } catch {
        return {};
    }
}

export async function saveSeen(seen) {
    try {
        await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch (e) {
        console.warn('save seen failed', e);
    }
}

export async function clearSeen() {
    try {
        await AsyncStorage.removeItem(SEEN_KEY);
    } catch {}
}

// صف تغییرات ارسال‌نشده + نشانه آخرین sync پیشرفت
export async function loadSync() {
    try {
        const [o, s] = await Promise.all([
            AsyncStorage.getItem(OUTBOX_KEY),
            AsyncStorage.getItem(SINCE_KEY),
        ]);
        return { outbox: parse(o, {}), since: s || EPOCH };
    } catch {
        return { outbox: {}, since: EPOCH };
    }
}

// در خطا throw می‌کند (مهاجرت به نتیجه نیاز دارد)
export const writeOutbox = (outbox) => AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
export const saveOutbox = (outbox) => writeOutbox(outbox).catch(() => {});

export const saveSince = (since) => AsyncStorage.setItem(SINCE_KEY, since).catch(() => {});

export async function inspectStorage() {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const stores = await AsyncStorage.multiGet(keys);
        const result = Object.fromEntries(stores.map(([key, value]) => [key, parse(value, value)]));
        console.log('AsyncStorage:\n', JSON.stringify(result, null, 4));
    } catch (error) {
        console.error(error);
    }
}
