import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FS from 'expo-file-system/legacy'; // SDK 54+: createDownloadResumable با گزارش پیشرفت
import { fetchMediaBundle } from './media';

// فایل‌ها در documentDirectory (پاک‌شدنی توسط سیستم نیستند). متن و اطلاعات مدیا در AsyncStorage.
// عمداً با خروج از حساب پاک نمی‌شوند: محتوا بین همه کاربران مشترک است و دانلودش سنگین.
const DIR = `${FS.documentDirectory}media/`;
const key = (id) => `media_cache_v1:${id}`;

export async function clearMediaCache() {
    try {
        const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('media_cache_v1:'));
        await AsyncStorage.multiRemove(keys);
    } catch {}
    await FS.deleteAsync(DIR, { idempotent: true }).catch(() => {});
}

const extOf = (path, fallback) => {
    const m = /\.([a-z0-9]{2,5})(?:\?|$)/i.exec(path ?? '');
    return m ? m[1].toLowerCase() : fallback;
};

// در رکورد فقط «نام فایل» ذخیره می‌شود؛ مسیر کامل در iOS بعد از آپدیت اپ عوض می‌شود
function toLocal(rec) {
    const thumbnailUrl = rec.media?.thumbnail_url ?? rec.thumbnail_url ?? null;
    return {
        media: rec.media,
        phrases: rec.phrases,
        url: DIR + rec.file,
        thumb: rec.thumb ? DIR + rec.thumb : null,
        thumbnail_url: thumbnailUrl,
    };
}

async function readRecord(id) {
    try {
        const raw = await AsyncStorage.getItem(key(id));
        if (!raw) return null;
        const rec = JSON.parse(raw);
        // Remove IDs from caches created before they moved to the collection.
        if (rec.media && 'wordIds' in rec.media) {
            const { wordIds, ...media } = rec.media;
            rec.media = media;
            await AsyncStorage.setItem(key(id), JSON.stringify(rec)).catch(() => {});
        }
        return rec;
    } catch {
        return null;
    }
}

const exists = async (name) => !!(await FS.getInfoAsync(DIR + name).catch(() => null))?.exists;
const removeFiles = (names) =>
    Promise.all(names.filter(Boolean).map((n) => FS.deleteAsync(DIR + n, { idempotent: true }).catch(() => {})));

// نسخه محلی (کاملاً آفلاین)؛ null = هنوز دانلود نشده یا فایلش از بین رفته
export async function loadLocal(id) {
    const rec = await readRecord(id);
    if (!rec || !rec.file || !(await exists(rec.file))) return null;
    if (rec.thumb && !(await exists(rec.thumb))) rec.thumb = null;
    return toLocal(rec);
}

// فقط عبارت‌های ذخیره‌شده (بدون بررسی فایل‌ها)؛ برای محاسبه امتیاز
export async function loadLocalPhrases(id) {
    return (await readRecord(id))?.phrases ?? [];
}

// Download a thumbnail without downloading the media file. Source bundles use
// this so their video covers remain available while the device is offline.
export async function cacheMediaThumbnail(id, thumbnailUrl) {
    if (!thumbnailUrl) return null;
    const old = await readRecord(id);
    if (old?.thumb && await exists(old.thumb)) return DIR + old.thumb;

    const { resolveMediaThumbnail } = await import('./media');
    const url = await resolveMediaThumbnail(thumbnailUrl);
    if (!url) return null;

    const stamp = Date.now();
    const thumb = await download(url, `${id}-${stamp}-thumb.${extOf(thumbnailUrl, 'jpg')}`);
    const rec = old
        ? { ...old, thumb, media: { ...old.media, thumbnail_url: thumbnailUrl } }
        : { v: 1, media: { id, thumbnail_url: thumbnailUrl }, phrases: [], file: null, thumb, downloadedAt: stamp };
    try {
        await AsyncStorage.setItem(key(id), JSON.stringify(rec));
    } catch (e) {
        await removeFiles([thumb]);
        throw e;
    }
    await removeFiles([old?.thumb]);
    return DIR + thumb;
}

// handle = { current } تا بیرون بتواند دانلود را لغو کند (cancelAsync)
async function download(url, name, { onProgress, handle } = {}) {
    await FS.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
    const dest = DIR + name;
    const task = FS.createDownloadResumable(url, dest, {}, (p) => {
        if (p.totalBytesExpectedToWrite > 0) onProgress?.(p.totalBytesWritten / p.totalBytesExpectedToWrite);
    });
    if (handle) handle.current = task;
    try {
        const res = await task.downloadAsync();
        // پاسخ خطا (مثلاً ۴۰۰ از storage) هم در فایل نوشته می‌شود؛ باید رد شود
        if (!res || res.status < 200 || res.status >= 300) throw new Error(`download failed: ${res?.status}`);
        return name;
    } catch (e) {
        await FS.deleteAsync(dest, { idempotent: true }).catch(() => {});
        throw e;
    } finally {
        if (handle) handle.current = null;
    }
}

/**
 * دانلود (یا دانلود مجدد) مدیا + کاور + متن از سرور و جایگزینی نسخه محلی.
 * فایل جدید با اسم جدید ذخیره می‌شود (آدرس پلیر عوض می‌شود و کش پلیر قدیمی استفاده نمی‌شود)؛
 * فقط بعد از موفقیت کامل، رکورد عوض و فایل قدیمی پاک می‌شود. اگر خطا بدهد، نسخه قبلی دست‌نخورده می‌ماند.
 */
export async function downloadMedia(id, { onProgress, handle } = {}) {
    const old = await readRecord(id);
    const b = await fetchMediaBundle(id); // اینجا اینترنت لازم است
    const stamp = Date.now();

    const file = await download(
        b.url,
        `${id}-${stamp}.${extOf(b.media.storage_path, b.media.type === 'audio' ? 'mp3' : 'mp4')}`,
        { onProgress, handle }
    );

    let thumb = null;
    if (b.thumb) {
        try {
            thumb = await download(b.thumb, `${id}-${stamp}-thumb.${extOf(b.media.thumbnail_url, 'jpg')}`);
        } catch {} // کاور اختیاری است
    }

    const { storage_path, ...media } = b.media; // مسیر فایل اصلی سرور لازم نیست؛ thumbnail_url آفلاین استفاده می‌شود
    const rec = { v: 1, media, phrases: b.phrases, file, thumb, downloadedAt: stamp };
    try {
        await AsyncStorage.setItem(key(id), JSON.stringify(rec));
    } catch (e) {
        await removeFiles([file, thumb]);
        throw e;
    }
    await removeFiles([old?.file, old?.thumb]);
    return toLocal(rec);
}