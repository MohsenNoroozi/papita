import { supabase } from './supabase';

const MARK = '/storage/v1/object/public/avatars/';

// مسیر داخل باکت avatars؛ برای آدرس بیرونی (مثل pravatar) null
export function avatarPath(value) {
    if (!value) return null;
    const i = value.indexOf(MARK);
    if (i >= 0) return value.slice(i + MARK.length).split('?')[0]; // آدرس کامل قدیمی
    if (/^https?:\/\//.test(value)) return null;
    return value;
}

// آدرس قابل نمایش با هاست همین کلاینت
export function resolveAvatarUrl(value) {
    if (!value) return null;
    const path = avatarPath(value);
    if (path) return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    return value;
}

export function resolveMediaUrl(value) {
    if (!value) return null;
    const bucket = 'media';
    const marker = `/storage/v1/object/`;
    const markerIndex = value.indexOf(marker);
    if (markerIndex >= 0) {
        const tail = value.slice(markerIndex + marker.length);
        const objectMarker = tail.startsWith('sign/') ? 'sign/' : tail.startsWith('public/') ? 'public/' : null;
        if (objectMarker) {
            const objectPath = tail.slice(objectMarker.length);
            const bucketPrefix = `${bucket}/`;
            const path = objectPath.startsWith(bucketPrefix) ? objectPath.slice(bucketPrefix.length) : objectPath;
            if (objectMarker === 'public/') return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
            return supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 6)
                .then(({ data, error }) => error ? null : data?.signedUrl);
        }
    }
    if (/^https?:\/\//.test(value)) return value;
    const path = value.startsWith(`${bucket}/`) ? value.slice(bucket.length + 1) : value;
    return supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 6)
        .then(({ data, error }) => error ? null : data?.signedUrl);
}
