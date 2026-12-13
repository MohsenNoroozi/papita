// برای افزودن/حذف فرمت فقط همین آرایه را ویرایش کنید
// (mime باید در allowed_mime_types باکت media باشد)
export const MEDIA_EXTENSIONS = [
    { ext: ".mp4", type: "video", mime: "video/mp4" },
    { ext: ".mp3", type: "audio", mime: "audio/mpeg" },
] as const

export const CSV_EXTENSION = ".csv"
export const WORDS_CSV_NAME = "words.csv"

export const PHRASE_REQUIRED_COLUMNS = ["start_ms", "end_ms", "is_instruction", "content"] as const
export const WORD_REQUIRED_COLUMNS = ["en", "fa", "level", "sense", "example", "example_fa", "media_ids"] as const

export const mediaDefinition = (ext: string) =>
    MEDIA_EXTENSIONS.find((m) => m.ext === ext.toLowerCase())

// فقط اولین تصویر پوشه (به ترتیب نام) به‌عنوان تصویر منبع استفاده می‌شود
export const IMAGE_EXTENSIONS = [
    { ext: ".png", mime: "image/png" },
    { ext: ".jpg", mime: "image/jpeg" },
    { ext: ".jpeg", mime: "image/jpeg" },
] as const
export const imageDefinition = (ext: string) =>
    IMAGE_EXTENSIONS.find((i) => i.ext === ext.toLowerCase())