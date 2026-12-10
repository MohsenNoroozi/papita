import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

// ساختار ذخیره‌سازی روی گوشی:
//   catalog_v2        ← ایندکس: collectionهای دارای منبع دریافت‌شده، فهرست سبک منابع آن‌ها
//                       (id, title, image_url) و نقشه downloaded { [sourceId]: زمان دریافت }
//   source_v1:<id>    ← اطلاعات کامل هر منبع دریافت‌شده (واژه‌ها و مدیاها)، هر منبع در یک کلید جدا
//                       تا حجم یک مقدار AsyncStorage (محدودیت حدود ۲ مگابایت در اندروید) زیاد نشود
const INDEX_KEY = 'catalog_v2';
const LEGACY_KEY = 'catalog_v1'; // نسخه قدیمی (همه منابع برای همه کاربران)؛ دیگر استفاده نمی‌شود
export const SOURCE_PREFIX = 'source_v1:';
const sourceKey = (id) => `${SOURCE_PREFIX}${id}`;

const emptyIndex = () => ({ collections: {}, sources: {}, downloaded: {} });
const emptyCat = () => ({ index: emptyIndex(), bundles: {} });

// نسخه ذخیره‌شده روی گوشی (کاملاً آفلاین)
export async function loadCatalog() {
    try {
        AsyncStorage.removeItem(LEGACY_KEY).catch(() => {});
        const raw = await AsyncStorage.getItem(INDEX_KEY);
        if (!raw) return emptyCat();

        const index = { ...emptyIndex(), ...JSON.parse(raw) };
        const ids = Object.keys(index.downloaded);
        const pairs = ids.length ? await AsyncStorage.multiGet(ids.map(sourceKey)) : [];

        const bundles = {};
        let dirty = false;
        for (const [k, v] of pairs) {
            const id = k.slice(SOURCE_PREFIX.length);
            try {
                const b = v ? JSON.parse(v) : null;
                if (b && Array.isArray(b.words) && Array.isArray(b.media)) {
                    bundles[id] = b;
                    continue;
                }
            } catch {}
            // فایل منبع خراب یا گم‌شده: دوباره باید دریافت شود
            delete index.downloaded[id];
            dirty = true;
        }
        if (dirty) await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index)).catch(() => {});
        return { index, bundles };
    } catch {
        return emptyCat();
    }
}

// دریافت اطلاعات یک منبع از سرور (نیاز به اینترنت). خروجی: خروجی RPC بدون هیچ ذخیره‌ای
export async function fetchSourceBundle(sourceId) {
    const { data, error } = await supabase.rpc('get_source_bundle', { p_source_id: sourceId });
    if (error) throw error;
    if (!data) throw new Error('source not found');
    return data;
}

// ذخیره اطلاعات منبع روی گوشی و برگرداندن catalog جدید.
// اول فایل منبع نوشته می‌شود و بعد ایندکس؛ پس منبعی که فقط نیمه‌کاره نوشته شده «دریافت‌شده» حساب نمی‌شود.
export async function saveSourceBundle(cat, data) {
    const id = data.source.id;
    const now = Date.now();
    const bundle = { source: data.source, words: data.words, media: data.media, savedAt: now };
    await AsyncStorage.setItem(sourceKey(id), JSON.stringify(bundle));

    const index = {
        collections: { ...cat.index.collections },
        sources: { ...cat.index.sources },
        downloaded: { ...cat.index.downloaded, [id]: now },
    };

    if (data.collection) index.collections[data.collection.id] = data.collection;

    const collectionId = data.source.collectionId;
    if (collectionId != null) {
        // منابعی که از collection حذف شده‌اند و دریافت نشده‌اند از فهرست سبک پاک شوند
        const keep = new Set(data.siblings.map((s) => s.id));
        for (const s of Object.values(index.sources)) {
            if (s.collectionId === collectionId && !keep.has(s.id) && !index.downloaded[s.id]) {
                delete index.sources[s.id];
            }
        }
    }
    for (const s of data.siblings) index.sources[s.id] = s;
    index.sources[id] = data.source;

    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
    return { index, bundles: { ...cat.bundles, [id]: bundle } };
}