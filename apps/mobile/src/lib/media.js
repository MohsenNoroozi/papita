import { supabase } from './supabase';

const BUCKET = 'media'; // باکت خصوصی؛ برای پخش باید signed URL گرفت
const SIGN_SECONDS = 60 * 60 * 6;

// مقدار ستون storage_path / thumbnail_url: مسیر داخل باکت یا آدرس کامل
async function resolveUrl(value) {
    if (!value) return null;
    if (/^https?:\/\//.test(value)) return value;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(value, SIGN_SECONDS);
    if (error) throw error;
    return data.signedUrl;
}

// content = {version, sentences:[{id, position, text, translations:{fa}}]}
// جمله‌های یک phrase به هم پیوسته می‌شوند (انگلیسی و فارسی جدا)
export function toPhrase(row) {
    const sentences = [...(row.content?.sentences ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    return {
        id: row.id,
        startMs: row.start_ms,
        endMs: row.end_ms,
        isInstruction: row.is_instruction,
        // isFeatured is stored on each sentence in content.sentences, not on the
        // phrase content object. Keep the sentence metadata for quiz selection.
        sentences,
        isFeatured: sentences.some((sentence) => sentence.isFeatured === true),
        en: sentences.map((s) => s.text).filter(Boolean).join(' '),
        fa: sentences.map((s) => s.translations?.fa).filter(Boolean).join(' '),
    };
}

export async function fetchMediaBundle(mediaId) {
    const [m, p] = await Promise.all([
        supabase
            .from('media')
            .select('id,source_id,type,title,description,storage_path,thumbnail_url')
            .eq('id', mediaId)
            .is('deleted_at', null)
            .single(),
        supabase
            .from('phrases')
            .select('id,start_ms,end_ms,content,is_instruction')
            .eq('media_id', mediaId)
            .is('deleted_at', null)
            .order('start_ms'),
    ]);
    if (m.error) throw m.error;
    if (p.error) throw p.error;

    const [url, thumb] = await Promise.all([
        resolveUrl(m.data.storage_path),
        resolveUrl(m.data.thumbnail_url).catch(() => null), // نبودن کاور نباید صفحه را خراب کند
    ]);
    if (!url) throw new Error('media has no storage_path');

    return {
        media: m.data,
        phrases: p.data.map(toPhrase).filter((x) => x.endMs > x.startMs),
        url,
        thumb,
    };
}

// آدرس نمایشی بندانگشتی برای فهرست منبع؛ thumbnail_url ممکن است مسیر باکت خصوصی باشد.
export function resolveMediaThumbnail(value) {
    return resolveUrl(value).catch(() => null);
}
